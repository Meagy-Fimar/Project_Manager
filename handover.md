# Project Manager 项目交接文档

**更新日期**：2026-12-22

**当前阶段**：`v1.0.0`（正式发布版：前端 6 项测试 + Rust 5 项测试全部通过，一键快捷录入与绿色便携打包脚本已落地）

**目标仓库**：`https://github.com/Meagy-Fimar/Project_Manager`（`main` 分支）

**本地路径**：`E:\Work\Gemini\Project_Manager`（Tauri/前端工程目录：`E:\Work\Gemini\Project_Manager\core`）

## 1. 项目定位与架构概览

Project Manager 是一款面向 Windows 桌面的**本地便携式项目与软件快捷启动器**，用于集中管理单软件、常用网站以及一键启动多个关联目标的「快捷启动组」。

### 技术栈与核心指标

* **桌面框架**：Tauri 2（`tauri = 2`，复用系统原生 WebView2，追求 < 0.5s 冷启动与低内存占用）

* **后端语言**：Rust 2021（`serde`、`serde_json`、`windows-sys 0.59`）

* **前端栈**：TypeScript 5.7 + Vite 6 + 原生 CSS Variables（零重型前端框架）

* **测试框架**：Vitest（前端核心状态单元测试）+ `cargo test`（Rust 后端单元测试）

* **运行约束**：严格单根目录便携模式，不依赖全局注册表配置存储（仅在用户主动开启开机自启时写入当前用户 `HKCU` 启动项）

### 单根目录结构规范

| 目录 / 文件 | 职责说明 | Git 跟踪策略 | 
| ----- | ----- | ----- | 
| `core/` | 前端源码（`src/`）与 Tauri Rust 后端（`src-tauri/`） | 跟踪源码；忽略 `node_modules/`、`dist/`、`target/` | 
| `data/` | 便携配置数据（`*.default.json` 为模板，运行态生成实际 `*.json`）与扩展主题目录 `data/themes/` | 仅跟踪 `*.default.json` 与说明文件；忽略用户本地 `*.json` | 
| `cache/` | 本地缓存目录（含拖拽提取的应用图标 `cache/icons/apps/*.png`） | 仅保留 `.gitkeep`；忽略缓存文件 | 
| `plugins/` | 扩展插件目录（示例：`example_git_guard/manifest.json`） | 跟踪示例与规范 | 
| `docs/` | 设计与技术文档（`docs/技术方案.md`） | 跟踪 | 
| `AGENTS.md` | AI 与团队协作规范（继承自 `Git_Gemini` 流程） | 跟踪 | 
| `HANDOVER.md` | 本文档，置于项目根目录 | 跟踪 | 

## 2. 已完成的功能清单（含参数与要求）

### 2.1 窗口框架与视觉主题

* **无边框自定义标题栏**：`decorations: false`，支持拖拽移动、双击最大化/还原、最小化、最大化/还原、关闭（关闭按钮悬停变红）。

* **窗口尺寸参数**：默认 `1080 × 720`，最小 `720 × 480`，居中启动，支持自由缩放且布局不畸变。

* **双主题切换**：

  * `warm`（默认）：米白色低刺眼背景（`#F6F4EE`）。

  * `dark`：深灰色护眼模式（`#202124`）。

* **界面风格要求**：参考 Windows 11 开始菜单「类别」视图的低分隔极简风格；零/极少 Emoji；主界面与弹窗均采用平滑过渡动画（视图切换、模态窗缩放淡入、详情项错峰入场、右键菜单弹出、Toast 提示）。

### 2.2 导航与主界面布局

* **左侧 VS Code 风格 Activity Bar**：

  * 顶部功能区：`主界面`（`dashboard`）、`更改界面`（`editor`）、`额外功能区`（`plugins`）。

  * 底部快捷区：一键切换米白/深灰主题、`系统设置`（`settings`）。

* **主界面自上而下信息流**：

  1. `已固定`：展示 `pinned: true` 的高频快捷方式。

  2. `软件与网站`：支持 `视图: 类别`（`category`）、`视图: 电脑图标`（`explorer-icons`）、`视图: 电脑列表`（`explorer-list`）三种切换。

  3. `快捷启动组`：位于软件区下方，可通过 `showBundlesBar` 控制显隐。

### 2.3 类别文件夹模块与溢出聚合

* **宫格模式**：

  * `phone-4`（4 宫格）：直接展示前 3 个大图标，第 4 格为 2×2 溢出小图标聚合区。

  * `phone-9`（9 宫格）：直接展示前 8 个大图标，第 9 格为 2×2 溢出小图标聚合区。

* **外层交互约束**：外层卡片隐藏快捷方式名称、简介与右键菜单，仅在卡片下方居中显示文件夹名称；图标铺满格子保持清晰比例。

