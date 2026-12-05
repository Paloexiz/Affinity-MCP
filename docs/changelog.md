# 双语更新日志

编辑 `CHANGELOG.md` 或 `CHANGELOG.zh-cn.md` 前必读[写作口径](#changelog-writing)，对照本批实际 diff 逐项核对分类、前后差异与覆盖度。顶部近邻条目只供参考。版本选择和交付顺序见[版本规则](versioning.md)。

<a id="format"></a>
## 格式与日期

按 [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) 的原则逐版归纳用户可见变化。日期分组、双语标题及生成规则按本仓库约定执行。

- 开发树的两份全量日志分别以 `# Affinity MCP Changelog` 和 `# Affinity MCP 更新日志` 开头。二级日期标题按首次实际交付的 UTC 日期倒序排列，格式为 `## YYYY-MM-DD`。同日版本共用日期，三级标题写完整版本号。待交付开发候选放在顶部 `## Unreleased` / `## 未发布` 下，没有候选时省略分组。
- 每版用四级标题按 Added、Changed、Fixed、Deprecated、Removed、Security 排列，对应中文“新增、变更、修复、废弃、移除、安全”。只列有条目的分类。
- 旧版日期缺少证据时可归入 `Date unverified` / “日期待核实”。当前开发候选缺交付证据时保留未发布条目。已日期化的条目缺证据时保留原文并在核验报告中说明。按[日期收尾](versioning.md#development-date-closure)和[历史取证](versioning.md#historical-delivery-evidence)核对事件。正式候选按[发布流程](versioning.md#开发候选转为正式版本)预填计划日期并核实实际日期。
- 已递增版本而无用户可见变化时，在版本下独立写 `No user-visible changes.` / “无用户可见变更。”，省略分类。纯维护批次保留现行版本和日志。历史单日志快照可按[版本检查规则](versioning.md#两类检查)只读核验。

<a id="changelog-writing"></a>
## 写作口径

- 写清升级后用户可见的操作、范围、结果或兼容性，保留影响权限、使用方法或数据安全的条件，避免用“完善”“加强”“优化”代替具体变化。同一流程和结果可合并，不同触发条件或结果分条。即使与软件同批交付，内部测试、CI/hooks 维护、Git 操作、版本治理、文档同步及日志自身的编辑也只记入维护资料或提交说明。私人路径和会话记录留在本地。
- **变更 / Changed** 通常用一句话。小幅文案或样式调整直接点明位置和改动。操作方式、范围或结果改变时，用已核实的前后差异写成中文“原先……，现在……”和英文 `Previously …, and … now …`。**修复 / Fixed** 先写触发场景与原先的异常，中文需要补充修复后行为时另起一句，以“现在，”开头。
- 改随包 Skill 或 references 时点明主体“随包 Skill” / “the bundled Skill”，说明用户按新指引会怎样操作；原生 SDK 能力声明须有对应操作与后置结果的证据。

下列示例取自[随包视觉对齐指引](../skills/affinity-mcp/references/page-geometry.md#visual-and-icon-alignment)和[代理取消行为](architecture.md#协议表面和故障行为)。

| 分类 | 中文 | English |
| --- | --- | --- |
| 变更 / Changed | 原先随包 Skill 没有图标配多行标签的对齐指引，现在要求先选定首行或整块标签作为参照。 | Previously the bundled Skill gave no alignment guidance for icons beside multiline labels, and it now asks users to choose the first line or the whole label as the reference. |
| 修复 / Fixed | 客户端在工具调用等待连接时发送有效取消通知，原调用仍可能被提交。现在，代理会阻止该次调用提交。 | When a client sent a valid cancellation notification while a tool call was waiting for a connection, the call could still be submitted. Now the proxy prevents that call from being submitted. |

<a id="changelog-review"></a>
## 审稿

独立审查涉及双语 CHANGELOG 时，逐项对照本批实际 diff 与写作口径，检查是否遗漏用户变化、分类是否恰当、前后差异句式是否反映真实行为，并核对两种语言的条件、结果、限制与脱敏边界。静态检查核对版本、日期、分类、条数和无变化标记的位置；两边同时漏记的变化、翻译和隐私语义仍由审查者核实。

<a id="changelog-release-summary"></a>
## 汇总正式摘要

以上一正式制品和当前生产候选为基准，逐批核对用户实际得到的变化，包括从其他 core 改期的功能。多次修改同一功能按最终行为汇总，保留不同流程、兼容性变化和本次移除的旧功能。保留开发历史，补记确实随版交付的遗漏。已撤回、改期或无净影响的候选条目须在交付记录中说明归属，缺证据时暂缓结论。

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

生产同步前，从已推送并确认的 `SOURCE_COMMIT` 取得干净、完整的开发快照，在快照根目录用该提交的脚本运行 `node scripts/build-release-changelog.mjs --root . --check`。按[生产允许清单](versioning.md#production-content)将同一 SHA 的两份正式副本映射为生产根目录的双语 CHANGELOG。暂存后和生产提交后各核对一次，以下四次比对均应退出 0，缺文件、对象或内容有差异时先处理再推送：

```shell
git --no-lazy-fetch diff --no-ext-diff --no-textconv --exit-code "SOURCE_COMMIT:CHANGELOG.release.md" ":CHANGELOG.md"
git --no-lazy-fetch diff --no-ext-diff --no-textconv --exit-code "SOURCE_COMMIT:CHANGELOG.release.zh-cn.md" ":CHANGELOG.zh-cn.md"
git --no-lazy-fetch diff --no-ext-diff --no-textconv --exit-code "SOURCE_COMMIT:CHANGELOG.release.md" "TARGET_COMMIT:CHANGELOG.md"
git --no-lazy-fetch diff --no-ext-diff --no-textconv --exit-code "SOURCE_COMMIT:CHANGELOG.release.zh-cn.md" "TARGET_COMMIT:CHANGELOG.zh-cn.md"
```

用确切提交 SHA 代入 `SOURCE_COMMIT` 与 `TARGET_COMMIT`。平台交付事件、远端引用和安装副本另行核验。
