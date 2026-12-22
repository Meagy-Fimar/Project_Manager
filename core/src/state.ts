import type {
  CapturedItem,
  FolderModule,
  LaunchBundle,
  ShortcutItem,
  ShortcutType,
  WorkspacePayload
} from "./types";

const PALETTE = [
  "#2563EB", "#0F766E", "#7C3AED", "#D97706", "#DC2626",
  "#4F46E5", "#0284C7", "#059669", "#475569", "#BE185D"
];

export function makeGlyphCode(name: string): string {
  const cleaned = name.replace(/\s+/g, "").trim();
  return (cleaned.slice(0, 2) || "PM").toUpperCase();
}

export function reorderById<T extends { id: string }>(
  list: T[],
  fromId: string,
  toId: string
): boolean {
  if (fromId === toId) return false;
  const fromIdx = list.findIndex((item) => item.id === fromId);
  const toIdx = list.findIndex((item) => item.id === toId);
  if (fromIdx < 0 || toIdx < 0) return false;
  const [moved] = list.splice(fromIdx, 1);
  list.splice(toIdx, 0, moved);
  return true;
}

export function reorderStringIds(ids: string[], fromId: string, toId: string): boolean {
  if (fromId === toId) return false;
  const fromIdx = ids.indexOf(fromId);
  const toIdx = ids.indexOf(toId);
  if (fromIdx < 0 || toIdx < 0) return false;
  const [moved] = ids.splice(fromIdx, 1);
  ids.splice(toIdx, 0, moved);
  return true;
}

