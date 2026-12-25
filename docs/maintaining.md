# 文档维护

本页说明公开文档的归属、隐私与脱敏边界、跨平台表述规则以及 ADR 约定。版本同步、更新日志写法与发版流程见[版本与发布](versioning.md)。

`docs/` 中的公共技术文档和根目录 `AGENTS.md` 随仓库维护；本地专属说明、内部资料与临时产物由 [`.gitignore`](../.gitignore) 精确排除，不整体忽略 `docs/`。

## 内容归属

同一事实只选一个主位置，其他文档用短链指向主位置。

| 内容 | 主位置 |
| --- | --- |
| 安装、设置、首次连接 | 根目录 [README.md](../README.md) / [README.zh-cn.md](../README.zh-cn.md) |
| 隐私、条款与漏洞报告 | 根目录 `PRIVACY*.md`、`TERMS*.md`、[SECURITY.md](../SECURITY.md) |
| 版本同步、更新日志规范、生产允许清单与发版流程 | [versioning.md](versioning.md) 与 [scripts/production-files.json](../scripts/production-files.json) |
| 未发布变更与正式版本历史 | 根目录 [CHANGELOG.md](../CHANGELOG.md) / [CHANGELOG.zh-cn.md](../CHANGELOG.zh-cn.md) |
| 系统职责、消息流、连接/超时与部署配置 | [architecture.md](architecture.md) |
| SDK 版本身份、实测结果与复验方法 | [sdk/README.md](sdk/README.md)、各构建页及 [sdk/verification.md](sdk/verification.md) |
| 随包操作指引与已验证配方 | [skills/affinity-mcp/SKILL.md](../skills/affinity-mcp/SKILL.md) 及五份参考页 |
| 本地 tracker 与原始实验资料 | 被忽略的 `.scratch/` 与 `.out-of-scope/`（不进入提交与生产树） |

## 写法与隐私边界

1. 开头交代用途与适用范围；实现事实绑定源码或提交，SDK 证据注明 UTC 观察日期（`YYYY-MM-DD`，不含具体时刻或个人时区）和构建号。文档编辑日期只留在本机记录中。
2. 清楚区分事实、历史转录、建议和未验证项；仓库内导航用相对链接，外部事实链接一手资料。
3. **禁止隐私与忽略引用**：`docs/`、随包 Skill 及根目录公开文档严禁写入个人路径、会话 ID、密钥、邮箱、电话、本地时区偏移或原始回包，也不得引用被 Git 忽略的文件（用 `git check-ignore --no-index` 核验）。允许将内部目录用途写成以斜杠结尾的路径（例如 `.scratch/`）。
4. 新增或修改的文本文件使用 UTF-8 无 BOM 和 LF（参见 [`.editorconfig`](../.editorconfig)）。Git 提交标题与正文、PR 标题与说明统一使用英语。
5. 共享测试在系统临时目录创建夹具并负责清理；一次性本地临时产物使用 `ai-agent-` 前缀并在任务结束后清理。

<a id="capability-platform-wording"></a>
## 能力与平台表述

- 描述验证结论时先写明构建、对象、前提与实际结果，再交代未覆盖范围。区分“只读确认入口”“样本通过”“有限通过”“本轮未复测”和“未测”，不用“未验证”笼统概括已有样本结果。
- MCP/SDK 操作配方默认跨系统共用；实测平台、构建、日期与失败结果作为证据元数据保留。
- 只有官方明确限制或相同前提下确认的差异，才标注系统限制并附上依据。安装路径、启动命令和宿主要求可按系统说明。

## 架构决策记录（ADR）

只有作出需要长期记住的架构选择时才新增 `docs/adr/NNNN-<topic>.md`，最小字段为日期、状态、上下文、决定、选项/权衡、后果和验证条件。已被替代的记录保留并链接新记录。

## 合并前检查

```shell
npm run check
npm test
```

- `npm run check` 依次运行 `scripts/check-privacy.mjs`（仅扫描 Git 已跟踪或可跟踪的公开文件）、`scripts/check-links.mjs`（链接、锚点与生产允许清单）和 `scripts/check-version.mjs`（清单与代理版本、双语日志结构）。
- 自动隐私扫描不能替代人工语义复核，修改 `docs/`、`skills/affinity-mcp/` 或 `CHANGELOG*.md` 时仍须人工检查脱敏边界。
- 撰写 PR 验证说明时，区分本地单系统运行结果与 CI 多平台覆盖；当平台限定用例在本地（如 macOS/Linux）按条件跳过而在对应 CI（如 `Tests (windows-latest, Node 24)`）全量通过时，明确写出二者关系，不要笼统写成未测或遗漏。平台限定的 `node:test` 跳过条件应附带原因字符串（例如 `{ skip: process.platform !== "win32" ? "Windows-only path semantics" : false }`）。
