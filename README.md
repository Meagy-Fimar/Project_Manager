# Project_Manager

面向 Windows 的本地便携式项目与软件快捷启动器（基于 **Tauri 2 + Rust + TypeScript**），遵循 [Git_Gemini](https://github.com/Meagy-Fimar/Git_Gemini) 工程规范。

## 便携目录结构

```text
Project_Manager/
├── AGENTS.md           # 4 条始终生效协作硬规则
├── docs/技术方案.md     # 已确认的技术方案
├── core/               # 【核心功能软件区】Tauri 2 前端与 Rust 后端
├── data/               # 【数据存储区】JSON 预设（首次启动自动从 *.default.json 初始化）
├── cache/              # 【数据缓存区】图标缓存与临时日志
└── plugins/            # 【额外功能添加区】后续扩展按功能分文件夹存放
```

## 快速在本地运行（Windows）

### 前置环境
1. 安装 [Node.js 20+](https://nodejs.org/)
2. 安装 [Rust (rustup)](https://www.rust-lang.org/tools/install) 及 Visual Studio C++ Build Tools（Tauri 2 官方要求）
3. Windows 10/11 已内置 WebView2，无需额外安装浏览器内核

### 1. 放入已克隆的 GitHub 仓库
按 `Git_Gemini` 规范，请先从 GitHub 克隆现有仓库（避开 OneDrive 等云盘同步目录）：

```powershell
git clone https://github.com/Meagy-Fimar/Project_Manager.git
```

将本压缩包内 `Project_Manager/` 里的所有文件复制到本地仓库根目录（保留原有 `.git` 与 `LICENSE`）。

### 2. 安装依赖并运行开发模式

```powershell
cd core
npm install
npm run tauri dev
```

### 3. 运行自动化测试（遵循「代码必测」）

```powershell
# 前端单元测试 (Vitest)
cd core
npm test

# Rust 后端单元测试
cd core/src-tauri
cargo test
```

### 4. 构建便携版可执行文件

```powershell
cd core
npm run tauri build
```

编译完成后，将 `core/src-tauri/target/release/project-manager.exe` 放入根目录或 `core/`，连同根目录下的 `data/`、`cache/`、`plugins/` 一起拷贝到任意 Windows 电脑即可绿色运行。
