# 仓库工作约定

本仓库采用单上下文，包含零依赖 Node.js MCP 代理、随包 Skill 及验证资料。`main` 只保留生产允许清单内的安装文件，`develop` 维护源码、测试、CI 与文档。

## 文档入口

| 任务 | 主文档 |
| --- | --- |
| 导航与 SDK 实测索引 | [docs/README.md](docs/README.md) · [docs/sdk/README.md](docs/sdk/README.md) |
| 文档归属、隐私脱敏与跨平台表述 | [docs/maintaining.md](docs/maintaining.md) |
| 版本同步、更新日志、允许清单与发版流程 | [docs/versioning.md](docs/versioning.md) |
| 代理架构、协议与超时边界 | [docs/architecture.md](docs/architecture.md) |
| 随包操作指引 | [skills/affinity-mcp/SKILL.md](skills/affinity-mcp/SKILL.md) |

## 硬性约定

- **隐私与引用边界**：`docs/`、随包 Skill 及根目录公开文档严禁写入个人工作记录、会话 ID、本机绝对路径、本地时区偏移或原始回包，也不得引用被 Git 忽略的文件。
- **跨平台表述**：MCP/SDK 操作指引默认跨系统共用，实测平台仅作证据元数据记录；系统差异须给出事实依据，不删改历史观察记录。
- **分支与版本流程**：日常改动通过 PR 合入 `develop`（`Rebase and merge` 或 `Squash and merge`），**不改版本号、不做合并后日期收尾**；用户可见变化追加到双语 `CHANGELOG.md` / `CHANGELOG.zh-cn.md` 的 `## Unreleased` / `## 未发布`。正式发版须获用户授权，按[两段 PR 流程](docs/versioning.md#release-workflow)执行。
- **提交与 PR 语言**：Git 提交标题与正文、PR 标题与说明统一使用英语；文本与代码文件使用 UTF-8 无 BOM 和 LF。
- **验证命令**：改动后在 `develop` 运行 `npm run check && npm test`（含隐私扫描、链接与允许清单校验、版本与双语日志校验及全部测试）。
- **授权边界**：提交、推送、PR 创建与合并、正式发版、打 tag 及远端仓库设置变更须按用户授权执行。
