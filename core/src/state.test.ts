import { describe, expect, it } from "vitest";
import {
  addShortcutToWorkspace,
  commitQuickCaptureBundle,
  getFolderOverflow,
  removeShortcutFromWorkspace,
  reorderFolders,
  upsertBundle,
  upsertImportedShortcut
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

  it("overwrites existing shortcut when dragging/importing matching path or name", () => {
    const ws = makeWorkspace();
    const res = upsertImportedShortcut(ws, {
      name: "VS Code",
      path: "D:\\NewPath\\Code.exe",
      desc: "新版编辑器",
      iconImage: "data:image/png;base64,AAA"
    });
    expect(res.overwritten).toBe(true);
    expect(ws.shortcuts.length).toBe(2);
    expect(res.item.path).toBe("D:\\NewPath\\Code.exe");
    expect(res.item.iconImage).toBe("data:image/png;base64,AAA");
  });

  it("commits checked quick-capture items into a new launch bundle", () => {
    const ws = makeWorkspace();
    const res = commitQuickCaptureBundle(ws, {
      icon: "DEV",
      name: "研发工作现场",
      desc: "一键恢复",
      selectedItems: [
        {
          id: "c1",
          category: "web",
          name: "Tauri Docs",
          path: "https://v2.tauri.app",
          browser: "Google Chrome",
          browserPath: "C:\\chrome.exe"
        },
        {
          id: "c2",
          category: "app",
          name: "VS Code",
          path: "C:\\Code.exe"
        },
        {
          id: "c3",
          category: "doc",
          name: "spec.pdf",
          path: "E:\\spec.pdf",
          position: "第 14 页 / 共 42 页",
          viewer: "Microsoft Edge PDF"
        }
      ]
    });
    expect(res.addedCount).toBe(2);
    expect(res.updatedCount).toBe(1);
    expect(res.bundle.icon).toBe("DEV");
    expect(res.bundle.itemIds.length).toBe(3);
    const pdfItem = ws.shortcuts.find((s) => s.name === "spec.pdf");
    expect(pdfItem?.position).toBe("第 14 页 / 共 42 页");
    const webItem = ws.shortcuts.find((s) => s.name === "Tauri Docs");
    expect(webItem?.browserPath).toBe("C:\\chrome.exe");
  });
});
