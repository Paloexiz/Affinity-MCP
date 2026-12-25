# 版本、更新日志与发布

本页是版本同步、更新日志规范、生产分发范围与正式发版流程的唯一主文档。

## 分支与版本约定

| 分支 | 作用 | 版本号约定 |
| --- | --- | --- |
| `develop` | 日常开发、测试、CI 与维护 | 日常 PR **不修改版本号**；发版准备 PR 才一次性递增到目标正式版本 `MAJOR.MINOR.PATCH` |
| `main` | 生产分发树（插件市场默认安装分支） | 严格 `MAJOR.MINOR.PATCH`（无 `v` 前缀或预发布后缀），仅包含允许清单文件 |

- 插件版本遵循 [Semantic Versioning 2.0.0](https://semver.org/spec/v2.0.0.html)：兼容修复递增 PATCH，兼容新功能递增 MINOR，`0.y.z` 阶段的不兼容变化放进下一个 MINOR。
- 插件版本、MCP 协议日期（`2025-11-25`）与 Affinity 应用构建号是三个独立维度，各自维护。
- 日常 `develop` PR 直接合入后即可结束，**不再做合并后的 UTC 日期收尾提交或查询 GitHub Activity API**。

## 必须同步的 5 处版本声明

版本只维护在运行时与清单中，开发文档不再硬编码当前插件版本号（历史 SDK 实测身份记录保持原值）：

1. [Codex 清单](../.codex-plugin/plugin.json) `version`
2. [Claude Code/ZCode 清单](../.claude-plugin/plugin.json) `version`
3. [共用市场条目](../.claude-plugin/marketplace.json) `plugins[0].version`（保留市场自身 `metadata.version`）
4. [Antigravity 清单](../.antigravity-plugin/plugin.json) `version`
5. [代理源码](../skills/affinity-mcp/scripts/affinity-mcp-proxy.mjs) 顶部唯一常量 `PROXY_VERSION`（`clientInfo.version` 与 `serverInfo.version` 均引用该常量）

使用统一脚本同步更新：

```shell
npm run version:set -- --version 0.7.0
```

校验命令：

- `npm run check:version`（`develop` 默认模式：校验 5 处一致、合法 SemVer、双语日志结构）
- `npm run check:version:stable`（发版模式：额外要求严格 `MAJOR.MINOR.PATCH`、不得保留 `## Unreleased` / `## 未发布`、首个发布条目等于清单版本）

<a id="production-content"></a>
## 生产分发范围（`main`）

Codex、Claude Code 与 ZCode 默认从 `main` 分支安装插件。因此 `main` 仅保留面向用户的安装树与发布所需工作流，不混入 `docs/`、`scripts/`、测试、`assets/sdk-evidence/`，也不混入 `assets/affinity-mcp-social-preview.svg` 与 `assets/affinity-mcp-social-preview.png`。

机器可读的唯一允许清单为 [`scripts/production-files.json`](../scripts/production-files.json)，生产专用忽略模板为 [`scripts/production.gitignore`](../scripts/production.gitignore)，主要涵盖：

- Plugin 与市场清单、MCP 启动配置（`.agents/`、`.codex-plugin/`、`.claude-plugin/`、`.antigravity-plugin/`、`.mcp.json`、`mcp_config.json`）
- 随包 Skill、5 份参考页及 3 个零依赖运行时脚本（`skills/affinity-mcp/`）
- 用户说明与法务/安全文件（`README*.md`、`CHANGELOG*.md`、`PRIVACY*.md`、`TERMS*.md`、`SECURITY.md`、`LICENSE*`、`NOTICE`）
- 安装与 README 直接引用的图片（`assets/affinity-mcp-icon.svg`、`assets/affinity-mcp-settings.png`）
- 生产分支 Git 规则（`.gitattributes`、`.gitignore`）与校验/发布工作流（`.github/workflows/main-ci.yml`、`.github/workflows/release.yml`）

导出生产树时，[`scripts/export-production.mjs`](../scripts/export-production.mjs) 会把两份 `README*.md` 中指向 `docs/versioning.md` 的相对链接固定为对应开发提交的 HTTPS 链接，并复核完整文件集、安装引用与稳定版本。

## 双语更新日志规范

仓库统一只维护两份日志：[CHANGELOG.md](../CHANGELOG.md)（英文）与 [CHANGELOG.zh-cn.md](../CHANGELOG.zh-cn.md)（简体中文），遵循 [Keep a Changelog 1.1.0](https://keepachangelog.com/en/1.1.0/)：

- **日常开发 PR**：将随版交付给用户的变化追加到顶部 `## Unreleased` / `## 未发布` 下，分类使用三级标题 `Added` / `Changed` / `Fixed` / `Deprecated` / `Removed` / `Security`（对应“新增、变更、修复、废弃、移除、安全”），按该顺序排列并跳过空分类。纯维护、测试、CI 或内部文档调整不入日志。
- **正式发布 PR**：转正前须以普通用户视角通读并精简 `## Unreleased` / `## 未发布`，剔除内部实现、测试或过细的 SDK 开发细节，合并同一周期内重叠或被后续改动覆盖的条目，再去掉未发布标题并整理为 `## X.Y.Z - YYYY-MM-DD`（中英文一致，不含 `v` 前缀），分类统一使用三级标题 `### <Category>`，不回改历史事实或已发布 Release 的既定内容。
- **无用户可见变化**：仅在发布版本确无用户可见变化时，在版本下独立写 `No user-visible changes.` / `无用户可见变更。`，不与分类混用。
- **写作口径**：面向升级用户，每条通常 1–2 句，交代可见行为、适用条件或重要限制；不搬运内部实验样本细节、Skill 操作步骤或实现流水。变更时按需简明对比前后差异，双语语义与限制须对齐。

<a id="release-workflow"></a>
## 正式发版流程（两段 PR）

正式发版须获得用户明确授权，按以下两段线性 PR 完成：

1. **在 `develop` 准备发版 PR**：从最新的 `develop` 切出 `release/vX.Y.Z`，运行 `npm run version:set -- --version X.Y.Z`，先按普通用户视角审校并精简 `CHANGELOG.md` 和 `CHANGELOG.zh-cn.md` 中的 `## Unreleased` / `## 未发布`（剔除开发细节、合并重叠项）后再提升为 `## X.Y.Z - YYYY-MM-DD`，运行 `npm run check:version:stable && npm run check && npm test`。提交并向 `develop` 发起英文 PR，CI 通过后采用 `Rebase and merge` 或 `Squash and merge` 合并，并读回合并后的 `SOURCE_COMMIT`。
2. **导出生产树并向 `main` 提同步 PR**：
   - 常规发版：在 GitHub Actions 触发 `Release` 工作流（`workflow_dispatch`，`source_ref` 填 `develop` 或 `SOURCE_COMMIT`）。工作流会自动校验并导出生产树，创建或更新 `release/main-vX.Y.Z -> main` PR。由 `GITHUB_TOKEN` 创建的 PR 若处于待审批状态，在 PR 页面点击批准运行 `Main CI`（`Validate production tree`）。
   - 手动导出（首次引导或本次改动触及 `.github/workflows/main-ci.yml` / `release.yml` 时；GitHub 默认 `GITHUB_TOKEN` 不能推送工作流文件变更）：在 `SOURCE_COMMIT` 的干净 checkout 上运行 `npm run export:production -- --commit <SOURCE_COMMIT> --output <new-dir>`，将导出文件同步到基于 `origin/main` 的 `release/main-vX.Y.Z` 分支，提交正文附带 `Source: <SOURCE_COMMIT>` 后推送并手动发起 PR。
3. **合并 `main` 并自动发布**：确认 `Validate production tree` 通过后合并 `main` PR。`release.yml` 监听 `push` 到 `main`，自动校验稳定版本、从英文 `CHANGELOG.md` 提取该版本正文（`node dev-tools/scripts/check-version.mjs --root prod --extract-notes "$VERSION"`），在 `vX.Y.Z` 尚不存在时创建标签与 GitHub Release（绑定本次合并提交 `GITHUB_SHA`）。
4. **异常处理**：合并进 `main` 之前发现问题，直接在发版分支修正或关闭 PR；已经合并并对外发布后发现问题，统一 roll-forward 发布下一个补丁版本 `X.Y.(Z+1)`，不回改已发布 tag 或 Release。