* **详情弹窗**：点击聚合区或文件夹标题弹出小于主窗口的详情模态窗（点击弹窗外部自动关闭），内部支持图标/列表视图切换、悬停查看简介、右键操作及拖拽调整项顺序。

### 2.4 快捷启动组与自定义图标

* **一键多目标启动**：按 `itemIds` 顺序依次拉起本地程序或指定浏览器网页，返回每项执行结果。

* **图标自定义**：

  * 启动组图标支持预设（`1~9`、`DEV`、`DOC`、`WEB`、`AI`、`UI`、`RUN`、`LAB`）以及**用户自由输入**任意短文本/符号。

  * 快捷方式支持自定义文字短码（`code`）、背景色（`color`），或使用拖拽导入提取的真实图标图片（`iconImage`）。

### 2.5 右键菜单、更改模式与拖拽排序

* **交互红线（不可回退）**：统一右键菜单样式，**已彻底取消右键菜单中的删除操作**；所有删除操作集中在独立的「更改界面」中完成，并配有可点击外部关闭的删除确认弹窗。

* **全场景拖拽排序**：支持在已固定区、文件夹模块、文件夹详情项、启动组列表以及更改界面内通过拖拽实时调整顺序并自动持久化。

### 2.6 原生快捷方式拖拽导入与信息覆盖

* **支持格式**：Windows 桌面或资源管理器直接拖入 `.lnk`、`.exe`、`.url` 文件。

* **解析机制**（`core/src-tauri/src/shortcut_import.rs`）：

  * 通过 Tauri 2 `WindowEvent::DragDrop` 监听拖入、悬停与离开事件。

  * 后端通过环境变量（`PM_INPUT_PATH`、`PM_OUT_PNG`）向无窗口 PowerShell 传参，强制 UTF-8 输出。

  * 解析 `.lnk`（`WScript.Shell` COM）目标路径、描述与展开环境变量后的图标来源，解析 `.url` 的 `URL=` 与 `IconFile=`，并通过 `System.Drawing.Icon::ExtractAssociatedIcon` 提取原生图标保存为 PNG（`cache/icons/apps/<fnv1a_16hex>.png`），同时返回 `data:image/png;base64,...`。

* **覆盖策略**：

  * 若当前正打开「编辑快捷方式」弹窗：拖入后直接读取并覆盖该编辑项的名称、启动路径、简介、图标与短码。

  * 否则调用 `upsertImportedShortcut`：按路径或名称（不区分大小写）匹配已有项并覆盖旧信息；无匹配时自动新增到对应类别的首个文件夹。

### 2.7 系统设置、开机自启与后台低占用

* **5 大设置分区**：外观与主题、默认浏览器（支持 `.exe` 路径与预设）、新增软件/网址、启动与后台低占用、便携根目录与图标缓存清理。

* **开机自启**（`autostart.rs`）：默认关闭（`autoStart: false`）；开启时向 `HKCU\Software\Microsoft\Windows\CurrentVersion\Run` 写入键名 `ProjectManager`，关闭时删除该键。

* **后台低占用**（`power.rs`）：窗口失焦（`WindowEvent::Focused(false)`）时调用 `SetPriorityClass(..., BELOW_NORMAL_PRIORITY_CLASS)` 与 `SetProcessWorkingSetSizeEx(..., usize::MAX, usize::MAX, 0)`，并广播 `pm://power-mode` 让前端添加 `body.low-power` 类暂停动画；重新聚焦时恢复 `NORMAL_PRIORITY_CLASS`。

### 2.8 一键快捷录入与一键打包脚本（v1.0.0 新增）

* **一键快捷录入（`quick_capture.rs` + `quickCaptureView.ts`）**：自动读取当前已打开的软件、浏览器网页（含对应浏览器路径）、Word/Excel/PowerPoint/PDF 文档位置，单独列出无法录入项；支持两行自适应排版、右侧勾选框筛选、单条修改、手动补充并一键生成快捷启动组。
* **根目录快捷脚本**：新增 `dev.bat`（热更新调试）、`build.bat`（测试+编译）、`package.bat`（测试+编译+自动封装 `release/Project_Manager_Portable.zip`）。

### 2.9 便携持久化与原子写入

* 首次启动若 `data/*.json` 不存在，自动从 `data/*.default.json` 初始化。

* 保存数据时先写入 `.tmp` 临时文件再原子替换目标 JSON，防止异常退出导致配置损坏。

## 3. 核心数据结构与前后端接口参数

### 3.1 核心数据模型（`core/src/types.ts` & `core/src-tauri/src/portable.rs`）

