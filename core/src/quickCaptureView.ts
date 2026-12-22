import { scanOpenWorkspace } from "./bridge";
import { commitQuickCaptureBundle, makeGlyphCode } from "./state";
import type {
  CaptureCategory,
  CapturedItem,
  UncapturableItem,
  WorkspacePayload
} from "./types";

interface CaptureReviewItem extends CapturedItem {
  checked: boolean;
}

interface QuickCaptureDeps {
  getWorkspace: () => WorkspacePayload;
  persist: () => Promise<void>;
  showToast: (msg: string) => void;
  openModal: (html: string, sizeClass?: string) => void;
  closeModal: () => void;
  onCommitted: () => void;
}

let hasScanned = false;
let isScanning = false;
let filterTab: "all" | CaptureCategory | "uncap" = "all";
let bundleIcon = "CAP";
let bundleName = "当前工作现场";
let bundleDesc = "";
let reviewItems: CaptureReviewItem[] = [];
let uncapturableItems: UncapturableItem[] = [];

function esc(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function glyphColor(cat: CaptureCategory): string {
  if (cat === "web") return "#0284C7";
  if (cat === "doc") return "#DC2626";
  return "#2563EB";
}

function renderItemGlyph(item: CaptureReviewItem): string {
  if (item.iconDataUrl) {
    return `<span class="qc-glyph has-img"><img src="${item.iconDataUrl}" alt="${esc(item.name)}" draggable="false" /></span>`;
  }
  const code = item.category === "doc"
    ? (item.path.split(".").pop()?.slice(0, 3).toUpperCase() || "DOC")
    : makeGlyphCode(item.name);
  return `<span class="qc-glyph" style="background:${glyphColor(item.category)}">${esc(code)}</span>`;
}

function renderCheckbox(checked: boolean): string {
  return `
    <span class="qc-check-wrap" aria-hidden="true">
      <span class="qc-checkbox ${checked ? "checked" : ""}">
        ${checked ? `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"></polyline></svg>` : ""}
      </span>
    </span>
  `;
}

export function renderQuickCaptureView(container: HTMLElement, deps: QuickCaptureDeps): void {
  const rerender = () => renderQuickCaptureView(container, deps);

  const runScan = async () => {
    isScanning = true;
    rerender();
    try {
      const snap = await scanOpenWorkspace();
      reviewItems = snap.items.map((item) => ({ ...item, checked: true }));
      uncapturableItems = [...snap.uncapturable];
      hasScanned = true;
      const webCnt = reviewItems.filter((i) => i.category === "web").length;
      const appCnt = reviewItems.filter((i) => i.category === "app").length;
      const docCnt = reviewItems.filter((i) => i.category === "doc").length;
      if (!bundleDesc) {
        bundleDesc = `包含 ${webCnt} 个网站、${appCnt} 个软件、${docCnt} 个文档`;
      }
      deps.showToast(`扫描完成：${reviewItems.length} 项可录入，${uncapturableItems.length} 项无法录入`);
    } catch (err) {
      deps.showToast(typeof err === "string" ? err : err instanceof Error ? err.message : "扫描当前窗口失败");
    } finally {
      isScanning = false;
      rerender();
    }
  };

  const checkedList = reviewItems.filter((i) => i.checked);
  const webAll = reviewItems.filter((i) => i.category === "web");
  const appAll = reviewItems.filter((i) => i.category === "app");
  const docAll = reviewItems.filter((i) => i.category === "doc");
  const webChecked = checkedList.filter((i) => i.category === "web").length;
  const appChecked = checkedList.filter((i) => i.category === "app").length;
  const docChecked = checkedList.filter((i) => i.category === "doc").length;

  const renderSection = (title: string, sub: string, list: CaptureReviewItem[]) => {
    if (list.length === 0) return "";
    const selCnt = list.filter((i) => i.checked).length;
    return `
      <section class="qc-section">
        <div class="qc-section-head">
          <span class="qc-section-title">${esc(title)}</span>
          <span class="qc-section-sub">已选 ${selCnt} / ${list.length} · ${esc(sub)}</span>
        </div>
        <div class="qc-list">
          ${list.map((item) => {
            let badges = "";
            if (item.category === "web") {
              if (item.browser) badges += `<span class="qc-tag browser">${esc(item.browser)}</span>`;
              if (item.extra) badges += `<span class="qc-tag neutral">${esc(item.extra)}</span>`;
            } else if (item.category === "app") {
              if (item.extra) badges += `<span class="qc-tag neutral">${esc(item.extra)}</span>`;
            } else if (item.category === "doc") {
              if (item.position) badges += `<span class="qc-tag position">定位：${esc(item.position)}</span>`;
              if (item.viewer) badges += `<span class="qc-tag neutral">${esc(item.viewer)}</span>`;
            }
            return `
              <div class="qc-row ${item.checked ? "" : "unchecked"}" data-qc-toggle="${esc(item.id)}">
                ${renderItemGlyph(item)}
                <div class="qc-main">
                  <div class="qc-top-line">
                    <span class="qc-name">${esc(item.name)}</span>
                    ${badges}
                  </div>
                  <div class="qc-detail" title="${esc(item.path)}">${esc(item.path)}</div>
                </div>
                <div class="qc-row-actions">
                  <button class="btn btn-sm" type="button" data-qc-edit="${esc(item.id)}">更改</button>
                  ${renderCheckbox(item.checked)}
                </div>
              </div>
            `;
          }).join("")}
        </div>
      </section>
    `;
  };

  const renderUncapturable = () => {
    if (uncapturableItems.length === 0) return "";
    return `
      <section class="qc-section">
        <div class="qc-section-head">
          <span class="qc-section-title">无法录入的软件与网站</span>
          <span class="qc-section-sub">共 ${uncapturableItems.length} 项 · 仅作提示，不会加入快捷启动组</span>
        </div>
        <div class="qc-list uncapturable">
          ${uncapturableItems.map((u) => `
            <div class="qc-row is-uncapturable">
              <span class="qc-glyph muted">${esc(makeGlyphCode(u.name))}</span>
              <div class="qc-main">
                <div class="qc-top-line">
                  <span class="qc-name">${esc(u.name)}</span>
                  <span class="qc-tag neutral">${esc(u.kind)}</span>
                  <span class="qc-tag warn">${esc(u.reason)}</span>
                </div>
                <div class="qc-detail">${esc(u.detail)}</div>
              </div>
              <div class="qc-row-actions">
                <button class="btn btn-sm" type="button" data-qc-manual="${esc(u.id)}">手动补充</button>
                <span class="qc-locked-pill">不可勾选</span>
              </div>
            </div>
          `).join("")}
        </div>
      </section>
    `;
  };

  const showWeb = filterTab === "all" || filterTab === "web";
  const showApp = filterTab === "all" || filterTab === "app";
  const showDoc = filterTab === "all" || filterTab === "doc";
  const showUncap = filterTab === "all" || filterTab === "uncap";

  container.innerHTML = `
    <div class="qc-root">
      <div class="page-header">
        <div class="page-title-wrap">
          <h1>一键快捷录入</h1>
          <p>一键读取当前已打开的网页（含对应浏览器）、软件、文档与打开页码，右侧勾选筛选后确认生成快捷启动组。</p>
        </div>
        <div style="display:flex;gap:8px;align-items:center;">
          <button class="btn btn-primary" id="qcScanBtn" type="button" ${isScanning ? "disabled" : ""}>
            ${isScanning ? "正在扫描当前窗口..." : hasScanned ? "重新扫描当前窗口" : "一键读取当前已打开窗口"}
          </button>
        </div>
      </div>

      ${!hasScanned && !isScanning ? `
        <div class="qc-empty">
          <h2>准备读取当前工作现场</h2>
          <p>点击右上角「一键读取当前已打开窗口」，自动识别桌面运行中的软件、浏览器网页及 Word / Excel / PPT / PDF 打开位置，并单独列出无法录入项。</p>
          <button class="btn btn-primary" id="qcEmptyScanBtn" type="button">立即一键读取</button>
        </div>
      ` : isScanning ? `
        <div class="qc-empty">
          <h2>正在读取当前桌面窗口、浏览器与文档位置...</h2>
          <p>首次读取 Office 与浏览器界面可能需要 1~2 秒，请稍候。</p>
        </div>
      ` : `
        <div class="qc-bundle-card">
          <div class="qc-bundle-row-top">
            <div class="qc-bundle-icon-wrap">
              <span class="qc-bundle-preview" id="qcBundlePreview">${esc(bundleIcon || "CAP")}</span>
              <div class="form-field qc-icon-field">
                <label for="qcIconIn">组图标</label>
                <input class="form-input" id="qcIconIn" maxlength="4" value="${esc(bundleIcon)}" style="text-align:center;font-weight:700;" />
              </div>
            </div>
            <div class="form-field qc-name-field">
              <label for="qcNameIn">生成的快捷启动组名称</label>
              <input class="form-input" id="qcNameIn" value="${esc(bundleName)}" placeholder="输入启动组名称" />
            </div>
          </div>
          <div class="form-field">
            <label for="qcDescIn">启动组简介</label>
            <input class="form-input" id="qcDescIn" value="${esc(bundleDesc)}" placeholder="可选：备注该启动组用途" />
          </div>
        </div>

        <div class="qc-toolbar">
          <div class="qc-tabs">
            <button class="qc-tab ${filterTab === "all" ? "active" : ""}" data-qc-tab="all" type="button">全部 <span class="qc-tab-cnt">${reviewItems.length + uncapturableItems.length}</span></button>
            <button class="qc-tab ${filterTab === "web" ? "active" : ""}" data-qc-tab="web" type="button">已打开网站 <span class="qc-tab-cnt">${webChecked}/${webAll.length}</span></button>
            <button class="qc-tab ${filterTab === "app" ? "active" : ""}" data-qc-tab="app" type="button">已打开软件 <span class="qc-tab-cnt">${appChecked}/${appAll.length}</span></button>
            <button class="qc-tab ${filterTab === "doc" ? "active" : ""}" data-qc-tab="doc" type="button">文档与位置 <span class="qc-tab-cnt">${docChecked}/${docAll.length}</span></button>
            <button class="qc-tab ${filterTab === "uncap" ? "active" : ""}" data-qc-tab="uncap" type="button">无法录入 <span class="qc-tab-cnt warn">${uncapturableItems.length}</span></button>
          </div>
          <div style="display:flex;gap:6px;">
            <button class="btn btn-sm" id="qcSelAll" type="button">全选可录入</button>
            <button class="btn btn-sm" id="qcSelNone" type="button">全部取消</button>
          </div>
        </div>

        <div class="qc-sections-wrap">
          ${showWeb ? renderSection("已打开的网站", "启动时优先使用原浏览器打开", webAll) : ""}
          ${showApp ? renderSection("已打开的软件", "已读取可执行路径", appAll) : ""}
          ${showDoc ? renderSection("已打开的文档与定位", "记录文件路径与当前打开位置", docAll) : ""}
          ${showUncap ? renderUncapturable() : ""}
          ${reviewItems.length === 0 && uncapturableItems.length === 0 ? `<div class="qc-empty"><h2>未检测到其他打开的窗口</h2><p>请先打开需要录入的软件、网页或文档，再点击重新扫描。</p></div>` : ""}
        </div>

        <div class="qc-confirm-bar">
          <div class="qc-confirm-info">
            <strong id="qcConfirmLabel">将录入 ${checkedList.length} / ${reviewItems.length} 项到「${esc(bundleName || "快捷录入工作现场")}」</strong>
            <div class="qc-confirm-stats">
              <span class="mini-tag">网站 ${webChecked}</span>
              <span class="mini-tag">软件 ${appChecked}</span>
              <span class="mini-tag">文档 ${docChecked}</span>
              <span class="mini-tag">跳过无法录入 ${uncapturableItems.length}</span>
            </div>
          </div>
          <div style="display:flex;gap:8px;">
            <button class="btn" id="qcResetBtn" type="button">重置勾选</button>
            <button class="btn btn-primary" id="qcConfirmBtn" type="button" ${checkedList.length === 0 ? "disabled" : ""}>确认录入为快捷启动组</button>
          </div>
        </div>
      `}
    </div>
  `;

  container.querySelector("#qcScanBtn")?.addEventListener("click", () => void runScan());
  container.querySelector("#qcEmptyScanBtn")?.addEventListener("click", () => void runScan());

  container.querySelector<HTMLInputElement>("#qcIconIn")?.addEventListener("input", (e) => {
    bundleIcon = (e.target as HTMLInputElement).value.trim();
    const prev = container.querySelector("#qcBundlePreview");
    if (prev) prev.textContent = bundleIcon || "CAP";
  });

  container.querySelector<HTMLInputElement>("#qcNameIn")?.addEventListener("input", (e) => {
    bundleName = (e.target as HTMLInputElement).value;
    const lbl = container.querySelector("#qcConfirmLabel");
    if (lbl) lbl.textContent = `将录入 ${checkedList.length} / ${reviewItems.length} 项到「${bundleName || "快捷录入工作现场"}」`;
  });

  container.querySelector<HTMLInputElement>("#qcDescIn")?.addEventListener("input", (e) => {
    bundleDesc = (e.target as HTMLInputElement).value;
  });

  container.querySelectorAll<HTMLButtonElement>("[data-qc-tab]").forEach((btn) => {
    btn.addEventListener("click", () => {
      filterTab = btn.dataset.qcTab as "all" | CaptureCategory | "uncap";
      rerender();
    });
  });

  container.querySelector("#qcSelAll")?.addEventListener("click", () => {
    reviewItems.forEach((i) => { i.checked = true; });
    rerender();
  });

  container.querySelector("#qcSelNone")?.addEventListener("click", () => {
    reviewItems.forEach((i) => { i.checked = false; });
    rerender();
  });

  container.querySelector("#qcResetBtn")?.addEventListener("click", () => {
    reviewItems.forEach((i) => { i.checked = true; });
    rerender();
    deps.showToast("已恢复全部可录入项勾选");
  });

  container.querySelectorAll<HTMLElement>("[data-qc-toggle]").forEach((row) => {
    row.addEventListener("click", (e) => {
      if ((e.target as HTMLElement).closest("[data-qc-edit]")) return;
      const id = row.dataset.qcToggle!;
      const item = reviewItems.find((x) => x.id === id);
      if (item) {
        item.checked = !item.checked;
        rerender();
      }
    });
  });

  container.querySelectorAll<HTMLButtonElement>("[data-qc-edit]").forEach((btn) => {
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      const item = reviewItems.find((x) => x.id === btn.dataset.qcEdit);
      if (!item) return;
      const extraField = item.category === "web"
        ? `<div class="form-field"><label for="qceExtra">浏览器名称</label><input class="form-input" id="qceExtra" value="${esc(item.browser || "")}" /></div>`
        : item.category === "doc"
        ? `<div class="form-field"><label for="qceExtra">打开位置（页码 / 工作表）</label><input class="form-input" id="qceExtra" value="${esc(item.position || "")}" /></div>`
        : `<div class="form-field"><label for="qceExtra">备注 / 窗口标题</label><input class="form-input" id="qceExtra" value="${esc(item.extra || "")}" /></div>`;
      deps.openModal(`
        <div class="modal-head"><h2>更改录入项</h2><button class="btn btn-sm" id="qceX" type="button">关闭</button></div>
        <div class="form-field"><label for="qceName">名称</label><input class="form-input" id="qceName" value="${esc(item.name)}" /></div>
        <div class="form-field"><label for="qcePath">${item.category === "web" ? "网址 URL" : "路径"}</label><input class="form-input" id="qcePath" value="${esc(item.path)}" /></div>
        ${extraField}
        <div class="modal-actions">
          <button class="btn" id="qceCancel" type="button">取消</button>
          <button class="btn btn-primary" id="qceSave" type="button">保存</button>
        </div>
      `);
      document.getElementById("qceX")!.addEventListener("click", deps.closeModal);
      document.getElementById("qceCancel")!.addEventListener("click", deps.closeModal);
      document.getElementById("qceSave")!.addEventListener("click", () => {
        const nextName = (document.getElementById("qceName") as HTMLInputElement).value.trim();
        const nextPath = (document.getElementById("qcePath") as HTMLInputElement).value.trim();
        const nextExtra = (document.getElementById("qceExtra") as HTMLInputElement).value.trim();
        if (!nextName || !nextPath) {
          deps.showToast("名称与路径不能为空");
          return;
        }
        item.name = nextName;
        item.path = nextPath;
        if (item.category === "web") item.browser = nextExtra;
        else if (item.category === "doc") item.position = nextExtra;
        else item.extra = nextExtra;
        deps.closeModal();
        rerender();
      });
    });
  });

  container.querySelectorAll<HTMLButtonElement>("[data-qc-manual]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const u = uncapturableItems.find((x) => x.id === btn.dataset.qcManual);
      if (!u) return;
      deps.openModal(`
        <div class="modal-head"><h2>手动补充为可录入项</h2><button class="btn btn-sm" id="qcmX" type="button">关闭</button></div>
        <p class="hint-text">原项目「${esc(u.name)}」因「${esc(u.reason)}」无法自动读取，可手动填入固定路径或网址加入本次录入。</p>
        <div class="form-field"><label for="qcmName">名称</label><input class="form-input" id="qcmName" value="${esc(u.name)}" /></div>
        <div class="form-field"><label for="qcmPath">固定路径或网址</label><input class="form-input" id="qcmPath" placeholder="C:\\... 或 https://..." /></div>
        <div class="modal-actions">
          <button class="btn" id="qcmCancel" type="button">取消</button>
          <button class="btn btn-primary" id="qcmAdd" type="button">加入可录入列表</button>
        </div>
      `);
      document.getElementById("qcmX")!.addEventListener("click", deps.closeModal);
      document.getElementById("qcmCancel")!.addEventListener("click", deps.closeModal);
      document.getElementById("qcmAdd")!.addEventListener("click", () => {
        const name = (document.getElementById("qcmName") as HTMLInputElement).value.trim();
        const path = (document.getElementById("qcmPath") as HTMLInputElement).value.trim();
        if (!name || !path) {
          deps.showToast("请填写名称与有效路径/网址");
          return;
        }
        const isWeb = /^https?:\/\//i.test(path);
        reviewItems.push({
          id: `manual_${Date.now()}`,
          category: isWeb ? "web" : "app",
          name,
          path,
          browser: isWeb ? "默认浏览器" : null,
          extra: "手动补充",
          checked: true
        });
        uncapturableItems = uncapturableItems.filter((x) => x.id !== u.id);
        deps.closeModal();
        rerender();
        deps.showToast(`已将「${name}」加入可录入列表`);
      });
    });
  });

  container.querySelector("#qcConfirmBtn")?.addEventListener("click", async () => {
    const selected = reviewItems.filter((i) => i.checked);
    if (selected.length === 0) {
      deps.showToast("请至少勾选一项内容");
      return;
    }
    try {
      const ws = deps.getWorkspace();
      const res = commitQuickCaptureBundle(ws, {
        icon: bundleIcon,
        name: bundleName,
        desc: bundleDesc,
        selectedItems: selected
      });
      await deps.persist();
      deps.showToast(`已创建快捷启动组「${res.bundle.name}」（新增 ${res.addedCount} 项，更新 ${res.updatedCount} 项）`);
      deps.onCommitted();
    } catch (err) {
      deps.showToast(err instanceof Error ? err.message : "录入失败");
    }
  });
}
