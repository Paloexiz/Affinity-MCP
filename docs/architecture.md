# Affinity MCP 架构说明

本页以仓库中的[代理源码](../skills/affinity-mcp/scripts/affinity-mcp-proxy.mjs)和插件清单为依据（当前插件版本以各宿主清单与代理 `PROXY_VERSION` 为准）。工作区改动不等于已发布新版本；SDK 操作在不同构建上的差异见 [SDK 索引](sdk/README.md)。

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
| [`package.json`](../package.json) | 仅在 `develop` 使用的零依赖脚本入口（`npm run check`、`npm test`、`npm run version:set`、`npm run export:production`） | 不进入 `main` 生产树 |
| [`scripts/check-privacy.mjs`](../scripts/check-privacy.mjs) 与[回归](../scripts/check-privacy.test.mjs) | 扫描 Git 已跟踪或可跟踪的公开文档与 Skill 中的隐私特征和内部引用（跳过 `.gitignore` 忽略文件） | 不能替代人工语义复核 |
| [`scripts/check-version.mjs`](../scripts/check-version.mjs) 与[回归](../scripts/check-version.test.mjs) | 静态校验 4 份清单与代理 `PROXY_VERSION` 一致、合法 SemVer 及双语日志结构，并提供 `--extract-notes` 供发布工作流提取说明 | 不执行 Git 提交、推送或发布 |
| [`scripts/set-version.mjs`](../scripts/set-version.mjs) | 按[版本规则](versioning.md#必须同步的-5-处版本声明)同步更新 4 份清单和代理 `PROXY_VERSION`（保留市场自身 `metadata.version`） | 不撰写双语日志，不修改文档正文 |
| [`scripts/export-production.mjs`](../scripts/export-production.mjs) 与[回归](../scripts/export-production.test.mjs) | 从确认的完整开发提交 SHA 按 [`scripts/production-files.json`](../scripts/production-files.json) 导出干净生产目录，固定 README 版本指南链接并复核允许清单、日志字节与稳定版本 | 不读取未提交工作区，不自动合并 `main` |
| [`scripts/check-links.mjs`](../scripts/check-links.mjs)、[回归](../scripts/check-links.test.mjs)及[生产文件清单](../scripts/production-files.json) | 检查 Markdown/HTML 本地链接与锚点、安装引用与宿主变量；`--standalone` 用于 `main` PR 独立校验生产树 | 不验证真实市场安装或宿主运行时加载 |
| [`scripts/html-tags.mjs`](../scripts/html-tags.mjs) | 解析 HTML 片段或 GFM 渲染结果，提供标签名、属性与注释块识别 | 链接目标与标题有效性分别由链接检查器和版本检查器判定 |
| [`.github/workflows/`](../.github/workflows/ci.yml) | `ci.yml` 检查 `develop`，`main-ci.yml` 校验 `main` PR 生产树，`release.yml` 导出生产同步 PR 并在合并 `main` 后创建 tag 与 GitHub Release | 须按授权合并并完成真实安装验收 |
| [`SECURITY.md`](../SECURITY.md) | 漏洞私密报告入口与本地代理安全边界说明 | 不替代第三方平台安全政策 |
| [`skills/affinity-mcp/scripts/affinity-mcp-smoke.mjs`](../skills/affinity-mcp/scripts/affinity-mcp-smoke.mjs) | 指定安装副本后，核对所选清单和启动配置、代理版本、在线发现与 preamble | 不检查整包完整性或宿主 UI 加载的副本，也不验证 SDK 文档操作 |
| [`skills/affinity-mcp/`](../skills/affinity-mcp/SKILL.md) | 单一 Skill 入口按任务组合五份参考页，分别处理文本与排版决策、脚本运行与写入安全、页面几何、预览检查和 SDK 操作配方 | 运行证据仍按应用构建和具体样本核对 |
| [调框高度读回回归](../scripts/text-frame-resize.test.mjs) | 用内存桩运行[随包调框配方](../skills/affinity-mcp/references/sdk-verified.md#text-tool-choice-and-refit)，核对写后高度为有限数且绝对误差严格小于 `1e-7` | 真实应用中的调框、排文和渲染结果见[构建记录](sdk/3.3.3.5004-macos.md#text-frame-fit) |
| [`inspection-preview.mjs`](../skills/affinity-mcp/scripts/inspection-preview.mjs) | 用已导出 PNG 和同次核验的几何生成独立 SVG 检查图，标出完整 Bleed、Trim 与启用的 Margin，以棋盘底显示原图透明区；仅用 Node 内置模块 | 不连接 Affinity、不写工程、不改代理；不是原生辅助线开关或自动印前验收，SVG 的本地渲染与宿主交付另行验证 |
| `docs/` 中的公共技术文档与根目录 `AGENTS.md` | 架构、版本记录、脱敏技术摘要及维护约定 | 仅在开发分支维护，不进入生产安装树；不能引用被 Git 忽略的内容 |
| `assets/sdk-evidence/` | 开发文档和检查图回归使用的公开合成图片、几何夹具，含三框接排、界面文字转换、资源包失真对照、单框溢出显示/隐藏对照、单框整数高度搜索样本、两张 [Layout 三页跨页的 JPEG](sdk/evidence/2026-12-07-layout-page-geometry.md) 与[单跨页 RGB 出血导出 PNG](sdk/3.3.3.5004-macos.md#rgb-bleed-export) | 不属于运行依赖，不进入 `main` 或生产安装包；真实 SDK 样本的适用范围见各证据页，图片不能推导完整功能通过 |
| `assets/affinity-mcp-social-preview.svg` 与 `assets/affinity-mcp-social-preview.png` | GitHub 仓库 Social Preview 矢量源文件与导出 PNG | 仅在 `develop` 维护，不进入 `main` 或生产安装包，也不替代仓库 Settings 中的手动上传 |
| 本地内部归档 | 原始问题、个人工作材料和实验原始输出 | 保持忽略，不作为 docs 的内容依赖或证据引用 |

开发检查工具随仓提供 [Marked 18.4.0 的 ESM](../scripts/vendor/marked/marked.mjs) 和[许可证](../scripts/vendor/marked/LICENSE)，来源为[上游发布包](https://www.npmjs.com/package/marked/v/18.4.0)。HTML 扫描使用 parse5 分词器，由 parse5-sax-parser 处理命名空间和分词模式。链接检查器从同一模块导入 entities 的解码函数，在固定 README 版本指南链接时识别 HTML 属性中的字符引用。三个包的版本、许可与重建方法见[随仓模块说明](../scripts/vendor/parse5/README.md)。

链接检查跳过未使用的引用定义、普通及转义的方括号、行内和围栏代码示例，以及 `SKILL.md` 开头的 YAML 元数据。Markdown 缩进代码不提供锚点，独立 HTML 文件的缩进标签仍有效。同一 Markdown 容器内的 `textarea` 会隐藏内部锚点，跨段也从结束标签后恢复收集。ATX 和 Setext 标题按出现顺序分配同页唯一片段，重名时从 `-1` 起跳过已占用的后缀。

文本流、光学对齐、路径画笔、跨页排文与溢出对照的配图来自 Affinity 原生 PNG 导出。MCP 渲染的 JPEG 包括[单框整数高度搜索的基线图](sdk/3.3.3.5004-macos.md#integer-height-search)和 [Layout 单页几何的两张跨页图](sdk/3.3.3.5004-macos.md#layout-page-geometry)。各证据页注明构建、配图来源及当时的对象状态，像素比较使用同次采集的基线。

[开发忽略规则](../.gitignore)和[生产忽略模板](../scripts/production.gitignore)都排除本地 tracker 资料及以 `ai-agent-` 开头的临时文件和目录。[回归测试](../scripts/check-links.test.mjs)用 Git 分别验证两套规则，并核对公共文档和资源仍可跟踪。测试夹具的命名和清理见[文档维护](maintaining.md#写法与隐私边界)。

本仓库采用单上下文，代码集中在随包代理与辅助脚本中。

政策链接按各宿主的约定分别声明，但都指向同一套随包文件：

| 宿主 | 政策字段与位置 | 规范与边界 |
| --- | --- | --- |
| Codex | `.codex-plugin/plugin.json` 的 `interface.privacyPolicyURL`、`interface.termsOfServiceURL`；支持入口为 `interface.supportURL` | [官方清单字段](https://developers.openai.com/plugins/deploy/submission#listing-metadata)；实际展示由宿主或目录决定。 |
| Claude Code | `.claude-plugin/plugin.json` 顶层的 `privacyPolicyUrl`、`termsOfServiceUrl`、`supportUrl` | [Anthropic 目录字段](https://code.claude.com/docs/en/plugins/manifest-reference#directory-listing-fields)供目录展示，运行时忽略；仅放在插件清单中。`2.1.281` 起校验器认可这些字段，旧版会告警并令严格校验失败。 |
| ZCode | `.claude-plugin/marketplace.json` 的插件条目中使用 `privacyPolicy`、`termsOfService` | ZCode 在目录层读取展示信息，其[解析实现](https://github.com/zai-org/zcode/blob/aac4755666d09fdcd70272fcf063c077a639015f/apps/zcode-cli/packages/adapters/src/plugins/marketplace.ts#L2293)及[目录层决策](https://github.com/zai-org/zcode/blob/aac4755666d09fdcd70272fcf063c077a639015f/docs/adr/0001-store-listing-in-marketplace-catalog.md)与插件清单字段分开；README 继续提供通用入口。 |
| Antigravity | 官方 [plugin.json schema](https://antigravity.google/schemas/v1/plugin.json) 设置 `additionalProperties: false`，未定义隐私或服务条款字段 | [`.antigravity-plugin/plugin.json`](../.antigravity-plugin/plugin.json) 保留 `homepage`、`repository` 与作者链接；随安装树分发的隐私政策、服务条款和 README 作为通用入口。 |

共用市场保留 ZCode 的图标、翻译和政策扩展。Claude Code 把这些目录扩展视为未知字段并忽略：普通校验可以带告警通过，`--strict` 会把告警视为失败；这不等于政策文件缺失或运行时不兼容。[未知字段与校验规则](https://code.claude.com/docs/en/plugins/manifest-reference#unrecognized-fields)。

运行代理和连接检查器都在 `skills/affinity-mcp/scripts/`；根目录 `scripts/` 保留测试、隐私与链接检查、版本工具和生产树导出脚本。插件只支持完整安装：Skill 虽带运行资源，MCP 注册与启动仍由 Plugin 清单负责，单独安装 Skill 不会注册服务。安装方法见[安装说明](../README.zh-cn.md#安装)和 [Skill 入口](../skills/affinity-mcp/SKILL.md)。

正式交付按[两段 PR 流程](versioning.md#release-workflow)同步至 `main` 并发布 Release，开发维护资源留在 `develop`。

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

| 入口 | 覆盖范围 |
| --- | --- |
| `npm run check` | 依次运行 `scripts/check-privacy.mjs`（仅扫 Git 跟踪/可跟踪公开文件）、`scripts/check-links.mjs`（本地链接、锚点与生产允许清单/宿主变量校验）和 `scripts/check-version.mjs`（5 处版本一致、SemVer 与双语日志结构）。 |
| `npm test` | 自动发现并执行 `scripts/*.test.mjs`，覆盖代理进程与帧格式、SSE 解析与断连恢复、发现模式与超时预算、连接检查器 CLI 与诊断、预览 SVG 工具、调框容差配方、隐私扫描、链接/允许清单校验、版本同步与生产树导出。 |
| [`skills/affinity-mcp/scripts/affinity-mcp-smoke.mjs`](../skills/affinity-mcp/scripts/affinity-mcp-smoke.mjs) | 对指定安装副本与宿主配置（`codex` / `shared` / `antigravity`）执行只读在线发现、`catalogMatchesStatic` 比对与 SDK preamble 读取；不校验整包完整性或真实 SDK 写入。用法见 [README](../README.zh-cn.md#检查真实安装连接)。 |
| [SDK 验证指南](sdk/verification.md) | 记录真实 Affinity 构建上的读写样本、后置读回与限制边界。 |

这些自动化测试不覆盖真实插件市场安装、宿主 UI 刷新、全部网络故障或 Affinity 应用内文档操作。改动连接策略、工具转发语义或部署边界时，同时更新本页和对应测试；长期架构选择另记 ADR。
