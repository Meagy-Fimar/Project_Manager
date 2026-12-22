import "./styles.css";
import {
  clearIconCache,
  inspectDroppedShortcut,
  launchGroup,
  listenDragHover,
  listenFilesDropped,
  launchSingle,
  listenPowerMode,
  loadWorkspace,
  saveWorkspace,
  setAutoStart,
  windowAction
} from "./bridge";
import {
  addShortcutToWorkspace,
  getFolderOverflow,
  removeShortcutFromWorkspace,
  reorderBundles,
  reorderFolderItems,
  reorderFolders,
  reorderShortcuts,
  upsertBundle,
  upsertImportedShortcut
} from "./state";
import type { ShortcutItem, WorkspacePayload } from "./types";
import { renderQuickCaptureView } from "./quickCaptureView";

const BUNDLE_ICONS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "DEV", "DOC", "WEB", "AI", "UI", "RUN", "LAB"];

let ws!: WorkspacePayload;
let activeView = "dashboard";
let activeSettingsTab = "appearance";
let dragType: "shortcut" | "folder" | "bundle" | "folderItem" | null = null;
let dragId: string | null = null;
let folderDetailId: string | null = null;
let folderDetailView: "icons" | "list" = "icons";
let modalCloseTimer: number | null = null;
let editingShortcutId: string | null = null;

function esc(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function glyph(sc: ShortcutItem, size = ""): string {
  if (sc.iconImage) {
    return `<span class="glyph-icon has-img ${size}"><img class="glyph-img" src="${sc.iconImage}" alt="${esc(sc.name)}" draggable="false" /></span>`;
  }
  return `<span class="glyph-icon ${size}" style="background:${esc(sc.color)}">${esc(sc.code)}</span>`;
}

function showToast(msg: string) {
  const wrap = document.getElementById("toastWrap");
  if (!wrap) return;
  const el = document.createElement("div");
  el.className = "toast";
  el.textContent = msg;
  wrap.appendChild(el);
  window.setTimeout(() => {
    el.classList.add("leaving");
    window.setTimeout(() => el.remove(), 180);
  }, 2100);
}

async function persist() {
  await saveWorkspace(ws);
}

function mountShell() {
  const root = document.getElementById("app")!;
  root.innerHTML = `
    <div class="app-window" id="appWindow">
      <header class="titlebar">
        <div class="titlebar-drag" id="titlebarDrag">
          <span class="app-logo"><svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"></polygon></svg></span>
          <span class="app-title">Project Manager</span>
          <span class="status-chip" id="powerChip"><span class="status-dot"></span><span id="powerChipText">前台活跃</span></span>
        </div>
        <div class="win-controls">
          <button class="win-btn" id="btnMin" type="button" aria-label="最小化"><svg width="11" height="11" viewBox="0 0 12 12"><line x1="1" y1="6" x2="11" y2="6" stroke="currentColor" stroke-width="1.3"/></svg></button>
          <button class="win-btn" id="btnMax" type="button" aria-label="最大化"><svg width="11" height="11" viewBox="0 0 12 12"><rect x="1.5" y="1.5" width="9" height="9" fill="none" stroke="currentColor" stroke-width="1.2"/></svg></button>
          <button class="win-btn close" id="btnClose" type="button" aria-label="关闭"><svg width="11" height="11" viewBox="0 0 12 12"><line x1="2" y1="2" x2="10" y2="10" stroke="currentColor" stroke-width="1.3"/><line x1="10" y1="2" x2="2" y2="10" stroke="currentColor" stroke-width="1.3"/></svg></button>
        </div>
      </header>
      <div class="shell">
        <aside class="activity-bar">
          <div class="nav-group">
            <button class="nav-btn active" data-view="dashboard" title="主界面" type="button"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/></svg></button>
            <button class="nav-btn" data-view="editor" title="更改界面（排序与删除）" type="button"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/></svg></button>
            <button class="nav-btn" data-view="capture" title="一键快捷录入" type="button"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M4 7V4h3"/><path d="M20 7V4h-3"/><path d="M4 17v3h3"/><path d="M20 17v3h-3"/><rect x="8" y="8" width="8" height="8" rx="1.5"/></svg></button>
            <button class="nav-btn" data-view="plugins" title="额外功能区" type="button"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><rect x="4" y="4" width="6" height="6" rx="1"/><rect x="14" y="4" width="6" height="6" rx="1"/><rect x="4" y="14" width="6" height="6" rx="1"/><path d="M14 17h6M17 14v6"/></svg></button>
          </div>
          <div class="nav-group">
            <button class="nav-btn" id="quickThemeBtn" title="切换米白/深灰" type="button"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/></svg></button>
            <button class="nav-btn" data-view="settings" title="系统设置" type="button"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg></button>
          </div>
        </aside>
        <main class="workspace" id="workspace"></main>
      </div>
      <footer class="statusbar">
        <span id="statusLeft">Tauri 2 · 本地便携</span>
        <span id="statusRight"></span>
      </footer>
      <div class="hover-card" id="hoverCard"><div class="hover-card-title" id="hcTitle"></div><div class="hover-card-desc" id="hcDesc"></div></div>
      <div class="ctx-menu" id="ctxMenu"></div>
      <div class="modal-overlay" id="modalOverlay"></div>
      <div class="drop-banner" id="dropBanner">松开鼠标导入快捷方式（自动读取启动位置、图标与信息）</div>
      <div class="toast-wrap" id="toastWrap"></div>
    </div>
  `;

  document.getElementById("titlebarDrag")!.addEventListener("mousedown", (e) => {
    if (e.buttons === 1) void windowAction("drag");
  });
  document.getElementById("titlebarDrag")!.addEventListener("dblclick", () => void windowAction("toggleMaximize"));
  document.getElementById("btnMin")!.addEventListener("click", () => void windowAction("minimize"));
  document.getElementById("btnMax")!.addEventListener("click", () => void windowAction("toggleMaximize"));
  document.getElementById("btnClose")!.addEventListener("click", () => void windowAction("close"));
  document.getElementById("quickThemeBtn")!.addEventListener("click", async () => {
    ws.settings.theme = ws.settings.theme === "warm" ? "dark" : "warm";
    applyTheme();
    await persist();
  });
  document.querySelectorAll<HTMLButtonElement>(".nav-btn[data-view]").forEach((btn) => {
    btn.addEventListener("click", () => {
      activeView = btn.dataset.view || "dashboard";
      document.querySelectorAll(".nav-btn[data-view]").forEach((b) => b.classList.toggle("active", b === btn));
      renderWorkspace();
    });
  });

  const overlay = document.getElementById("modalOverlay")!;
  overlay.addEventListener("click", (e) => {
    if (e.target === overlay) closeModal();
  });
  document.addEventListener("click", () => closeCtx());
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") { closeCtx(); closeModal(); }
  });
}

