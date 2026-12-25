# Affinity MCP 维护文档

这一页面向仓库维护者，提供系统架构、SDK 实测记录及发布流程入口。

日常改动通过 PR 合入 `develop`，正式发版按[两段 PR 流程](versioning.md#release-workflow)同步至 `main` 并发布 Release。文档归属、隐私与跨平台表述规则见[文档维护](maintaining.md)。

## 从哪里开始

| 需要解决的问题 | 阅读入口 |
| --- | --- |
| 安装插件、启用 MCP、连接客户端 | [中文 README](../README.zh-cn.md) / [English README](../README.md) |
| 隐私政策、服务条款与安全报告 | [PRIVACY.zh-cn.md](../PRIVACY.zh-cn.md) / [TERMS.zh-cn.md](../TERMS.zh-cn.md) / [SECURITY.md](../SECURITY.md) |
| 版本同步、更新日志写法与发版流程 | [版本与发布](versioning.md) |
| 生产树允许清单 | [scripts/production-files.json](../scripts/production-files.json)（说明见[发布范围](versioning.md#production-content)） |
| 更新日志（含未发布与正式历史） | [中文更新日志](../CHANGELOG.zh-cn.md) / [English Changelog](../CHANGELOG.md) |
| 职责、数据流、连接生命周期与故障归属 | [架构说明](architecture.md) |
| 随包 Skill 的操作指引 | [入口与五份参考页](../skills/affinity-mcp/SKILL.md#supported-operations)（排版查[文本与排版](../skills/affinity-mcp/references/text-and-typography.md)，对齐查[视觉对齐](../skills/affinity-mcp/references/page-geometry.md#visual-and-icon-alignment)） |
| 判断某个 SDK 操作在目标构建上是否有依据 | [SDK 版本与能力索引](sdk/README.md) |
| 历史基线与各构建实测记录 | [3.2.3.4646](sdk/3.2.3.4646.md) · [3.3.0.4850 Win32](sdk/3.3.0.4850.md) · [3.3.1.4940 MacOS](sdk/3.3.1.4940-macos.md) · [3.3.3.5004 MacOS](sdk/3.3.3.5004-macos.md) · [3.3.4.5118 MacOS](sdk/3.3.4.5118-macos.md) |
| 升级应用后补测试、记录新能力 | [SDK 验证与记录方法](sdk/verification.md) |
| 文档归属、隐私边界与跨平台表述 | [文档维护](maintaining.md) |

## 阅读 SDK 记录时的要点

- **区分三个独立维度**：插件版本（以各宿主清单与代理 `PROXY_VERSION` 为准）、MCP 协议日期和 Affinity 应用构建号互不替代。已记录样本覆盖 2026-10-08 的 `3.3.0.4850 Win32`、2026-10-19～2026-10-22 的 `3.3.1.4940 MacOS`、2026-12-02/05/07/09 的 `3.3.3.5004 MacOS` 以及 2026-12-18/21/23/24 的 `3.3.4.5118 MacOS`。具体身份与覆盖范围见 [SDK 索引](sdk/README.md#version-identity)。
- **逐层核对证据**：函数存在、调用无异常、文本正确、视觉正确和文件保存成功各自需要证据；样本通过仅适用于注明日期、构建、对象和前提。
- **跨平台共用配方**：实测平台只作为证据元数据，系统差异必须有事实依据，详见[能力与平台表述](maintaining.md#capability-platform-wording)。
- 个人会话分析、原始输入输出与本地 tracker 只留在忽略目录 `.scratch/` 中，`docs/` 不引用其中具体文件。
