# 版本与交付

本页说明 Affinity MCP 如何划分开发批次和正式版本，以及每次交付前后要做哪些检查。用户能理解的变化记录在[英文更新日志](../CHANGELOG.md)和[中文更新日志](../CHANGELOG.zh-cn.md)里，两边同步更新。插件版本、MCP 协议日期、Affinity 应用构建号和 SDK 历史观察是四类不同的信息，各自维护。

## 现行交付方式

每批软件开发在 `develop` 本地完成核验与独立审查后，经用户授权直接推送或通过 PR 合入 `develop`；不改变软件的维护批次同理，且不递增版本。每批软件开发只递增一次 `dev.N`，交付到 `develop` 后按 UTC 日期做一次仅移动双语当前条目的日期收尾，版本号不变。候选转正与正式发布统一走 PR（默认 `Rebase and merge` 或单提交 `Squash and merge` 保持线性历史），具体步骤与分支约定见[开发候选转为正式版本](#开发候选转为正式版本)：`develop` 转正准备与 `main` 生产同步分两段 PR 执行，冻结窗口内的日期修订与候选撤回亦通过 PR 合入 `develop`（撤回不进 `main` 同步 PR）。每次 PR 创建与合并、正式打 tag 及 GitHub Release 发布均须取得用户授权；标题、说明、提交与最终 squash 信息均须遵守[英语写法约定](maintaining.md#写法约定)。

## 版本和渠道

本仓库采用 [Semantic Versioning 2.0.0](https://semver.org/spec/v2.0.0.html) 的版本格式和优先级，但只允许下面两种写法，不使用前导 `v`、前导零、构建元数据或其他预发布标签：

| 分支 / 渠道 | 格式 | 含义 |
| --- | --- | --- |
| `main` / 正式 | `MAJOR.MINOR.PATCH` | 正式交付版本，只包含用户安装树及仅有正式版本的根中英文 CHANGELOG；实际交付另行核验 |
| `develop` / 开发与发布准备 | 日常使用 `MAJOR.MINOR.PATCH-dev.N`；正式交付时转为 `MAJOR.MINOR.PATCH` | `N` 从 1 起，每交付一批改变软件的开发改动递增一次。转正准备通过 PR 合入 `develop` 后，再从确认的合并提交导出生产内容并通过同步 PR 合入 `main` |

例如，正式基准为 `0.4.0` 时，接下来的修复目标依次是 `0.4.1-dev.1`、`0.4.1-dev.2`。准备正式交付时，先基于 `develop` 切出准备分支把版本改成 `0.4.1`，完成检查与审查后通过 PR 合入 `develop`，确认合并后的提交后再从该提交导出生产内容并通过同步 PR 合入 `main`。版本号写成稳定格式，并不代表已经发布。按 SemVer 的优先级，`0.4.0 < 0.4.1-dev.1 < 0.4.1-dev.2 < 0.4.1`；数字部分按数值比较，所以 `dev.10` 高于 `dev.9`。这只说明源码版本的先后顺序，不能说明已安装的宿主会怎样跨渠道更新。

开发目标的核心版本号（core）取决于相对正式基准累计的产品交付影响：兼容的修复递增 PATCH，兼容的新能力递增 MINOR。到 `1.0.0` 以后，不兼容的公开契约变化递增 MAJOR。`0.y.z` 仍属初始开发阶段，本仓库在这个阶段把不兼容变化放进下一个 MINOR，并写清迁移影响；只有准备承诺稳定公开契约时才进入 `1.0.0`。公开契约包括：插件标识和安装布局，启动配置与环境变量，代理对客户端暴露的消息和错误行为，以及随包 Skill 承诺的工作方式。Affinity 外部 SDK 的全部能力不在本插件的版本承诺范围内。

默认只取正式基准的下一个 PATCH、下一个 MINOR 或下一个 MAJOR，低位归零。同一目标 core 上的连续开发批次，`N` 必须逐次加 1；目标 core 上调时，`N` 重置为 1，也就是从 `dev.1` 开始。这是本仓库为方便审查而定的递增规则；SemVer 本身并不要求历史版本号连续。校验器只能核对这类数值约束，一次改动该算哪种影响级别，仍要由维护者判断。

正式交付后，`develop` 上保留这个正式版本号。开始下一批软件开发时，维护者先核对正式基准，再选择下一个目标并从 `dev.1` 开始；不要在同步 `main` 时就提前开下一批开发版本。

按实际影响判断：插件代码、随包脚本，或实际分发、安装、更新内容的变化归入软件版本，包括无用户可见变化的内部重构，以及改变最终交付内容的构建、依赖或元数据调整。仅改文档、README、Tracker、开发流程、CI、开发专用 hooks、测试或开发工具且软件未变时，不递增版本或 `dev.N`，不修改清单、代理和现行文档的版本声明，也不为此新增 CHANGELOG 条目或填写“无用户可见变更。”。软件和维护变化同批只计算一个版本。

改变软件的开发批次交付前主动递增 `dev.N`，用于标记开发快照；不以是否准备提交作为唯一触发条件。没有正式交付授权时，只维护开发渠道。用户明确要求转正时，先通过准备分支把转正候选以 PR 合入 `develop`，再从合并后的确切提交导出正式版本和生产内容并通过 PR 同步到 `main`。不改变软件的维护批次保持当前版本，不开启新目标；已开启的下一个目标也可承载无用户可见变化的软件内部调整，均不能因为维护修改自行发起正式发布。

采用“下一个目标 core + `dev.N`”的写法，可以一眼看出候选属于哪个正式目标，也保持候选版本和正式版本之间的 SemVer 关系。如果固定在较低的 core 上一直加开发序号，版本会长期低于后来的正式版，渠道切换时更难解释，所以不采用。开发渠道和正式渠道使用同一个插件标识和市场名称；它们不是两个可以同时安装的独立产品。

<a id="production-content"></a>
## main 分支保留范围

`main` 存放的是完整 Plugin 的生产分发树，只能按下表的**具体文件允许清单**同步。目录名不代表目录里的所有文件都能发布，尤其不能把 `assets/` 或 `skills/` 整个复制过去。要新增运行依赖或用户资料时，先在 `develop` 更新本节，核对这些文件的用途和引用，再进入正式交付流程。

| 用途 | 允许保留的文件 |
| --- | --- |
| Plugin 与市场入口 | `.agents/plugins/marketplace.json`、`.codex-plugin/plugin.json`、`.claude-plugin/plugin.json`、`.claude-plugin/marketplace.json`、`.mcp.json`、`.antigravity-plugin/plugin.json`、`mcp_config.json` |
| Agent 使用入口与 references | `skills/affinity-mcp/SKILL.md`；`skills/affinity-mcp/references/` 下的 `text-and-typography.md`、`sdk-verified.md`、`scripting-pitfalls.md`、`page-geometry.md`、`inspection-preview.md` |
| 随包运行工具 | `skills/affinity-mcp/scripts/` 下的 `affinity-mcp-proxy.mjs`、`affinity-mcp-smoke.mjs`、`inspection-preview.mjs` |
| 用户说明与版本摘要 | 根目录的 `README.md`、`README.zh-cn.md`、`CHANGELOG.md`、`CHANGELOG.zh-cn.md`、`PRIVACY.md`、`PRIVACY.zh-cn.md`、`TERMS.md`、`TERMS.zh-cn.md` |
| 许可与署名 | 根目录的 `LICENSE`、`LICENSE.upstream`、`NOTICE` |
| 安装及用户说明直接使用的资源 | `assets/affinity-mcp-icon.svg`、`assets/affinity-mcp-settings.png` |
| 生产 Git 规则 | 根目录的 `.gitattributes`、生产专用 `.gitignore`；不复制开发工具配置 |

生产树的 `CHANGELOG.md` 和 `CHANGELOG.zh-cn.md` 分别来自开发提交中的 `CHANGELOG.release.md` 和 `CHANGELOG.release.zh-cn.md`。这两个正式版副本在开发树生成，在生产树使用前两个文件名；不能把开发树的双语全量日志直接复制到生产树。[生成与同步方法](changelog.md#changelog-release-files)。

`docs/`、根目录的 `scripts/`、项目的 hooks/CI 配置、`AGENTS.md`、测试、夹具和验证证据只留在 `develop`。`assets/sdk-evidence/` 里的资料即使已经公开、做过脱敏且为合成数据，也仍属开发证据，不进入 `main`。“可以公开”“已被 Git 跟踪”“放在 `assets/` 下”都不能作为分发依据。缓存、备份、原始记录、依赖安装目录和本地 Agent 状态同样不进生产树。随包 Skill/references 是 Agent 实际使用的资料，要单独判断，不能跟这些开发文档一起处理。

所有文档、源码和发布范围的修改都先合入 `develop`。由于 `main` 只保留生产允许清单中的文件且与 `develop` 的历史已分叉，生产候选取自已合入并确认的 `develop` 提交（`SOURCE_COMMIT`），只从中提取允许文件到基于 `origin/main` 的生产同步分支，保留规定的生产 README 链接适配和 Git 规则，再按[发布流程](#开发候选转为正式版本)通过 PR 合入 `main`；不要直接从 `develop` 向 `main` 提 PR，不要在同步分支或 `main` 上写开发文档，也不要另外修正功能。

当前中英文 README 里指向 `docs/versioning.md` 的相对链接，在生产副本中要换成 HTTPS 固定链接，指向本次已核对开发提交里的同一文件；`develop` 保留原来的相对链接。不能为了保留相对链接就把 `docs/` 复制进生产树。机器可读的清单见 [production-files.json](../scripts/production-files.json)，生产用的忽略规则来自[独立模板](../scripts/production.gitignore)。[链接检查器](../scripts/check-links.mjs)会核对开发树的允许清单来源和安装引用，也可检查单独导出或解包的生产目录；它不生成生产包，也不证明现有的 `main` 已经符合这张清单。

正式导出时，从开发 checkout 运行[导出脚本](../scripts/export-production.mjs)，传入已核对的完整开发提交 SHA 和一个尚不存在的目标目录。父目录须已存在，可选系统临时目录：

```shell
node scripts/export-production.mjs --commit <confirmed-development-commit-SHA> --output "<new-production-dir>"
```

脚本读取该提交的 Git 对象，包括允许清单、生产忽略规则、正式日志和 README。两份 README 中指向 `docs/versioning.md` 或 `./docs/versioning.md` 的链接固定到同一 SHA。导出按实际链接目标处理带标题、尖括号、引用定义及 HTML 的写法，保留原锚点、标题、链接文字和代码示例。所有生产 Markdown 文档都按源文和 GitHub Flavored Markdown 渲染结果核对本地链接。只有两份根 README 的版本指南链接可在导出时固定到开发提交。导出后的目录复查拒绝指向开发专属文件的相对链接。只接受稳定格式且双语正式副本与全量日志相符的快照。导出保留复制文件的原始字节，在支持 POSIX 权限的文件系统上还保留 Git 可执行位，再检查目录内容、安装引用、日志字节及正式版本。脚本先备齐输出内容，再独占创建目标目录。已有目录会被拒绝。写入或后置检查失败时，脚本报告并保留未完成的目录，以保护并发写入的文件。仅使用成功返回的导出结果。远端 SHA 的核对、生产同步 PR 的创建与合并，以及 tag 和 Release 发布仍按授权分别执行。

独立复查导出目录时，使用与源提交内容一致的开发 checkout：

```shell
node scripts/check-links.mjs --root . --production-root "<exported-production-dir>"
```

`--root` 指向提供允许清单的开发树，`--production-root` 指向只包含生产文件的干净导出或解包目录。检查按准确路径核对常规文件与严格的安装引用，拒绝缺失文件、额外文件或目录（包括空目录）、符号链接和特殊文件；不要把含 `.git` 或宿主管理文件的目录作为生产目录。检查器还会把生产树两份 CHANGELOG 与开发树对应的正式副本逐字节比对；其他文件不逐字节比对。此处使用的是开发工作树，不证明来源于指定提交或验证运行状态；固定提交及目标提交仍须按[正式日志比对](changelog.md#changelog-release-files)核对。

同步验收须同时满足：

1. 发起或更新 `main` 同步 PR 前对同步分支提交运行 `git ls-tree -r --name-only <production-commit>`，PR 合并后再对 `origin/main` 上读回的实际合并提交 `TARGET_COMMIT` 重新运行该命令，确认完整文件集合与上表一致。提交同步分支前还要检查工作树和新增文件；不能只看本次新增了哪些文件，也不能以为 `.gitignore` 会替你把已经跟踪的文件删掉。
2. 清掉生产候选里历史遗留的排除项，并确认删除范围只涉及开发资料。`develop` 上的文档、夹具和测试引用要保持完整。
3. 在只含允许文件的生产候选上，确认清单、运行资源、用户文档和 Skill/references 的所有本地引用都能解析。安装、阅读和运行都不能依赖 `docs/`、测试夹具或开发用的 checkout。安装副本也要按同一张清单核对。
4. tag、GitHub Release 及其附件只能绑定通过了上述验收的生产提交；开发分支的完整源码压缩包不能当作生产安装包。把允许清单写下来，并不表示远端已有的生产树已经清理完毕。


## 每批修改怎样编号

1. 开始一批软件开发交付前，先确认上一改变软件的交付（不含中间纯维护提交）和当前正式基准分别是哪个提交、哪个版本。不能只凭本地分支名或缓存的远端引用就断定它们是最新状态。
2. 软件变化及同批配套维护合并计算，交付前主动更新一次开发版本。同一批里的修正、验证和复审只更新一次版本号；不要按保存文件的次数、测试次数或审查轮次递增。只有不改变软件的维护变化或只读调查时保留版本。
3. 同一目标 core 上，上一批软件开发交付为 `dev.N` 时，本批软件开发使用 `dev.(N+1)`；期间不改变软件的维护批次保持当前版本，不占用编号。累计产品影响需要更高目标时，从新 core 的 `dev.1` 开始。目标不能倒退，也不能借纯维护改动去消耗正式 PATCH。
4. 未交付的软件候选放在 `CHANGELOG.md` 的 `Unreleased` 分组和 `CHANGELOG.zh-cn.md` 的“未发布”分组下，两边都用三级标题写出版本号，记录当前候选和本批用户能感知的变化，版本号要和清单一致。没有用户可见变化时，按[更新日志规范](changelog.md#format)标注；不把内部维护活动凑成用户功能。仅有不改变软件的维护变化时不新增条目。开发批次实际交付后，把这些条目移到真实的 UTC 日期分组下。没有待交付候选时，已交付版本只出现在对应日期的分组里，不在“未发布”里重复记录。正式交付时，按实际随本版首次正式交付的内容汇总，包括从其他目标改期的批次。
5. 候选工作树通过适用的检查和独立审查后，再按用户授权组织提交。每次提交按职责划分；版本号及所有现行版本声明统一放进本批最后一个实现 commit，并核对最终提交与已审内容一致。之后如果还有属于本批的实现修正，不增加编号，但要重新检查、审查和整理提交，保证版本变更仍只出现在最后一个实现 commit 里。提交与推送仍以用户授权为准。


<a id="development-date-closure"></a>
### 开发交付后的日期收尾

开发版本的“首次交付”，指获准的 push 或 PR 合并（`pr_merge`）第一次把该版本带进目标仓库 `refs/heads/develop`，使实际引用更新；历史交付也按同一标准核对。交付日期取平台活动时间的 UTC 日历日，并且这条活动必须绑定准确的仓库、完整 ref 和 before/after SHA。特性或准备分支的 push、发起 PR、Git 元数据、PR 检查或 CI 完成时间都不能替代这条事件。用[仓库活动 API](https://docs.github.com/en/rest/repos/repos#list-repository-activities)查询时，要按所选 API 版本核对实际时间字段；通过 PR 合入或历史合并活动可能是 `pr_merge`，不能只筛普通 push。找不到明确匹配的事件就停下来，不要猜日期。

实现提交里，当前开发条目留在 `Unreleased`／“未发布”，版本号和现行声明只在最后一个实现 commit 更新。确认实际交付事件后，允许追加一个严格限于日期的收尾 commit：版本号不变，只把两份 CHANGELOG 里当前开发版本的完整条目原样移到已确认的实际 UTC 日期下。可以删掉因此空出的分组，也可以复用同一日期分组；历史内容和相对顺序、其他文件及 mode 都不变。这个例外不增加 `dev.N`，不改旧提交，也不适用于 stable 日期修订、候选撤回或恢复。如果事件已经发生、日期还没收尾，条目暂时留在“未发布”，只表示日志尚未收尾。两次更新 `refs/heads/develop` 分别核对准确 SHA；日期收尾和远端读回完成后，才报告本批完整交付。

日期收尾要单独核对差异：只允许双语当前条目移动日期，版本声明、条目内容、历史记录和其他文件保持不变。实际日期仍需平台事件取证与独立审查；已经日期化的条目不能借这个例外再次改日期。证据有误或缺失时，保持未完成状态。

历史源码经过一次明确授权的重编号，从 `0.1.0` 开始：初始源码是 `0.1.0`，新增可配置超时和结构化诊断的是 `0.2.0`，新增安装连接检查 CLI 的是 `0.3.0`；运行脚本随 Skill 打包的迁移目标记为 `0.4.0-dev.1`，对应的正式源码身份是 `0.4.0`。内容提交先保留前一个版本号，到批次末尾再统一更新身份；初始源码只有一个 bootstrap 提交。历史日期沿用对应旧编号首次可确认的实际交付日，不能用这次重编号的时间或作者日期代填；缺少证据的节点、版本号、日期和标签都不要补造。详见[更新日志](../CHANGELOG.md)。

重编号后的历史开发基准是 `0.4.0-dev.1`，正式基准是 `0.4.0`。这次迁移是一次明确授权的源码身份和提交历史改写，不改变协议日期、应用构建、实验日期或实际运行观察，也不构成日常覆盖已发布历史的许可。新旧提交和 tag 不会在旧 clone 或宿主缓存里自动替换；实际引用采用、推送和安装状态都要逐项读回核验，不能靠本页或版本号推断。

<a id="historical-delivery-evidence"></a>
### 历史改写后怎样核对交付日期

1. **定位原始事件。** 按交付时的仓库和完整 ref 查询 `GET /repos/{owner}/{repo}/activity`。例如用 `ref=refs/heads/main&per_page=100&time_period=year` 查正式分支，按响应头 `Link` 中的 `rel="next"` 翻页。记录仓库、ref、活动类型、事件时间（API 版本 `2022-11-28` 为 `timestamp`）及当时的完整 `before`、`after` SHA。[仓库活动 API](https://docs.github.com/en/rest/repos/repos#list-repository-activities)
2. **确认版本首次进入该渠道。** 检查事件前后提交的插件清单和更新日志，并排查更早的交付。分支创建时 `before` 全为零，只能读取 `after`。若仓库重建或查询时段未覆盖首次交付，须回查原仓库或当时保存的平台事件。正式版还要按[正式交付条件](#开发候选转为正式版本)核对 tag 和公开 Release。Release 的 `published_at` 能证明公开日期，`main` 或 tag 可能更早提供同一版本。
3. **比对新旧快照。** 从已核对的目标分支或标签定位该版本的新提交，附注标签可用 `git rev-parse 'v0.5.4^{}'` 解引用。用 `git show -s --format='%H %T' <commit>` 读取提交及根 tree SHA。若本地缺失旧对象，可用事件中的完整 SHA 查询 `GET /repos/{owner}/{repo}/git/commits/{sha}`，读取 `tree.sha`。[Git 提交 API](https://docs.github.com/en/rest/git/commits#get-a-commit)

   根 tree 相同即可确认文件快照相同。若不同，用 `git diff --no-renames <old> <new>` 核对变动的路径、文件模式和文本差异。对有变化的二进制文件，用 `git cat-file blob '<commit>:<path>'` 从有该文件的每一端导出原始字节，按文件格式检查差异。逐项确认变化是否属于已授权的改写。

   旧对象仅在平台上可读时，可以比较平台返回的完整文件树及差异文件，也可用已证实与原提交同 tree 的本地提交作比较。记录两端的提交、tree 和差异依据。仅凭同一版本号、相似提交标题或后续强推，无法建立映射。
4. **记录结论。** 日期沿用原渠道首次交付事件的 UTC 日。若日期已有证据，但提交映射尚有无法解释的差异，保留已核实的日期，将映射单列为待核实。缺少日期证据时按[日期分组规则](changelog.md#format)处理。Git 作者、提交者和 tagger 日期都无法代替平台交付事件。

以正式版 `0.5.4` 为例，2026-10-27 在 `refs/heads/main` 上的 push 从 `a691c2ebd027553a4c17749518228419c90573da` 更新到下表第一行的提交，清单从 `0.5.3` 变为 `0.5.4`。Release 也在同一 UTC 日公开。[仓库活动](https://github.com/Paloexiz/Affinity-MCP/activity) · [v0.5.4 Release](https://github.com/Paloexiz/Affinity-MCP/releases/tag/v0.5.4)

| 生产快照 | 提交 SHA | 根 tree SHA |
| --- | --- | --- |
| 首次推送的 `after` | `998aea4f8fbee5e9f2818d495aa489ec47d910c3` | `b1f59f00a41da8da3e88dbb1e1a3a391b1e43dde` |
| 中间修订，文件快照相同 | `f698fb19ff1923355e94e8a8a144246c28a4b828` | `b1f59f00a41da8da3e88dbb1e1a3a391b1e43dde` |
| 改写后的 `v0.5.4` | `412f9153dd89d6d202f4aadf893e84342eb3b42b` | `ba4035ac127f8894ea43a13b34d188c463143b0c` |

后两行之间的全部差异是两份 README 各更新了一处版本指南的固定链接。这个差异解释了新标签的 tree 为何变化，原始 push 仍能按第一行的 SHA 核验。

## 必须同步的位置

- [Codex 清单](../.codex-plugin/plugin.json)、[Claude Code/ZCode 清单](../.claude-plugin/plugin.json)、[共用市场条目](../.claude-plugin/marketplace.json)和 [Antigravity 清单](../.antigravity-plugin/plugin.json)必须使用同一个完整版本。
- [代理](../skills/affinity-mcp/scripts/affinity-mcp-proxy.mjs)里的 `clientInfo.version` 和 `serverInfo.version` 必须是同一个版本；MCP 协议日期不跟着变。
- [文档入口](README.md)、[架构说明](architecture.md)、[SDK 版本身份表](sdk/README.md#version-identity)和两份 CHANGELOG 的现行版本标题要一起更新。待交付候选放在英文 `Unreleased` / 中文“未发布”分组，已交付版本放在实际日期分组。根目录中英文 README 的渠道和安装说明也要一致；它们不重复写当前版本号。
- 历史 SDK 观察、真实安装身份，以及已发布日志的版本号、UTC 交付日期、无变化标记与事实/证据边界保持原值；仅在用户明确授权且不改变上述事实、边界与时间线的前提下，允许对 `CHANGELOG*.md` 历史正文作措辞精简或澄清，且不回改历史 tag 或已公开的 GitHub Release。明确授权的源码重编号只更新对应的源码身份和链接，并标明这是映射，不能冒充当时实际加载的版本，也不做全仓字符串替换。

在开发 checkout 用[版本更新脚本](../scripts/set-version.mjs)写入已选定的目标版本，`--stable` 指向已确认的生产基准提交：

```shell
node scripts/set-version.mjs --version <target-version> --stable <confirmed-production-commit>
```

脚本先检查现行声明一致、目标格式及递增关系，再更新四处清单、代理的两处版本和三份文档的四处现行声明。写入共用市场清单时，只更新唯一插件条目的 `plugins[0].version`。市场自身的版本（如 `metadata.version`）独立保留。转正时目标须与当前开发候选同 core。普通更新的目标与现行版本一致时，校验通过后返回空的更新清单。带 `--withdraw-from` 的重试另须核对撤回基准。写入错误会触发回滚。如果进程中断或并发编辑阻止回滚，先检查工作树和 `.affinity-version-update/` 内的原件，确认恢复并清理该目录后再重试。双语 CHANGELOG 由维护者根据实际差异撰写，正式副本按[生成规则](changelog.md#changelog-release-files)更新。日志就绪后再运行[静态和交付增量检查](#两类检查)，同时核对所选基准与实际交付。

Codex 的提交检查要求版本字符串非空、是语义化版本、最长 64 个字符，见[官方清单错误说明](https://developers.openai.com/plugins/deploy/submission-errors#plugin-manifest-errors)。Claude Code 的显式版本参与缓存更新，插件清单里的版本优先于市场条目；ZCode 用市场条目的版本判断是否更新，用插件清单读取已安装版本；Antigravity 清单遵循[官方清单 schema](https://antigravity.google/schemas/v1/plugin.json)。所以本仓库保留这四处并校验一致，不能只更新其中一处。参考：[Claude Code 版本字段](https://code.claude.com/docs/en/plugins/manifest-reference#version)、[Claude Code 更新说明](https://code.claude.com/docs/en/plugins/host-marketplace#release-a-new-version)、[ZCode 插件管理](https://zcode.z.ai/en/docs/plugin#manage-plugins)、[Antigravity 插件构建](https://antigravity.google/docs/build-plugins)。

这些官方字段约定和静态检查都不能代替已安装副本的验收。开发来源的选择、降级到正式渠道、缓存替换、宿主实际加载以及真实 Affinity SDK 行为，都要按具体任务另行核对。同名插件也不能只靠版本后缀就保证渠道隔离或自动切换。

## 两类检查

开发树上的格式与同步检查不需要 Git 历史，也不判断本批有没有递增：

```shell
node scripts/check-version.mjs --channel development
node --test scripts/check-version.test.mjs
```

双语开发日志的未发布分组按文件校验。英文用 `## Unreleased`，中文用 `## 未发布`。现行开发版本在未发布分组或日期分组中均从行首写成 `### 版本号`。只有一份日志的历史快照沿用单日志读回规则。

改变软件并递增版本的开发交付，还要运行交付增量检查。它要求 **Git 2.45+**，以及**已由维护者确认**的两个本地提交：上一改变软件的交付和正式基准。下面的占位符要替换为确认后的完整提交 SHA：

```shell
node scripts/check-version.mjs --channel development --from <previous-software-delivery-commit> --stable <confirmed-production-commit>
```

`--from` 填上一改变软件的交付提交，跳过中间版本号未变的纯维护提交：开发周期内填上一批 `dev.N`，正式发布后 `develop` 保留稳定版本并首次开启下一轮 `dev.1` 时填该正式转正提交（检查器也支持上一轮 `dev.N` 或旧的稳定开发快照）；`--stable` 始终对应已确认的 `main` 正式快照，不要把旧开发版本误当成生产基准。基准会解析成本地 commit，先以 `--no-lazy-fetch` 检查提交树里是否包含 `.antigravity-plugin/plugin.json`：当前工作树必须完整校验四份清单和两处代理声明；历史基准的提交树若原本不含 Antigravity 清单，则按旧版三份清单和两处代理声明校验，若提交树存在该路径但缺少 blob、JSON 损坏或版本不一致则直接失败。历史基准里只认两种已知的代理布局：`scripts/affinity-mcp-proxy.mjs` 和 `skills/affinity-mcp/scripts/affinity-mcp-proxy.mjs`，并且必须恰好有一个入口。零个或两个入口、缺对象、缺必要文件、声明不一致，都会直接失败；读取失败后不会再去试另一个入口。当前文件系统仍要求新布局。脚本不会自动 fetch，也不修改 Git 状态，更无法证明指定基准就是远端最新版本；需要先做相应的只读核验，并保留输出里的完整 SHA。

所有针对基准的 Git 命令都显式带 `--no-lazy-fetch`，禁止部分克隆（partial clone）为缺失对象自动访问 promisor 远端或补写本地对象。缺对象时返回固定的失败信息；旧版 Git 不支持这个选项时同样失败，不会降级成“允许取对象”，也不会自动升级 Git。该选项从 [Git 2.45](https://raw.githubusercontent.com/git/git/v2.45.0/Documentation/RelNotes/2.45.0.txt) 引入，行为见[官方 Git 选项](https://git-scm.com/docs/git#Documentation/git.txt---no-lazy-fetch)。没有基准的静态模式仍然不调用 Git。

`--channel` 选择版本格式，不等同于 checkout 的分支名。在转正准备分支把候选改成正式版本后、合入 `develop` 之前，先运行正式格式的静态检查和增量检查：

```shell
node scripts/check-version.mjs --channel stable
node scripts/check-version.mjs --channel stable --from <confirmed-production-commit>
```

准备 `main` 生产同步分支时，从 `SOURCE_COMMIT` 对应的开发 checkout 用检查器显式指定 `--root <production-tree>`（指向基于 `origin/main` 的生产同步分支工作树），参数为 `--channel stable --from <previous-production-commit>`；被检查的 Git 仓库必须包含基准对象。正式候选要求四份清单和两个代理声明一致，且双语 CHANGELOG 中按正文顺序出现的首个正式条目须与清单版本一致，本版条目须唯一并有有效日期。版本标题须位于正文顶层，误嵌在列表等区块中的版本标题会导致检查失败。开发树的全量日志可保留日期分组下的开发历史，所有正式条目均不得高于清单版本。独立检查不含 `docs/` 的生产快照时，历史开发条目的主、次、修订版本也不得超前。新导出的生产日志只包含正式条目。“未发布”和日期分组都须使用顶层二级标题，稳定检查会拒绝仍在“未发布”下的开发候选。开发树转正时还要核对现行文档身份；生产树可以不含 `docs/`，但只要存在这个目录，身份声明就必须完整且一致。当前开发版本的未发布标题要移除；没有待交付内容时，连“未发布”分组一起省略。为了只读核验已发布的旧树，检查器仍接受开头的空“未发布”分组（含 `[Unreleased]`、`[未发布]`）和旧式“版本 + 日期”合并标题，包括版本号带链接或加粗的写法。在旧式合并版本标题下，双语只读校验同时映射对应的三级中英文分类标题；现行日期分组仍严格使用四级分类标题，且正式日志生成器仅接受日期分组。历史空分组可含空白、引用定义或完整的普通 HTML 注释，包括正文中带 `--from` 等命令行选项的注释。组内出现可见正文、分类或其他子标题时，需要有对应的版本条目。已有的“日期待核实”分组可以保留历史开发条目。新日志统一用日期分组。检查器只验证元数据，不查询也不确认真实发布日期、远端发布状态或目标可见性。


静态版本检查核对日志的版本、日期及双语结构。开发仓库每批交付前还须运行以下命令，检查本地文档链接、安装引用、生产文件范围及双语日志正文。

```shell
node scripts/check-links.mjs
```

默认命令会按生产清单调用[正式日志生成器](../scripts/build-release-changelog.mjs)，检查两份全量日志及其正式副本。正文中每个分类都须有条目，同一版本的“无用户可见变更。”必须独立于分类。可用 `node scripts/build-release-changelog.mjs --check` 单独复核这部分。历史单日志快照仍可用静态版本命令核验。

### 不改变软件的维护批次

不改变软件的维护批次（判定范围见[版本和渠道](#版本和渠道)）保持当前版本号不变，因此**不运行**带 `--from`（或 `--stable`）的增量基准检查——增量检查强制校验版本递增，对合法保持当前版本的维护批次必然失败。

维护批次交付前应完成以下检查：

1. **按仓库当前实际版本格式运行静态检查**，确认现行清单、代理、文档版本声明及双语 CHANGELOG 仍保持同步且有效（`--channel` 按当前清单的版本格式选择，不等同于分支名）：

   ```shell
   # 处于开发版本周期（当前版本为 MAJOR.MINOR.PATCH-dev.N）时
   node scripts/check-version.mjs --channel development

   # 正式发布后尚未开启下一批软件开发（当前版本为 MAJOR.MINOR.PATCH）时
   node scripts/check-version.mjs --channel stable
   ```

2. **核对版本与 CHANGELOG 未被改动**：确认本批改动未影响软件分发、安装或运行行为，且未修改四处清单、代理两处版本声明、现行文档版本声明和双语 CHANGELOG 条目。
3. **运行适用的仓库检查与回归**：运行上方的 `node scripts/check-links.mjs`；涉及 `docs/` 时完成隐私与引用复核（可运行 `node scripts/docs-hooks.mjs check`）；改动维护脚本、hooks 或检查器本身时，运行对应的测试套件（例如改动版本检查器时运行 `node --test scripts/check-version.test.mjs`）。


## 开发候选转为正式版本

确认正式目标的 core、并且候选通过验收后，把 `MAJOR.MINOR.PATCH-dev.N` 转成同 core 的 `MAJOR.MINOR.PATCH`，例如 `0.5.0-dev.1` 转成 `0.5.0`。SemVer 规定预发布版本的优先级低于对应的无后缀版本，但版本号本身不能证明验收或发布已经完成；`0.y.z` 仍属初始开发阶段，进入 `1.0.0` 表示开始定义稳定的公共 API。见 [SemVer 第 4、5、9、11 条](https://semver.org/spec/v2.0.0.html)。

下面的准备和冻结流程，以及 UTC 日期口径，都是本仓库自己的约定，不是 SemVer 或 Keep a Changelog 唯一规定的发布流程。只把流程写下来，或者只更新开发候选，都不构成正式交付授权：

正式版只交付有验证依据的能力。逐项对照随包操作指引、双语正式摘要及发布说明，确认每项承诺都有对应对象、运行条件和实际后置结果。涉及排版外观时，还要核对渲染。样本仅在限定条件下通过，交付说明也只写到该范围。未验证的操作留在开发侧继续验证。若候选仍将它作为可执行步骤或已支持能力，先补证或移除该承诺，再转正。随包指引可以保留已知限制、停止条件和安全退路。SDK 证据按[验证方法](sdk/verification.md)记录。

1. 先明确这次授权要交付的正式目标和成功判据，例如经 PR 合入远端 `main` 后提供的引用及对应制品。发起 PR 或合并 `develop` 转正 PR 都不单独算作正式交付；GitHub Release 算不算目标，由这次授权决定，不是默认前提。交付报告要记录目标引用、`SOURCE_COMMIT` 与 `TARGET_COMMIT`、制品身份和首次正式交付事件；不能只凭版本号、日志日期、PR 状态或检查成功就宣布发布。
2. **基于 `develop` 切出转正准备分支并完成内容转正。** 先确认远端 `origin/develop` 最新状态并保持本地同步，从 `develop` 切出转正准备分支 `release/<version>`（不要直接在 `develop` 上原地转正）。在准备分支运行[版本更新脚本](../scripts/set-version.mjs)去掉 `-dev.N` 后缀、同步四份清单、代理两处声明和现行文档；选定计划首次交付的 UTC 日期，把当前未发布内容和已交付开发批次的累计产品变化整理成两份 CHANGELOG 中该日期下的正式版本条目，历史条目保留。删掉已经转成正式版的未发布开发标题、空的 `Unreleased`／“未发布”分组，以及只对草稿成立的临时状态说明，并运行 `node scripts/build-release-changelog.mjs` 生成两份正式副本。候选状态写进交付报告；稳定制品里不要写“尚未发布”这类以后会失真的标记。
3. **验证准备分支并通过 PR 合入 `develop`，确认 `SOURCE_COMMIT`。** 在 `release/<version>` 工作树里完成[正式格式的静态与增量检查](#两类检查)、`node scripts/build-release-changelog.mjs --check`、`node scripts/check-links.mjs`、`node scripts/docs-hooks.mjs check`、适用测试和独立审查。审查本批改写的全部 CHANGELOG 条目和 Release 说明，逐条对照对应版本的实际差异，确认具体的用户影响、版本归属和双语语义；删掉没有用户影响的维护叙述，必要时用[无变化标记](changelog.md#changelog-release-summary)。正式摘要以上一个正式版本为基准，不能把旧功能再列成新增。结构检查通过不代表内容合格。之后按授权组织提交，版本号及所有现行版本声明统一放在本批最后一个实现 commit 里，提交信息用英语。后续如果内容有变化，要重新完成受影响的检查和复核并保持版本声明仍在最后一个实现 commit。按授权推送 `release/<version>` 并向 `develop` 发起英文标题与说明的 PR。经审查与授权合并（默认采用 `Rebase and merge` 或单提交 `Squash and merge`）后，**必须先 fetch 并从 `origin/develop` 读回实际合并后的提交 SHA 作为 `SOURCE_COMMIT`**（Rebase 或 Squash 会生成不同于 PR 分支末端的新 SHA），并核对其版本声明与计划 UTC 日期。确认 `SOURCE_COMMIT` 后才能进入下一步。
4. **基于 `main` 建生产同步分支并通过 PR 合入 `main`，确认 `TARGET_COMMIT`。** 从已确认的 `origin/main` 切出生产同步分支 `release/main-<version>`。在 `SOURCE_COMMIT` 的干净开发 checkout 上依次运行 `node scripts/build-release-changelog.mjs --root . --check`、`node scripts/export-production.mjs --commit <SOURCE_COMMIT> --output "<new-production-dir>"` 和 `node scripts/check-links.mjs --root . --production-root "<new-production-dir>"`。用导出目录中的确切文件、字节和可执行权限替换 `release/main-<version>` 工作树内容（保留 `.git`，删除所有不在 [main 分支保留范围](#production-content) 内的文件，不要递归复制整个资源目录或破坏生产 README 固定链接和生产 `.gitignore`）。暂存后在 `release/main-<version>` 上运行暂存态双语[正式日志比对](changelog.md#changelog-release-files)，并从 `SOURCE_COMMIT` 开发 checkout 运行 `node scripts/check-version.mjs --channel stable --root <production-tree> --from <previous-production-commit>`、适用测试与独立审查。按授权在 `release/main-<version>` 上做单次英文提交（例如 `release: publish <version>` 并在正文记录 `Source: <SOURCE_COMMIT>`），对分支提交 `<sync-commit>` 核对 `git ls-tree -r --name-only <sync-commit>` 并用 `<sync-commit>` 代入[正式日志提交后比对](changelog.md#changelog-release-files)里的 `TARGET_COMMIT` 位置做预检，然后推送并向 `main` 发起英文 PR（注明 `SOURCE_COMMIT` 与对应的 `develop` 转正 PR）。严禁直接从 `develop` 向 `main` 提 PR，严禁仅合并历史关系，也严禁在同步分支或 `main` 上首次转正、修改版本号或自行编辑 CHANGELOG。经审查与授权合并（默认采用 `Rebase and merge` 或单提交 `Squash and merge`）后，**fetch 并从 `origin/main` 读回实际合并后的提交 SHA 作为 `TARGET_COMMIT`**，随后重新核对 `git ls-tree -r --name-only <TARGET_COMMIT>` 与两份[正式日志提交后比对](changelog.md#changelog-release-files)及文件内容。
5. **首次正式交付必须发生在准备好的 UTC 日期。** `main` 已提供本版（`main` 同步 PR 已合并）、正式 tag 已存在、公开 Release 已提供本版，这三者任一成立，就冻结版本、内容和日期。合并 `develop` 转正 PR、推送 `release/main-<version>`、发起 `main` 同步 PR 或创建草稿 Release，都不单独算正式交付。`develop` 转正 PR 合并后、首次正式交付之前，进入候选冻结窗口：普通功能、配置和文档批次都要暂缓，仅允许下节所述的日期修订或明确撤回，以及经用户明确授权、且保持版本号与 `CHANGELOG*.md` 不变的发布规范文档维护（该维护 PR 合入 `develop` 后，无论是否已发起 `main` 同步 PR，下一步都应改从更新后的 `origin/develop` HEAD 作为新的 `SOURCE_COMMIT` 重新导出允许文件；若已存在尚未合并的 `main` 同步 PR，则须刷新后再合并）。若在首次正式交付前跨过 UTC 日历日，须先通过 PR 在 `develop` 完成日期修订，再按新 `SOURCE_COMMIT` 重新导出允许文件，并据此发起或更新 `main` 同步 PR。结果不明时先停下来做只读核验；不能因为命令失败就认定尚未交付。已交付版本跨日后补齐剩余步骤时，仍使用原来的内容和日期。
6. **按已授权范围创建 tag 或 GitHub Release，并严格绑定合并后核对的 `TARGET_COMMIT`。** `v<version>` 附注标签和 GitHub Release 必须指向 `origin/main` 上经提交后核验确认的 `TARGET_COMMIT`（不得绑定尚未合并的 `release/main-<version>` 分支提交）。如果用 GitHub Release，正式版本不要勾选预发布标记；说明只用英文，内容对应英文 `CHANGELOG.md` 的本版条目，不要附其他版本的内容。启用不可变 Release 时，先建草稿、补齐附件，再发布。发布后回读 tag 指向、Release 状态和附件身份。市场可见性和实际安装副本另行核对；安装文件一致，不等于宿主已经刷新或在线连接已经通过。[GitHub 发布流程](https://docs.github.com/en/repositories/releasing-projects-on-github/managing-releases-in-a-repository)。

### 未正式交付候选的修订与撤回

- 尚未发布的候选可以只调整双语全量日志中的正式版本日期，版本号不变；通过 PR（默认 `Rebase and merge` 或单提交 `Squash and merge`）在 `develop` 修订日期并重新生成两份正式副本，副本只反映该条目的日期归属调整。无论是否已发起 `main` 同步 PR，下一步均须按合并后的新 `SOURCE_COMMIT` 重新导出；若已存在尚未合并的 `main` 同步 PR，须刷新后才能合并。
- 需要修复缺陷时，先关闭任何尚未合并的 `main` 同步 PR（并清理对应同步分支），核对远端 `main`、正式标签及公开 Release 确认首次交付尚未发生，再保持同一 core，基于 `develop` 切分支退回最近一次转正前开发编号的下一个 `dev.N`，并通过 PR 合入 `develop`；`main`、正式 tag 或公开 Release 任一已交付后，不得回改。

  撤回前先把已确认的生产基准和转正前最后一个开发版本的提交传给版本更新脚本：

  ```shell
  node scripts/set-version.mjs --version <core-dev.N> --stable <confirmed-production-commit> --withdraw-from <last-pre-promotion-development-commit>
  ```

  脚本核对第一父提交历史、同一 core 和连续序号，允许转正后已有日期修订或仅改维护文档的纯维护合并；通过 PR 合入 `develop` 时须使用线性 `Rebase and merge` 或单提交 `Squash and merge`，以保持第一父提交历史连续。本地可见的正式标签或已达到该版本的 `origin/main` 也会阻止撤回。工具仅读取本地对象，远端发布状态须按上面的交付规则独立确认。写入版本声明后，按下项处理双语日志并经检查与审查后通过 PR 合入 `develop`。撤回改动尚未提交时可用原命令重试。提交并交付新的开发版本后，原 `--withdraw-from` 基准已过期，再次核对同一版本时省略该选项。
- 撤回尚未正式交付的候选、从双语全量日志移除对应正式条目时，也须在同批撤回 PR 中重新生成两份正式副本；不改写已经正式交付的历史。