function applyTheme() {
  document.documentElement.setAttribute("data-theme", ws.settings.theme);
  document.getElementById("statusLeft")!.textContent =
    `Tauri 2 · 主题: ${ws.settings.theme === "warm" ? "米白色" : "深灰色"} · 开机自启: ${ws.settings.autoStart ? "开启" : "关闭"}`;
  document.getElementById("statusRight")!.textContent = ws.rootPath;
}

function showTip(el: HTMLElement, title: string, desc: string) {
  const card = document.getElementById("hoverCard")!;
  const winRect = document.getElementById("appWindow")!.getBoundingClientRect();
  const r = el.getBoundingClientRect();
  document.getElementById("hcTitle")!.textContent = title;
  document.getElementById("hcDesc")!.textContent = desc || "暂无描述";
  card.classList.add("show");
  card.style.left = `${Math.max(10, Math.min(r.left - winRect.left, winRect.width - 240))}px`;
  card.style.top = `${Math.max(10, Math.min(r.bottom - winRect.top + 6, winRect.height - 64))}px`;
}
function hideTip() { document.getElementById("hoverCard")?.classList.remove("show"); }

function openCtx(e: MouseEvent, items: Array<{ label?: string; sep?: boolean; action?: () => void }>) {
  e.preventDefault();
  e.stopPropagation();
  hideTip();
  const menu = document.getElementById("ctxMenu")!;
  menu.innerHTML = "";
  items.forEach((it) => {
    if (it.sep) {
      const d = document.createElement("div");
      d.className = "ctx-sep";
      menu.appendChild(d);
      return;
    }
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "ctx-item";
    btn.textContent = it.label || "";
    btn.addEventListener("click", () => { closeCtx(); it.action?.(); });
    menu.appendChild(btn);
  });
  menu.classList.add("show");
  const wr = document.getElementById("appWindow")!.getBoundingClientRect();
  const mr = menu.getBoundingClientRect();
  menu.style.left = `${Math.max(8, Math.min(e.clientX - wr.left, wr.width - mr.width - 8))}px`;
  menu.style.top = `${Math.max(8, Math.min(e.clientY - wr.top, wr.height - mr.height - 8))}px`;
}
function closeCtx() { document.getElementById("ctxMenu")?.classList.remove("show"); }

function openModal(html: string, sizeClass = "") {
  if (modalCloseTimer) { window.clearTimeout(modalCloseTimer); modalCloseTimer = null; }
  const overlay = document.getElementById("modalOverlay")!;
  overlay.classList.remove("closing");
  overlay.innerHTML = `<div class="modal-card ${sizeClass}">${html}</div>`;
  overlay.classList.add("show");
}

function closeModal() {
  editingShortcutId = null;
  const overlay = document.getElementById("modalOverlay")!;
  if (!overlay.classList.contains("show")) return;
  overlay.classList.remove("show");
  overlay.classList.add("closing");
  modalCloseTimer = window.setTimeout(() => {
    overlay.classList.remove("closing");
    overlay.innerHTML = "";
    modalCloseTimer = null;
  }, 170);
}

function askDelete(title: string, msg: string, onConfirm: () => Promise<void> | void) {
  openModal(`
    <div class="modal-head"><h2>${esc(title)}</h2></div>
    <p class="hint-text" style="font-size:12.5px;">${esc(msg)}</p>
    <div class="modal-actions">
      <button class="btn" id="mCancel" type="button">取消</button>
      <button class="btn btn-danger" id="mOk" type="button">确认删除</button>
    </div>
  `, "compact");
  document.getElementById("mCancel")!.addEventListener("click", closeModal);
  document.getElementById("mOk")!.addEventListener("click", async () => {
    closeModal();
    await onConfirm();
  });
}

function bindDragReorder(
  el: HTMLElement,
  type: "shortcut" | "folder" | "bundle" | "folderItem",
  id: string,
  onDropId: (fromId: string, toId: string) => Promise<void>
) {
  el.draggable = true;
  el.addEventListener("dragstart", (e) => {
    dragType = type;
    dragId = id;
    el.classList.add("dragging");
    if (e.dataTransfer) e.dataTransfer.effectAllowed = "move";
  });
  el.addEventListener("dragend", () => {
    el.classList.remove("dragging");
    document.querySelectorAll(".drag-over").forEach((x) => x.classList.remove("drag-over"));
    dragType = null;
    dragId = null;
  });
  el.addEventListener("dragover", (e) => {
    if (dragType === type && dragId && dragId !== id) {
      e.preventDefault();
      el.classList.add("drag-over");
    }
  });
  el.addEventListener("dragleave", () => el.classList.remove("drag-over"));
  el.addEventListener("drop", async (e) => {
    el.classList.remove("drag-over");
    if (dragType === type && dragId && dragId !== id) {
      e.preventDefault();
      const from = dragId;
      dragType = null;
      dragId = null;
      await onDropId(from, id);
    }
  });
}

