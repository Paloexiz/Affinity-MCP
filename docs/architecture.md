# Affinity MCP 架构说明

本页以仓库中的[代理源码](../skills/affinity-mcp/scripts/affinity-mcp-proxy.mjs)和插件清单为依据；当前插件标识 `0.7.0-dev.2`。工作区改动不等于已发布新版本；SDK 操作在不同构建上的差异见 [SDK 索引](sdk/README.md)。

## 目标和边界

本仓库提供一个插件，让 Codex、ZCode、Claude Code 和 Google Antigravity 经本机的 Node.js 代理访问 Affinity 的 MCP 服务。代理负责传输和消息转发；执行脚本、操作文档、生成预览由 Affinity 应用完成；随包 Skill 向 Agent 提供操作指导。仓库不自己实现文本或版面引擎，也没有逐一实现每个 SDK 方法。依据见[仓库说明](../README.md)、[代理实现](../skills/affinity-mcp/scripts/affinity-mcp-proxy.mjs)和 [Skill](../skills/affinity-mcp/SKILL.md)。

```mermaid
flowchart LR
    U[用户] --> C[Codex / ZCode / Claude Code / Antigravity]
    M[插件清单] -->|启动配置| C
    S[随包 Skill 和 references] -. 操作指导 .-> C
    C <-->|stdio JSON-RPC| P[Node.js 代理进程]
    P <-->|本机 HTTP POST + SSE| A[Affinity MCP 服务]
    A --> J[Affinity JavaScript SDK]
    J --> D[应用内文档与对象]
    A --> R[预览 / SDK 文档 / 脚本库 / hints]
```

图中的代理是独立进程；Affinity MCP 服务和 SDK 由外部应用提供。Skill 不参与消息转发，代理也不会据它强制校验脚本内容。

## 仓库构成