| 结构名 | 字段 | 类型 | 默认值 / 约束 | 
| ----- | ----- | ----- | ----- | 
| `AppSettings` | `theme` | `"warm" | "dark"` | `"warm"` | 
| `AppSettings` | `autoStart` | `boolean` | `false` | 
| `AppSettings` | `lowPowerEnabled` | `boolean` | `true` | 
| `AppSettings` | `softwareView` | `"category" | "explorer-icons" | "explorer-list"` | `"category"` | 
| `AppSettings` | `showBundlesBar` | `boolean` | `true` | 
| `AppSettings` | `defaultBrowser` | `string` | Edge 默认路径（留空或不存在时回退系统默认浏览器） | 
| `ShortcutItem` | `id` / `name` / `type` | `string` / `string` / `"app" | "url"` | `name` 与 `path` 必填 | 
| `ShortcutItem` | `code` / `color` / `iconImage` | `string` / `string` / `string?` | 有 `iconImage`（Base64 Data URL）时优先渲染图片 | 
| `ShortcutItem` | `desc` / `path` / `pinned` | `string` / `string` / `boolean?` | `pinned` 默认 `false` | 
| `FolderModule` | `id` / `name` / `grid` / `category` / `itemIds` | `string` / `string` / `"phone-4" | "phone-9"` / `"app" | "url"` / `string[]` | `phone-4` 阈值 3，`phone-9` 阈值 8 | 
| `LaunchBundle` | `id` / `icon` / `name` / `desc` / `itemIds` | `string` / `string` / `string` / `string` / `string[]` | `icon` 默认 `"1"`，支持自由输入 | 
| `PluginManifest` | `id` / `name` / `version` / `description` / `entry` / `enabled` / `folder` | 基础元信息 | 扫描 `plugins/*/manifest.json` 加载 | 

### 3.2 Tauri IPC 命令与事件（`core/src-tauri/src/lib.rs`）

| 类型 | 名称 | 入参 | 返回值 / 载荷 | 
| ----- | ----- | ----- | ----- | 
| Command | `load_workspace` | 无 | `WorkspacePayload` | 
| Command | `save_workspace` | `payload: WorkspacePayload` | `()` | 
| Command | `launch_shortcut` | `targetPath`, `kind`, `defaultBrowser` | 启动结果说明 `string` | 
| Command | `launch_bundle` | `targets: BundleTarget[]`, `defaultBrowser` | 每项结果列表 `string[]` | 
| Command | `inspect_dropped_shortcut` | `filePath: string` | `ImportedShortcutInfo` | 
| Command | `set_autostart` | `enabled: boolean` | `()` | 
| Command | `clear_cache` | 无 | 已清理文件数量 `number` | 
| Event | `pm://power-mode` | 后端广播 | `boolean`（`true` 为后台低占用） | 
| Event | `pm://drag-hover` | 后端广播 | `boolean`（控制全局拖入横幅显隐） | 
| Event | `pm://files-dropped` | 后端广播 | `string[]`（拖入文件的绝对路径列表） | 

## 4. v1.0.0 发版收尾与后续待办清单

以下事项属于**已规划或已写代码但尚未闭环验证**的条目，接手后应优先处理：

1. **v0.3 拖拽导入 Windows 实机验收（高优先级）**

   * 确认本地 `core/src-tauri/src/shortcut_import.rs` 与 `core/src/main.ts` 已应用最新环境变量传参 + UTF-8 修复。

   * 实测三种场景：直接拖入 `.lnk` / `.exe` / `.url` 新增、拖入同名/同路径覆盖旧项、打开「编辑快捷方式」弹窗后拖入定向覆盖当前项。

2. **`lowPowerEnabled` 设置开关与后端联动（高优先级）**

   * 当前 `lib.rs` 在 `WindowEvent::Focused(false)` 时无条件执行 `power::enter_low_power_mode()`，尚未读取 `settings.lowPowerEnabled` 判断是否跳过。需在后端维护原子布尔状态（如 `AtomicBool`）并在加载/保存设置时同步。

3. **自动化测试补齐与全量通过（高优先级）**

   * 在 `core/src/state.test.ts` 中补充 `upsertImportedShortcut`（新增、按路径覆盖、按名称覆盖、保留图标）的单元测试。

   * 在 Windows 实机依次跑通 `npm test` 与 `cargo test`。

4. **便携启动/构建脚本与正式包验证（中优先级）**

   * 在根目录补充 `dev.bat`（一键 `npm run tauri dev`）与 `build.bat`（一键 `npm test && cargo test && npm run tauri build`）。

   * 验证 `npm run tauri build` 生成的 `.exe` 及 NSIS 安装包，确认复制整个根目录到新路径后数据与图标缓存可独立运行。