function openShortcutEdit(scId: string) {
  const sc = ws.shortcuts.find((s) => s.id === scId);
  if (!sc) return;
  editingShortcutId = sc.id;
  openModal(`
    <div class="modal-head"><h2>编辑快捷方式</h2><span class="hint-text">点击外部关闭</span></div>
    <div class="form-field">
      <label>自定义图标（支持自由输入，也可直接拖入 .lnk / .exe 覆盖图标与信息）</label>
      <div class="inline-icon-row">
        <span class="glyph-icon preview ${sc.iconImage ? "has-img" : ""}" id="sePreview" style="background:${esc(sc.color)}">${sc.iconImage ? `<img class="glyph-img" src="${sc.iconImage}" alt="${esc(sc.name)}" />` : esc(sc.code)}</span>
        <input class="form-input" id="seCode" maxlength="4" style="flex:1;" value="${esc(sc.code)}" placeholder="输入任意字符、代号或符号" />
        <input type="color" id="seColor" value="${esc(sc.color)}" title="图标底色" style="width:38px;height:34px;border:none;background:transparent;cursor:pointer;" />
      </div>
    </div>
    <div class="form-field"><label>名称</label><input class="form-input" id="seName" value="${esc(sc.name)}" /></div>
    <div class="form-field"><label>描述（悬停显示）</label><input class="form-input" id="seDesc" value="${esc(sc.desc)}" /></div>
    <div class="form-field"><label>目标路径/网址（主界面隐藏）</label><input class="form-input" id="sePath" value="${esc(sc.path)}" /></div>
    <div class="modal-actions">
      <button class="btn" id="seCancel" type="button">取消</button>
      <button class="btn btn-primary" id="seSave" type="button">保存</button>
    </div>
  `);
  const codeInput = document.getElementById("seCode") as HTMLInputElement;
  const colorInput = document.getElementById("seColor") as HTMLInputElement;
  const preview = document.getElementById("sePreview")!;
  codeInput.addEventListener("input", () => { preview.textContent = codeInput.value.trim() || sc.name.slice(0, 2).toUpperCase(); });
  colorInput.addEventListener("input", () => { preview.style.background = colorInput.value; });
  document.getElementById("seCancel")!.addEventListener("click", closeModal);
  document.getElementById("seSave")!.addEventListener("click", async () => {
    sc.name = (document.getElementById("seName") as HTMLInputElement).value.trim() || sc.name;
    sc.desc = (document.getElementById("seDesc") as HTMLInputElement).value.trim();
    sc.code = codeInput.value.trim() || sc.code;
    sc.color = colorInput.value || sc.color;
    sc.path = (document.getElementById("sePath") as HTMLInputElement).value.trim() || sc.path;
    await persist();
    closeModal();
    renderWorkspace();
    showToast(`已更新 ${sc.name}`);
  });
}

function openBundleModal(bundleId?: string) {
  const existing = bundleId ? ws.bundles.find((b) => b.id === bundleId) : undefined;
  let pickedIcon = existing?.icon || "1";
  openModal(`
    <div class="modal-head"><h2>${existing ? "启动组详细内容" : "新建启动组"}</h2><span class="hint-text">点击外部关闭</span></div>
    <div class="form-field">
      <label>左侧图标（可点选预设或自行输入）</label>
      <div class="inline-icon-row">
        <span class="bundle-icon-badge" id="bIconPreview">${esc(pickedIcon)}</span>
        <input class="form-input" id="bCustomIcon" maxlength="4" style="flex:1;" value="${esc(pickedIcon)}" placeholder="自行输入图标文字或符号" />
      </div>
      <div class="icon-picker" id="bIconPick"></div>
    </div>
    <div class="form-field"><label>名称</label><input class="form-input" id="bName" value="${esc(existing?.name || "")}" /></div>
    <div class="form-field"><label>描述</label><input class="form-input" id="bDesc" value="${esc(existing?.desc || "")}" /></div>
    <div class="form-field"><label>包含的软件与网站</label><div class="checkbox-list" id="bChecks"></div></div>
    <div class="modal-actions">
      <button class="btn" id="bCancel" type="button">取消</button>
      <button class="btn btn-primary" id="bSave" type="button">保存</button>
    </div>
  `);
  const customInput = document.getElementById("bCustomIcon") as HTMLInputElement;
  const preview = document.getElementById("bIconPreview")!;
  const picker = document.getElementById("bIconPick")!;

  const syncIcon = (val: string) => {
    pickedIcon = val;
    preview.textContent = val.trim() || "1";
    picker.querySelectorAll(".icon-opt").forEach((x) => x.classList.toggle("selected", x.textContent === val.trim()));
  };
  customInput.addEventListener("input", () => syncIcon(customInput.value));

  BUNDLE_ICONS.forEach((ic) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `icon-opt${ic === pickedIcon ? " selected" : ""}`;
    btn.textContent = ic;
    btn.addEventListener("click", () => {
      customInput.value = ic;
      syncIcon(ic);
    });
    picker.appendChild(btn);
  });

  const checks = document.getElementById("bChecks")!;
  ws.shortcuts.forEach((sc) => {
    const lbl = document.createElement("label");
    lbl.className = "checkbox-item";
    lbl.innerHTML = `<span><input type="checkbox" value="${sc.id}" ${existing?.itemIds.includes(sc.id) ? "checked" : ""} /> ${esc(sc.name)}</span><span class="hint-text">${sc.type === "url" ? "网站" : "软件"}</span>`;
    checks.appendChild(lbl);
  });
  document.getElementById("bCancel")!.addEventListener("click", closeModal);
  document.getElementById("bSave")!.addEventListener("click", async () => {
    const name = (document.getElementById("bName") as HTMLInputElement).value.trim();
    const desc = (document.getElementById("bDesc") as HTMLInputElement).value.trim();
    const itemIds = Array.from(document.querySelectorAll<HTMLInputElement>("#bChecks input:checked")).map((i) => i.value);
    if (!name) { showToast("请输入启动组名称"); return; }
    upsertBundle(ws, { id: existing?.id, icon: pickedIcon.trim() || "1", name, desc, itemIds });
    await persist();
    closeModal();
    renderWorkspace();
    showToast(`已保存启动组 ${name}`);
  });
}

