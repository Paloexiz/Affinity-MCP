# 仓库工作约定

## 文档先行与同步

开始仓库任务时，先读[文档入口](docs/README.md)和[维护规则](docs/maintaining.md)。之后按任务需要，再读架构说明、SDK 构建说明或 [hooks 说明](docs/hooks.md)。改了代码或行为，要及时更新对应文档；如果确实不需要改文档，要说明理由。只改文档时，除检查链接和隐私规范外，仍按后文维护批次要求完成静态版本检查并确认版本声明与 CHANGELOG 未变。

写能力说明时遵守[能力与平台表述](docs/maintaining.md#capability-platform-wording)：各平台共用同一套 MCP/SDK 工作流指引，实测系统只作为证据元数据记录。如果确有系统限制，必须给出事实依据；历史验证记录不能删改，全平台验收结果不能虚构。

`docs/` 只放通用技术信息，严禁写入个人工作记录、真实会话 ID、本机绝对路径或原始聊天记录。沉淀证据时使用脱敏样本，并且要人工检查语义，自动扫描不能代替这一步。其他客户端同样遵循本仓库的文档与隐私约定。Codex 项目 hooks 的配置与复核方法见 [hooks 说明](docs/hooks.md)。修改项目 hook 配置或脚本前，先核对 [OpenAI Codex Hooks 文档](https://developers.openai.com/codex/hooks)的事件、matcher、载荷与输出。保持 POSIX 的 `command` 和 PowerShell 的 `commandWindows` 行为等价，启动命令中不得写入本机绝对路径。

`docs/` 里的公共技术文档和本文件都随仓库维护，严禁整体加入忽略列表。本地专属说明要用 `.gitignore` 里的精确路径排除。公共文档里的链接、图片、引用资源和事实依据，都不能依赖被 Git 忽略的文件。仓库内的交叉引用必须存在且能纳入 Git；如果有内部原始资料，先整理成可公开的脱敏技术摘要再引用。只介绍临时目录的用途，不能代替对具体引用内容的检查。提交前要确认引用目标没有被 Git 忽略，不要因为本机文件存在就当作有效。

文档编辑日期、检索和排查过程、本机测试日志、工具启用或授权状态，都只留在本地 Git 忽略区，不提交也不推送；`docs/` 同样不能记录或引用这些内容。SDK 功能验证需要的实测日期、构建版本号、样本结果和限制边界，以及架构设计决策，照常随仓库维护。

## 版本同步

交付会改变软件的批次前，按[版本规则](docs/versioning.md)把版本递增到 `MAJOR.MINOR.PATCH-dev.N`，不用等用户提醒。只改文档、README、Tracker、开发流程、CI、开发专用 hooks、测试或开发工具且软件未变时，不递增版本或 `dev.N`，不修改清单、代理和现行文档的版本声明，也不为此新增 CHANGELOG 条目或填写“无用户可见变更。”。软件开发批次与同批维护合并只更新一次版本号；正式版本号根据累计的产品变更影响确定。

拿到正式发布授权后，按[转正与发布流程](docs/versioning.md#开发候选转为正式版本)走两段 PR：先经 PR 在 `develop` 完成版本号转正与审查，读回确认合并提交（`SOURCE_COMMIT`）；再从 `SOURCE_COMMIT` 按[生产文件允许清单](docs/versioning.md#production-content)导出允许文件并通过 PR 合入 `main`，读回实际合并提交（`TARGET_COMMIT`）并完成核验后，再按授权绑定 tag 或发布 GitHub Release（不要直接从 `develop` 向 `main` 提 PR）。进入候选冻结窗口后，普通功能、配置和文档批次须暂缓，仅允许通过 PR 合入 `develop` 的日期修订、候选撤回，以及经用户明确授权且保持版本与 `CHANGELOG*.md` 不变的发布规范文档维护（维护 PR 合入 `develop` 后须改用更新后的 `origin/develop` HEAD 作为 `SOURCE_COMMIT` 重新导出）。下一批软件开发重新从 `dev.1` 开始。需要同步的地方有：四处清单、代理的两处版本声明、现行文档和根目录中英文 CHANGELOG；历史实测版本记录保持原样。

编辑双语 CHANGELOG 前必读[写作口径](docs/changelog.md#changelog-writing)，对照本批实际 diff 核对分类、覆盖度与脱敏边界；只记随版交付的用户可见变化，按需交代前后差异，不抄写操作步骤或开发实验。开发树的两份全量 CHANGELOG 保留开发批次。正式版按[正式摘要汇总规则](docs/changelog.md#changelog-release-summary)逐项核对升级影响，再运行 `node scripts/build-release-changelog.mjs --check` 检查生成的正式记录。同步 `main` 的唯一日志来源是同一已确认开发提交的 `CHANGELOG.release.md` 和 `CHANGELOG.release.zh-cn.md`，分别对应生产根目录的 `CHANGELOG.md` 和 `CHANGELOG.zh-cn.md`。

版本号及所有现行版本声明，必须统一放在本批最后一个实现 commit 里。如果之后又追加了实现改动，要重新整理提交，确保版本变更仍只出现在最后一个实现 commit。改变软件的批次与正式交付前，分别完成静态检查和增量基准检查；不改变软件的维护批次只按当前版本格式完成静态检查与适用验证，不运行增量基准检查；没提交的工作区内容不能当成已发布版本。文档边界见[维护规则](docs/maintaining.md#版本与架构决策)。

完成本地检查与独立审查后，日常 `develop` 批次可按用户授权推送或通过 PR 合入 `develop`，每批软件开发只递增一次 `dev.N`；不改变软件的维护批次保持当前版本。交付后核对远端 SHA；递增了开发版本并新增 CHANGELOG 条目的软件批次，再按[日期收尾](docs/versioning.md#development-date-closure)最多追加一个只补双语日志日期的 commit（可通过推送或 PR 交付），版本不变，不夹带其他改动，不改旧提交；维护批次不做日期收尾。正式发布仍需单独授权。

整个转正流程（`develop` 转正准备、`main` 生产同步及冻结窗口内的日期修订、撤回与获批的发布规范维护）统一走 PR，日常 `develop` 开发与维护批次保持 PR 可选；PR 默认采用 `Rebase and merge` 或单提交 `Squash and merge` 以保持线性历史。PR 标题和说明、Git 提交的标题和正文、最终 squash 信息统一使用英语。使用 PR 时，版本声明仍放在本批最后一个实现 commit；提交、推送、PR 创建与合并，以及远端仓库设置变更按用户授权执行。

## Agent skills

### Domain docs

本仓库采用单上下文。领域文档怎么读、怎么维护，见 [docs/agents/domain.md](docs/agents/domain.md)。
