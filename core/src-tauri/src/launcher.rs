use serde::Deserialize;
use std::path::Path;
use std::process::Command;

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BundleTarget {
    pub path: String,
    pub kind: String,
    pub name: String,
    #[serde(default)]
    pub browser_path: Option<String>,
    #[serde(default)]
    pub position: Option<String>,
}

fn extract_page_number(position: &str) -> Option<u32> {
    let digits: String = position.chars().skip_while(|c| !c.is_ascii_digit()).take_while(|c| c.is_ascii_digit()).collect();
    digits.parse::<u32>().ok().filter(|&n| n > 0)
}

pub fn launch_target(
    target_path: &str,
    kind: &str,
    default_browser: &str,
    item_browser_path: Option<&str>,
    position: Option<&str>,
) -> Result<String, String> {
    let trimmed = target_path.trim();
    if trimmed.is_empty() {
        return Err("目标路径为空".into());
    }

    let preferred_browser = item_browser_path
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .unwrap_or_else(|| default_browser.trim());

    if kind == "url" {
        if !preferred_browser.is_empty() && Path::new(preferred_browser).exists() {
            Command::new(preferred_browser)
                .arg(trimmed)
                .spawn()
                .map_err(|e| format!("使用指定浏览器打开失败: {}", e))?;
            return Ok(format!("已通过指定浏览器打开 {}", trimmed));
        }
        return open_via_os(trimmed);
    }

    // 若为本地 PDF 且记录了页码，优先使用指定浏览器以 #page=N 定位打开
    if trimmed.to_lowercase().ends_with(".pdf") {
        if let Some(page) = position.and_then(extract_page_number) {
            if !preferred_browser.is_empty() && Path::new(preferred_browser).exists() {
                let normalized = trimmed.replace('\\', "/");
                let pdf_uri = format!("file:///{}#page={}", normalized, page);
                Command::new(preferred_browser)
                    .arg(&pdf_uri)
                    .spawn()
                    .map_err(|e| format!("定位打开 PDF 失败: {}", e))?;
                return Ok(format!("已定位打开 {}（第 {} 页）", trimmed, page));
            }
        }
    }

    open_via_os(trimmed)
}

fn open_via_os(target: &str) -> Result<String, String> {
    #[cfg(target_os = "windows")]
    {
        use std::os::windows::process::CommandExt;
        const CREATE_NO_WINDOW: u32 = 0x08000000;
        Command::new("cmd")
            .args(["/C", "start", "", target])
            .creation_flags(CREATE_NO_WINDOW)
            .spawn()
            .map_err(|e| format!("启动失败 {}: {}", target, e))?;
        return Ok(format!("已启动 {}", target));
    }

    #[cfg(not(target_os = "windows"))]
    {
        Ok(format!("非 Windows 环境模拟启动 {}", target))
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn rejects_empty_target() {
        let res = launch_target("   ", "app", "", None, None);
        assert!(res.is_err());
    }

    #[test]
    fn extracts_page_from_position() {
        assert_eq!(extract_page_number("第 14 页 / 共 42 页"), Some(14));
        assert_eq!(extract_page_number("已打开"), None);
    }
}