function openFolderDetail(fId: string) {
  folderDetailId = fId;
  const f = ws.folders.find((x) => x.id === fId);
  if (!f) return;
  openModal(`
    <div class="modal-head">
      <div><h2>${esc(f.name)}</h2><div class="hint-text">支持拖动调整顺序 · 悬停查看描述 · 右键启动或编辑</div></div>
      <div style="display:flex; gap:6px;">
        <button class="btn btn-sm ${folderDetailView === "icons" ? "btn-active" : ""}" id="fdIcons" type="button">图标</button>
        <button class="btn btn-sm ${folderDetailView === "list" ? "btn-active" : ""}" id="fdList" type="button">列表</button>
      </div>
    </div>
    <div id="fdBody"></div>
  `, "wide");
  document.getElementById("fdIcons")!.addEventListener("click", () => { folderDetailView = "icons"; openFolderDetail(fId); });
  document.getElementById("fdList")!.addEventListener("click", () => { folderDetailView = "list"; openFolderDetail(fId); });
  const body = document.getElementById("fdBody")!;
  const items = f.itemIds.map((id) => ws.shortcuts.find((s) => s.id === id)).filter((s): s is ShortcutItem => Boolean(s));
  if (folderDetailView === "icons") {
    const grid = document.createElement("div");
    grid.className = "explorer-grid";
    items.forEach((sc, idx) => {
      const tile = makeShortcutTile(sc, false);
      tile.classList.add("detail-item-anim");
      tile.style.animationDelay = `${Math.min(idx * 22, 180)}ms`;
      bindDragReorder(tile, "folderItem", sc.id, async (fromId, toId) => {
        if (reorderFolderItems(f, fromId, toId)) {
          await persist();
          openFolderDetail(f.id);
          renderWorkspace();
        }
      });
      grid.appendChild(tile);
    });
    body.appendChild(grid);
  } else {
    const list = document.createElement("div");
    list.className = "explorer-list";
    items.forEach((sc, idx) => {
      const row = makeShortcutRow(sc);
      row.classList.add("detail-item-anim");
      row.style.animationDelay = `${Math.min(idx * 20, 180)}ms`;
      bindDragReorder(row, "folderItem", sc.id, async (fromId, toId) => {
        if (reorderFolderItems(f, fromId, toId)) {
          await persist();
          openFolderDetail(f.id);
          renderWorkspace();
        }
      });
      list.appendChild(row);
    });
    body.appendChild(list);
  }
}

function openFolderConfig(fId?: string) {
  const existing = fId ? ws.folders.find((x) => x.id === fId) : undefined;
  openModal(`
    <div class="modal-head"><h2>${existing ? "更改文件夹模块" : "新建文件夹模块"}</h2><span class="hint-text">点击外部关闭</span></div>
    <div class="form-field"><label>文件夹名称</label><input class="form-input" id="fcName" value="${esc(existing?.name || "新文件夹")}" /></div>
    <div style="display:grid; grid-template-columns:1fr 1fr; gap:10px;">
      <div class="form-field"><label>宫格格式</label><select class="form-select" id="fcGrid"><option value="phone-4" ${existing?.grid === "phone-4" ? "selected" : ""}>四宫格</option><option value="phone-9" ${existing?.grid === "phone-9" ? "selected" : ""}>九宫格</option></select></div>
      <div class="form-field"><label>存放分类</label><select class="form-select" id="fcCat"><option value="app" ${existing?.category !== "url" ? "selected" : ""}>本地软件</option><option value="url" ${existing?.category === "url" ? "selected" : ""}>项目网站</option></select></div>
    </div>
    <div class="form-field"><label>勾选存放内容</label><div class="checkbox-list" id="fcList"></div></div>
    <div class="modal-actions"><button class="btn btn-primary" id="fcSave" type="button">保存</button></div>
  `);
  const catSel = document.getElementById("fcCat") as HTMLSelectElement;
  const renderChecks = () => {
    const list = document.getElementById("fcList")!;
    list.innerHTML = "";
    ws.shortcuts.filter((s) => s.type === catSel.value).forEach((sc) => {
      const lbl = document.createElement("label");
      lbl.className = "checkbox-item";
      lbl.innerHTML = `<span><input type="checkbox" value="${sc.id}" ${existing?.itemIds.includes(sc.id) ? "checked" : ""} /> ${esc(sc.name)}</span><span class="hint-text">${esc(sc.desc)}</span>`;
      list.appendChild(lbl);
    });
  };
  catSel.addEventListener("change", renderChecks);
  renderChecks();
  document.getElementById("fcSave")!.addEventListener("click", async () => {
    const name = (document.getElementById("fcName") as HTMLInputElement).value.trim() || "未命名文件夹";
    const grid = (document.getElementById("fcGrid") as HTMLSelectElement).value as "phone-4" | "phone-9";
    const category = catSel.value as "app" | "url";
    const itemIds = Array.from(document.querySelectorAll<HTMLInputElement>("#fcList input:checked")).map((i) => i.value);
    if (existing) { existing.name = name; existing.grid = grid; existing.category = category; existing.itemIds = itemIds; }
    else ws.folders.push({ id: `f_${Date.now()}`, name, grid, category, itemIds });
    await persist();
    closeModal();
    renderWorkspace();
  });
}

// 右键菜单已取消删除操作，删除统一在「更改界面」中进行
function attachScMenu(el: HTMLElement, sc: ShortcutItem) {
  el.addEventListener("contextmenu", (e) => {
    openCtx(e, [
      { label: "立即启动", action: async () => showToast(await launchSingle(sc, ws.settings.defaultBrowser)) },
      { label: sc.pinned ? "取消顶部固定" : "固定到顶部栏", action: async () => { sc.pinned = !sc.pinned; await persist(); renderWorkspace(); } },
      { label: "编辑名称与图标", action: () => openShortcutEdit(sc.id) }
    ]);
  });
}

