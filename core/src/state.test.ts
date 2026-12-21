import { describe, expect, it } from "vitest";
import {
  addShortcutToWorkspace,
  getFolderOverflow,
  removeShortcutFromWorkspace,
  reorderFolders,
  upsertBundle
} from "./state";
import type { WorkspacePayload } from "./types";

function makeWorkspace(): WorkspacePayload {
  return {
    rootPath: "D:\\Project_Manager",
    settings: {
      theme: "warm",
      autoStart: false,
      lowPowerEnabled: true,
      softwareView: "category",
      showBundlesBar: true,
      defaultBrowser: "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe"
    },
    shortcuts: [
      { id: "s1", name: "VS Code", type: "app", code: "VS", color: "#007ACC", desc: "编辑器", path: "C:\\Code.exe", pinned: true },
      { id: "u1", name: "GitHub", type: "url", code: "GH", color: "#1E293B", desc: "代码仓库", path: "https://github.com", pinned: false }
    ],
    folders: [
      { id: "f1", name: "开发工具", grid: "phone-9", category: "app", itemIds: ["s1"] },
      { id: "f2", name: "项目网站", grid: "phone-4", category: "url", itemIds: ["u1"] }
    ],
    bundles: [
      { id: "b1", icon: "1", name: "开发套件", desc: "一键启动", itemIds: ["s1", "u1"] }
    ],
    plugins: []
  };
}

describe("Project_Manager state logic", () => {
  it("adds shortcut into matching category folder and cleans up on delete", () => {
    const ws = makeWorkspace();
    const added = addShortcutToWorkspace(ws, {
      name: "Obsidian",
      type: "app",
      desc: "笔记",
      path: "D:\\Obsidian.exe"
    });
    expect(ws.shortcuts.some((s) => s.id === added.id)).toBe(true);
    expect(ws.folders[0].itemIds).toContain(added.id);

    removeShortcutFromWorkspace(ws, added.id);
    expect(ws.shortcuts.some((s) => s.id === added.id)).toBe(false);
    expect(ws.folders[0].itemIds).not.toContain(added.id);
  });

  it("reorders folders cleanly", () => {
    const ws = makeWorkspace();
    expect(reorderFolders(ws, "f1", "f2")).toBe(true);
    expect(ws.folders.map((f) => f.id)).toEqual(["f2", "f1"]);
  });

  it("creates and updates launch bundles", () => {
    const ws = makeWorkspace();
    const b = upsertBundle(ws, { icon: "2", name: "文档组", desc: "写作", itemIds: ["u1"] });
    expect(ws.bundles.length).toBe(2);
    upsertBundle(ws, { id: b.id, icon: "3", name: "文档组升级", desc: "写作+代码", itemIds: ["s1", "u1"] });
    expect(ws.bundles.find((x) => x.id === b.id)?.icon).toBe("3");
  });

  it("computes 4-grid and 9-grid direct vs overflow slots accurately", () => {
    const ws = makeWorkspace();
    ws.shortcuts.push(
      { id: "u2", name: "A", type: "url", code: "A", color: "#000", desc: "", path: "https://a.com" },
      { id: "u3", name: "B", type: "url", code: "B", color: "#000", desc: "", path: "https://b.com" },
      { id: "u4", name: "C", type: "url", code: "C", color: "#000", desc: "", path: "https://c.com" }
    );
    ws.folders[1].itemIds = ["u1", "u2", "u3", "u4"];
    const res = getFolderOverflow(ws.folders[1], ws.shortcuts);
    expect(res.maxDirect).toBe(3);
    expect(res.direct.length).toBe(3);
    expect(res.overflow.length).toBe(1);
  });
});
