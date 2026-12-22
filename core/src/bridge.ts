import type {
  ImportedShortcutInfo,
  QuickCaptureSnapshot,
  ShortcutItem,
  WorkspacePayload
} from "./types";

const BROWSER_FALLBACK_KEY = "pm_tauri_browser_preview_v1";

export function isTauriRuntime(): boolean {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
}

async function tauriInvoke<T>(cmd: string, args?: Record<string, unknown>): Promise<T> {
  const { invoke } = await import("@tauri-apps/api/core");
  return invoke<T>(cmd, args);
}

export async function loadWorkspace(): Promise<WorkspacePayload> {
  if (isTauriRuntime()) {
    return tauriInvoke<WorkspacePayload>("load_workspace");
  }
  const cached = localStorage.getItem(BROWSER_FALLBACK_KEY);
  if (cached) return JSON.parse(cached) as WorkspacePayload;
  return {
    rootPath: "Browser Preview Mode",
    settings: {
      theme: "warm",
      autoStart: false,
      lowPowerEnabled: true,
      softwareView: "category",
      showBundlesBar: true,
      defaultBrowser: "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe"
    },
    shortcuts: [
      { id: "s1", name: "VS Code", type: "app", code: "VS", color: "#007ACC", desc: "主力代码编辑器", path: "C:\\Code.exe", pinned: true },
      { id: "s2", name: "Terminal", type: "app", code: "WT", color: "#334155", desc: "Windows 终端", path: "C:\\Windows\\System32\\wt.exe", pinned: true },
      { id: "s3", name: "记事本", type: "app", code: "NP", color: "#0284C7", desc: "轻量文本编辑", path: "C:\\Windows\\System32\\notepad.exe", pinned: true },
      { id: "u1", name: "Project_Manager", type: "url", code: "PM", color: "#1E293B", desc: "项目 GitHub 仓库", path: "https://github.com/Meagy-Fimar/Project_Manager", pinned: true }
    ],
    folders: [
      { id: "f1", name: "开发人员工具", grid: "phone-9", category: "app", itemIds: ["s1", "s2", "s3"] },
      { id: "f2", name: "项目网站", grid: "phone-4", category: "url", itemIds: ["u1"] }
    ],
    bundles: [
      { id: "b1", icon: "1", name: "代码开发套件", desc: "编辑器 + 终端 + 项目仓库", itemIds: ["s1", "s2", "u1"] }
    ],
    plugins: []
  };
}

export async function saveWorkspace(ws: WorkspacePayload): Promise<void> {
  if (isTauriRuntime()) {
    await tauriInvoke<void>("save_workspace", { payload: ws });
    return;
  }
  localStorage.setItem(BROWSER_FALLBACK_KEY, JSON.stringify(ws));
}

export async function launchSingle(item: ShortcutItem, defaultBrowser: string): Promise<string> {
  if (isTauriRuntime()) {
    return tauriInvoke<string>("launch_shortcut", {
      targetPath: item.path,
      kind: item.type,
      defaultBrowser,
      browserPath: item.browserPath || null,
      position: item.position || null
    });
  }
  return `模拟启动：${item.name}`;
}

export async function launchGroup(items: ShortcutItem[], defaultBrowser: string): Promise<string[]> {
  if (isTauriRuntime()) {
    return tauriInvoke<string[]>("launch_bundle", {
      targets: items.map((i) => ({
        path: i.path,
        kind: i.type,
        name: i.name,
        browserPath: i.browserPath || null,
        position: i.position || null
      })),
      defaultBrowser
    });
  }
  return items.map((i) => `模拟启动：${i.name}`);
}

export async function inspectDroppedShortcut(filePath: string): Promise<ImportedShortcutInfo> {
  if (isTauriRuntime()) {
    return tauriInvoke<ImportedShortcutInfo>("inspect_dropped_shortcut", { filePath });
  }
  const cleanName = filePath.split(/[\\/]/).pop()?.replace(/\.(lnk|exe|url)$/i, "") || "导入软件";
  return { name: cleanName, path: filePath, desc: "浏览器预览模拟解析" };
}

export async function scanOpenWorkspace(): Promise<QuickCaptureSnapshot> {
  if (isTauriRuntime()) {
    return tauriInvoke<QuickCaptureSnapshot>("scan_open_workspace");
  }
  return {
    items: [
      {
        id: "mock_w1",
        category: "web",
        name: "Project_Manager · GitHub",
        path: "https://github.com/Meagy-Fimar/Project_Manager",
        browser: "Microsoft Edge",
        extra: "当前活动标签页"
      },
      {
        id: "mock_a1",
        category: "app",
        name: "Visual Studio Code",
        path: "C:\\Program Files\\Microsoft VS Code\\Code.exe",
        extra: "Project_Manager - Visual Studio Code"
      },
      {
        id: "mock_d1",
        category: "doc",
        name: "技术方案.pdf",
        path: "E:\\Work\\Gemini\\Project_Manager\\docs\\技术方案.pdf",
        position: "第 5 页 / 共 18 页",
        viewer: "Microsoft Edge PDF"
      }
    ],
    uncapturable: [
      {
        id: "mock_u1",
        kind: "网站",
        name: "Edge 无痕窗口",
        detail: "隐私/无痕模式下禁止读取标签页地址",
        reason: "无痕隐私限制"
      }
    ]
  };
}

export async function setAutoStart(enabled: boolean): Promise<void> {
  if (isTauriRuntime()) {
    await tauriInvoke<void>("set_autostart", { enabled });
  }
}

export async function clearIconCache(): Promise<number> {
  if (isTauriRuntime()) {
    return tauriInvoke<number>("clear_cache");
  }
  return 0;
}

export async function windowAction(action: "minimize" | "toggleMaximize" | "close" | "drag"): Promise<void> {
  if (!isTauriRuntime()) return;
  const { getCurrentWindow } = await import("@tauri-apps/api/window");
  const win = getCurrentWindow();
  if (action === "minimize") await win.minimize();
  else if (action === "toggleMaximize") await win.toggleMaximize();
  else if (action === "close") await win.close();
  else if (action === "drag") await win.startDragging();
}

export async function listenPowerMode(onChange: (lowPower: boolean) => void): Promise<void> {
  if (!isTauriRuntime()) return;
  const { listen } = await import("@tauri-apps/api/event");
  await listen<boolean>("pm://power-mode", (ev) => onChange(ev.payload));
}

export async function listenFilesDropped(onDrop: (paths: string[]) => void): Promise<void> {
  if (!isTauriRuntime()) return;
  const { listen } = await import("@tauri-apps/api/event");
  await listen<string[]>("pm://files-dropped", (ev) => onDrop(ev.payload));
}

export async function listenDragHover(onHover: (hovering: boolean) => void): Promise<void> {
  if (!isTauriRuntime()) return;
  const { listen } = await import("@tauri-apps/api/event");
  await listen<boolean>("pm://drag-hover", (ev) => onHover(ev.payload));
}
