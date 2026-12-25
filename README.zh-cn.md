<p align="center">
  <img src="assets/affinity-mcp-icon.svg" width="112" height="112" alt="Affinity MCP">
</p>

<h1 align="center">Affinity MCP</h1>

<p align="center">连接 Codex、Claude Code、ZCode 与 Google Antigravity 到 Affinity by Canva（原 Affinity Photo / Designer / Publisher 统一继任版本）的本地 Model Context Protocol (MCP) 插件、stdio 代理与实测 Agent Skill</p>
<p align="center">
  <a href="https://github.com/Paloexiz/Affinity-MCP/releases"><img src="https://img.shields.io/github/v/release/Paloexiz/Affinity-MCP?style=flat-square&color=72BC44" alt="最新版本"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-4C3B78?style=flat-square" alt="MIT 许可证"></a>
  <img src="https://img.shields.io/badge/Node.js-24.20%2B-339933?style=flat-square" alt="Node.js 24.20+">
</p>
<p align="center"><a href="README.md">English</a> | 简体中文</p>
<p align="center">
  <a href="#快速开始">快速开始</a> ·
  <a href="#功能特性">功能特性</a> ·
  <a href="#使用须知">使用须知</a> ·
  <a href="#常见问题">常见问题</a> ·
  <a href="#隐私与条款">隐私与条款</a>
</p>

## 为什么还需要这个插件

Affinity 设置里的 **Enable Affinity MCP** 只在本机启动 HTTP+SSE 服务端（提供脚本执行与内置 SDK 文档），不会自动完成 AI 客户端接入，也缺少面向实际设计任务的操作约定与实测限制说明。本插件补齐了其余部分：

