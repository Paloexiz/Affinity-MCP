# Affinity MCP 维护文档

这一页面向仓库维护者，说明系统怎么工作、SDK 能力在哪些构建上有证据，以及升级应用后怎样复验。

`docs/` 里的公共技术文档和根目录 `AGENTS.md` 随仓库一起维护。本地专用说明、忽略规则和隐私边界见[文档维护](maintaining.md)；插件的交付范围另按清单和打包方式核对。

日常开发与维护在 `develop` 进行（按授权直接推送或经 PR 合入），候选转正与 `main` 生产同步统一采用两段 PR 流程。现行交付步骤见[版本规则](versioning.md#现行交付方式)，正式发布仍需授权。

## 从哪里开始

| 需要解决的问题 | 阅读入口 |
| --- | --- |
| 安装插件、启用 MCP、连接客户端 | [中文 README](../README.zh-cn.md) / [English README](../README.md) |
| 了解数据处理、使用约定及联系维护者 | [隐私政策](../PRIVACY.zh-cn.md) / [服务条款](../TERMS.zh-cn.md) |
| 开发/正式版本、批次递增及交付检查 | [版本规则](versioning.md) |
| 将开发候选转为正式版本 | [转正与发布流程](versioning.md#开发候选转为正式版本) |
| 判断哪些文件能进入 main 或生产安装包 | [生产文件允许清单](versioning.md#production-content) |
| 查看未发布变化和开发历史 | [中文全量日志](../CHANGELOG.zh-cn.md) / [English full changelog](../CHANGELOG.md) |
| 查看正式版本历史 | [中文正式日志](../CHANGELOG.release.zh-cn.md) / [English release changelog](../CHANGELOG.release.md) |
| 撰写、审阅更新日志及汇总正式摘要 | [写法](changelog.md#changelog-writing) / [审稿](changelog.md#changelog-review) / [正式摘要](changelog.md#changelog-release-summary) |
| 理解职责、数据流、连接生命周期与故障归属 | [架构说明](architecture.md) |
| 查随包 Skill 的操作指引 | [唯一入口与五份参考页](../skills/affinity-mcp/SKILL.md#supported-operations)。创建、改文和数字主体对齐查[文本与排版](../skills/affinity-mcp/references/text-and-typography.md)，图形居中和图文对齐查[视觉对齐](../skills/affinity-mcp/references/page-geometry.md#visual-and-icon-alignment)，再按动作查 SDK 配方 |
| 判断某个 SDK 操作在目标构建上是否有依据 | [SDK 版本与能力索引](sdk/README.md) |
| 查询旧构建的限制及来源 | [3.2.3.4646 历史基线](sdk/3.2.3.4646.md) |
| 查询 3.3.0.4850 Win32 的样本结果 | [构建记录](sdk/3.3.0.4850.md) |
| 查询 3.3.1.4940 MacOS 的批量、排版、SDK入口、基础对象、文件及同步/异步导出样本 | [构建记录](sdk/3.3.1.4940-macos.md) |
| 查询 3.3.3.5004 MacOS 的未链接单框缩高、溢出检测、底边收紧与测高搜索，以及多页 Layout 的单页几何、原生设置、单跨页 RGB 出血导出与单框段尾格式样本 | [构建记录](sdk/3.3.3.5004-macos.md) |
| 查询 3.3.4.5118 MacOS 的文本快照属性（字体度量、`VariableFontBold` 开关与对象、非 RGB 色彩空间与非纯色填充、段尾标记）、等长/变长/跨 run 复合替换以及 `node.enclosures`（空与非空）与 `brushFillInterface.allDescriptors` 读回样本 | [构建记录](sdk/3.3.4.5118-macos.md) |
| 升级应用后补测试、记录一个新的能力 | [SDK 验证与记录方法](sdk/verification.md) |
| 决定文档放哪里、何时更新 | [文档维护](maintaining.md) |
| 会话阅读索引、编辑后的文档与日志提醒及公开文件隐私检查 | [Agent hooks 约定](hooks.md) |

随包指引提供[只读盘点](../skills/affinity-mcp/references/scripting-pitfalls.md#read-only-inventory)、[单框文本快照](../skills/affinity-mcp/references/sdk-verified.md#text-snapshot)和[前后比较](../skills/affinity-mcp/references/scripting-pitfalls.md#compare-snapshots)示例。按任务补齐保护字段，单框示例不覆盖任意混排或链接文本。

## 阅读这些记录时

- 插件版本、MCP 协议日期和 Affinity 应用构建号是三个不同的维度。当前仓库清单为插件 `0.7.0-dev.2`；版本格式和实际交付状态要分开核对。已记录的样本包括 2026-10-08 的 `3.3.0.4850 Win32`，2026-10-19～2026-10-22 的 `3.3.1.4940 MacOS`，2026-12-02、2026-12-05、2026-12-07、2026-12-09 的 `3.3.3.5004 MacOS`，以及 2026-12-18、2026-12-21、2026-12-23、2026-12-24 的 `3.3.4.5118 MacOS`。`3.3.1.4940` 覆盖了注明的批量、查询、撤销、矩形与海报预览、单行文字光学对齐、双框文本流、异步关闭和已有路径画笔用例；`3.3.3.5004` 覆盖了未链接单文本框的已知高度缩框、溢出检测、候选底边收紧与整数高度搜索、Layout 多页跨页的页索引、几何与原生设置核验，以及单跨页 RGB 出血导出与单框段尾格式样本（K-01、L-01）；`3.3.4.5118` 覆盖了文本快照属性、可变粗体对象、非 RGB 色彩空间与渐变/无填充/影线填充、段尾标记与等长/变长/跨 run 复合替换、非空 `node.enclosures` 与 `children` 隔离及 `brushFillInterface.allDescriptors` 读回（M-01～M-08）。这些样本不等于“官方最新版”。具体来源见[版本身份表](sdk/README.md#version-identity)。
- SDK 能力以具体操作、对象和后置状态为单位记录。函数存在、调用没有异常、文本正确、视觉正确、文件保存成功，各自都需要证据。
- 操作配方默认跨系统共用，实测平台只说明证据来自哪个环境；系统差异要有依据，见[表述约束](maintaining.md#capability-platform-wording)。
- [光学对齐样本](sdk/3.3.1.4940-macos.md#optical-alignment)区分三种情况：可以通过 SDK 设置的模式、查过但没找到的自定义规则入口，以及界面编辑后的实际效果。对象边界对齐不等于中文主体对齐。
- [文本流与异步关闭样本](sdk/3.3.1.4940-macos.md#linked-text-flow-and-close)说明：取消链接后全文留在源框，目标框变空；异步关闭直接丢弃未保存内容。不要把取消链接当作撤销链接，也不要指望保存提示会保护用户的工作。
- [SDK入口与行为补测](sdk/3.3.1.4940-macos.md#sdk-availability)区分 4,260 个函数入口和实际成功样本：普通字符插入、四种布尔、值/像素、五种同步导出、异步 PNG 及保存后重开，只在注明范围内通过；异步复制、两个尺寸反例、默认笔刷和未验证项仍然保留。异步 PNG 成功不能推导出其他异步 API 也成功。
- [已有路径画笔补测](sdk/3.3.1.4940-macos.md#existing-path-brush)验证的是：先在界面准备好真实源笔触，再用 SDK 读取、独立克隆、改宽、复用和恢复历史。单字段掩码生效；不能因此把默认工厂、RasterBrush 或预设枚举一并标成可用。
- [导出、保存与复杂文本扩展](sdk/3.3.1.4940-macos.md#layout-export-save)记录了两页与选页导出、透明混排导出、异步保存覆盖后重开、三框跨 spread 排文和已知高度重排；同时也保留了链首断链清空、混排替换丢格式、默认出血范围不足和资源包离线失真的反例。界面转换不算 SDK 转换，包能打开也不等于原图可用。
- [单框缩高与溢出补测](sdk/3.3.3.5004-macos.md#text-frame-fit)验证了通过 `getOverflowInfo().state` 检测溢出、对未链接单框按已知高度缩框及候选底边收紧门禁，同时保留了末尾空段在 0 盒差/0 像素差下仍返回 `Safe` 的负例以及框内边距、首基线、分栏与逐行排文矩形的已查缺口。
- [固定宽度单框的测高补测](sdk/3.3.3.5004-macos.md#integer-height-search)同时检查排文溢出和末行笔画。自然换行与末尾空段两个样本都找到了合适的框高，链接框和绕排超出这次补测范围。
- 版本页里的“样本通过”指该页注明日期的既有实验；[脱敏证据摘要](sdk/evidence/2026-10-08.md)的结论只适用于它记录的样本和观察日期。
- 随包 [Skill](../skills/affinity-mcp/SKILL.md) 和 [SDK reference](../skills/affinity-mcp/references/sdk-verified.md#version-boundaries)把历史记录与 3.3 样本分开；没有新证据的旧案例，需要在目标构建上复验。仓库内容更新了，不代表已安装副本或实时 preamble 已经刷新。

## 分析资料与待办

个人会话分析、原始输入输出和具体工作材料只保留在本地 `.scratch` 归档里，`docs/` 不链接这些资料。可复用的版本差异和验证边界见 [SDK 索引](sdk/README.md) 与 [脱敏证据摘要](sdk/evidence/2026-10-08.md)。

待处理问题和状态由本地 tracker 维护；tracker 不随插件发布，也不是公共文档的证据入口。

本地 Agent 入口见[领域文档约定](agents/domain.md)。
