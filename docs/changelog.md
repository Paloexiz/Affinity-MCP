# 双语更新日志

编辑 `CHANGELOG.md` 或 `CHANGELOG.zh-cn.md` 前必读[写作口径](#changelog-writing)，对照本批实际 diff 逐项核对分类、前后差异与覆盖度。顶部近邻条目只供参考。版本选择和交付顺序见[版本规则](versioning.md)。

<a id="format"></a>
## 格式与日期

按 [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) 的原则逐版归纳用户可见变化。日期分组、双语标题及生成规则按本仓库约定执行。

- 开发树的两份全量日志分别以 `# Affinity MCP Changelog` 和 `# Affinity MCP 更新日志` 开头。二级日期标题按首次实际交付的 UTC 日期倒序排列，格式为 `## YYYY-MM-DD`。同日版本共用日期，三级标题写完整版本号。待交付开发候选放在顶部 `## Unreleased` / `## 未发布` 下，分组和 `### 版本号` 都从行首写起，条目归入对应版本。没有候选时省略分组。
- 每版用四级标题按 Added、Changed、Fixed、Deprecated、Removed、Security 排列，对应中文“新增、变更、修复、废弃、移除、安全”。只列有条目的分类。日期、版本和分类使用顶层 Markdown 标题。列表条目可包含续行和围栏代码，条目内另起的标题会被拒绝。检查器会识别 GitHub Markdown 中的原生 HTML 标题元素，代码示例和注释里的字面标签可保留。
- 旧版日期缺少证据时可归入 `Date unverified` / “日期待核实”。当前开发候选缺交付证据时保留未发布条目。已日期化的条目缺证据时保留原文并在核验报告中说明。按[日期收尾](versioning.md#development-date-closure)和[历史取证](versioning.md#historical-delivery-evidence)核对事件。正式候选按[发布流程](versioning.md#开发候选转为正式版本)预填计划日期并核实实际日期。
- 已递增版本而无用户可见变化时，在版本下独立写 `No user-visible changes.` / “无用户可见变更。”，省略分类。纯维护批次保留现行版本和日志。历史单日志快照可按[版本检查规则](versioning.md#两类检查)只读核验。
- 历史版本号、UTC 交付日期、无变化标记与事实/证据边界保持原值；仅在用户明确授权且不改变上述事实、边界与时间线的前提下，允许对 `CHANGELOG*.md` 历史正文作措辞精简或澄清，且不回改历史 tag 或已公开的 GitHub Release。

<a id="changelog-writing"></a>
## 写作口径

- 面向升级用户，只记录**实际随本版交付给用户**的变化。仅写入开发文档（如 `docs/sdk/` 补充实验）而未更新随包 Skill 或运行代码的内容不入日志；纯介绍性或措辞性的 README 调整不入日志，只有影响安装、配置、权限、条款或随包 Skill 行为的变化才记入。即使与软件同批交付，内部测试、CI/hooks 维护、Git 操作、版本治理、文档同步及日志自身编辑也只记入维护资料或提交说明。私人路径和会话记录留在本地。
- 保持简洁与层次：单条通常 1–2 句，写清升级后用户可见的操作、范围、结果或兼容性，保留影响权限、使用方法或数据安全的条件，避免用“完善”“加强”“优化”代替具体变化；**不把 Skill 操作步骤、底层实现细节或长串测试枚举搬进日志**。同一流程、组件或故障面的同类改动可合并，不同用户场景或结果分条。
- 前后差异按需使用，不机械套模板：**变更 / Changed** 优先直接写清改动与结果；只有旧行为会影响升级判断或既有操作习惯时，再简明对比前后差异（中文可用“原先……，现在……”或括号简带旧值，英文用自然短句）。**修复 / Fixed** 写清触发场景与修复的问题；只有修复后的行为不能从前半句直接推出（如返回特定错误码、新增限额或保留限制）时，才补一句说明现行行为，不必每条都另起“现在，”。
- 改随包 Skill 或 references 时点明主体“随包 Skill” / “the bundled Skill”，写清新增或调整的指引主题及核心适用条件或限制，不抄写具体步骤；原生 SDK 能力声明须有对应操作与后置结果的证据。
- 提及能力限制时，用简短一句话写清核心适用条件或仍不提供的能力，不把实验样本细节抄进日志，也不用“未验证”或 “unverified” 笼统概括已有样本范围；详细验证边界留在随包参考页和开发证据页（验证状态用词见[能力与平台表述](maintaining.md#capability-platform-wording)）。

下列示例取自[时间边界与恢复](architecture.md#时间边界与恢复)和[协议表面和故障行为](architecture.md#协议表面和故障行为)。

| 分类 | 中文 | English |
| --- | --- | --- |
| 变更 / Changed | 将 Codex、Claude Code 和 ZCode 的单次工具调用时限统一设为 30 秒（原先 ZCode 为 60 秒，Codex 与 Claude Code 未显式设置）。 | Unified the per-call timeout across Codex, Claude Code, and ZCode to 30 seconds (previously 60 seconds on ZCode and unset on Codex and Claude Code). |
| 修复 / Fixed | 修复工具调用等待连接时被取消仍可能发出的问题：代理现阻止该调用提交（已提交的调用仍可能执行）。 | Fixed a tool call still being sent if cancelled while waiting for a connection; the proxy now suppresses that call (already submitted calls may still run). |

<a id="changelog-review"></a>
## 审稿

独立审查涉及双语 CHANGELOG 时，逐项对照本批实际 diff 与写作口径，检查是否遗漏用户变化、分类是否恰当、前后行为对比是否准确且简洁、是否未掺入未随版交付的开发实验、Skill 操作步骤或冗余实现细节，并核对两种语言的条件、结果、限制与脱敏边界。静态检查核对版本、日期、分类、条数和无变化标记的位置；两边同时漏记的变化、翻译和隐私语义仍由审查者核实。

<a id="changelog-release-summary"></a>
## 汇总正式摘要

以上一正式制品和当前生产候选为基准，逐批核对用户实际得到的变化，包括从其他 core 改期的功能。多次修改同一功能按最终行为汇总，保留不同流程、兼容性变化和本次移除的旧功能。保留开发历史，补记确实随版交付的遗漏。已撤回、改期或无净影响的候选条目须在交付记录中说明归属，缺证据时暂缓结论。正式版摘要面向终端用户，应按主题合并跨开发批次的同类零散改动，突出主功能与升级影响；辅助排障脚本（如连接检查器）的同类调整应适当归并，避免与核心功能同权平铺。

若同 core 的开发日志曾记有用户变化，而正式版确无净变化，两种语言各自在独立的无变化标记后另起一行写明原因，例如：

```text
No user-visible changes.
<!-- release-net-zero: The candidate feature was withdrawn before release. -->
```

```text
无用户可见变更。
<!-- release-net-zero: 候选功能已在正式交付前撤回。 -->
```

生成器检查注释的位置与格式并从正式副本移除注释。原因是否成立、双语含义和跨 core 归属由维护者核对。

<a id="changelog-release-files"></a>
## 生成与同步正式日志

在开发树按[发布流程](versioning.md#开发候选转为正式版本)整理正式条目后，运行 `node scripts/build-release-changelog.mjs` 生成两份正式副本，再用 `node scripts/build-release-changelog.mjs --check` 只读核验。生成器保留主标题、日期与正式版本正文，省略语言导航、开发版本、仅含开发版本的分组和未发布分组。仅开发条目变化时运行 `--check` 即可。

生产同步前，从 `develop` 转正 PR 合并后在 `origin/develop` 读回并确认的 `SOURCE_COMMIT` 取得干净、完整的开发快照，在快照根目录用该提交的脚本运行 `node scripts/build-release-changelog.mjs --root . --check`。按[生产允许清单](versioning.md#production-content)将同一 SHA 的两份正式副本映射为基于 `origin/main` 的生产同步分支根目录的双语 CHANGELOG。同步分支暂存后核对前两条；在同步分支提交后（发起或更新 `main` 同步 PR 前）可先用同步分支提交 SHA 暂代后两条命令中的 `TARGET_COMMIT` 位置做预检；**PR 合并进 `main` 后**，必须 fetch 并把 `TARGET_COMMIT` 换为 `origin/main` 上的实际合并提交 SHA 重新核对后两条，确认对应比对均退出 0 后才可打 tag 或发布 GitHub Release，缺文件、对象或内容有差异时先处理：

```shell
git --no-lazy-fetch diff --no-ext-diff --no-textconv --exit-code "SOURCE_COMMIT:CHANGELOG.release.md" ":CHANGELOG.md"
git --no-lazy-fetch diff --no-ext-diff --no-textconv --exit-code "SOURCE_COMMIT:CHANGELOG.release.zh-cn.md" ":CHANGELOG.zh-cn.md"
git --no-lazy-fetch diff --no-ext-diff --no-textconv --exit-code "SOURCE_COMMIT:CHANGELOG.release.md" "TARGET_COMMIT:CHANGELOG.md"
git --no-lazy-fetch diff --no-ext-diff --no-textconv --exit-code "SOURCE_COMMIT:CHANGELOG.release.zh-cn.md" "TARGET_COMMIT:CHANGELOG.zh-cn.md"
```

用确切提交 SHA 代入 `SOURCE_COMMIT` 与 `TARGET_COMMIT`。平台交付事件、远端引用和安装副本另行核验。
