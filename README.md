<p align="center">
  <img src="assets/affinity-mcp-icon.svg" width="112" height="112" alt="Affinity MCP">
</p>

<h1 align="center">Affinity MCP</h1>

<p align="center">Local Model Context Protocol (MCP) plugin, stdio proxy, and sample-tested Agent Skills connecting Codex, Claude Code, ZCode, and Google Antigravity to Affinity by Canva (successor to Affinity Photo, Designer, and Publisher)</p>
<p align="center">
  <a href="https://github.com/Paloexiz/Affinity-MCP/releases"><img src="https://img.shields.io/github/v/release/Paloexiz/Affinity-MCP?style=flat-square&color=72BC44" alt="Latest Release"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-4C3B78?style=flat-square" alt="MIT License"></a>
  <img src="https://img.shields.io/badge/Node.js-24.20%2B-339933?style=flat-square" alt="Node.js 24.20+">
</p>
<p align="center">English | <a href="README.zh-cn.md">简体中文</a></p>
<p align="center">
  <a href="#quick-start">Quick start</a> ·
  <a href="#features">Features</a> ·
  <a href="#usage-notes">Usage notes</a> ·
  <a href="#common-questions">Common questions</a> ·
  <a href="#privacy-and-terms">Privacy and terms</a>
</p>

## Why use this plugin

Turning on **Enable Affinity MCP** in Affinity Settings only starts a local HTTP+SSE server (exposing script execution and built-in SDK docs); it does not register the server in AI clients or provide task-oriented workflow conventions and tested limits. This plugin fills the gap:

