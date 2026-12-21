import type {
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

export function addShortcutToWorkspace(
  ws: WorkspacePayload,
  input: { name: string; type: ShortcutType; desc: string; path: string }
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
    code: makeGlyphCode(trimmedName),
    color: PALETTE[ws.shortcuts.length % PALETTE.length],
    desc: input.desc.trim(),
    path: trimmedPath,
    pinned: false
  };
  ws.shortcuts.push(item);
  const firstFolder = ws.folders.find((f) => f.category === input.type);
  if (firstFolder && !firstFolder.itemIds.includes(item.id)) {
    firstFolder.itemIds.push(item.id);
  }
  return item;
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
  if (fromId === toId) return false;
  const fromIdx = ws.folders.findIndex((f) => f.id === fromId);
  const toIdx = ws.folders.findIndex((f) => f.id === toId);
  if (fromIdx < 0 || toIdx < 0) return false;
  const [moved] = ws.folders.splice(fromIdx, 1);
  ws.folders.splice(toIdx, 0, moved);
  return true;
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
      existing.icon = bundle.icon || "1";
      existing.name = name;
      existing.desc = bundle.desc.trim();
      existing.itemIds = [...bundle.itemIds];
      return existing;
    }
  }
  const created: LaunchBundle = {
    id: `b_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
    icon: bundle.icon || "1",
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