function makeShortcutTile(sc: ShortcutItem, allowGlobalDrag = true): HTMLElement {
  const tile = document.createElement("div");
  tile.className = "pinned-item";
  tile.innerHTML = `${glyph(sc)}<span class="item-name">${esc(sc.name)}</span>`;
  tile.addEventListener("click", async () => {
    tile.classList.add("launched");
    setTimeout(() => tile.classList.remove("launched"), 700);
    showToast(await launchSingle(sc, ws.settings.defaultBrowser));
  });
  tile.addEventListener("mouseenter", () => showTip(tile, sc.name, sc.desc));
  tile.addEventListener("mouseleave", hideTip);
  attachScMenu(tile, sc);
  if (allowGlobalDrag) {
    bindDragReorder(tile, "shortcut", sc.id, async (fromId, toId) => {
      if (reorderShortcuts(ws, fromId, toId)) {
        await persist();
        renderWorkspace();
        showToast("已调整快捷方式位置");
      }
    });
  }
  return tile;
}

function makeShortcutRow(sc: ShortcutItem): HTMLElement {
  const row = document.createElement("div");
  row.className = "shortcut-row";
  row.innerHTML = `<div class="shortcut-row-left">${glyph(sc, "sm")}<div><div class="item-name">${esc(sc.name)}</div><div class="sc-desc-inline">${esc(sc.desc)}</div></div></div><span class="mini-tag">${sc.type === "url" ? "网站" : "软件"}</span>`;
  row.addEventListener("click", async () => showToast(await launchSingle(sc, ws.settings.defaultBrowser)));
  row.addEventListener("mouseenter", () => showTip(row, sc.name, sc.desc));
  row.addEventListener("mouseleave", hideTip);
  attachScMenu(row, sc);
  return row;
}

function makeBundleCard(b: WorkspacePayload["bundles"][number], inEditor: boolean): HTMLElement {
  const card = document.createElement("div");
  card.className = "bundle-card";
  const items = b.itemIds.map((id) => ws.shortcuts.find((s) => s.id === id)).filter((s): s is ShortcutItem => Boolean(s));
  card.innerHTML = `
    <div class="bundle-header">
      <div class="bundle-icon-badge">${esc(b.icon)}</div>
      <div class="bundle-text"><div class="bundle-name">${esc(b.name)}</div><div class="bundle-desc">${esc(b.desc)}</div></div>
    </div>
    <div class="bundle-items">${items.map((i) => `<span class="mini-tag">${esc(i.name)}</span>`).join("")}</div>
    <div class="bundle-foot">
      <span class="hint-text">共 ${items.length} 项</span>
      <div style="display:flex; gap:6px;">
        ${inEditor ? `<button class="btn btn-sm" data-eb type="button">编辑</button><button class="btn btn-danger btn-sm" data-db type="button">删除</button>` : `<button class="btn btn-primary btn-sm" data-run type="button">一键启动</button>`}
      </div>
    </div>
  `;
  card.querySelector("[data-run]")?.addEventListener("click", async () => {
    const res = await launchGroup(items, ws.settings.defaultBrowser);
    showToast(`已一键启动「${b.name}」(${res.length} 项)`);
  });
  card.querySelector("[data-eb]")?.addEventListener("click", () => openBundleModal(b.id));
  card.querySelector("[data-db]")?.addEventListener("click", () => {
    askDelete("确认删除启动组", `确定删除「${b.name}」吗？`, async () => {
      ws.bundles = ws.bundles.filter((x) => x.id !== b.id);
      await persist();
      renderWorkspace();
      showToast(`已删除 ${b.name}`);
    });
  });
  // 右键菜单不含删除，仅保留启动与详细编辑
  card.addEventListener("contextmenu", (e) => {
    openCtx(e, [
      { label: "一键启动", action: async () => showToast(`已启动 ${(await launchGroup(items, ws.settings.defaultBrowser)).length} 项`) },
      { label: "详细内容与编辑", action: () => openBundleModal(b.id) }
    ]);
  });
  bindDragReorder(card, "bundle", b.id, async (fromId, toId) => {
    if (reorderBundles(ws, fromId, toId)) {
      await persist();
      renderWorkspace();
      showToast("已调整启动组顺序");
    }
  });
  return card;
}

