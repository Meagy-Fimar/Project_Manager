# Project_Manager (v1.0.0)

**当前版本**：`v1.0.0`（正式发布版）

面向 Windows 的本地便携式项目与软件快捷启动器（基于 **Tauri 2 + Rust + TypeScript**），遵循 [Git_Gemini](https://github.com/Meagy-Fimar/Git_Gemini) 工程规范。所有程序、数据、缓存与插件均封装在单一根目录内，拷贝到任意 Windows 电脑即可开箱即用。

## 核心特性（v1.0.0）

- **低分隔极简界面**：无边框自定义标题栏，默认米白色（`#F6F4EE`）与深灰色（`#202124`）一键切换，支持自由缩放和平滑过渡动画。
- **多视图与宫格文件夹**：支持「类别（4 宫格 / 9 宫格 + 2×2 溢出聚合）」「电脑图标」「电脑列表」三种视图，点击聚合区或名称弹出详情窗。
- **快捷启动组**：一键同时打开多个软件、指定浏览器网页与文档，支持自定义图标短码与自由排序。
- **原生拖拽导入与覆盖**：直接将桌面 `.lnk` / `.exe` / `.url` 拖入窗口，自动提取真实启动路径、简介与原生图标；拖入正在编辑的弹窗或同名/同路径项时自动覆盖旧信息。
- **一键快捷录入**：自动扫描当前桌面已打开的软件、浏览器网页（记录对应浏览器）及 Word / Excel / PowerPoint / PDF 文档打开位置，区分可录入项与无法录入项，右侧勾选筛选后一键生成快捷启动组。
- **安全删除与后台低占用**：取消右键删除，统一在「更改界面」进行拖拽排序与确认删除；窗口失焦时自动降低进程优先级并修剪内存占用（可在设置中开关）。

## 便携目录结构

```text
Project_Manager/
├── AGENTS.md           # 协作硬规则
├── HANDOVER.md         # 项目交接文档（已完成/未完成/路线图/参数表）
├── README.md           # 项目说明与使用指南
├── dev.bat             # 一键启动热更新开发调试模式
├── build.bat           # 一键运行测试并编译正式版
├── package.bat         # 一键测试、编译并封装绿色便携 zip 发布包
├── docs/技术方案.md     # 已确认的技术方案
├── core/               # 【核心功能软件区】Tauri 2 前端与 Rust 后端
├── data/               # 【数据存储区】JSON 预设（首次启动自动从 *.default.json 初始化）
├── cache/              # 【数据缓存区】应用图标缓存与临时文件
├── plugins/            # 【额外功能添加区】后续扩展按功能分文件夹存放
└── release/            # 【发布产物区】运行 package.bat 后生成的绿色便携包（不入 Git）
```

## 快速上手（Windows）

### 前置环境
1. 安装 [Node.js 20+](https://nodejs.org/)
2. 安装 [Rust (rustup)](https://www.rust-lang.org/tools/install) 及 Visual Studio C++ Build Tools（Tauri 2 官方要求）
3. Windows 10/11 已内置 WebView2，无需额外安装浏览器内核

### 首次安装依赖
在项目根目录打开 PowerShell，仅首次需要安装前端依赖：

```powershell
cd core
npm install
```

### 一键脚本说明（推荐直接双击运行）

| 脚本文件 | 适用场景 | 执行动作 |
| :--- | :--- | :--- |
| **`dev.bat`** | 日常改代码与调试 | 启动 `npm run tauri dev`，前端保存即热更新，Rust 改动自动增量重编，无需反复打包 |
| **`build.bat`** | 提交代码前验收与本地编译 | 依次执行 `npm test` → `cargo test` → `npm run tauri build`，生成正式可执行文件与 NSIS 安装包 |
| **`package.bat`** | 跨机器迁移或对外分发 | 先执行测试与编译，再自动把 `project-manager.exe` 与 `data/`、`cache/`、`plugins/` 整理进 `release\Project_Manager_Portable\` 并打包为 `release\Project_Manager_Portable.zip` |

## 手动命令参考

```powershell
# 1. 开发热更新模式
cd core
npm run tauri dev

# 2. 运行前后端自动化测试
cd core
npm test
cd src-tauri
cargo test

# 3. 正式构建
cd core
npm run tauri build
```