- **开箱即用的客户端配置与本地代理**：提供适用于 Codex、ZCode、Claude Code 和 Google Antigravity 的插件配置，并通过随包 Node.js stdio 代理桥接 Affinity 的本地 HTTP+SSE 服务，提供预设超时配置、结构化故障阶段诊断与连接失效时中止在途请求。
- **按实测样本整理的 Skill 指引与已知限制**：Affinity 的 MCP 主要通过脚本网关执行操作，AI 直连容易盲试或误伤稿件。随包 Skill 与参考文档整理了按实测样本验证的排版、页面几何与导出配方，以及已知踩坑点与限制（例如异步关闭丢弃未保存内容、链首断链清空整条文本流、出血与溢出核验）。
- **免改稿的本地自检与检查图工具**：附带只读的[连接冒烟测试](#检查真实安装连接)脚本，以及独立的出血/裁切/页边距（Bleed/Trim/Margin）[检查图指引](skills/affinity-mcp/references/inspection-preview.md)，方便排查连接问题与核对版式。

| 维度 | 仅开启 Affinity 内置 MCP | UI / AppleScript 模拟类 MCP | Affinity MCP（本插件） |
| --- | --- | --- | --- |
| 控制方式 | 本机 `http://localhost:6767/sse` + Affinity JS SDK | 模拟菜单、点击与截图 | 官方 `http://localhost:6767/sse` + Affinity JS SDK |
| 产物与精度 | 通过脚本操作原生图层与 `.af` 文档 | 依赖界面状态与屏幕位置 | 直接通过 SDK 读写图层、文本框、几何属性并导出 |
| 客户端接入 | 需手动配置，无随包 stdio 代理 | 需单独配置桥接或自动化服务 | 内置 Codex、Claude Code、ZCode、Antigravity 清单 + 零外部依赖 Node.js stdio 代理 |
| 工作流指引 | 仅暴露原始脚本网关与 SDK 文档 | 因实现而异 | 随包 Skill 与参考文档，含实测配方、安全门禁与已知 SDK 边界 |

<a id="快速开始"></a>
<a id="开始使用"></a>

## 快速开始

### 环境要求

- **Affinity by Canva**（原 Affinity Photo、Designer、Publisher 的统一继任版本，需与 AI 客户端运行在同一台设备上）
- **Node.js** 24.20 及以上（推荐 24.21+）
- 支持插件的客户端：**Codex**、**ZCode**、**Claude Code** 或 **Google Antigravity**

### 1. 启用 MCP 服务

打开 Affinity 的 **设置 → Model Context Protocol**，开启 **Enable Affinity MCP**（默认本机服务地址：`http://localhost:6767/sse`）。

<details>
<summary>查看设置面板截图与权限说明</summary>

![Affinity 的 Model Context Protocol 设置面板](assets/affinity-mcp-settings.png)

其余权限按实际需要开启：

| 权限类别 | 设置项 | 说明 |
| --- | --- | --- |
| 桌面文件读写 | **Access files on your Desktop** | 仅允许访问当前用户的桌面目录，非整盘访问。 |
| 读取预存脚本 | **Use saved scripts** | 允许读取 Affinity 脚本面板中的脚本。 |
| 保存脚本至面板 | **Save scripts to your scripting panel** | 允许将生成的脚本保存到脚本面板。 |
| 本地任务提示记录 | **Save task hints to your device's local memory** | 在本地存储任务上下文提示。 |
| 脚本网络访问 | **Access networks** | 允许脚本发起网络请求；关闭不影响 MCP 本地连接。 |
| Canva AI 工具 | **Use Canva AI Studio features** | 允许调用 Canva AI 能力（部分高级功能消耗 Canva 月度配额）。 |
| 匿名提示共享 | **Share task hints with Affinity** | 向 Affinity 分享匿名任务提示（可选）。 |

</details>

<a id="安装"></a>

### 2. 安装插件

#### Codex

在插件市场搜索并安装 `affinity-mcp`，或在终端执行：

```shell
codex plugin marketplace add Paloexiz/Affinity-MCP
codex plugin add affinity-mcp@affinity-mcp
```

#### Claude Code

在终端添加市场源并安装：

```shell
claude plugin marketplace add https://github.com/Paloexiz/Affinity-MCP.git
claude plugin install affinity-mcp@affinity-mcp
```

#### ZCode

进入 **设置 → 插件 → 创建 → 添加插件市场**，输入 `Paloexiz/Affinity-MCP` 后在个人市场中安装 **affinity-mcp**，也可以直接添加本地仓库路径。

#### Google Antigravity

安装完整插件目录（参考 [Antigravity 手动安装文档](https://antigravity.google/docs/plugins#manual-plugin-installation)）：

- **工作区安装**：将插件分发文件复制到项目根目录的 `.agents/plugins/affinity-mcp/`。
- **全局安装**：将插件分发文件复制到 `~/.gemini/config/plugins/affinity-mcp/`（或使用 Antigravity CLI 运行 `agy plugin install <路径或仓库>`）。

随后在 Antigravity 打开 **Customizations → Installed**，确认 **Community Tools for Affinity by Canva**（`affinity-mcp`）已启用，并核对关联 MCP 服务 `affinity-mcp_affinity-by-canva` 处于活跃状态。

> [!NOTE]
> 需要安装完整插件才能自动注册 MCP 服务；单独安装 Skill 无法连接 Affinity。

### 3. 连接验证

在 AI 客户端里发送下面这句话，确认能连上：

> 连接 Affinity 并列出当前打开的文档，无需做任何修改。

<a id="功能特性"></a>
<a id="可以帮你做什么"></a>
<a id="目前支持的功能"></a>

## 功能特性

| 模块 | 支持的功能 |
| --- | --- |
| 文本排版 | 创建艺术字和框架文本，编辑文字内容、字体、字号和段落样式，并链接文本框。 |
| 图层管理 | 查找、选中、重命名和调整图层顺序，切换锁定与可见状态。 |
| 页面版式 | 对齐和调整对象尺寸，设置页边距，绘制基础矢量形状，并调整填充与描边。 |
| 文档与导出 | 保存并重开原生文档，导出为 PNG、JPEG、SVG、PDF 和 WebP。 |

调用示例：

> 将当前选中的文本框左对齐，并保持字号不变。

每项操作的范围、限制和已验证用例，见[操作指南](skills/affinity-mcp/SKILL.md#supported-operations)与[实测验证用例](skills/affinity-mcp/references/sdk-verified.md#version-boundaries)。

<a id="使用须知"></a>
<a id="不支持或尚未验证的功能"></a>

### 使用须知

- **保存与关闭文档**：实测中，`closeAsync` 和 `doc.promises.close()` 会直接关闭从未保存过的文档，不弹保存提示并丢弃内容。要保留改动，请在关闭前保存并确认保存成功，不要指望界面弹窗拦截。已测用例与边界见[异步关闭](skills/affinity-mcp/references/scripting-pitfalls.md#async-close)。
- **文本框取消链接**：在已测文本链中，断开下游文本框后，全部文字会留在上游并可能溢出，断开的框和后续框都会变空；它不会按当前显示的内容拆分，也不会还原链接前各自的文字。断开首个框还可能清空整条文本流，常规断链不要直接操作链首框。已测行为与限制见[文本流说明](skills/affinity-mcp/references/sdk-verified.md#linked-text-flow)。
- **文本排版与尺寸贴合**：根据换行和对齐需要选择艺术字或框架文本，并在画布上核对中文标点、混排样式和文字溢出。新建或改字后，Skill 默认会在允许范围内评估宽高能否跟着调整。目前 SDK 仍没有已验证的通用自动测高命令。对符合条件的未链接单文本框，可以按已知高度缩框，或尝试收紧底边；调框后再检查溢出、文字和排版，核对通过才采用新高度。其他情况下，已有文本框可能只更新文字、保留原尺寸，并单独说明剩余留白。详见[文本选型与内容适配](skills/affinity-mcp/references/text-and-typography.md#text-tool-choice-and-refit)。
- **核对导出文件**：导出成功不代表出血位（Bleed）、多页排版、字体嵌入或自定义尺寸都符合预期，导出后请手动检查结果。详见[导出验证范围](skills/affinity-mcp/references/sdk-verified.md#verified-file-and-export-workflow)。

<details>
<summary>已知功能边界</summary>

MCP 接口并不能覆盖 Affinity 桌面端的全部功能。例如我们尚未找到通过 SDK 设置自定义中文标点悬挂规则或框内垂直对齐的方法；默认画笔创建和异步文件复制在已测版本中仍会报错。多框文本串联已验证的用例包括双框链接与断链，以及同一文档内三个文本框跨两个 spread 接排和跨框修改字号（见[文本流记录](skills/affinity-mcp/references/sdk-verified.md#linked-text-flow)），其他链结构和高级选区使用前建议先测试。

完整的功能边界与实测记录见 [SDK 说明](skills/affinity-mcp/references/sdk-verified.md)；连接、权限与脚本排查见[排错指南](skills/affinity-mcp/references/scripting-pitfalls.md)。

</details>

<a id="常见问题"></a>

## 常见问题

| 现象 | 排查方案 |
| --- | --- |
| 无法建立连接 | 确认 Affinity 正在运行且已在设置中开启 MCP（默认 `http://localhost:6767/sse`），并检查 Node.js 版本（`node --version` ≥ 24.20，推荐 24.21+）。客户端列表里能看到工具，不代表已经连上服务。 |
| 工具重复显示 | 禁用其他同样提供 Affinity 工具的插件或 MCP 配置。 |
| 更新后未生效 | 在客户端刷新插件市场并更新插件，然后重启会话以清除旧的工具和 Skill 缓存。 |
| 文件操作权限被拒 | 确认 Affinity 设置已开启 **Access files on your Desktop**，且目标文件位于当前用户的桌面目录内。 |
| 工具发现 | 默认 `AFFINITY_MCP_DISCOVERY=local`。还没连上 Affinity 时，列出工具直接返回随包目录，首次调用才建连。更改端口或协议也沿用此规则。若要在启动时获取应用最新目录，请在代理环境中设置 `AFFINITY_MCP_DISCOVERY=online` 并重启代理。已连接或翻页时始终在线查询。 |
| 请求超时 | 随包宿主的单次调用上限为 30 秒。代理默认给需要新建连接的请求共 29 秒，其中建连最多 10 秒。复用连接时仍为 30 秒。可设置 `AFFINITY_MCP_REQUEST_TIMEOUT_MS`（整数 100 至 300000 毫秒，默认 30000）并重启代理。宿主时限单独配置。 |

<details>
<summary>插件更新流程</summary>

在各客户端刷新市场源并更新插件：

**Codex CLI**：

```shell
codex plugin marketplace upgrade affinity-mcp
codex plugin add affinity-mcp@affinity-mcp
```

**Claude Code**：

```shell
claude plugin marketplace update affinity-mcp
claude plugin update affinity-mcp@affinity-mcp
```

**ZCode**：在个人市场刷新后更新插件。更新后建议重启会话，让新工具和参考说明生效。

**Google Antigravity**：将 `.agents/plugins/affinity-mcp/` 或 `~/.gemini/config/plugins/affinity-mcp/` 中的文件替换为新版分发内容（或通过 `agy plugin install` 重新安装），并开启新会话让更新后的工具与 Skill 生效。

历史版本变更记录详见[更新日志](CHANGELOG.zh-cn.md)（[English](CHANGELOG.md)）。

</details>

<a id="检查真实安装连接"></a>
<details>
<summary>高级：本地连接冒烟测试</summary>

保持 Affinity 运行并开启 MCP，在插件根目录执行：

```shell
node skills/affinity-mcp/scripts/affinity-mcp-smoke.mjs --plugin-root "<absolute-plugin-root>" --config codex
```

把 `<absolute-plugin-root>` 换成实际安装目录的绝对路径；Claude Code / ZCode 用 `--config shared`，Google Antigravity 用 `--config antigravity`。

这个脚本会检查所选清单、启动配置和代理版本，完成在线工具发现并读取 SDK preamble（即 SDK 说明）。它不执行文档脚本，也不会改动文档、设置或脚本库。检查通过表示所选插件副本能连上配置的 MCP 端点，不代表客户端界面加载的就是这一份，也不校验完整安装包文件。

工具出现在客户端列表里时，Affinity 可能还没有运行。检查脚本会强制在线查询，退回备用目录时检查失败。`catalogMatchesStatic` 为 `false` 表示在线工具名称、描述或参数结构与随包目录有差异，连接仍可通过检查。此时可使用 `online` 获取最新目录。旧代理不提供比对信息时该字段为 `null`。

如果代理返回 JSON-RPC 错误，脚本会打印错误码，以及可识别的故障阶段和提交状态（例如 `phase=connect, outcome=not_submitted` 表示未能连上服务、调用未发出）。读取 SDK preamble 返回工具错误时，会指出工具名并显示可识别的诊断提示；如果工具发现退回了备用工具列表，也会一并提示。

</details>

<a id="隐私与条款"></a>

## 隐私与许可条款

插件默认只和本机的 Affinity 服务通信。不过，返回给 AI 客户端的文档数据、文本和预览，会由客户端发送给它配置的模型提供方。使用前请阅读[隐私政策](PRIVACY.zh-cn.md)、[服务条款](TERMS.zh-cn.md)与[安全政策](SECURITY.md)。

本项目是由 [Paloexiz](https://github.com/Paloexiz) 维护的开源社区项目，不是 OpenAI、Z.ai、Anthropic、Google、Canva 或 Affinity 的官方产品。有问题请提交到 [GitHub Issues](https://github.com/Paloexiz/Affinity-MCP/issues)（公开渠道，提交前请先去掉敏感信息）。

## 项目说明与致谢

版本管理、更新日志与发布流程见[版本说明](https://github.com/Paloexiz/Affinity-MCP/blob/5bee66251ceb7356b3564d85bf635745fe25c938/docs/versioning.md)。

插件目录结构参考 [Superpowers](https://github.com/obra/superpowers)；ZCode 通过[插件兼容能力](https://zcode.z.ai/cn/docs/plugin)复用这套结构；Claude Code 集成遵循官方[插件规范](https://code.claude.com/docs/en/plugins-reference)与[市场规范](https://code.claude.com/docs/en/plugin-marketplaces)；Google Antigravity 集成遵循官方[插件构建指南](https://antigravity.google/docs/build-plugins)。

代理实现和随包 Skill 改编自 [deba33/codex-plugins-by-deba33](https://github.com/deba33/codex-plugins-by-deba33)（源提交是 Paloexiz fork 里的 `9f2c2db`）。上游 MIT 许可和版权声明保留在 [LICENSE.upstream](LICENSE.upstream) 和 [NOTICE](NOTICE) 中；本项目采用 [MIT 许可证](LICENSE)。