function renderWorkspace() {
  const main = document.getElementById("workspace")!;
  main.innerHTML = "";
  const container = document.createElement("div");
  container.className = "view-animate";
  main.appendChild(container);

  if (activeView === "dashboard") {
    const pinnedSec = document.createElement("div");
    pinnedSec.className = "dash-section";
    pinnedSec.innerHTML = `<div class="dash-section-head"><span class="dash-section-title">已固定</span></div><div class="pinned-row" id="pRow"></div>`;
    container.appendChild(pinnedSec);
    const pRow = pinnedSec.querySelector("#pRow")!;
    ws.shortcuts.filter((s) => s.pinned).forEach((sc) => pRow.appendChild(makeShortcutTile(sc)));

    const swSec = document.createElement("div");
    swSec.className = "dash-section";
    const viewText = ws.settings.softwareView === "category" ? "视图: 类别" : ws.settings.softwareView === "explorer-icons" ? "视图: 电脑图标" : "视图: 电脑列表";
    swSec.innerHTML = `<div class="dash-section-head"><span class="dash-section-title">软件与网站</span><button class="view-select-btn" id="vBtn" type="button">${viewText} ▾</button></div><div id="swBody"></div>`;
    container.appendChild(swSec);
    swSec.querySelector("#vBtn")!.addEventListener("click", (e) => {
      openCtx(e as MouseEvent, [
        { label: "类别（宫格文件夹）", action: async () => { ws.settings.softwareView = "category"; await persist(); renderWorkspace(); } },
        { label: "电脑 · 图标视图", action: async () => { ws.settings.softwareView = "explorer-icons"; await persist(); renderWorkspace(); } },
        { label: "电脑 · 列表视图", action: async () => { ws.settings.softwareView = "explorer-list"; await persist(); renderWorkspace(); } }
      ]);
    });
    const swBody = swSec.querySelector("#swBody")!;
    if (ws.settings.softwareView === "category") {
      const cGrid = document.createElement("div");
      cGrid.className = "category-grid";
      ws.folders.forEach((f) => {
        const { maxDirect, direct, overflow } = getFolderOverflow(f, ws.shortcuts);
        const wrap = document.createElement("div");
        wrap.className = "cat-folder";
        bindDragReorder(wrap, "folder", f.id, async (fromId, toId) => {
          if (reorderFolders(ws, fromId, toId)) {
            await persist();
            renderWorkspace();
            showToast("已调整文件夹位置");
          }
        });
        const box = document.createElement("div");
        box.className = `cat-box ${f.grid === "phone-9" ? "grid-9" : "grid-4"}`;
        for (let i = 0; i < maxDirect; i++) {
          const cell = document.createElement("div");
          const sc = direct[i];
          if (sc) {
            cell.className = "cat-cell";
            cell.innerHTML = glyph(sc);
            cell.addEventListener("click", async () => showToast(await launchSingle(sc, ws.settings.defaultBrowser)));
          } else cell.className = "cat-cell empty-cell";
          box.appendChild(cell);
        }
        const last = document.createElement("div");
        if (overflow.length > 0) {
          last.className = "cat-cell cluster-cell";
          for (let m = 0; m < 4; m++) {
            const sub = document.createElement("div");
            if (overflow[m]) sub.innerHTML = glyph(overflow[m], "mini");
            last.appendChild(sub);
          }
          last.addEventListener("click", () => openFolderDetail(f.id));
        } else last.className = "cat-cell empty-cell";
        box.appendChild(last);
        wrap.appendChild(box);
        const lbl = document.createElement("button");
        lbl.type = "button";
        lbl.className = "cat-label";
        lbl.textContent = f.name;
        lbl.addEventListener("click", () => openFolderDetail(f.id));
        wrap.appendChild(lbl);
        cGrid.appendChild(wrap);
      });
      swBody.appendChild(cGrid);
    } else if (ws.settings.softwareView === "explorer-icons") {
      const g = document.createElement("div");
      g.className = "explorer-grid";
      ws.shortcuts.forEach((sc) => g.appendChild(makeShortcutTile(sc)));
      swBody.appendChild(g);
    } else {
      const l = document.createElement("div");
      l.className = "explorer-list";
      ws.shortcuts.forEach((sc) => {
        const row = makeShortcutRow(sc);
        bindDragReorder(row, "shortcut", sc.id, async (fromId, toId) => {
          if (reorderShortcuts(ws, fromId, toId)) {
            await persist();
            renderWorkspace();
          }
        });
        l.appendChild(row);
      });
      swBody.appendChild(l);
    }

    if (ws.settings.showBundlesBar) {
      const bSec = document.createElement("div");
      bSec.className = "dash-section";
      bSec.innerHTML = `<div class="dash-section-head"><span class="dash-section-title">快捷启动组</span></div><div class="bundle-grid" id="bGrid"></div>`;
      container.appendChild(bSec);
      const bGrid = bSec.querySelector("#bGrid")!;
      ws.bundles.forEach((b) => bGrid.appendChild(makeBundleCard(b, false)));
    }
    return;
  }

  if (activeView === "editor") {
    container.innerHTML = `
      <div class="page-header"><div class="page-title-wrap"><h1>更改界面</h1><p>拖动任意行调整顺序，所有删除操作均统一收口于此</p></div></div>
      <div class="panel">
        <div class="page-header"><div class="setting-info"><h3>文件夹模块（拖动排序）</h3></div><button class="btn btn-primary btn-sm" id="addF" type="button">新建文件夹</button></div>
        <div class="edit-module-list" id="fList"></div>
        <div class="setting-row"><div class="setting-info"><h3>在软件栏下方显示快捷启动组栏</h3></div><button class="switch ${ws.settings.showBundlesBar ? "on" : ""}" id="swBBar" type="button"></button></div>
      </div>
      <div class="panel">
        <div class="page-header"><div class="setting-info"><h3>一键启动组（拖动排序）</h3></div><button class="btn btn-primary btn-sm" id="addB" type="button">新建启动组</button></div>
        <div class="bundle-grid" id="ebGrid"></div>
      </div>
      <div class="panel">
        <div class="page-header"><div class="setting-info"><h3>全部软件与网址快捷方式（拖动排序 / 编辑 / 删除）</h3></div></div>
        <div class="edit-module-list" id="scEditList"></div>
      </div>
    `;
    document.getElementById("addF")!.addEventListener("click", () => openFolderConfig());
    document.getElementById("addB")!.addEventListener("click", () => openBundleModal());
    document.getElementById("swBBar")!.addEventListener("click", async () => {
      ws.settings.showBundlesBar = !ws.settings.showBundlesBar;
      await persist();
      renderWorkspace();
    });

    const fList = document.getElementById("fList")!;
    ws.folders.forEach((f) => {
      const row = document.createElement("div");
      row.className = "edit-module-row";
      bindDragReorder(row, "folder", f.id, async (fromId, toId) => {
        if (reorderFolders(ws, fromId, toId)) {
          await persist();
          renderWorkspace();
        }
      });
      row.innerHTML = `<div><span class="drag-handle">⋮⋮</span> <strong>${esc(f.name)}</strong> <span class="mini-tag">${f.grid === "phone-9" ? "九宫格" : "四宫格"}</span></div><div style="display:flex;gap:6px;"><button class="btn btn-sm" data-c type="button">更改</button><button class="btn btn-danger btn-sm" data-d type="button">删除</button></div>`;
      row.querySelector("[data-c]")!.addEventListener("click", () => openFolderConfig(f.id));
      row.querySelector("[data-d]")!.addEventListener("click", () => askDelete("确认删除", `删除文件夹「${f.name}」？`, async () => {
        ws.folders = ws.folders.filter((x) => x.id !== f.id);
        await persist();
        renderWorkspace();
      }));
      fList.appendChild(row);
    });

    const ebGrid = document.getElementById("ebGrid")!;
    ws.bundles.forEach((b) => ebGrid.appendChild(makeBundleCard(b, true)));

    const scList = document.getElementById("scEditList")!;
    ws.shortcuts.forEach((sc) => {
      const row = document.createElement("div");
      row.className = "edit-module-row";
      bindDragReorder(row, "shortcut", sc.id, async (fromId, toId) => {
        if (reorderShortcuts(ws, fromId, toId)) {
          await persist();
          renderWorkspace();
        }
      });
      row.innerHTML = `
        <div style="display:flex;align-items:center;gap:9px;min-width:0;">
          <span class="drag-handle">⋮⋮</span>
          ${glyph(sc, "sm")}
          <strong style="font-size:12.5px;">${esc(sc.name)}</strong>
          <span class="mini-tag">${sc.type === "url" ? "网站" : "软件"}</span>
        </div>
        <div style="display:flex;gap:6px;">
          <button class="btn btn-sm" data-es type="button">编辑</button>
          <button class="btn btn-danger btn-sm" data-ds type="button">删除</button>
        </div>
      `;
      row.querySelector("[data-es]")!.addEventListener("click", () => openShortcutEdit(sc.id));
      row.querySelector("[data-ds]")!.addEventListener("click", () => askDelete("确认删除", `确定删除「${sc.name}」吗？`, async () => {
        removeShortcutFromWorkspace(ws, sc.id);
        await persist();
        renderWorkspace();
        showToast(`已删除 ${sc.name}`);
      }));
      scList.appendChild(row);
    });
    return;
  }

  if (activeView === "capture") {
    renderQuickCaptureView(container, {
      getWorkspace: () => ws,
      persist,
      showToast,
      openModal,
      closeModal,
      onCommitted: () => {
        activeView = "dashboard";
        document.querySelectorAll<HTMLButtonElement>(".nav-btn[data-view]").forEach((b) => {
          b.classList.toggle("active", b.dataset.view === "dashboard");
        });
        renderWorkspace();
      }
    });
    return;
  }

  if (activeView === "plugins") {
    container.innerHTML = `<div class="page-header"><div class="page-title-wrap"><h1>额外功能添加区 (plugins/)</h1><p>放入根目录 plugins/ 下的扩展模块将自动展示于此</p></div></div><div class="bundle-grid" id="pGrid"></div>`;
    const pGrid = document.getElementById("pGrid")!;
    if (ws.plugins.length === 0) {
      pGrid.innerHTML = `<div class="hint-text">当前 plugins/ 目录暂无已安装的扩展模块</div>`;
    } else {
      ws.plugins.forEach((p) => {
        const card = document.createElement("div");
        card.className = "bundle-card";
        card.innerHTML = `<div class="bundle-name">${esc(p.name)}</div><div class="bundle-desc">${esc(p.description)}</div><span class="mini-tag">plugins/${esc(p.id)}</span>`;
        pGrid.appendChild(card);
      });
    }
    return;
  }

  // Settings View (5 Partitions)
  container.innerHTML = `
    <div class="page-header"><div class="page-title-wrap"><h1>系统设置</h1><p>外观、默认浏览器、软件录入、后台低占用与便携目录</p></div></div>
    <div class="settings-layout">
      <nav class="settings-nav">
        <button class="settings-tab-btn ${activeSettingsTab === "appearance" ? "active" : ""}" data-st="appearance" type="button">外观与主题</button>
        <button class="settings-tab-btn ${activeSettingsTab === "browser" ? "active" : ""}" data-st="browser" type="button">默认浏览器</button>
        <button class="settings-tab-btn ${activeSettingsTab === "add" ? "active" : ""}" data-st="add" type="button">软件与网址录入</button>
        <button class="settings-tab-btn ${activeSettingsTab === "power" ? "active" : ""}" data-st="power" type="button">启动与后台占用</button>
        <button class="settings-tab-btn ${activeSettingsTab === "portable" ? "active" : ""}" data-st="portable" type="button">便携目录</button>
      </nav>
      <div class="panel" id="sPane"></div>
    </div>
  `;
  container.querySelectorAll<HTMLButtonElement>("[data-st]").forEach((btn) => {
    btn.addEventListener("click", () => { activeSettingsTab = btn.dataset.st!; renderWorkspace(); });
  });
  const pane = document.getElementById("sPane")!;
  if (activeSettingsTab === "appearance") {
    pane.innerHTML = `
      <div class="setting-row">
        <div class="setting-info"><h3>界面色系（默认米白色）</h3></div>
        <div style="display:flex;gap:8px;">
          <button class="btn ${ws.settings.theme === "warm" ? "btn-active" : ""}" id="tWarm" type="button">米白色</button>
          <button class="btn ${ws.settings.theme === "dark" ? "btn-active" : ""}" id="tDark" type="button">深灰色</button>
        </div>
      </div>
    `;
    document.getElementById("tWarm")!.addEventListener("click", async () => { ws.settings.theme = "warm"; applyTheme(); await persist(); renderWorkspace(); });
    document.getElementById("tDark")!.addEventListener("click", async () => { ws.settings.theme = "dark"; applyTheme(); await persist(); renderWorkspace(); });
  } else if (activeSettingsTab === "browser") {
    pane.innerHTML = `
      <div class="form-field"><label>默认浏览器位置 (.exe)</label><input class="form-input" id="brPath" value="${esc(ws.settings.defaultBrowser)}" /></div>
      <div class="modal-actions"><button class="btn btn-primary" id="brSave" type="button">保存路径</button></div>
    `;
    document.getElementById("brSave")!.addEventListener("click", async () => {
      ws.settings.defaultBrowser = (document.getElementById("brPath") as HTMLInputElement).value.trim();
      await persist();
      showToast("默认浏览器路径已保存");
    });
  } else if (activeSettingsTab === "add") {
    pane.innerHTML = `
      <div class="dropzone" id="dz"><div>将 .lnk / .exe 快捷方式拖放到此处导入</div></div>
      <div class="form-field"><label>名称</label><input class="form-input" id="nName" /></div>
      <div class="form-field"><label>自定义图标（选填，留空自动提取名称前两位）</label><input class="form-input" id="nCode" maxlength="4" placeholder="例如：VC / WEB / 符号" /></div>
      <div class="form-field"><label>类型</label><select class="form-select" id="nType"><option value="app">本地软件</option><option value="url">项目网站</option></select></div>
      <div class="form-field"><label>路径或网址</label><input class="form-input" id="nPath" /></div>
      <div class="form-field"><label>描述</label><input class="form-input" id="nDesc" /></div>
      <div class="modal-actions"><button class="btn btn-primary" id="nAdd" type="button">添加</button></div>
    `;
    const dz = document.getElementById("dz")!;
    dz.addEventListener("dragover", (e) => { e.preventDefault(); dz.classList.add("dragover"); });
    dz.addEventListener("dragleave", () => dz.classList.remove("dragover"));
    dz.addEventListener("drop", async (e) => {
      e.preventDefault();
      dz.classList.remove("dragover");
      const file = e.dataTransfer?.files?.[0];
      if (!file) return;
      addShortcutToWorkspace(ws, {
        name: file.name.replace(/\.(exe|lnk)$/i, ""),
        type: (/\.url$/i.test(filePath) || /^https?:\/\//i.test(info.path)) ? "url" : "app",
        desc: "拖拽导入的快捷方式",
        path: file.name
      });
      await persist();
      showToast(`已导入 ${file.name}`);
    });
    document.getElementById("nAdd")!.addEventListener("click", async () => {
      try {
        const item = addShortcutToWorkspace(ws, {
          name: (document.getElementById("nName") as HTMLInputElement).value,
          code: (document.getElementById("nCode") as HTMLInputElement).value,
          type: (document.getElementById("nType") as HTMLSelectElement).value as "app" | "url",
          desc: (document.getElementById("nDesc") as HTMLInputElement).value,
          path: (document.getElementById("nPath") as HTMLInputElement).value
        });
        await persist();
        showToast(`已添加 ${item.name}`);
        renderWorkspace();
      } catch (err) {
        showToast(err instanceof Error ? err.message : "添加失败");
      }
    });
  } else if (activeSettingsTab === "power") {
    pane.innerHTML = `
      <div class="setting-row"><div class="setting-info"><h3>开机自启动</h3><p>默认关闭，写入 HKCU 启动项</p></div><button class="switch ${ws.settings.autoStart ? "on" : ""}" id="swAuto" type="button"></button></div>
      <div class="setting-row"><div class="setting-info"><h3>后台自动降低占用</h3><p>失焦或最小化时自动降低进程优先级并修剪内存</p></div><button class="switch ${ws.settings.lowPowerEnabled ? "on" : ""}" id="swLow" type="button"></button></div>
    `;
    document.getElementById("swAuto")!.addEventListener("click", async () => {
      ws.settings.autoStart = !ws.settings.autoStart;
      await setAutoStart(ws.settings.autoStart);
      await persist();
      applyTheme();
      renderWorkspace();
    });
    document.getElementById("swLow")!.addEventListener("click", async () => {
      ws.settings.lowPowerEnabled = !ws.settings.lowPowerEnabled;
      await persist();
      renderWorkspace();
    });
  } else {
    pane.innerHTML = `
      <div class="setting-row"><div class="setting-info"><h3>当前便携根目录</h3><p>${esc(ws.rootPath)}</p></div><button class="btn btn-sm" id="btnClrCache" type="button">清理图标缓存</button></div>
    `;
    document.getElementById("btnClrCache")!.addEventListener("click", async () => {
      const n = await clearIconCache();
      showToast(`已清理缓存文件 ${n} 个`);
    });
  }
}

async function bootstrap() {
  mountShell();
  ws = await loadWorkspace();
  applyTheme();
  renderWorkspace();
  await listenPowerMode((lowPower) => {
    document.body.classList.toggle("low-power", lowPower);
    const chip = document.getElementById("powerChip");
    const txt = document.getElementById("powerChipText");
    if (chip && txt) {
      chip.classList.toggle("low-power", lowPower);
      txt.textContent = lowPower ? "后台低占用" : "前台活跃";
    }
  });
}

async function handleNativeDrop(paths: string[]) {
  const validPaths = paths.filter((p) => /\.(lnk|exe|url)$/i.test(p));
  if (validPaths.length === 0) {
    showToast("请拖入 .lnk / .url 快捷方式或 .exe 程序文件");
    return;
  }

  for (const filePath of validPaths) {
    try {
      const info = await inspectDroppedShortcut(filePath);
      // 若当前正打开「编辑快捷方式」弹窗，则直接读取并覆盖该项旧信息
      if (editingShortcutId) {
        const target = ws.shortcuts.find((s) => s.id === editingShortcutId);
        if (target) {
          target.name = info.name || target.name;
          target.path = info.path || target.path;
          target.desc = info.desc || target.desc;
          if (info.iconDataUrl) target.iconImage = info.iconDataUrl;
          target.code = (info.name || target.name).replace(/\s+/g, "").slice(0, 2).toUpperCase();
          await persist();
          openShortcutEdit(target.id);
          renderWorkspace();
          showToast(`已从快捷方式覆盖：${target.name}`);
          return;
        }
      }

      // 否则按路径或名称自动覆盖旧项，或新增到软件区
      const result = upsertImportedShortcut(ws, {
        name: info.name,
        path: info.path,
        desc: info.desc,
        iconImage: info.iconDataUrl,
        type: (/\.url$/i.test(filePath) || /^https?:\/\//i.test(info.path)) ? "url" : "app"
      });
      await persist();
      renderWorkspace();
      showToast(result.overwritten ? `已覆盖旧信息：${result.item.name}` : `已导入快捷方式：${result.item.name}`);
    } catch (err) {
      showToast(typeof err === "string" ? err : err instanceof Error ? err.message : "快捷方式解析失败");
    }
  }
}

void listenDragHover((hovering) => {
  document.getElementById("dropBanner")?.classList.toggle("show", hovering);
});
void listenFilesDropped((paths) => {
  document.getElementById("dropBanner")?.classList.remove("show");
  void handleNativeDrop(paths);
});

void bootstrap();
