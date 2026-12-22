use serde::{Deserialize, Serialize};
use std::fs;
use std::path::{Path, PathBuf};

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppSettings {
    pub theme: String,
    pub auto_start: bool,
    pub low_power_enabled: bool,
    pub software_view: String,
    pub show_bundles_bar: bool,
    pub default_browser: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ShortcutItem {
    pub id: String,
    pub name: String,
    #[serde(rename = "type")]
    pub kind: String,
    pub code: String,
    pub color: String,
    #[serde(default)]
    pub icon_image: Option<String>,
    pub desc: String,
    pub path: String,
    #[serde(default)]
    pub pinned: bool,
    #[serde(default)]
    pub browser_path: Option<String>,
    #[serde(default)]
    pub position: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct FolderModule {
    pub id: String,
    pub name: String,
    pub grid: String,
    pub category: String,
    pub item_ids: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LaunchBundle {
    pub id: String,
    pub icon: String,
    pub name: String,
    pub desc: String,
    pub item_ids: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PluginManifest {
    pub id: String,
    pub name: String,
    pub version: String,
    pub description: String,
    pub entry: String,
    pub enabled: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct WorkspacePayload {
    pub settings: AppSettings,
    pub shortcuts: Vec<ShortcutItem>,
    pub folders: Vec<FolderModule>,
    pub bundles: Vec<LaunchBundle>,
    pub plugins: Vec<PluginManifest>,
    pub root_path: String,
}

/// 定位便携根目录：优先向上寻找包含 data/ 或 plugins/ 的目录，否则使用可执行文件同级目录
pub fn resolve_portable_root() -> PathBuf {
    if let Ok(exe) = std::env::current_exe() {
        let mut cur = exe.parent().map(Path::to_path_buf);
        for _ in 0..6 {
            if let Some(dir) = &cur {
                if dir.join("data").exists() && dir.join("plugins").exists() {
                    return dir.clone();
                }
                cur = dir.parent().map(Path::to_path_buf);
            }
        }
        if let Some(parent) = exe.parent() {
            return parent.to_path_buf();
        }
    }
    std::env::current_dir().unwrap_or_else(|_| PathBuf::from("."))
}

pub fn ensure_portable_dirs(root: &Path) -> Result<(), String> {
    let dirs = [
        root.join("data").join("themes"),
        root.join("cache").join("icons").join("apps"),
        root.join("cache").join("icons").join("urls"),
        root.join("cache").join("logs"),
        root.join("plugins"),
    ];
    for d in dirs {
        fs::create_dir_all(&d).map_err(|e| format!("创建目录失败 {}: {}", d.display(), e))?;
    }
    Ok(())
}

fn read_or_seed<T: for<'de> Deserialize<'de>>(
    data_dir: &Path,
    live_name: &str,
    default_name: &str,
    fallback: T,
) -> T {
    let live = data_dir.join(live_name);
    let seed = data_dir.join(default_name);
    if !live.exists() && seed.exists() {
        let _ = fs::copy(&seed, &live);
    }
    fs::read_to_string(&live)
        .ok()
        .and_then(|raw| serde_json::from_str::<T>(&raw).ok())
        .unwrap_or(fallback)
}

fn write_json_atomic<T: Serialize>(path: &Path, value: &T) -> Result<(), String> {
    let tmp = path.with_extension("json.tmp");
    let text = serde_json::to_string_pretty(value).map_err(|e| e.to_string())?;
    fs::write(&tmp, text).map_err(|e| e.to_string())?;
    fs::rename(&tmp, path).map_err(|e| e.to_string())?;
    Ok(())
}

pub fn load_workspace_from(root: &Path) -> Result<WorkspacePayload, String> {
    ensure_portable_dirs(root)?;
    let data_dir = root.join("data");

    let settings = read_or_seed(
        &data_dir,
        "settings.json",
        "settings.default.json",
        AppSettings {
            theme: "warm".into(),
            auto_start: false,
            low_power_enabled: true,
            software_view: "category".into(),
            show_bundles_bar: true,
            default_browser: r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe".into(),
        },
    );
    let shortcuts = read_or_seed(&data_dir, "shortcuts.json", "shortcuts.default.json", Vec::new());
    let folders = read_or_seed(&data_dir, "folders.json", "folders.default.json", Vec::new());
    let bundles = read_or_seed(&data_dir, "bundles.json", "bundles.default.json", Vec::new());

    let mut plugins = Vec::new();
    if let Ok(entries) = fs::read_dir(root.join("plugins")) {
        for entry in entries.flatten() {
            let manifest_path = entry.path().join("manifest.json");
            if let Ok(raw) = fs::read_to_string(&manifest_path) {
                if let Ok(m) = serde_json::from_str::<PluginManifest>(&raw) {
                    plugins.push(m);
                }
            }
        }
    }

    Ok(WorkspacePayload {
        settings,
        shortcuts,
        folders,
        bundles,
        plugins,
        root_path: root.to_string_lossy().to_string(),
    })
}

pub fn save_workspace_to(root: &Path, payload: &WorkspacePayload) -> Result<(), String> {
    ensure_portable_dirs(root)?;
    let data_dir = root.join("data");
    write_json_atomic(&data_dir.join("settings.json"), &payload.settings)?;
    write_json_atomic(&data_dir.join("shortcuts.json"), &payload.shortcuts)?;
    write_json_atomic(&data_dir.join("folders.json"), &payload.folders)?;
    write_json_atomic(&data_dir.join("bundles.json"), &payload.bundles)?;
    Ok(())
}

pub fn clear_cache_dir(root: &Path) -> Result<usize, String> {
    let icons_dir = root.join("cache").join("icons");
    let mut removed = 0usize;
    for sub in ["apps", "urls"] {
        let dir = icons_dir.join(sub);
        if let Ok(entries) = fs::read_dir(&dir) {
            for entry in entries.flatten() {
                if entry.path().is_file() && fs::remove_file(entry.path()).is_ok() {
                    removed += 1;
                }
            }
        }
    }
    Ok(removed)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn portable_dirs_and_roundtrip_work() {
        let tmp = std::env::temp_dir().join(format!("pm_test_{}", std::process::id()));
        let _ = fs::remove_dir_all(&tmp);
        let ws = load_workspace_from(&tmp).expect("load default workspace");
        assert_eq!(ws.settings.theme, "warm");
        assert!(!ws.settings.auto_start);

        let mut updated = ws.clone();
        updated.settings.theme = "dark".into();
        save_workspace_to(&tmp, &updated).expect("save workspace");

        let reloaded = load_workspace_from(&tmp).expect("reload workspace");
        assert_eq!(reloaded.settings.theme, "dark");
        let _ = fs::remove_dir_all(&tmp);
    }
}
