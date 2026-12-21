use serde::Deserialize;
use std::path::Path;
use std::process::Command;

#[derive(Debug, Deserialize)]
pub struct BundleTarget {
    pub path: String,
    pub kind: String,
    pub name: String,
}

pub fn launch_target(target_path: &str, kind: &str, default_browser: &str) -> Result<String, String> {
    let trimmed = target_path.trim();
    if trimmed.is_empty() {
        return Err("目标路径为空".into());
    }

    if kind == "url" {
        if !default_browser.trim().is_empty() && Path::new(default_browser).exists() {
            Command::new(default_browser)
                .arg(trimmed)
                .spawn()
                .map_err(|e| format!("使用指定浏览器打开失败: {}", e))?;
            return Ok(format!("已通过指定浏览器打开 {}", trimmed));
        }
        return open_via_os(trimmed);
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
        let res = launch_target("   ", "app", "");
        assert!(res.is_err());
    }
}
