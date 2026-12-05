# 仓库文档 Hooks

项目 [hooks 配置](../.codex/hooks.json)和[开发脚本](../scripts/docs-hooks.mjs)为 Codex 提供阅读索引与编辑提醒。它们只在开发仓库使用。配置与字段以 [OpenAI Codex Hooks 文档](https://developers.openai.com/codex/hooks)为准。

## 事件与输出

| 事件 | matcher / 输入 | 工作 |
| --- | --- | --- |
| `SessionStart` | 按 `source` 匹配 `startup\|resume\|clear\|compact\|fork` | 先检查公开文件隐私。通过后按任务提示阅读维护、架构、SDK、版本、日志、hooks 或随包 Skill 入口。发现问题时仅列位置和规则，完整清单可运行 `check` 查看。 |
| `PreToolUse` | 编辑工具 | 从本次编辑提取目标路径。仅对涉及的版本声明保存操作前的摘要。 |
| `PostToolUse` | 编辑工具 | 按编辑路径提示关联文档，若涉及版本文件则与同次调用前的声明比较。两类提醒分别限频。 |

前后置 matcher 是工具名正则 `^(apply_patch|Edit|Write)$`。在 Codex 中后两者是别名，原生编辑事件仍报告 `tool_name: "apply_patch"`，补丁在 `tool_input.command`。脚本识别新增、修改、删除和移动（含两端路径），也兼容带 `file_path` 或 `path` 的 Edit/Write 输入。相对路径按事件的 `cwd` 解析，只处理仓库内目标。对带有明确失败标志的 `tool_response` 不发同步提醒。路径提醒表示应核对本批实际 diff，不证明写入成功。通过 shell、独立 MCP 编辑器或其他未匹配工具修改时，请按[维护规则](maintaining.md)人工复核。

正常事件无提示时返回 `{}`，有提示时只返回 `hookSpecificOutput.hookEventName` 与 `hookSpecificOutput.additionalContext`。没有每次用户输入时的正文注入、Stop 续跑或手工 review 票据。启动时通过阅读索引找到的文件仍须按任务实际阅读。

## 哪些编辑会收到提醒

| 路径或变化 | 作用域及复核对象 |
| --- | --- |
| 随包 Skill、references（含 Markdown）及脚本 | `general`。查 [SDK 索引](sdk/README.md)与[验证方法](sdk/verification.md)，代理与连接检查器优先查[架构](architecture.md)。按实际分发影响判断版本和双语日志。 |
| 项目 hook 配置及脚本、Git 忽略与属性、其他实现或配置 | `general`。分别核对本页、[维护规则](maintaining.md)或[架构](architecture.md)。普通文档修改不触发此提醒。 |
| 四份插件/市场清单、代理的 clientInfo 或 serverInfo 版本变动 | `changelog`。核对[十处现行声明](versioning.md#必须同步的位置)及两份全量日志。前后均有事件时只比较相关版本字段，改同一文件的其他字段不占用此作用域。缺少配对基线时仅提示人工确认。 |
| 直接编辑根目录双语全量日志或正式日志副本 | `changelog`。按[写作口径](changelog.md#changelog-writing)对照实际 diff，检查前后差异与双语语义。正式副本通过 `node scripts/build-release-changelog.mjs --check` 核对。 |

两种作用域按仓库、会话和 `turn_id` 各提醒一次。一次编辑可同时触发两类，先改普通实现后改日志仍会收到日志提醒。缺少 `turn_id` 时，每类从首次提醒起计 30 分钟，重复编辑不延长窗口。前后事件用 `tool_use_id` 配对，缺失时以调用参数摘要配对。

临时状态使用系统临时目录中的当前用户专用目录和 Node 内置 SQLite，事务内领取提醒以避免并发重复。存储内容仅为摘要和过期时间。配对记录读后删除，失配记录与无轮次标记到期后在下次访问时回收；有轮次的标记保留在临时库中以抑制同轮重入。历史 `.scratch/docs-hooks/` 缓存不再读写，无需迁移。全树哈希、提交检查和 SDK 操作均不在编辑 hook 中执行。

## 公开文件隐私检查

`node scripts/docs-hooks.mjs check` 直接遍历整个 `docs/`（含忽略文件）、`skills/affinity-mcp/`，以及根目录匹配 `CHANGELOG*.md`、`README*.md`、`PRIVACY*.md`、`TERMS*.md` 的文本。它与启动扫描使用相同规则，覆盖本机路径、会话标识、密钥、邮箱、电话、本地时区、内部文件引用和不可读文件。符号链接单独报告。根 README 中原样引用的通用插件安装目录示例不当作个人路径，同一行的其他内容照常检查。

诊断只含相对位置、行号和规则名，命中隐私规则的文件名也会隐去。内部目录用途可以写为以斜杠结尾的路径，具体文件引用会提示处理。包含空白或字面标点的单路径要用引号或尖括号明确边界。正则扫描不能代替语义复核，尤其要检查随包指引和日志中的私人稿件、业务事实与可识别样本。Git 历史及远端内容不在扫描范围内。

## 启动、信任与验证

POSIX `command` 与 Windows PowerShell `commandWindows` 都用 `git rev-parse --show-toplevel` 定位入口，从子目录也能运行。依赖 Git 和 Node.js 24.20+。配置中 `timeout: 10` 的单位为秒。启动或状态访问失败时返回固定或脱敏诊断，不回显原始路径、堆栈或工具载荷。项目配置层须受信任，非托管 hook 的确切定义也须经宿主信任。变更定义后可在 `/hooks` 中核对。脚本测试单独验证配置与 CLI 行为，宿主是否加载具体定义需在相应客户端确认。

在仓库根目录执行下列跨平台命令：

```shell
node scripts/docs-hooks.mjs check
node --test scripts/docs-hooks.test.mjs
```

[回归测试](../scripts/docs-hooks.test.mjs)覆盖启动来源、编辑路由、版本字段比对、两种限频与隐私诊断，并在当前操作系统从含空格和中文的临时仓库子目录运行实际启动命令。
