use serde::{Deserialize, Serialize};
use std::path::Path;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CapturedItem {
    pub id: String,
    pub category: String, // "web" | "app" | "doc"
    pub name: String,
    pub path: String,
    pub browser: Option<String>,
    pub browser_path: Option<String>,
    pub position: Option<String>,
    pub viewer: Option<String>,
    pub extra: Option<String>,
    pub icon_data_url: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct UncapturableItem {
    pub id: String,
    pub kind: String, // "软件" | "网站" | "文档"
    pub name: String,
    pub detail: String,
    pub reason: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct QuickCaptureSnapshot {
    pub items: Vec<CapturedItem>,
    pub uncapturable: Vec<UncapturableItem>,
}

#[cfg(target_os = "windows")]
pub fn scan_open_workspace(root: &Path) -> Result<QuickCaptureSnapshot, String> {
    use std::fs;
    use std::os::windows::process::CommandExt;
    use std::process::Command;

    const CREATE_NO_WINDOW: u32 = 0x08000000;

    let icons_dir = root.join("cache").join("icons").join("apps");
    let _ = fs::create_dir_all(&icons_dir);

    let ps_script = r#"
$ErrorActionPreference = 'SilentlyContinue'
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
$OutputEncoding = [System.Text.Encoding]::UTF8
Add-Type -AssemblyName System.Drawing
Add-Type -AssemblyName UIAutomationClient
Add-Type -AssemblyName UIAutomationTypes

$IconsDir = $env:PM_ICONS_DIR
$items = New-Object System.Collections.ArrayList
$uncap = New-Object System.Collections.ArrayList
$seenAppPaths = @{}
$seenUrls = @{}
$seenDocs = @{}

function Get-IconBase64([string]$exePath) {
    if (-not $exePath -or -not (Test-Path -LiteralPath $exePath)) { return '' }
    try {
        $sha = [System.Security.Cryptography.SHA256]::Create()
        $hashBytes = $sha.ComputeHash([System.Text.Encoding]::UTF8.GetBytes($exePath.ToLower()))
        $key = ([BitConverter]::ToString($hashBytes) -replace '-', '').Substring(0, 16).ToLower()
        $outPng = Join-Path $IconsDir ($key + '.png')
        if (-not (Test-Path -LiteralPath $outPng)) {
            $ico = [System.Drawing.Icon]::ExtractAssociatedIcon($exePath)
            if ($null -ne $ico) {
                $bmp = $ico.ToBitmap()
                $bmp.Save($outPng, [System.Drawing.Imaging.ImageFormat]::Png)
                $bmp.Dispose()
                $ico.Dispose()
            }
        }
        if (Test-Path -LiteralPath $outPng) {
            return [Convert]::ToBase64String([System.IO.File]::ReadAllBytes($outPng))
        }
    } catch {}
    return ''
}

$browserMap = @{
    'msedge' = 'Microsoft Edge'
    'chrome' = 'Google Chrome'
    'brave'  = 'Brave'
    'firefox' = 'Mozilla Firefox'
    'opera'  = 'Opera'
}

$skipProcs = @('explorer', 'applicationframehost', 'textinputhost', 'shellexperiencehost', 'searchhost', 'project-manager', 'project_manager')

$procs = Get-Process | Where-Object { $_.MainWindowHandle -ne 0 -and -not [string]::IsNullOrWhiteSpace($_.MainWindowTitle) }
$idx = 0
foreach ($p in $procs) {
    $idx++
    $pname = $p.ProcessName.ToLower()
    $title = $p.MainWindowTitle.Trim()
    if ($skipProcs -contains $pname) { continue }
    if ($title -eq 'Project Manager') { continue }

    $exePath = $null
    try {
        $exePath = $p.MainModule.FileName
    } catch {
        [void]$uncap.Add([PSCustomObject]@{
            id = "u_app_$idx"
            kind = '软件'
            name = "$($p.ProcessName) ($title)"
            detail = '系统高权限（UAC）或受保护进程，无法读取可执行路径'
            reason = '管理员权限受限'
        })
        continue
    }

    if ($browserMap.ContainsKey($pname)) {
        $bName = $browserMap[$pname]
        if ($title -match 'InPrivate|Incognito|无痕|隐私') {
            [void]$uncap.Add([PSCustomObject]@{
                id = "u_inc_$idx"
                kind = '网站'
                name = "$bName 无痕窗口"
                detail = '隐私/无痕模式下禁止读取标签页地址'
                reason = '无痕隐私限制'
            })
            continue
        }

        $url = ''
        try {
            $rootEl = [System.Windows.Automation.AutomationElement]::FromHandle($p.MainWindowHandle)
            if ($null -ne $rootEl) {
                $editCond = New-Object System.Windows.Automation.PropertyCondition(
                    [System.Windows.Automation.AutomationElement]::ControlTypeProperty,
                    [System.Windows.Automation.ControlType]::Edit
                )
                $edits = $rootEl.FindAll([System.Windows.Automation.TreeScope]::Descendants, $editCond)
                foreach ($ed in $edits) {
                    $vpObj = $null
                    if ($ed.TryGetCurrentPattern([System.Windows.Automation.ValuePattern]::Pattern, [ref]$vpObj)) {
                        $val = $vpObj.Current.Value
                        if ($val -and ($val -match '^(https?://|file:///|www\.|[a-zA-Z0-9-]+\.[a-zA-Z]{2,})')) {
                            $url = $val.Trim()
                            break
                        }
                    }
                }
            }
        } catch {}

        if (-not $url) {
            [void]$uncap.Add([PSCustomObject]@{
                id = "u_web_$idx"
                kind = '网站'
                name = "$title ($bName)"
                detail = '未能从浏览器地址栏读取有效 URL（可能处于最小化、新标签页或非标准界面）'
                reason = '未读取到有效 URL'
            })
            continue
        }

        if ($url -match '^(edge|chrome|about|blob|view-source):') {
            [void]$uncap.Add([PSCustomObject]@{
                id = "u_tmp_$idx"
                kind = '网站'
                name = $title
                detail = $url
                reason = '系统或临时页面'
            })
            continue
        }

        if ($url -match '^file:///(.+\.pdf)(#page=(\d+))?') {
            $localPdf = [Uri]::UnescapeDataString($Matches[1]) -replace '/', '\'
            $pageNum = if ($Matches[3]) { "第 $($Matches[3]) 页" } else { '第 1 页' }
            $docKey = $localPdf.ToLower()
            if (-not $seenDocs.ContainsKey($docKey)) {
                $seenDocs[$docKey] = $true
                [void]$items.Add([PSCustomObject]@{
                    id = "c_pdf_$idx"
                    category = 'doc'
                    name = [System.IO.Path]::GetFileName($localPdf)
                    path = $localPdf
                    browser = $bName
                    browserPath = $exePath
                    position = $pageNum
                    viewer = "$bName PDF"
                    extra = $null
                    iconDataUrl = $null
                })
            }
            continue
        }

        if ($url -notmatch '^https?://') { $url = 'https://' + $url }
        $urlKey = ($url + '|' + $pname).ToLower()
        if (-not $seenUrls.ContainsKey($urlKey)) {
            $seenUrls[$urlKey] = $true
            $cleanTitle = $title -replace (' - ' + [regex]::Escape($bName) + '.*$'), ''
            $cleanTitle = $cleanTitle -replace ' - Microsoft​ Edge.*$', ''
            $b64 = Get-IconBase64 $exePath
            [void]$items.Add([PSCustomObject]@{
                id = "c_web_$idx"
                category = 'web'
                name = if ($cleanTitle) { $cleanTitle.Trim() } else { $url }
                path = $url
                browser = $bName
                browserPath = $exePath
                position = $null
                viewer = $null
                extra = '当前活动标签页'
                iconDataUrl = if ($b64) { "data:image/png;base64,$b64" } else { $null }
            })
        }
        continue
    }

    # Office 进程交给下方 COM 精准读取文档和页码，避免重复
    if (@('winword', 'excel', 'powerpnt') -contains $pname) { continue }

    $appKey = $exePath.ToLower()
    if (-not $seenAppPaths.ContainsKey($appKey)) {
        $seenAppPaths[$appKey] = $true
        $b64 = Get-IconBase64 $exePath
        $friendlyName = $p.ProcessName
        try {
            $fd = (Get-Item -LiteralPath $exePath).VersionInfo.FileDescription
            if ($fd -and $fd.Trim()) { $friendlyName = $fd.Trim() }
        } catch {}
        [void]$items.Add([PSCustomObject]@{
            id = "c_app_$idx"
            category = 'app'
            name = $friendlyName
            path = $exePath
            browser = $null
            browserPath = $null
            position = $null
            viewer = $null
            extra = $title
            iconDataUrl = if ($b64) { "data:image/png;base64,$b64" } else { $null }
        })
    }
}

# 读取已打开的 Word 文档与当前页码
try {
    $word = [Runtime.InteropServices.Marshal]::GetActiveObject('Word.Application')
    $wIdx = 0
    foreach ($doc in $word.Documents) {
        $wIdx++
        if (-not $doc.Path) {
            [void]$uncap.Add([PSCustomObject]@{
                id = "u_word_$wIdx"
                kind = '文档'
                name = $doc.Name
                detail = 'Word 新建文档尚未保存到磁盘，无法记录文件路径'
                reason = '文档未保存'
            })
            continue
        }
        $full = $doc.FullName
        $curPage = ''
        try {
            $pNo = $word.Selection.Information(3)
            $pTotal = $doc.ComputeStatistics(2)
            $curPage = "第 $pNo 页 / 共 $pTotal 页"
        } catch { $curPage = '已打开' }
        $docKey = $full.ToLower()
        if (-not $seenDocs.ContainsKey($docKey)) {
            $seenDocs[$docKey] = $true
            [void]$items.Add([PSCustomObject]@{
                id = "c_word_$wIdx"
                category = 'doc'
                name = $doc.Name
                path = $full
                browser = $null
                browserPath = $null
                position = $curPage
                viewer = 'Microsoft Word'
                extra = $null
                iconDataUrl = $null
            })
        }
    }
} catch {}

# 读取已打开的 Excel 工作簿与当前工作表/行号
try {
    $excel = [Runtime.InteropServices.Marshal]::GetActiveObject('Excel.Application')
    $eIdx = 0
    foreach ($wb in $excel.Workbooks) {
        $eIdx++
        if (-not $wb.Path) {
            [void]$uncap.Add([PSCustomObject]@{
                id = "u_xls_$eIdx"
                kind = '文档'
                name = $wb.Name
                detail = 'Excel 新建工作簿尚未保存到磁盘'
                reason = '文档未保存'
            })
            continue
        }
        $full = $wb.FullName
        $pos = '已打开'
        try {
            $sheetName = $wb.ActiveSheet.Name
            $rowNo = $excel.ActiveCell.Row
            $pos = "工作表「$sheetName」· 第 $rowNo 行"
        } catch {}
        $docKey = $full.ToLower()
        if (-not $seenDocs.ContainsKey($docKey)) {
            $seenDocs[$docKey] = $true
            [void]$items.Add([PSCustomObject]@{
                id = "c_xls_$eIdx"
                category = 'doc'
                name = $wb.Name
                path = $full
                browser = $null
                browserPath = $null
                position = $pos
                viewer = 'Microsoft Excel'
                extra = $null
                iconDataUrl = $null
            })
        }
    }
} catch {}

# 读取已打开的 PowerPoint 演示文稿与当前页码
try {
    $ppt = [Runtime.InteropServices.Marshal]::GetActiveObject('PowerPoint.Application')
    $pIdx = 0
    foreach ($pres in $ppt.Presentations) {
        $pIdx++
        if (-not $pres.Path) {
            [void]$uncap.Add([PSCustomObject]@{
                id = "u_ppt_$pIdx"
                kind = '文档'
                name = $pres.Name
                detail = 'PowerPoint 演示文稿尚未保存到磁盘'
                reason = '文档未保存'
            })
            continue
        }
        $full = $pres.FullName
        $pos = "共 $($pres.Slides.Count) 页幻灯片"
        try {
            $slideNo = $ppt.ActiveWindow.View.Slide.SlideIndex
            $pos = "第 $slideNo 页 / 共 $($pres.Slides.Count) 页"
        } catch {}
        $docKey = $full.ToLower()
        if (-not $seenDocs.ContainsKey($docKey)) {
            $seenDocs[$docKey] = $true
            [void]$items.Add([PSCustomObject]@{
                id = "c_ppt_$pIdx"
                category = 'doc'
                name = $pres.Name
                path = $full
                browser = $null
                browserPath = $null
                position = $pos
                viewer = 'Microsoft PowerPoint'
                extra = $null
                iconDataUrl = $null
            })
        }
    }
} catch {}

$result = [PSCustomObject]@{
    items = @($items)
    uncapturable = @($uncap)
}
$result | ConvertTo-Json -Depth 5 -Compress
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
        .env("PM_ICONS_DIR", icons_dir.to_string_lossy().as_ref())
        .creation_flags(CREATE_NO_WINDOW)
        .output()
        .map_err(|e| format!("调用 PowerShell 扫描当前窗口失败: {}", e))?;

    if !output.status.success() {
        let stderr = String::from_utf8_lossy(&output.stderr);
        return Err(format!("扫描当前窗口失败: {}", stderr.trim()));
    }

    let stdout_raw = String::from_utf8_lossy(&output.stdout);
    let stdout = stdout_raw.trim_start_matches('\u{feff}').trim();
    if stdout.is_empty() {
        return Ok(QuickCaptureSnapshot {
            items: Vec::new(),
            uncapturable: Vec::new(),
        });
    }

    serde_json::from_str::<QuickCaptureSnapshot>(stdout)
        .map_err(|e| format!("解析扫描结果失败: {} | 原始输出: {}", e, stdout))
}

#[cfg(not(target_os = "windows"))]
pub fn scan_open_workspace(_root: &Path) -> Result<QuickCaptureSnapshot, String> {
    Ok(QuickCaptureSnapshot {
        items: vec![
            CapturedItem {
                id: "sim_w1".into(),
                category: "web".into(),
                name: "Project_Manager · GitHub".into(),
                path: "https://github.com/Meagy-Fimar/Project_Manager".into(),
                browser: Some("Microsoft Edge".into()),
                browser_path: None,
                position: None,
                viewer: None,
                extra: Some("模拟扫描结果".into()),
                icon_data_url: None,
            },
        ],
        uncapturable: Vec::new(),
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn snapshot_serializes_camel_case() {
        let snap = QuickCaptureSnapshot {
            items: vec![CapturedItem {
                id: "c1".into(),
                category: "doc".into(),
                name: "spec.pdf".into(),
                path: "E:\\spec.pdf".into(),
                browser: Some("Microsoft Edge".into()),
                browser_path: Some("C:\\msedge.exe".into()),
                position: Some("第 14 页".into()),
                viewer: Some("Microsoft Edge PDF".into()),
                extra: None,
                icon_data_url: None,
            }],
            uncapturable: vec![UncapturableItem {
                id: "u1".into(),
                kind: "网站".into(),
                name: "无痕窗口".into(),
                detail: "隐私模式".into(),
                reason: "无痕隐私限制".into(),
            }],
        };
        let json = serde_json::to_string(&snap).unwrap();
        assert!(json.contains("\"browserPath\""));
        assert!(json.contains("\"uncapturable\""));
    }
}