- **Ready-to-use client setup and local proxy**: Ships plugin configs for Codex, ZCode, Claude Code, and Google Antigravity, plus a bundled Node.js stdio proxy bridging to Affinity's local HTTP+SSE endpoint with preset timeout configs, structured failure diagnostics, and aborting in-flight requests on disconnect.
- **Sample-tested Skill workflows and known limits**: Because Affinity's MCP exposes a general scripting gateway rather than individual design tools, raw connections are prone to trial-and-error and destructive mistakes. The bundled Skill and references organize sample-tested workflows for typography, page geometry, and exports alongside documented pitfalls and limits (such as unsaved-work loss on async close, clearing a text flow when unlinking the front frame, and bleed or overflow checks).
- **Non-destructive local helpers**: Includes a read-only [connection smoke test](#check-a-real-installed-connection) script and a standalone Bleed/Trim/Margin [inspection preview guide](skills/affinity-mcp/references/inspection-preview.md) for troubleshooting and layout checks.

| | Built-in Affinity MCP alone | UI / AppleScript automation MCP | Affinity MCP (this plugin) |
| --- | --- | --- | --- |
| Control path | Local `http://localhost:6767/sse` + Affinity JS SDK | Simulated menus, clicks, and screenshots | Official `http://localhost:6767/sse` + Affinity JS SDK |
| Output & precision | Native layers and `.af` documents via scripts | Screen-dependent UI actions | Direct SDK access to layers, text frames, geometry, and exports |
| Client setup | Manual setup; no bundled stdio proxy | Separate bridge or automation server | Ready-to-use manifests for Codex, Claude Code, ZCode, and Antigravity + zero-dependency Node.js stdio proxy |
| Workflow guidance | Raw scripting gateway and SDK docs | Varies by server | Bundled Skill and references with sample-tested recipes, safety gates, and documented SDK limits |

<a id="quick-start"></a>
<a id="get-started"></a>

## Quick start

### Prerequisites

- **Affinity by Canva** (unified successor to Affinity Photo, Designer, and Publisher; must run locally on the same machine as your AI client)
- **Node.js** 24.20 or newer (24.21+ recommended)
- Supported AI client: **Codex**, **ZCode**, **Claude Code**, or **Google Antigravity**

### 1. Enable MCP service

In Affinity, open **Settings → Model Context Protocol** and turn on **Enable Affinity MCP** (default local endpoint: `http://localhost:6767/sse`).

<details>
<summary>Settings screenshot and permission descriptions</summary>

![Affinity's Model Context Protocol settings panel](assets/affinity-mcp-settings.png)

Enable the remaining permissions as needed:

| Permission | Setting | Description |
| --- | --- | --- |
| Desktop file access | **Access files on your Desktop** | Grants access to your Desktop directory only; not full disk access. |
| Read saved scripts | **Use saved scripts** | Allows reading scripts stored in Affinity's scripting panel. |
| Save scripts to panel | **Save scripts to your scripting panel** | Allows saving generated scripts to the scripting panel. |
| Local hint storage | **Save task hints to your device's local memory** | Stores task context hints locally on your machine. |
| Script network access | **Access networks** | Allows scripts to make outbound HTTP requests; disabling it does not affect local MCP operation. |
| Canva AI features | **Use Canva AI Studio features** | Enables Canva AI tools (premium tools consume plan allowances). |
| Anonymous hint sharing | **Share task hints with Affinity** | Shares anonymized task hints with Affinity (optional). |

</details>

<a id="install"></a>

### 2. Install the plugin

#### Codex

Search and install `affinity-mcp` in the plugin marketplace, or run:

```shell
codex plugin marketplace add Paloexiz/Affinity-MCP
codex plugin add affinity-mcp@affinity-mcp
```

#### Claude Code

Add the marketplace source and install:

```shell
claude plugin marketplace add https://github.com/Paloexiz/Affinity-MCP.git
claude plugin install affinity-mcp@affinity-mcp
```

#### ZCode

Go to **Settings → Plugins → Create → Add Plugin Marketplace**, enter `Paloexiz/Affinity-MCP`, and install **affinity-mcp** from your personal marketplace. You can also add a local repository path directly.

#### Google Antigravity

Install the complete plugin directory (follow the [Antigravity manual installation guide](https://antigravity.google/docs/plugins#manual-plugin-installation)):

- **Workspace**: Copy the plugin distribution files to `.agents/plugins/affinity-mcp/` in your project root.
- **Global**: Copy the plugin distribution files to `~/.gemini/config/plugins/affinity-mcp/` (or run `agy plugin install <path-or-repo>` if using the Antigravity CLI).

Then open **Customizations → Installed** in Antigravity, confirm **Community Tools for Affinity by Canva** (`affinity-mcp`) is enabled, and verify its MCP server (`affinity-mcp_affinity-by-canva`) is active.

> [!NOTE]
> Install the full plugin so the MCP server registers automatically. Installing only the Skill will not connect to Affinity.

### 3. Verify connection

Send this prompt to your AI client to test the connection:

> Connect to Affinity, list open documents, and do not make changes yet.

<a id="features"></a>
<a id="what-can-it-do"></a>
<a id="supported-features"></a>

## Features

| Category | Supported operations |
| --- | --- |
| Typography | Create Artistic Text and Frame Text; edit content, font families, sizes, and paragraph styles; link text frames. |
| Layer management | Inspect, select, rename, and reorder layers; toggle lock and visibility. |
| Layout & geometry | Align and resize objects, set page margins, draw basic vector shapes, and adjust fills and strokes. |
| Documents & exports | Save and reopen native documents; export to PNG, JPEG, SVG, PDF, and WebP. |

Usage example:

> Align the selected text frames to the left without changing their font sizes.

For each operation's scope, limits, and verified cases, see the [operation guide](skills/affinity-mcp/SKILL.md#supported-operations) and [verified test cases](skills/affinity-mcp/references/sdk-verified.md#version-boundaries).

<a id="usage-notes"></a>
<a id="before-you-use-it"></a>
<a id="unsupported-or-unverified-features"></a>

### Usage notes

- **Saving and closing documents**: In tests, `closeAsync` and `doc.promises.close()` closed never-saved documents without prompting and discarded their content. If you want to keep your work, save and verify it before closing instead of relying on a UI prompt. See [async close](skills/affinity-mcp/references/scripting-pitfalls.md#async-close) for tested cases and limits.
- **Unlinking text frames**: In the tested chains, unlinking a downstream frame left the full text upstream, where it could overflow, while the unlinked frame and any frames after it became empty. It does not split visible lines across frames or restore the separate text from before linking. Unlinking the first frame can clear the entire text flow, so avoid unlinking the front frame directly. See [linked text flow](skills/affinity-mcp/references/sdk-verified.md#linked-text-flow) for tested cases and limits.
- **Text layout and fit**: Pick Artistic Text or Frame Text based on your wrapping and alignment needs, and check Chinese punctuation, mixed styles, and overflow on the canvas. After creating or editing text, the Skill checks whether the width or height can be adjusted within your layout constraints. The SDK still has no verified general automatic-height command. For an eligible unlinked single frame, the Skill can shrink it to a known height or try tightening the bottom edge. It accepts the new height only after checking the resized frame for overflow and verifying the text and layout. Otherwise, an existing frame may only get the text update while keeping its size, with any extra space noted. See [text tool choice and content adaptation](skills/affinity-mcp/references/text-and-typography.md#text-tool-choice-and-refit).
- **Check exported files**: A successful export does not guarantee that bleed, multi-page layouts, font embedding, or custom dimensions came out as expected. Inspect the exported files yourself. See [export verification scope](skills/affinity-mcp/references/sdk-verified.md#verified-file-and-export-workflow).

<details>
<summary>Known limitations</summary>

The MCP interface does not cover everything available in Affinity's desktop UI. For example, we found no SDK control for custom Chinese punctuation hanging rules or vertical alignment inside a text frame, and default brush creation and async file copy still fail in tested builds. For linked text chains, verified cases include linking and unlinking two frames, flowing text through three frames across two spreads in one document, and changing the font size across a frame boundary ([details](skills/affinity-mcp/references/sdk-verified.md#linked-text-flow)); test other chain layouts and advanced selections before relying on them.

See the [SDK reference](skills/affinity-mcp/references/sdk-verified.md) for full limits and test records, and the [troubleshooting guide](skills/affinity-mcp/references/scripting-pitfalls.md) for connection, permission, and scripting issues.

</details>

<a id="common-questions"></a>

## Common questions

| Issue | Resolution |
| --- | --- |
| Connection fails | Make sure Affinity is running with MCP enabled in Settings (default `http://localhost:6767/sse`), and check that Node.js is 24.20 or newer (`node --version`, 24.21+ recommended). Seeing Affinity tools in your client does not mean the connection is active. |
| Duplicate tools | Disable any other plugin or MCP entry that also provides Affinity tools. |
| Updates not applied | Refresh the marketplace in your client, update the plugin, and restart your session to clear cached tools and Skill files. |
| Permission denied | Make sure **Access files on your Desktop** is enabled in Affinity Settings and the target file is inside your Desktop directory. |
| Tool discovery | With the default `AFFINITY_MCP_DISCOVERY=local`, the proxy lists bundled tools until the first call connects to Affinity. Custom ports and protocols use the same default. To fetch the latest catalog at startup, set `AFFINITY_MCP_DISCOVERY=online` in the proxy environment and restart the proxy. Connected sessions and pagination always use online discovery. |
| Request timeouts | Bundled hosts allow 30 seconds per tool call. By default, the proxy allows 29 seconds for a request that needs a new connection, including up to 10 seconds to connect. Calls on an existing connection retain 30 seconds. To change the proxy timeout, set `AFFINITY_MCP_REQUEST_TIMEOUT_MS` to an integer between 100 and 300000 ms and restart the proxy. The default is 30000. Configure host limits separately. |

<details>
<summary>Updating the plugin</summary>

Refresh the marketplace source and update the plugin:

**Codex CLI**:

```shell
codex plugin marketplace upgrade affinity-mcp
codex plugin add affinity-mcp@affinity-mcp
```

**Claude Code**:

```shell
claude plugin marketplace update affinity-mcp
claude plugin update affinity-mcp@affinity-mcp
```

**ZCode**: Refresh your personal marketplace and update. After updating, we recommend restarting your session so the updated tools and references take effect.

**Google Antigravity**: Replace the installed plugin files in `.agents/plugins/affinity-mcp/` or `~/.gemini/config/plugins/affinity-mcp/` (or reinstall via `agy plugin install`) and start a new conversation so updated tools and Skill files take effect.

See the [Changelog](CHANGELOG.md) ([简体中文](CHANGELOG.zh-cn.md)) for release history.

</details>

<a id="check-a-real-installed-connection"></a>
<details>
<summary>Advanced: Connection smoke test</summary>

With Affinity running and MCP enabled, run from the plugin directory:

```shell
node skills/affinity-mcp/scripts/affinity-mcp-smoke.mjs --plugin-root "<absolute-plugin-root>" --config codex
```

Replace `<absolute-plugin-root>` with the absolute installation path; use `--config shared` for Claude Code / ZCode, or `--config antigravity` for Google Antigravity.

The script checks the selected manifest, launch config, and proxy version, runs online tool discovery, and reads the SDK preamble. It does not run document scripts or change documents, settings, or the script panel. A pass confirms that the selected plugin copy reached its configured MCP endpoint, not that your client UI loaded this copy or that the full package is intact.

Your client can list tools even when Affinity is offline. The check forces online discovery and fails if the proxy falls back to the bundled catalog. If tool names, descriptions, or input schemas differ, the check can still pass with `catalogMatchesStatic` set to `false`. Use `online` to get the latest catalog. Older proxies without comparison data return `null` for this field.

If the proxy returns a JSON-RPC error, the script prints the numeric code along with any recognized failure phase and submission status (for example, `phase=connect, outcome=not_submitted` means the proxy could not connect and never sent the call). If reading the SDK preamble returns a tool error, it names the tool and shows a recognized diagnostic when available. It also reports if discovery used the fallback tool list.

</details>

<a id="privacy-and-terms"></a>

## Privacy and terms

By default, the plugin communicates only with the local Affinity service. However, any document data, text, and previews returned to your AI client are passed on to the model provider configured in that client. Review our [Privacy Policy](PRIVACY.md), [Terms of Service](TERMS.md), and [Security Policy](SECURITY.md) before use.

This is an open-source community project maintained by [Paloexiz](https://github.com/Paloexiz), not an official product of OpenAI, Z.ai, Anthropic, Google, Canva, or Affinity. Report issues via [GitHub Issues](https://github.com/Paloexiz/Affinity-MCP/issues) (public tracker; remove sensitive data before posting).

## Project structure and credits

Versioning, changelog, and release conventions are documented in the [versioning guide](https://github.com/Paloexiz/Affinity-MCP/blob/5bee66251ceb7356b3564d85bf635745fe25c938/docs/versioning.md).

The layout follows [Superpowers](https://github.com/obra/superpowers); ZCode reuses this format through its [plugin compatibility feature](https://zcode.z.ai/en/docs/plugin); the Claude Code integration follows the official [plugin guidelines](https://code.claude.com/docs/en/plugins-reference) and [marketplace specifications](https://code.claude.com/docs/en/plugin-marketplaces); the Google Antigravity integration follows the official [plugin guide](https://antigravity.google/docs/build-plugins).

The proxy implementation and bundled Skill are derived from [deba33/codex-plugins-by-deba33](https://github.com/deba33/codex-plugins-by-deba33) (source commit `9f2c2db` in Paloexiz's fork). Upstream MIT attribution is retained in [LICENSE.upstream](LICENSE.upstream) and [NOTICE](NOTICE). This project is licensed under the [MIT License](LICENSE).