| 文件或目录 | 职责 | 不属于它的职责 |
| --- | --- | --- |
| [`.agents/plugins/marketplace.json`](../.agents/plugins/marketplace.json) | Codex 单插件索引，来源 `./` | 不定义 SDK 能力 |
| [`.codex-plugin/plugin.json`](../.codex-plugin/plugin.json) | Codex 插件元数据、Skill 路径、内联 MCP 启动配置。副标题按[目录展示规范](https://developers.openai.com/plugins/deploy/submission#listing-metadata)限制为 30 字符以内，可选浅色品牌色与白底的对比度至少为 2:1 | 不控制 Affinity 权限 |
| [`.claude-plugin/`](../.claude-plugin/plugin.json) 与 [市场索引](../.claude-plugin/marketplace.json) | Claude Code / ZCode 共用插件描述与版本 | 不保证客户端实际已刷新缓存 |
| [`.mcp.json`](../.mcp.json) | Claude Code / ZCode 共用 stdio 启动配置，各宿主分别解释配置字段 | 宿主时限字段不设置代理的内部计时器 |
| [`.antigravity-plugin/plugin.json`](../.antigravity-plugin/plugin.json) | Antigravity 原生插件清单。安装标识为 `affinity-mcp`，展示名为 **Community Tools for Affinity by Canva**。清单声明随包图标，省略 `skills` 以自动发现默认 `skills/` | 遵循[官方清单 schema](https://antigravity.google/schemas/v1/plugin.json)（`additionalProperties: false`）；不设置策略链接 |
| [`mcp_config.json`](../mcp_config.json) | Antigravity 插件 stdio 启动配置，通过 `${PLUGIN_ROOT}` 定位代理，省略 `cwd` | 不控制 Affinity 权限，也不设置代理内部计时器 |
| [隐私政策](../PRIVACY.zh-cn.md)与[服务条款](../TERMS.zh-cn.md)及英文版 | 随安装树提供数据处理说明、使用约定和公开联系入口；Codex 清单、Claude Code 清单与 ZCode 市场条目各声明对应的 HTTPS 政策链接 | 不替代第三方政策，也不增加 MIT 许可限制；清单 URL 的线上可用性须在发布后核验 |
| [`skills/affinity-mcp/scripts/affinity-mcp-proxy.mjs`](../skills/affinity-mcp/scripts/affinity-mcp-proxy.mjs) | stdin 解析、请求路由、SSE 连接、响应关联、错误转发 | 不校验目标文档、不回滚 SDK 操作、不保存操作结果 |
| [`scripts/affinity-mcp-proxy.test.mjs`](../scripts/affinity-mcp-proxy.test.mjs) | 模拟服务上的进程边界和打包配置回归 | 不证明真实 SDK 操作有效 |
| [`scripts/check-version.mjs`](../scripts/check-version.mjs) 与[回归](../scripts/check-version.test.mjs) | 在显式指定的渠道下检查版本格式、现行声明是否同步，以及可选的 Git 基准增量检查 | 不决定产品影响级别，不发布版本，也不验证宿主缓存或安装渠道切换 |
| [`scripts/set-version.mjs`](../scripts/set-version.mjs) | 按[版本规则](versioning.md#必须同步的位置)以锁目录和回滚保护同步更新四份清单、代理两处声明与三份文档现行版本。市场清单只更新插件条目。撤回未发布的正式候选时还核对转正前的开发提交（见[版本回归](../scripts/check-version.test.mjs)） | 不撰写双语 CHANGELOG，不决定影响级别，也不执行 Git 提交或推送 |
| [`scripts/export-production.mjs`](../scripts/export-production.mjs) 与[回归](../scripts/export-production.test.mjs) | 从已确认的固定开发提交 SHA 按生产允许清单导出干净生产目录，固定 README 版本规则链接并复核允许清单、日志字节与正式版本 | 不读取未提交工作区，不自动同步 `main`、打 tag 或发布 Release |
| [正式版日志生成器](../scripts/build-release-changelog.mjs) | 校验两份全量日志的版本正文。每个版本按[双语日志规定的顺序](changelog.md#format)列出有条目的分类，可跳过空类；重复、倒序和未知分类均会失败。无变化标记与分类互斥。按日期提取正式版本并生成两份副本，开发仓库的默认链接检查也会校验这些副本 | 跨批次的取舍、兼容性影响及翻译含义由维护者复核 |
| [`scripts/check-links.mjs`](../scripts/check-links.mjs)、[回归](../scripts/check-links.test.mjs)及[生产文件清单](../scripts/production-files.json) | 检查 Markdown 引用（含图片）和 GFM 渲染后可见的本地链接。从 HTML 属性中选取链接 `href`、`src`、`xlink:href` 和锚点 `id`、`name`。导出目录另查生产文件集合、安装引用及正式日志字节 | 其他安装文件的内容、开发提交来源与实际运行另行核验 |
| [`scripts/html-tags.mjs`](../scripts/html-tags.mjs) | 解析 HTML 片段或 GFM 渲染结果，通过回调提供开始标签名与属性，识别只含完整注释和空白的 HTML 片段。处理原始 HTML 的 GFM 标签过滤和无脚本模式下的 `noscript` 内容 | 链接目标由链接检查器核验，原生 `h1`–`h6` 是否使日志无效由版本检查器判定 |
| [`skills/affinity-mcp/scripts/affinity-mcp-smoke.mjs`](../skills/affinity-mcp/scripts/affinity-mcp-smoke.mjs) | 指定安装副本后，核对所选清单和启动配置、代理版本、在线发现与 preamble | 不检查整包完整性或宿主 UI 加载的副本，也不验证 SDK 文档操作 |
| [`skills/affinity-mcp/`](../skills/affinity-mcp/SKILL.md) | 单一 Skill 入口按任务组合五份参考页，分别处理文本与排版决策、脚本运行与写入安全、页面几何、预览检查和 SDK 操作配方 | 运行证据仍按应用构建和具体样本核对 |
| [调框高度读回回归](../scripts/text-frame-resize.test.mjs) | 用内存桩运行[随包调框配方](../skills/affinity-mcp/references/sdk-verified.md#text-tool-choice-and-refit)，核对写后高度为有限数且绝对误差严格小于 `1e-7` | 真实应用中的调框、排文和渲染结果见[构建记录](sdk/3.3.3.5004-macos.md#text-frame-fit) |
| [`inspection-preview.mjs`](../skills/affinity-mcp/scripts/inspection-preview.mjs) | 用已导出 PNG 和同次核验的几何生成独立 SVG 检查图，标出完整 Bleed、Trim 与启用的 Margin，以棋盘底显示原图透明区；仅用 Node 内置模块 | 不连接 Affinity、不写工程、不改代理；不是原生辅助线开关或自动印前验收，SVG 的本地渲染与宿主交付另行验证 |
| `docs/` 中的公共技术文档与根目录 `AGENTS.md` | 架构、版本记录、脱敏技术摘要及维护约定 | 仅在开发分支维护，不进入生产安装树；不能引用被 Git 忽略的内容 |
| `assets/sdk-evidence/` | 开发文档和检查图回归使用的公开合成图片、几何夹具，含三框接排、界面文字转换、资源包失真对照、单框溢出显示/隐藏对照、单框整数高度搜索样本、两张 [Layout 三页跨页的 JPEG](sdk/evidence/2026-12-07-layout-page-geometry.md) 与[单跨页 RGB 出血导出 PNG](sdk/3.3.3.5004-macos.md#rgb-bleed-export) | 不属于运行依赖，不进入 `main` 或生产安装包；真实 SDK 样本的适用范围见各证据页，图片不能推导完整功能通过 |
| 本地内部归档 | 原始问题、个人工作材料和实验原始输出 | 保持忽略，不作为 docs 的内容依赖或证据引用 |

开发检查工具随仓提供 [Marked 18.4.0 的 ESM](../scripts/vendor/marked/marked.mjs) 和[许可证](../scripts/vendor/marked/LICENSE)，来源为[上游发布包](https://www.npmjs.com/package/marked/v/18.4.0)。HTML 扫描使用 parse5 分词器，由 parse5-sax-parser 处理命名空间和分词模式。链接检查器从同一模块导入 entities 的解码函数，在固定 README 版本指南链接时识别 HTML 属性中的字符引用。三个包的版本、许可与重建方法见[随仓模块说明](../scripts/vendor/parse5/README.md)。

链接检查跳过未使用的引用定义、普通及转义的方括号、行内和围栏代码示例，以及 `SKILL.md` 开头的 YAML 元数据。Markdown 缩进代码不提供锚点，独立 HTML 文件的缩进标签仍有效。同一 Markdown 容器内的 `textarea` 会隐藏内部锚点，跨段也从结束标签后恢复收集。ATX 和 Setext 标题按出现顺序分配同页唯一片段，重名时从 `-1` 起跳过已占用的后缀。

文本流、光学对齐、路径画笔、跨页排文与溢出对照的配图来自 Affinity 原生 PNG 导出。MCP 渲染的 JPEG 包括[单框整数高度搜索的基线图](sdk/3.3.3.5004-macos.md#integer-height-search)和 [Layout 单页几何的两张跨页图](sdk/3.3.3.5004-macos.md#layout-page-geometry)。各证据页注明构建、配图来源及当时的对象状态，像素比较使用同次采集的基线。

[开发忽略规则](../.gitignore)和[生产忽略模板](../scripts/production.gitignore)都排除本地 tracker 资料及以 `ai-agent-` 开头的临时文件和目录。[回归测试](../scripts/check-links.test.mjs)用 Git 分别验证两套规则，并核对公共文档和资源仍可跟踪。测试夹具的命名和清理见[文档维护](maintaining.md#写法约定)。

本仓库采用单上下文，规模不大；文档按职责分开，代码仍然只有一个代理脚本。详见[领域约定](agents/domain.md)。

政策链接按各宿主的约定分别声明，但都指向同一套随包文件：

| 宿主 | 政策字段与位置 | 规范与边界 |
| --- | --- | --- |
| Codex | `.codex-plugin/plugin.json` 的 `interface.privacyPolicyURL`、`interface.termsOfServiceURL`；支持入口为 `interface.supportURL` | [官方清单字段](https://developers.openai.com/plugins/deploy/submission#listing-metadata)；实际展示由宿主或目录决定。 |
| Claude Code | `.claude-plugin/plugin.json` 顶层的 `privacyPolicyUrl`、`termsOfServiceUrl`、`supportUrl` | [Anthropic 目录字段](https://code.claude.com/docs/en/plugins/manifest-reference#directory-listing-fields)供目录展示，运行时忽略；仅放在插件清单中。`2.1.281` 起校验器认可这些字段，旧版会告警并令严格校验失败。 |
| ZCode | `.claude-plugin/marketplace.json` 的插件条目中使用 `privacyPolicy`、`termsOfService` | ZCode 在目录层读取展示信息，其[解析实现](https://github.com/zai-org/zcode/blob/aac4755666d09fdcd70272fcf063c077a639015f/apps/zcode-cli/packages/adapters/src/plugins/marketplace.ts#L2293)及[目录层决策](https://github.com/zai-org/zcode/blob/aac4755666d09fdcd70272fcf063c077a639015f/docs/adr/0001-store-listing-in-marketplace-catalog.md)与插件清单字段分开；README 继续提供通用入口。 |
| Antigravity | 官方 [plugin.json schema](https://antigravity.google/schemas/v1/plugin.json) 设置 `additionalProperties: false`，未定义隐私或服务条款字段 | [`.antigravity-plugin/plugin.json`](../.antigravity-plugin/plugin.json) 保留 `homepage`、`repository` 与作者链接；随安装树分发的隐私政策、服务条款和 README 作为通用入口。 |

共用市场保留 ZCode 的图标、翻译和政策扩展。Claude Code 把这些目录扩展视为未知字段并忽略：普通校验可以带告警通过，`--strict` 会把告警视为失败；这不等于政策文件缺失或运行时不兼容。[未知字段与校验规则](https://code.claude.com/docs/en/plugins/manifest-reference#unrecognized-fields)。

运行代理和连接检查器都在 `skills/affinity-mcp/scripts/`；根目录 `scripts/` 保留代理测试、版本检查和文档 hooks 等维护工具。插件只支持完整安装：Skill 虽带运行资源，MCP 注册与启动仍由 Plugin 清单负责，单独安装 Skill 不会注册服务。安装方法见[安装说明](../README.zh-cn.md#安装)和 [Skill 入口](../skills/affinity-mcp/SKILL.md)。

正式交付按[转正与发布流程](versioning.md#开发候选转为正式版本)走两段 PR（先经 `develop` 转正 PR 合入并确认合并提交，再从该提交按[生产文件允许清单](versioning.md#production-content)导出允许文件并经同步 PR 合入 `main`）；不要直接从 `develop` 向 `main` 提 PR，开发维护资源留在 `develop`，不能整个复制过去。渠道和交付边界见[版本规则](versioning.md)。

## 连接和一次请求

1. 客户端按插件清单启动 `node skills/affinity-mcp/scripts/affinity-mcp-proxy.mjs`。Codex 以插件目录为 `cwd`；Claude Code / ZCode 共用配置通过 `${CLAUDE_PLUGIN_ROOT}` 定位脚本；Antigravity 通过 [`mcp_config.json`](../mcp_config.json) 中的 `${PLUGIN_ROOT}` 定位脚本并省略 `cwd`（Antigravity 在 `args`、`cwd` 和自定义 `env` 值中展开 `${PLUGIN_ROOT}`，不在 `command` 中展开）。参见 [Codex 清单](../.codex-plugin/plugin.json)、[共用配置](../.mcp.json)和 [Antigravity 配置](../mcp_config.json)。
2. `initialize` 和 `ping` 由代理在本地直接回答。默认模式下，上游尚未就绪时，普通 `tools/list` 也在本地返回，首次有效 `tools/call` 才触发建连。显式在线发现和分页可以提前建连。并发请求共用同一代理进程的握手，各进程独立持有连接。
3. 代理将 `AFFINITY_MCP_BASE_URL` 的路径视为目录，在其下向 `sse` 发起 GET。例如，基址路径 `/prefix` 与 `/prefix/` 都请求 `/prefix/sse`。收到 `endpoint` 事件后，代理将 `message` 解析为该目录下的 `/prefix/message`，而 `/message` 从站点根目录解析。只有查询串或片段的端点沿用配置中的原路径，例如基址路径为 `/prefix` 时，`?session=one` 指向 `/prefix?session=one`。空白地址和跨源地址在 endpoint 阶段被拒绝。代理只向已确认的非空同源地址发送 `initialize`，检查必需结果字段和选定的上游协议，校验通过才发送 `notifications/initialized`。
4. 每次向上游发请求，代理都分配新的内部 ID，记在内存的 `pending` Map；请求经 HTTP POST 发出，结果从 SSE 返回。代理先区分上游的请求、通知和响应；只有有效响应能按内部 ID 完成对应 Promise，再用客户端原来的请求 ID 返回结果。上游请求用另一套 ID 关联，不会消费同 ID 的 `pending` 记录。
5. `tools/call` 的工具名、参数和结果都原样转发，结果中可能包含文本、图像和 `isError`。代理不会把脚本输出解读成业务成功，也没有串行执行队列，客户端并发请求会重叠等待。以上五步的实现见[代理实现](../skills/affinity-mcp/scripts/affinity-mcp-proxy.mjs)。

```mermaid
sequenceDiagram
    participant C as 客户端
    participant P as Node 代理
    participant A as Affinity MCP
    C->>P: initialize
    P-->>C: 本地插件信息
    C->>P: tools/list（默认模式，未连接，无 cursor）
    P-->>C: 随包目录
    C->>P: tools/call
    opt 尚未连接
        P->>A: GET /sse
        A-->>P: SSE endpoint
        P->>A: POST initialize
        A-->>P: SSE response
        P->>A: POST notifications/initialized
    end
    P->>A: POST tools/call，内部 ID
    A-->>P: SSE result，内部 ID
    P-->>C: result，客户端 ID
```

客户端默认换行分隔 JSON，也兼容旧的 `Content-Length` 帧。首次输入先把 c/C 开头的候选头暂存；只有完整 CRLF 头存在独立、非负十进制 `Content-Length` 行（其他字段名或值中的同名文本不算），才进入旧帧模式，body 长度也只从该字段读取。确认允许大小写、`Content-Type` 前置和附加头字段；候选出现非头行或完整头缺合法长度时，原缓冲按换行 JSON 处理，确认后输入/输出模式固定。输入是合法旧帧头但 body 未收全时，代理继续等待，不当作坏 JSON。日志输出到 stderr。MCP `2025-11-25` 标准 stdio 用换行分隔；当前代理对 Affinity 仍用独立 SSE 端点加 POST 的旧式 HTTP+SSE，不能因配置协议日期较新就称其为 Streamable HTTP 实现。[MCP transport 规范](https://modelcontextprotocol.io/specification/2025-11-25/basic/transports)。

客户端输入按 UTF-8 原始字节计量：换行 JSON 每条最多 16 MiB，不含结尾 LF；旧帧 body 最多 16 MiB，头最多 16 KiB，包含结尾的 CRLFCRLF。多条消息各自计算。首次输入以 c/C 开头，前 16 KiB 用完仍是未结束的候选头时，下一字节按头上限处理。任一超限时代理停止读取 stdin、中止正在建立的上游连接，向 stderr 输出固定诊断，等已排队的输出写完后以非零状态退出；旧帧声明的 body 超限时，收到完整头后立即退出，不等待 body。这些输入上限不约束 Affinity 返回的预览输出。

SSE 流按 LF、CRLF 或裸 CR 分行：遇 CR 立即结束当前行，紧随的 LF（即使落在下一分片）只作同一行结束符被消费；解码按 UTF-8 流式进行。非空行以第一个冒号拆字段名和值，值首单个 ASCII 空格移除；无冒号时整行作字段名、值为空。字段名精确匹配 `event` 或 `data`：裸 `event` 清空事件类型，裸 `data` 和 `data:` 都追加换行；注释和其他字段忽略。多行 `data` 用换行连接；只有空行触发事件派发，EOF 不补发未以空行结束的事件。参见 [WHATWG 事件流格式](https://html.spec.whatwg.org/multipage/server-sent-events.html#parsing-an-event-stream)。

## 协议表面和故障行为

下表“实现依据”列的“代理实现”均指[代理实现](../skills/affinity-mcp/scripts/affinity-mcp-proxy.mjs)；MCP 规范链接逐行给出。

| 请求或事件 | 当前行为 | 实现依据 |
| --- | --- | --- |
| `initialize` | 客户端侧支持 `2025-11-25`。客户端请求其他字符串时，代理返回自己支持的版本，由客户端决定是否继续；protocolVersion 缺失或不是字符串时返回 `-32602`。这一步只在本地完成协商，不会连接 Affinity。 | 代理实现的 CLIENT_PROTOCOL_VERSION 与 initialize 分支；[MCP 版本协商](https://modelcontextprotocol.io/specification/2025-11-25/basic/lifecycle#version-negotiation) |
| `tools/list` | 省略 cursor、尚未连接且使用默认模式时返回随包的 11 个工具。其他情况走在线发现。cursor 必须是字符串，允许空串。若请求 ID 已被等待建连的请求或进行中的在线 `tools/list` 占用，返回 `-32600`。在线每页移除各工具对象型 `_meta` 中的 `timeoutMs`，按下文规则补充只读标记，保留其余字段和 `nextCursor`。在线首页失败时记录降级诊断并返回随包目录，提供 cursor 后失败直接报错。 | 代理实现 |
| `tools/call` | name 必须是字符串；arguments 若提供必须是对象，省略时按空对象处理。校验通过后才确保连接；若请求 ID 已被等待建连的请求或进行中的在线 `tools/list` 占用，返回 `-32600`。已经提交的调用不会自动重放。 | 代理实现 |
| `resources/list`、`prompts/list` | 都返回空列表；SDK 文档需经由工具读取。 | 代理实现 |
| `notifications/cancelled` | 合法通知按原客户端 ID 取消等待建连的请求或尚未返回的在线列表。取消后不回包，也不降级。最后一个等待者取消时中止该次握手。已经发出的列表请求自行结束，不关闭共享连接。已尝试提交的工具调用仍会报告结果，取消不保证回滚。 | 代理实现 |
| 其他通知 | 客户端通知只要具有合法的 JSON-RPC 外壳且没有 id，就被忽略：不产生响应，也不触发连接；上游的 `notifications/initialized` 由代理自行发送。 | 代理实现 |
| 上游请求/通知 | 有有效端点时，代理回复上游 `ping`，对未知请求返回 `-32601`，对无效 params 返回 `-32602`。收到需要回复的请求时若尚无端点，连接以 endpoint 阶段失败。合法通知忽略。回复通过 POST 发出，不阻塞 SSE 上的业务响应，也不创建 pending。 | 代理实现；[MCP 双向 ping](https://modelcontextprotocol.io/specification/2025-11-25/basic/utilities/ping) |
| 上游消息校验 | 收到无效 JSON-RPC 外壳，或命中 pending 的响应本身无效时，按 SSE 协议故障处理，拒绝当前连接上的全部 pending。响应必须恰好含一个对象 result 或一个合法 error，不能在没有结果时以成功结束。 | 代理实现；[MCP 消息规范](https://modelcontextprotocol.io/specification/2025-11-25/basic/index) |
| 上游初始化结果 | protocolVersion 须为字符串；capabilities 与 serverInfo 须为非 null、非数组对象；serverInfo.name/version 须为字符串；返回协议须等于配置选定的上游版本。失败归入 upstream/initialize/not_submitted，代理关闭连接，不发送 initialized，也不进入业务；无 cursor 的发现仍按既有规则降级。 | 代理实现；[MCP InitializeResult](https://modelcontextprotocol.io/specification/2025-11-25/schema#initializeresult) |
| 断开 SSE | 流结束或出错时，代理清空端点，拒绝当前连接的 pending，并中止该连接仍在等待的 HTTP 请求。发送初始化通知和回复上游请求时必须有本次连接的有效端点。初始化通知完成后再次检查连接，之后独立的新请求可以重新建立连接。 | 代理实现 |
| stdin EOF、SIGINT、SIGTERM | 关闭连接、清理 pending，然后退出。 | 代理实现 |
| 迟到响应 | 响应 ID 已不在 pending 中就不再交付；代理也不会因为这个响应去取消应用里已经在跑的脚本。 | 代理实现 |
| 未知方法或坏输入 | 未知方法返回 `-32601`，坏 JSON 返回 `-32700`，无效 JSON-RPC 或请求 ID 返回 `-32600`。ID 只接受字符串或整数；显式 null 不按通知处理，非法 ID 不回显。请求的 params 若提供，必须是非 null、非数组的对象；params 或方法参数类型错误时，用原 ID 返回 `-32602`，且不连接上游。 | 代理实现；[MCP 消息规范](https://modelcontextprotocol.io/specification/2025-11-25/basic/index) |
| 传输/上游异常 | 统一包装为 `-32603`。错误消息和 error.data 区分 connect、endpoint、post、response、sse、upstream 阶段，保留 cause/outcome；已知方法时带 method。本地输入和未知方法错误不保证带 data。只有 connect 失败才建议检查应用和 MCP 设置。 | 代理实现的 failure 与 handleMessage |

代理读取 `AFFINITY_MCP_DISCOVERY`，只接受默认值 `local` 和 `online`，其他值会导致启动失败。自定义端口和协议不改变发现模式。未连接时，`local` 首页不发起或等待握手，也不在后台刷新。需要在启动时发现新工具的客户端可选 `online`。两种模式都允许在线分页和已连接时重新查询。

随包目录只用于发现工具。实际能力以在线 `tools/list` 和 SDK topics 为准。`initialize`、`ping` 和本地目录都不能证明连接健康，正常本地发现不会输出降级诊断。切换到 `online` 后，首页在线发现失败仍可使用随包目录。

随包目录只为 `list_sdk_documentation`、`read_sdk_documentation_topic`、`render_selection` 和 `render_spread` 声明 `annotations.readOnlyHint: true`。在线目录各页按同一名单补齐缺失的标记。上游已设置 `readOnlyHint`、明确声明 `destructiveHint: true`、提供非对象型 `annotations` 或提供非布尔型提示时，代理保留原声明。代理不会给 `execute_script` 添加只读标记。客户端根据自身策略决定是否审批，预览仍会返回文档图像。

客户端支持版本与 `AFFINITY_MCP_PROTOCOL_VERSION` 是两个设置：后者决定代理发给 Affinity、并愿接受的上游初始化版本，客户端请求覆盖不了；两段协商可用不同版本。上游选其他版本不算服务器违规，只是代理没有接受该版本的兼容依据，会明确失败。空 capabilities 和扩展字段仍允许，serverInfo 不限厂商或版本格式。这里只校验必需字段，声明版本不等于认证全部可选 MCP 能力。[MCP 版本协商](https://modelcontextprotocol.io/specification/2025-11-25/basic/lifecycle#version-negotiation)。

## 时间边界与恢复

| 等待阶段 | 配置或实现值 | 范围 |
| --- | --- | --- |
| 需要建连的请求 | 默认共 29,000 ms | 每个请求从开始等待连接计时。建连消耗从该请求的总时限扣除，剩余时间用于工具调用或在线发现。 |
| 共享握手 | 默认共 10,000 ms | GET `/sse`、等待 endpoint、上游 `initialize` 和 `notifications/initialized` 共用截止时间。后来加入的请求不会延长握手。 |
| 等待 endpoint | 最多 5,000 ms | 还受剩余握手时间限制。首个可解析的非空同源端点唤醒共享握手，后续同源端点用于接下来的 POST。成功、流错、中止或超时均释放计时器和监听器。 |
| 仅用于工具发现的连接空闲 | 30,000 ms | 每页发现结束后，连接空闲才开始计时。到期只关闭上游 SSE，保留 stdio 进程。与建连、请求超时分别计时。 |
| 复用连接的请求 | 默认 30,000 ms | 从注册 pending 开始。超时时 POST 未结束归因 post 阶段，否则归因 response 阶段。 |
| 单个 POST | 对应请求的剩余时限 | 与连接 AbortSignal 合并，握手期间的初始化请求和通知使用握手剩余时间。 |

代理从进程环境读取 `AFFINITY_MCP_REQUEST_TIMEOUT_MS`，接受 100 至 300,000 之间的整数毫秒数，默认 30,000。空值、非整数和越界值会使代理在启动时报错退出，stderr 省略配置值。修改环境变量后需重启代理。

设配置值为 T 毫秒。需要建连时，[代理](../skills/affinity-mcp/scripts/affinity-mcp-proxy.mjs)从 T 中预留 10%（向下取整，最多 1,000 毫秒）用于回传结果。握手最多使用 T 的 60%（向下取整，最多 10,000 毫秒）。已经在线的调用仍可使用完整的 T。代理不知道客户端实际还剩多少时间，增大 T 不会延长宿主时限。

每条新连接单独判断是否只用于发现。`tools/list` 的下一页会暂停回收，即使上一页返回了 `nextCursor`，客户端放弃翻页也不会让连接一直保留。若翻页间隔超过空闲时限，代理会按需重连并原样转发 cursor。上游若拒绝该 cursor，仍按分页错误返回。首页降级或分页失败后，仍在线的空闲发现连接也会回收。

有效的 `tools/call` 从等待连接时起就暂停回收。提交前取消的调用不会让连接永久保留。一旦尝试提交，整条连接都不再参与发现回收，即使调用失败或之后再次列出工具。握手、并发请求和未结束的 POST（包括上游请求的回复）都受保护。断线或退出时清除计时器，旧连接迟到的回调不能关闭新连接。重连沿用下文的 preamble 要求，代理不会自动查阅 SDK 或重放工具调用。

宿主按各自的配置决定等待时间。

| 宿主 | 宿主等待范围 |
| --- | --- |
| ZCode v4.0.0 | 共用配置的服务器级 `timeoutMs: 30000` 让建连和首次 `tools/list` 各有 30 秒等待时间，工具调用也使用该值。ZCode 原本允许有效的工具级 `_meta.timeoutMs` 覆盖服务器级时限；代理会从在线目录各页的工具元数据中移除该字段，11 个备用工具也不提供该字段。见[共用配置](../.mcp.json)、[插件解析](https://github.com/zai-org/zcode/blob/a4b4445141eb7d3b3e99eada9292775383bfc44e/apps/zcode-cli/packages/adapters/src/plugins/mcp.ts#L215-L225)、[连接与发现](https://github.com/zai-org/zcode/blob/a4b4445141eb7d3b3e99eada9292775383bfc44e/apps/zcode-cli/packages/adapters/src/mcp/index.ts#L1924-L1946)和[工具描述](https://github.com/zai-org/zcode/blob/a4b4445141eb7d3b3e99eada9292775383bfc44e/apps/zcode-cli/packages/adapters/src/mcp/descriptor.ts#L30-L34)。 |
| Claude Code 2.1.281 | 共用配置的服务器级 `timeout: 30000` 将工具调用时限设为 30 秒，优先于宿主环境变量 `MCP_TOOL_TIMEOUT`。服务器启动等待由 `MCP_TIMEOUT` 单独控制。见 [Anthropic 的工具调用时限](https://code.claude.com/docs/en/mcp#time-limits-on-mcp-tool-calls)。 |
| Codex | [内联清单](../.codex-plugin/plugin.json)的 `tool_timeout_sec: 30` 将工具调用时限设为 30 秒；服务器启动等待另计。见 [Codex MCP 配置](https://developers.openai.com/codex/mcp/#other-configuration-options)。 |
| Google Antigravity | [`mcp_config.json`](../mcp_config.json) 的 `timeoutSeconds: 30` 将连接服务器并首次列出工具的合计上限与每次工具调用上限都设为 30 秒（取代默认 300 秒建连发现与 180 秒单次调用）。该配置只控制宿主等待上限，不修改代理的握手和请求时限。见 [Antigravity MCP 超时说明](https://antigravity.google/docs/mcp#mcp-server-timeouts)。 |

这些宿主时限不改变代理的 pending、POST 计时器及其环境变量覆盖；宿主计时器与代理内部计时器各自独立计时。连接检查器有独立的总时限和单次 RPC 时限，不由上述宿主字段设置。宿主等待超时也不表示应用中的操作已取消或回滚。

请求结果以先到达的终止事件为准：SSE 成功或上游错误可以在 POST 还在等待时完成请求；之后即使 POST 报错，该错误仍会被观察到，但不改变已经交付的结果。等待超时会移除 pending，此后的迟到成功或错误一律丢弃，不补发第二次响应。SSE 解析失败或断线会拒绝当前 pending，后续新请求可以重新连接。

工具一旦尝试提交，之后的传输失败或上游错误都保守记为 outcome=unknown，此时按下文恢复适用的连接前提与目标身份，再读回文档的实际状态。not_submitted 只表示本次业务工具没有提交（例如建连或初始化失败），不能据此推断历史操作状态。客户端取消只能阻止尚在本地等待连接的调用提交；代理不会取消或回滚应用里已在运行的脚本。

上游请求的回复如果 POST 失败，代理会关闭它所属的连接，并拒绝尚未完成的 pending。后续清理保留最先观察到的连接故障，已经交付的结果不会再补一次响应。退役连接上的异步错误只影响原连接。

握手期间，代理收到初始化响应、准备校验结果字段时，会先检查流上是否已经记录故障。例如同一次读取中先收到初始化结果、随后收到空端点，等待工具调用的一方会得到 `endpoint` 错误和 `not_submitted`，初始化通知与工具请求都不会发出。

同一 stdio 进程里，上游 SSE 重连不会向宿主重新发送初始化说明。每次新的 Affinity 上游连接或 preamble 拒绝后，Agent 都须重新读取 preamble 并仅读取当前脚本所需的受影响 SDK 主题，在调用受约束原生接口或写入 struct 字段前核对参数范围。UUID 失效时要重新识别目标。写入已尝试提交且 `outcome=unknown` 本身不能证明重连。以上条件可同时成立，应先恢复适用的连接前提和目标身份，再把实际后态与原基线和预期结果比对。空回包、截断、`isError=false` 但正文含 `Error:` 也要核实后态。原脚本仍可能运行时，一次读回没有变化不能证明写入缺失。只补做能证明缺失的部分，身份或结果仍有歧义就停止，禁止盲重放。[Skill 恢复要求](../skills/affinity-mcp/SKILL.md)、[版本样本的错误边界](sdk/3.3.0.4850.md#errors)。

## 运行和状态归属

| 状态 | 所有者及寿命 |
| --- | --- |
| 连接、endpoint、内部请求 ID、pending | 代理进程内存；关闭连接会清理 pending/endpoint，不把请求落盘 |
| 当前文档、spread、节点、撤销历史、保存状态 | Affinity 应用；网络断开不证明操作已取消 |
| 当前工具目录、安装 Skill 副本、输出截断和图像附件处理 | 客户端/宿主；须与仓库内容分别核对 |
| 文件访问、脚本网络、脚本库、hint/AI 权限 | Affinity 设置及用户授权；不是代理传输本身提供的权限 |

依据见[代理内存字段及关闭逻辑](../skills/affinity-mcp/scripts/affinity-mcp-proxy.mjs)、[运行边界 reference](../skills/affinity-mcp/references/scripting-pitfalls.md)和[权限说明](../skills/affinity-mcp/SKILL.md)。代理拒绝重定向并检查 endpoint 同源；但源码既无认证配置，也无脚本授权判定，默认部署是同机 localhost。把 BASE_URL 改成远程地址需另行评估，不能据本页得出远程部署可用。

## 验证覆盖与维护入口

开发参与平台包括 Windows、macOS 和 Linux；维护工具不能依赖个人机器路径，也不能只提供单一平台命令。[文档 hooks](hooks.md)采用跨平台 Node.js 实现，分别提供 PowerShell 和 POSIX 入口；启动时提供按任务阅读的索引并检查公开文本隐私，编辑事件按目标路径分别限频提示维护文档或版本与日志。跨平台验证命令及宿主覆盖边界见该页。

版本检查使用 Node.js 内置模块和[仓库随附的解析器](#仓库构成)，可离线运行。静态模式核对四份清单（Codex、Claude Code/ZCode、共用市场条目和 Antigravity）及代理两处声明；开发渠道还要求文档四处身份完整一致。开发树若采用正式格式且有 `docs/`，也须同样完整同步；生产树可省略该目录。

开发与正式渠道共用 Markdown 标题解析。现行版本须恰好匹配一个顶层条目，待交付候选在“未发布”下，已交付版本在日期分组里。开发渠道还按[版本规则](versioning.md#两类检查)核对现行版本标题的源码写法和双语分组名称。围栏代码中的示例标题不参与版本计数或双语结构比较。对已交付的开发版本和正式候选，检查器还核对日期日历有效性，但不确认实际发布事件。为只读核验旧树，检查器保留旧式日志标题的稳定版本检查；当前日志用日期分组和对应语言分类。

版本检查的静态模式不调用 Git。开发渠道的增量检查须同时指定 `--from` 与 `--stable`，正式渠道只指定 `--from`。增量检查要求 Git 2.45 及以上，用本地提交核对基准声明和版本递增。Git 调用以参数数组传入并带全局 `--no-replace-objects` 与 `--no-lazy-fetch`：以非递归 `ls-tree -z` 检查基准提交树中全部清单（`.codex-plugin/plugin.json`、`.claude-plugin/plugin.json`、`.claude-plugin/marketplace.json` 及存在时的 `.antigravity-plugin/plugin.json`）和代理路径的常规文件 blob（`100644`/`100755`），若目标路径为目录、符号链接等非常规条目直接失败；不存在 `.antigravity-plugin/plugin.json` 的历史基准按旧版三清单校验，存在该路径则必须读取并校验该清单，缺 blob、JSON 损坏或版本不一致都直接失败，不隐式取远端对象；旧版 Git 不支持这些选项也直接失败。检查失败不输出原始错误，也不自动 fetch、升级 Git 或更改引用。


没有待交付内容时，省略英文 `Unreleased` / 中文“未发布”分组。检查器仍兼容历史空分组、中文标题和旧式 `[Unreleased]`，但拒绝重复分组。回归在开发与正式渠道下验证省略该分组的 LF/CRLF 日志及实际 CLI，并继续拒绝缺失日期、无效日期和重复版本条目。

根目录 `CHANGELOG.md` 用英文，`CHANGELOG.zh-cn.md` 用简体中文。中文日志存在时，检查器逐项对照日期、版本、分类、各分类条数，以及独立成行的“无用户可见变更。”与英文对应标记的位置。正式渠道会拒绝任一日志中以“当前开发候选：”开头的旧声明。独立注释块和引用定义中出现同样的文字时，仍按注释和定义处理。回归覆盖两个渠道、一侧漏标及标记跨版本错位。内容遗漏和翻译语义由人工核对。历史单日志快照仍可只读核验，完整插件安装夹具保留两份日志。

正式格式回归还覆盖三种情况：开发树文档声明不一致、缺少部分必需文档、生产树整体省略 `docs/`。这样 `develop` 转正与随后同步的生产树可复用同一套正式检查，不放松版本、日期或增量约束。

测试覆盖序号超过 9、跳号或倒退、切换目标后重置、基准缺失或不一致、单处版本遗漏及当前树缺少 Antigravity 清单。无远端临时仓库通过实际 CLI 验证未提交稳定候选的静态与增量检查，也验证缺失、版本错误、重复或无效日期日志条目会失败。历史基准只允许旧根目录或新 Skill 目录有一个代理入口，零个或两个都失败；当前文件系统仍只读新入口。缺少 `.antigravity-plugin/plugin.json` 的旧提交按三清单核对；包含独立 Antigravity 清单 blob 的基准核对全部六处身份，并通过真实部分克隆分别验证缺代理 blob 与仅缺 Antigravity 清单 blob 时均失败且不发生 fetch，pack 与本地对象集合保持不变。这些检查不能替代业务影响判断、实际交付证据或真实安装验收。检查方法见[两类检查](versioning.md#两类检查)。下文回归的实现均见[测试实现](../scripts/affinity-mcp-proxy.test.mjs)。

当前的测试命令是 `node scripts/affinity-mcp-proxy.test.mjs`。测试用本地模拟服务和真实子进程，覆盖两种帧格式、UTF-8 字节级拆分、同次输入多条消息、坏 JSON 恢复、通知不回包、分页、文本与图像透传、HTTP 503、配置默认值/边界/非法值、连接与 endpoint 等待、初始化与通知等待、POST 与 SSE 延迟竞态、迟到响应不重复、异常 SSE、断开不重放与重连、EOF、两段握手的版本与清单一致性，以及含空格、中文和字面美元符号的安装路径。安装目录身份按解析符号链接后的真实路径比较。关闭后检查完整响应集合和残留缓冲，避免漏掉迟到或额外回包。

发现回归在代理子进程中推进模拟时钟，通过模拟服务核对本地首页零建连、共享握手的最后一个等待者取消、同 ID 新请求、建连和首调的总时限、在线分页、SSE 先于 POST 完成、发现回收及业务连接复用。

连接检查器仅对自己启动的代理强制设置 `AFFINITY_MCP_DISCOVERY=online`。它在初始化时用 `_meta["affinity-mcp/compareCatalog"]` 请求代理返回发现模式与随包目录。若代理报告本地模式，检查失败。检查器汇总在线分页，按工具名比较描述和输入结构，忽略工具顺序和其他元数据。目录差异或重名使 `catalogMatchesStatic` 为 `false`，不单独判失败。旧代理未提供目录时为 `null`。检查仍要求实际读取 preamble 并拒绝降级。

上游边界的回归还覆盖同 ID 的 ping 与未知请求、通知保持静默、回复 POST 延迟或失败、旧连接回复结束后的重连，以及结果缺失或冲突、非法 error 形状。扩展错误字段会继续作为上游错误诊断透传。回复内容要等模拟服务完整读取并记录 HTTP body 之后再核对；业务 SSE 返回不能代替这个完成事件。在普通换行入口的测试里，还会扣住回复 body，确认业务 stdout 先到，再放行并核对恰好一条回复；最小超时用例只复用完成事件，不增加这道门闩。

回复 POST 的两种终态顺序分别受控。第一种：完整 body 已到但 HTTP 响应未放行时，业务 SSE 必须先完成；随后放行 503，并等代理关闭所属 SSE 才发下一个请求。第二种：不发业务成功 SSE，让回复的 HTTP 503 先终止请求，再核对原因和后续重连。旧连接迟到处理仍保留，但定时器不能证明跨连接处理顺序精确。等子进程关闭、服务停止收新请求、已接收 HTTP handler 排空后，测试按连接和 ID 排序，结构化比较上游回复完整集合；不限 JSON 字段顺序，但拒绝漏答、重复答、通知误答和未知 ID。失败清理同样释放门闩并等子进程退出。

初始化结果的回归在两种 stdio 格式下，覆盖必需字段缺失、类型非法和返回协议不匹配；三套启动配置与 timeout 边界都使用有代表性的负例。并发调用共用一个失败握手时，测试会检查：没有 initialized，也没有业务提交；固定诊断不回显非法字段；之后的独立调用能重新连接。合法的最小字段、空 capabilities 和扩展信息仍然可以通过。三套连接检查配置都会拒绝持续的坏握手，也会拒绝“发现降级后重新连接、读到合法 preamble”的假在线结果。

SSE 回归覆盖 LF、裸 CR、跨读取边界的 CRLF、混合行结束符、默认及显式 message 事件、多行 data、中文 UTF-8 字节级拆分，以及 EOF 丢弃未完成事件。字段回归通过普通 CLI 检查裸 `event`、`event:` 和 `event: ` 重置后的响应、注释与相似字段名被忽略，以及只移除一个 ASCII 空格。透明 JSON 解析观察器把解析委托给原生实现并记录专属样本，验证裸 `data`、`data:`、`data: ` 各自追加一个换行。末尾 CR 后的 LF 要等初始化 POST 才发送，以验证 CR 能及时派发 endpoint；中文后半段字节要等观察器确认同一解码实例收到前半段才继续发送。观察器只委托原生解码并报告输入，不改变生产解析逻辑；已有并发、超时和恢复用例仍通过普通 CLI 验证。

客户端输入的回归在两种帧格式下逐条比较完整响应，覆盖非法的 ID、params、工具名或 arguments、cursor，也覆盖合法的字符串或整数 ID、扩展字段、通知静默和后续请求恢复。被拒绝的输入不会连接或提交到上游；空串 cursor 会原样透传，失败时也不降级；省略 arguments 时仍按对象处理。

初始模式识别和旧帧长度读取还覆盖这些情况：第一条输入是 c/C 开头的坏 JSON、出现像头部的坏输入后如何恢复、旧头的大小写、顺序、水平空白与附加字段、附加字段名称或值中的同名长度文本、字段值内的 U+2028/U+2029，以及头名称、冒号、长度、CR/LF、空行和中文 body 内部的分片。测试 IPC 观察器要等实际 stdin handler 收到前一段后才放行后一段；它检查完整回包格式、回包次数以及上游连接为零，同时保留普通直接 CLI 的对照。

[可选连接检查](../skills/affinity-mcp/scripts/affinity-mcp-smoke.mjs)独立于普通回归，使用选定安装副本的 Codex 配置、共用启动配置（`shared`）或 Antigravity 配置（`antigravity`），只执行初始化、分页发现和读取 preamble。检查器核对所选清单、启动配置和代理版本一致性，拒绝不受支持的代理路径、禁用配置（清单或服务器条目 `disabled: true`、非法 `disabled` 类型、`enabled` 非缺省/`true`、`type` 非缺省/`"stdio"`）、本地配置混用远程 `url`/`serverUrl` 以及缺少所选清单的单独 Skill；它不核对完整安装文件集合或文件完整性。代理回归从生产允许清单读取源文件和目标路径，复制两份正式日志及生产 `.gitignore`，将双语 README 的版本说明链接固定到测试检出的提交。运行前核对夹具的完整文件集合、安装引用及两份日志的字节，再从另一工作目录运行夹具的检查器，核对插件版本和代理 hash。临时目录在创建时取得清理保护，建立失败和测试结束时都会释放。

检查器按所选启动配置定位代理。Codex 的相对脚本路径要求清单显式指定 `cwd`。该目录须能按文件系统的实际路径进入，并指向插件根目录。省略 `cwd` 时须提供完整的绝对脚本路径。共用配置通过 `${CLAUDE_PLUGIN_ROOT}` 或完整的绝对路径定位脚本，子进程沿用调用者工作目录。共用检查只接受省略 `cwd` 或写成 `.` 的配置。Antigravity 检查读取 `.antigravity-plugin/plugin.json` 与 `mcp_config.json`，只在 `args`、`cwd` 和自定义 `env` 值中展开 `${PLUGIN_ROOT}`，禁止在 `command` 中展开或交叉使用 `${CLAUDE_PLUGIN_ROOT}`，并保留路径里的字面 `$`；随包配置省略 `cwd` 以支持从安装目录外启动，若显式指定 `cwd` 则只接受展开后实际指向安装根目录的绝对路径，且仅接受随包代理路径 `skills/affinity-mcp/scripts/affinity-mcp-proxy.mjs`。Windows 上，以单个路径分隔符开头、没有盘符的路径仍依赖当前驱动器。Codex 与 shared 配置保留对当前及旧版代理布局的兼容。检查器核对安装目录的文件系统身份。布局中的路径分量只有大小写差异时，两个拼写须指向同一目录或文件。检查器按配置中的拼写把脚本参数传给 Node，随包 ES 模块的入口使用 `.mjs` 后缀。参见 [Codex 本地插件 cwd 解析](https://github.com/openai/codex/blob/39e7013b3fe7639f6f64e5dd3c0f9ed16729dc4c/codex-rs/codex-mcp/src/plugin_config.rs#L325-L333)、[Claude Code 插件变量](https://code.claude.com/docs/en/plugins/manifest-reference#environment-variables)和 [Antigravity 插件变量](https://antigravity.google/docs/build-plugins)。

运行 `node --test scripts/affinity-mcp-smoke.test.mjs` 可单独核对所选配置、子进程启动及退出诊断。所选配置文件顶层须为 JSON 对象。安装目录、启动工作目录或代理文件读取失败时，诊断保留文件系统错误码并省略绝对路径。

分页 cursor 作为不透明字符串原样传递，空字符串也继续分页；只有 nextCursor 缺失才结束，非字符串或重复 cursor 明确失败。检查器复用既有 stderr 降级诊断，并在子进程关闭后检查。RPC 错误、工具错误、内容缺失/不匹配、超时及清理异常都不能通过。成功读取 preamble 后，非零退出、强制终止、额外的完整行或未写完的输出均报告 `cleanup`，即使额外行与最后一条响应在同一次读取中到达。标准输出有 8 MiB 的累计上限；stderr 按原始字节累计最多 1 MiB，超限后检查失败，并继续排空后续输出而不再保留。若最后一条有效响应连同换行都在限额内，随后的超限输出归入 `cleanup`。若保留的 stderr 前缀含完整的备用工具列表标记，清理失败仍报告 `tools/list`；若 preamble 读取本身失败，则保留 `tools/call` 的诊断，并附上已发生的发现降级。Node 版本按所选启动命令、环境和工作目录取得；插件版本与代理 hash 分开记录。没有应用构建或平台时保留空值，不把插件身份当应用身份。[连接检查 CLI 回归](../scripts/affinity-mcp-smoke.test.mjs)使用临时安装目录和 stdio 子进程核对这些诊断；代理集成回归另行覆盖在线分页、降级与握手。真实命令与边界见 [README](../README.zh-cn.md#检查真实安装连接)及 [MCP 分页规范](https://modelcontextprotocol.io/specification/2025-11-25/server/utilities/pagination)。

代理返回 JSON-RPC 错误时，连接检查器显示数值错误码，并分别检查 `error.data.phase` 和 `outcome`。阶段限于 `connect`、`endpoint`、`post`、`response`、`sse`、`upstream`，提交状态限于 `not_submitted`、`unknown`。缺失或不识别的字段会被省略。原始错误正文和 `cause` 不进入检查报告。模拟服务通过三套启动配置验证这六种阶段及两种提交状态。

配置的 MCP 端点在 `read_sdk_documentation_topic` 读取 `preamble` 时可以省略 `isError`。字段缺失或为 `false` 时，检查器继续校验内容；字段为非布尔值时，检查器以非零状态退出，报告 `Invalid preamble isError flag` 并省略原值。字段为 `true` 时，检查器报告端点返回的工具错误，标明工具和主题，并仅显示第一条与预置安全短语完整匹配的文本诊断，其余情况使用固定提示。同次发现若使用了备用工具列表，降级提示会附在原错误后。

连接检查器用 Node 的 `import.meta.main` 区分“直接执行”和“作为模块导入”。回归通过真实 CLI 验证三套配置成功时的 JSON、无效参数的非零退出，以及导入时不运行检查。Windows 还覆盖指向同一入口的 namespaced 路径，避免因路径字符串不同而静默退出。[检查器](../skills/affinity-mcp/scripts/affinity-mcp-smoke.mjs)、[Node.js 24 模块入口](https://nodejs.org/docs/latest-v24.x/api/esm.html#importmetamain)。

读取 preamble 成功时，检查器逐块检查响应。每个内容块都必须是 JSON 对象，`type` 必须是至少包含一个非空白字符的字符串。即使其他块已含完整 preamble，混入空值、数字、数组或缺少类型的对象也会使检查以非零状态退出，并显示固定提示 `Invalid preamble content block`。文本块还必须提供字符串 `text`，否则提示 `Invalid preamble text content`。图像块必须同时包含字符串 `data` 和 `mimeType`，字段缺失或类型错误时返回固定诊断 `Invalid preamble image content`。连接检查只核对图像字段类型，未解码图像或检查 MIME 类型的取值。合法文本按顺序拼接，可以和合法图像混排。三套启动配置的回归覆盖了这些输入，也核对了错误输出不会包含原始内容。非法数组文本样本另通过临时测试副本的 PID 和退出记录确认代理在 EOF 后正常退出。[测试](../scripts/affinity-mcp-proxy.test.mjs)、[MCP TextContent 与 ImageContent 定义](https://modelcontextprotocol.io/specification/2025-11-25/schema)。

这些测试和夹具不覆盖真实市场安装、宿主加载、全部网络故障、权限配置或协议坏输入。真实 SDK 功能的证据见[构建记录](sdk/README.md)，新场景见[验证指南](sdk/verification.md)。

以后如果改动连接策略、工具转发语义或部署边界，要同时更新本页和对应测试。确实做出新的长期架构选择时，再新增 ADR，记录当时的原因、选项和后果。