export function addShortcutToWorkspace(
  ws: WorkspacePayload,
  input: {
    name: string;
    type: ShortcutType;
    desc: string;
    path: string;
    code?: string;
    color?: string;
    browserPath?: string;
    position?: string;
  }
): ShortcutItem {
  const trimmedName = input.name.trim();
  const trimmedPath = input.path.trim();
  if (!trimmedName || !trimmedPath) {
    throw new Error("名称与路径不能为空");
  }
  const item: ShortcutItem = {
    id: `s_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
    name: trimmedName,
    type: input.type,
    code: input.code?.trim() || makeGlyphCode(trimmedName),
    color: input.color || PALETTE[ws.shortcuts.length % PALETTE.length],
    desc: input.desc.trim(),
    path: trimmedPath,
    pinned: false,
    ...(input.browserPath ? { browserPath: input.browserPath } : {}),
    ...(input.position ? { position: input.position } : {})
  };
  ws.shortcuts.push(item);
  const firstFolder = ws.folders.find((f) => f.category === input.type);
  if (firstFolder && !firstFolder.itemIds.includes(item.id)) {
    firstFolder.itemIds.push(item.id);
  }
  return item;
}

export function upsertImportedShortcut(
  ws: WorkspacePayload,
  info: {
    name: string;
    path: string;
    desc: string;
    iconImage?: string;
    type?: ShortcutType;
    browserPath?: string;
    position?: string;
  }
): { item: ShortcutItem; overwritten: boolean } {
  const normName = info.name.trim().toLowerCase();
  const normPath = info.path.trim().toLowerCase();
  const existing = ws.shortcuts.find(
    (s) => s.path.trim().toLowerCase() === normPath || s.name.trim().toLowerCase() === normName
  );
  if (existing) {
    existing.name = info.name.trim() || existing.name;
    existing.path = info.path.trim() || existing.path;
    if (info.desc.trim()) existing.desc = info.desc.trim();
    if (info.iconImage) existing.iconImage = info.iconImage;
    if (info.browserPath) existing.browserPath = info.browserPath;
    if (info.position) existing.position = info.position;
    existing.code = makeGlyphCode(existing.name);
    return { item: existing, overwritten: true };
  }
  const created = addShortcutToWorkspace(ws, {
    name: info.name,
    type: info.type || "app",
    desc: info.desc || "拖拽导入的快捷方式",
    path: info.path,
    browserPath: info.browserPath,
    position: info.position
  });
  if (info.iconImage) created.iconImage = info.iconImage;
  return { item: created, overwritten: false };
}

export function commitQuickCaptureBundle(
  ws: WorkspacePayload,
  input: {
    icon: string;
    name: string;
    desc: string;
    selectedItems: CapturedItem[];
  }
): { bundle: LaunchBundle; addedCount: number; updatedCount: number } {
  if (input.selectedItems.length === 0) {
    throw new Error("请至少勾选一项可录入内容");
  }
  const bundleName = input.name.trim() || "快捷录入工作现场";
  const itemIds: string[] = [];
  let addedCount = 0;
  let updatedCount = 0;

  for (const cap of input.selectedItems) {
    const kind: ShortcutType = cap.category === "web" ? "url" : "app";
    const descParts: string[] = [];
    if (cap.category === "web" && cap.browser) descParts.push(`浏览器：${cap.browser}`);
    if (cap.category === "doc" && cap.position) descParts.push(`位置：${cap.position}`);
    if (cap.viewer) descParts.push(cap.viewer);
    if (cap.extra) descParts.push(cap.extra);
    const desc = descParts.join(" · ") || "一键快捷录入";

    const res = upsertImportedShortcut(ws, {
      name: cap.name,
      path: cap.path,
      desc,
      iconImage: cap.iconDataUrl || undefined,
      type: kind,
      browserPath: cap.browserPath || undefined,
      position: cap.position || undefined
    });
    if (res.overwritten) updatedCount++;
    else addedCount++;
    if (!itemIds.includes(res.item.id)) {
      itemIds.push(res.item.id);
    }
  }

  const bundle = upsertBundle(ws, {
    icon: input.icon.trim() || "CAP",
    name: bundleName,
    desc: input.desc.trim() || `一键录入 ${itemIds.length} 项工作现场`,
    itemIds
  });

  return { bundle, addedCount, updatedCount };
}

export function removeShortcutFromWorkspace(ws: WorkspacePayload, shortcutId: string): void {
  ws.shortcuts = ws.shortcuts.filter((s) => s.id !== shortcutId);
  ws.folders.forEach((f) => {
    f.itemIds = f.itemIds.filter((id) => id !== shortcutId);
  });
  ws.bundles.forEach((b) => {
    b.itemIds = b.itemIds.filter((id) => id !== shortcutId);
  });
}

export function reorderFolders(ws: WorkspacePayload, fromId: string, toId: string): boolean {
  return reorderById(ws.folders, fromId, toId);
}

export function reorderBundles(ws: WorkspacePayload, fromId: string, toId: string): boolean {
  return reorderById(ws.bundles, fromId, toId);
}

export function reorderShortcuts(ws: WorkspacePayload, fromId: string, toId: string): boolean {
  return reorderById(ws.shortcuts, fromId, toId);
}

export function reorderFolderItems(folder: FolderModule, fromId: string, toId: string): boolean {
  return reorderStringIds(folder.itemIds, fromId, toId);
}

export function upsertBundle(
  ws: WorkspacePayload,
  bundle: Omit<LaunchBundle, "id"> & { id?: string }
): LaunchBundle {
  const name = bundle.name.trim();
  if (!name) throw new Error("启动组名称不能为空");
  if (bundle.id) {
    const existing = ws.bundles.find((b) => b.id === bundle.id);
    if (existing) {
      existing.icon = bundle.icon.trim() || "1";
      existing.name = name;
      existing.desc = bundle.desc.trim();
      existing.itemIds = [...bundle.itemIds];
      return existing;
    }
  }
  const created: LaunchBundle = {
    id: `b_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
    icon: bundle.icon.trim() || "1",
    name,
    desc: bundle.desc.trim(),
    itemIds: [...bundle.itemIds]
  };
  ws.bundles.push(created);
  return created;
}

export function getFolderOverflow(folder: FolderModule, shortcuts: ShortcutItem[]) {
  const maxDirect = folder.grid === "phone-9" ? 8 : 3;
  const resolved = folder.itemIds
    .map((id) => shortcuts.find((s) => s.id === id))
    .filter((s): s is ShortcutItem => Boolean(s));
  return {
    maxDirect,
    direct: resolved.slice(0, maxDirect),
    overflow: resolved.slice(maxDirect)
  };
}