5. **Git 首次全量提交与双端同步（中优先级）**

   * 检查 `.gitignore` 确保不提交 `data/*.json`（保留 `*.default.json`）、`cache/icons/`、`core/node_modules/`、`core/dist/`、`core/src-tauri/target/`。

   * 按逻辑单元提交并推送至 `origin/main`。

## 5. 期待的功能（后续版本路线图与要求）

| 功能模块 | 预期能力 | 参数与实现要求 | 
| ----- | ----- | ----- | 
| **插件系统实战化** | 让「额外功能区」中的插件可真正启用、禁用与执行动作 | 扫描 `plugins/*/manifest.json`，持久化 `enabled` 状态；提供安全受限的命令/脚本执行桥接，先落地示例插件 `example_git_guard` | 
| **自定义主题包加载** | 用户可在 `data/themes/` 放入自定义 JSON 主题文件并即时切换 | 定义统一 CSS Variables Schema（背景、表面、文字、强调色、边框）；前端动态读取主题列表而非硬编码 `warm`/`dark` | 
| **网站 Favicon 自动缓存** | 添加 `url` 快捷方式时自动获取网站图标 | 下载并缓存至 `cache/icons/favicons/`，支持离线回退到文字短码，提供「重新抓取图标」按钮 | 
| **本地图片自定义图标** | 编辑快捷方式或启动组时支持选择本地 `.png`/`.ico`/`.svg` | 自动缩放裁剪并存入 `cache/icons/apps/`，避免大体积原图膨胀 `shortcuts.json` | 
| **全局快捷键与快速搜索** | 后台常驻时按快捷键（如 `Alt + Space`）呼出窗口并模糊搜索启动 | 引入 Tauri 全局快捷键插件，支持自定义热键、键盘上下选择与回车启动 | 
| **系统托盘驻留** | 关闭窗口时可选择最小化到系统托盘而非直接退出 | 在「系统设置 - 启动与低占用」增加开关，托盘右键支持「打开主界面 / 退出」 | 
| **文件夹与启动组精细编辑** | 支持在更改界面自由新建/重命名/删除文件夹、跨文件夹移动快捷方式、批量导出导入配置 | 导出为便携 `.zip` 配置包（含 `data/` 与 `cache/icons/`），换机时一键还原 | 
| **快捷启动组执行策略** | 支持为启动组内各项设置启动间隔、工作目录或命令行参数 | `ShortcutItem` 可扩展 `args?: string`、`workingDir?: string`；`LaunchBundle` 可扩展 `delayMs?: number` | 

## 6. 日常开发命令、踩坑记录与协作红线

### 6.1 常用开发命令（在 `E:\Work\Gemini\Project_Manager\core` 执行）

* **日常热更新调试（推荐，无需每次 build）**：`npm run tauri dev`

* **前端单元测试（监听模式 / 单次运行）**：`npx vitest` / `npm test`

* **后端单元测试**：`cd src-tauri && cargo test`

* **正式打包**：`npm run tauri build`

* **端口 `1420` 被残留进程占用时清理**：

  ```
  Get-NetTCPConnection -LocalPort 1420 -ErrorAction SilentlyContinue | ForEach-Object { Stop-Process -Id $_.OwningProcess -Force }
  Stop-Process -Name cargo -Force -ErrorAction SilentlyContinue
  
  ```

### 6.2 已知踩坑记录（避免重复踩雷）

1. **`windows-sys 0.59` API 名称**：`Win32::System::Memory` 中没有 `SetProcessWorkingSetSize`，必须使用 `SetProcessWorkingSetSizeEx(handle, usize::MAX, usize::MAX, 0)`。

2. **PowerShell `-Command` 参数与编码**：不可在 `powershell -Command <脚本>` 后附加 `-Param value`（会被直接拼接到末尾导致语法报错）；必须通过 `.env(...)` 传参，并在脚本开头强制 `[Console]::OutputEncoding = [System.Text.Encoding]::UTF8`。

3. **Tauri 图标资源**：`core/src-tauri/icons/icon.ico` 为 Windows 构建必需文件，缺失会导致 `tauri-build` 直接失败。

4. **前端捕获 Tauri 报错**：Tauri `invoke` 失败时 reject 的是原始 `string` 而非 `Error` 实例，判断错误提示时需兼容 `typeof err === "string"`。

### 6.3 协作红线（详见根目录 `AGENTS.md`）

* **双端同步习惯**：开工前检查 `git remote -v`、`git fetch --all --prune`、`git status -sb`；每次开发收尾必须核对 `git status -sb` 并提醒提交推送。

* **质量门禁**：提交或打包前必须确保 `npm test` 与 `cargo test` 通过。

* **安全与便携**：严禁将个人敏感信息、私有本机路径或密钥写入仓库；保持单根目录自包含。

* **UI 约束**：不得将删除操作放回右键菜单，不得破坏低分隔极简风格。