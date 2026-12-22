mod autostart;
mod launcher;
mod portable;
mod power;
mod quick_capture;
mod shortcut_import;

use launcher::BundleTarget;
use portable::WorkspacePayload;
use quick_capture::QuickCaptureSnapshot;
use shortcut_import::ImportedShortcutInfo;
use std::sync::atomic::{AtomicBool, Ordering};
use tauri::{DragDropEvent, Emitter, WindowEvent};

static LOW_POWER_ENABLED: AtomicBool = AtomicBool::new(true);

#[tauri::command]
fn load_workspace() -> Result<WorkspacePayload, String> {
    let root = portable::resolve_portable_root();
    let payload = portable::load_workspace_from(&root)?;
    LOW_POWER_ENABLED.store(payload.settings.low_power_enabled, Ordering::Relaxed);
    Ok(payload)
}

#[tauri::command]
fn save_workspace(payload: WorkspacePayload) -> Result<(), String> {
    LOW_POWER_ENABLED.store(payload.settings.low_power_enabled, Ordering::Relaxed);
    let root = portable::resolve_portable_root();
    portable::save_workspace_to(&root, &payload)
}

#[tauri::command]
fn launch_shortcut(
    target_path: String,
    kind: String,
    default_browser: String,
    browser_path: Option<String>,
    position: Option<String>,
) -> Result<String, String> {
    launcher::launch_target(
        &target_path,
        &kind,
        &default_browser,
        browser_path.as_deref(),
        position.as_deref(),
    )
}

#[tauri::command]
fn launch_bundle(targets: Vec<BundleTarget>, default_browser: String) -> Result<Vec<String>, String> {
    let mut results = Vec::with_capacity(targets.len());
    for t in targets {
        match launcher::launch_target(
            &t.path,
            &t.kind,
            &default_browser,
            t.browser_path.as_deref(),
            t.position.as_deref(),
        ) {
            Ok(msg) => results.push(msg),
            Err(err) => results.push(format!("{}: {}", t.name, err)),
        }
    }
    Ok(results)
}

#[tauri::command]
fn inspect_dropped_shortcut(file_path: String) -> Result<ImportedShortcutInfo, String> {
    let root = portable::resolve_portable_root();
    shortcut_import::inspect_shortcut(&file_path, &root)
}

#[tauri::command]
fn scan_open_workspace() -> Result<QuickCaptureSnapshot, String> {
    let root = portable::resolve_portable_root();
    quick_capture::scan_open_workspace(&root)
}

#[tauri::command]
fn set_autostart(enabled: bool) -> Result<(), String> {
    autostart::configure_autostart(enabled)
}

#[tauri::command]
fn clear_cache() -> Result<usize, String> {
    let root = portable::resolve_portable_root();
    portable::clear_cache_dir(&root)
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .on_window_event(|window, event| match event {
            WindowEvent::Focused(false) => {
                if LOW_POWER_ENABLED.load(Ordering::Relaxed) {
                    power::enter_low_power_mode();
                    let _ = window.emit("pm://power-mode", true);
                }
            }
            WindowEvent::Focused(true) => {
                power::restore_normal_power_mode();
                let _ = window.emit("pm://power-mode", false);
            }
            WindowEvent::DragDrop(DragDropEvent::Drop { paths, .. }) => {
                let path_strings: Vec<String> = paths
                    .iter()
                    .map(|p| p.to_string_lossy().to_string())
                    .collect();
                let _ = window.emit("pm://files-dropped", path_strings);
            }
            WindowEvent::DragDrop(DragDropEvent::Enter { .. }) => {
                let _ = window.emit("pm://drag-hover", true);
            }
            WindowEvent::DragDrop(DragDropEvent::Leave) => {
                let _ = window.emit("pm://drag-hover", false);
            }
            _ => {}
        })
        .invoke_handler(tauri::generate_handler![
            load_workspace,
            save_workspace,
            launch_shortcut,
            launch_bundle,
            inspect_dropped_shortcut,
            scan_open_workspace,
            set_autostart,
            clear_cache
        ])
        .run(tauri::generate_context!())
        .expect("error while running Project Manager");
}
