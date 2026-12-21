# AGENTS.md — Project_Manager 协作规范

本文件遵循 [Git_Gemini](https://github.com/Meagy-Fimar/Git_Gemini) 全局开工规范，所有条款在 `Project_Manager` 仓库内**始终生效**。

## 始终生效的 4 条硬规则

1. **按逻辑单元提交**
   完成独立功能、Bug 修复或关键文档定稿后，创建语义清晰的 Git commit（避免把不相关改动混在一次提交中）。
2. **代码必测**
   所有业务/功能改动必须编写或更新自动化测试并确保全部通过；纯文档或注释改动可跳过测试并在汇报中说明。
3. **敏感信息防护**
   严禁将 Token、API Key、`.env`、个人隐私路径或本地私有预设写入源码或提交至 Git（`data/` 仅提交默认模板，`cache/` 不入库）。
4. **收工同步强制提醒**
   每轮任务结束、验收或用户说「收工 / 结束 / 今天先到这」时，必须执行 `git status -sb`，提示未提交改动或未推送 commit，并确认是否执行 `commit` / `push`。

## 仓库工作流约定

- **开工双端核对**：进入工作区先执行 `git remote -v`、`git fetch --all --prune`、`git status -sb`，严禁强行覆盖或 `git push --force`。
- **方案先行**：`docs/技术方案.md` 未标注 `状态：已确认` 前不得擅自大规模写业务代码。
- **便携单目录原则**：运行时所有数据读写严格基于程序根目录相对路径（`core/`、`data/`、`cache/`、`plugins/`），不向系统 `AppData` 写入残留数据。
