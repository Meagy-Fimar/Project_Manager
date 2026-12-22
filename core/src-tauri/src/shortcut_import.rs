use serde::Serialize;
use std::path::Path;

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ImportedShortcutInfo {
    pub name: String,
    pub path: String,
    pub desc: String,
    pub icon_data_url: Option<String>,
    pub cached_icon_path: Option<String>,
}

fn sanitize_cache_key(input: &str) -> String {
    let mut hash: u64 = 1469598103934665603;
    for b in input.as_bytes() {
        hash ^= *b as u64;
        hash = hash.wrapping_mul(1099511628211);
    }
    format!("{:016x}", hash)
}

#[cfg(target_os = "windows")]
pub fn inspect_shortcut(file_path: &str, root: &Path) -> Result<ImportedShortcutInfo, String> {
    use std::fs;
    use std::os::windows::process::CommandExt;
    use std::process::Command;

    const CREATE_NO_WINDOW: u32 = 0x08000000;

    let src = Path::new(file_path.trim());
    if !src.exists() {
        return Err(format!("找不到文件: {}", file_path));
    }

    let icons_dir = root.join("cache").join("icons").join("apps");
    let _ = fs::create_dir_all(&icons_dir);
    let cache_key = sanitize_cache_key(file_path);
    let icon_out = icons_dir.join(format!("{}.png", cache_key));

    // 通过环境变量传参，避免 PowerShell -Command 参数拼接与中文/空格转义问题，并强制 UTF-8 输出
    let ps_script = r#"
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
$OutputEncoding = [System.Text.Encoding]::UTF8
Add-Type -AssemblyName System.Drawing

$InputPath = $env:PM_INPUT_PATH
$OutPng = $env:PM_OUT_PNG
$name = [System.IO.Path]::GetFileNameWithoutExtension($InputPath)
$ext = [System.IO.Path]::GetExtension($InputPath).ToLower()
$target = $InputPath
$desc = ''
$iconSource = $InputPath

if ($ext -eq '.lnk') {
    $shell = New-Object -ComObject WScript.Shell
    $sc = $shell.CreateShortcut($InputPath)
    if ($sc.TargetPath) { $target = $sc.TargetPath }
    if ($sc.Description) { $desc = $sc.Description }
    if ($sc.IconLocation) {
        $loc = ($sc.IconLocation -split ',')[0].Trim().Trim('"')
        if ($loc) { $loc = [Environment]::ExpandEnvironmentVariables($loc) }
        if ($loc -and (Test-Path -LiteralPath $loc)) { $iconSource = $loc }
        elseif ($target -and (Test-Path -LiteralPath $target)) { $iconSource = $target }
    } elseif ($target -and (Test-Path -LiteralPath $target)) {
        $iconSource = $target
    }
} elseif ($ext -eq '.url') {
    $lines = Get-Content -LiteralPath $InputPath -ErrorAction SilentlyContinue
    foreach ($line in $lines) {
        if ($line -match '^URL=(.+)$') { $target = $Matches[1].Trim() }
        if ($line -match '^IconFile=(.+)$') {
            $loc = [Environment]::ExpandEnvironmentVariables($Matches[1].Trim().Trim('"'))
            if ($loc -and (Test-Path -LiteralPath $loc)) { $iconSource = $loc }
        }
    }
}

if (-not $desc -and $target -and (Test-Path -LiteralPath $target)) {
    try {
        $vi = (Get-Item -LiteralPath $target).VersionInfo
        if ($vi.FileDescription) { $desc = $vi.FileDescription.Trim() }
    } catch {}
}

$b64 = ''
try {
    $ico = $null
    if ($iconSource -and (Test-Path -LiteralPath $iconSource)) {
        $ico = [System.Drawing.Icon]::ExtractAssociatedIcon($iconSource)
    }
    if ($null -eq $ico -and $target -and (Test-Path -LiteralPath $target)) {
        $ico = [System.Drawing.Icon]::ExtractAssociatedIcon($target)
    }
    if ($null -ne $ico) {
        $bmp = $ico.ToBitmap()
        $bmp.Save($OutPng, [System.Drawing.Imaging.ImageFormat]::Png)
        $bytes = [System.IO.File]::ReadAllBytes($OutPng)
        $b64 = [Convert]::ToBase64String($bytes)
        $bmp.Dispose()
        $ico.Dispose()
    }
} catch {}

$obj = [PSCustomObject]@{
    name = $name
    path = $target
    desc = $desc
    iconBase64 = $b64
}
$obj | ConvertTo-Json -Compress
"#;

    let output = Command::new("powershell")
        .args([
            "-NoProfile",
            "-NonInteractive",
            "-ExecutionPolicy",
            "Bypass",
            "-Command",
            ps_script,
        ])
        .env("PM_INPUT_PATH", file_path)
        .env("PM_OUT_PNG", icon_out.to_string_lossy().as_ref())
        .creation_flags(CREATE_NO_WINDOW)
        .output()
        .map_err(|e| format!("调用 PowerShell 解析快捷方式失败: {}", e))?;

    if !output.status.success() {
        let stderr = String::from_utf8_lossy(&output.stderr);
        return Err(format!("解析快捷方式失败: {}", stderr.trim()));
    }

    let stdout_raw = String::from_utf8_lossy(&output.stdout);
    let stdout = stdout_raw.trim_start_matches('\u{feff}').trim();
    let parsed: serde_json::Value = serde_json::from_str(stdout)
        .map_err(|e| format!("解析返回 JSON 失败: {} | 原始输出: {}", e, stdout))?;

    let name = parsed["name"]
        .as_str()
        .unwrap_or("未命名软件")
        .trim()
        .to_string();
    let target_path = parsed["path"]
        .as_str()
        .unwrap_or(file_path)
        .trim()
        .to_string();
    let desc = parsed["desc"].as_str().unwrap_or("").trim().to_string();
    let icon_data_url = parsed["iconBase64"]
        .as_str()
        .filter(|s| !s.is_empty())
        .map(|b64| format!("data:image/png;base64,{}", b64));

    let cached_icon_path = if icon_data_url.is_some() {
        Some(format!("cache/icons/apps/{}.png", cache_key))
    } else {
        None
    };

    Ok(ImportedShortcutInfo {
        name,
        path: target_path,
        desc,
        icon_data_url,
        cached_icon_path,
    })
}

#[cfg(not(target_os = "windows"))]
pub fn inspect_shortcut(file_path: &str, _root: &Path) -> Result<ImportedShortcutInfo, String> {
    let p = Path::new(file_path);
    let name = p
        .file_stem()
        .and_then(|s| s.to_str())
        .unwrap_or("Shortcut")
        .to_string();
    Ok(ImportedShortcutInfo {
        name,
        path: file_path.to_string(),
        desc: "非 Windows 环境模拟导入".into(),
        icon_data_url: None,
        cached_icon_path: None,
    })
}
