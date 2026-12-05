# Affinity MCP Changelog

English | [简体中文](CHANGELOG.zh-cn.md)

## 2026-12-05

### 0.6.0-dev.4

#### Changed

- Previously focused on horizontal centering by full glyph bounds and on hanging Chinese punctuation, the bundled Skill’s text alignment guidance now recommends aligning digits vertically against a common reference when unit letters have descenders, moving only text objects that can shift independently, preserving the shared baseline and line spacing, and checking clearance below the last line’s descenders (if a fixed frame or native table cell has no verified way to move its text, assess the alignment visually and report the limitation).
- The bundled Skill previously offered no dedicated guidance on visually aligning shapes, icons and labeled icons, and now covers geometric alignment on strict grids, optical centering by visible shape (retaining transparent bounds for positioning and allowing clearance for shadows), and aligning an icon with the first line or the whole multiline label before checking placement and agreed safety boundaries in detail views at the same scale and against the same reference.

## 2026-12-04

### 0.6.0-dev.3

#### Added

- Added native Google Antigravity plugin support as **Community Tools for Affinity by Canva** via `.antigravity-plugin/plugin.json` and `mcp_config.json` (with `timeoutSeconds: 30` covering both initial connection/tool discovery and each tool call), making the bundled Skill and references discoverable in Google Antigravity, and added `--config antigravity` to the connection smoke test (`affinity-mcp-smoke.mjs`).

#### Changed

- Shortened the Codex plugin subtitle and darkened its green accent for better contrast on white.
- Previously, the connection checker could accept disabled or malformed configurations, and it now rejects a plugin or server whose `disabled` flag is true or non-boolean, a local launcher with a remote `url` or `serverUrl`, and any explicit `type` other than `"stdio"` or `enabled` other than `true`.
- Previously, the connection checker resolved the proxy script path before checking the installation layout, and it now rejects script arguments containing a `..` path segment even when the path resolves to the bundled proxy.

#### Fixed

- Oversized client input could cause the proxy to buffer data without a limit. It now rejects newline JSON messages over 16 MiB (excluding LF), and legacy `Content-Length` bodies over 16 MiB or headers over 16 KiB (including CRLFCRLF), with a fixed stderr diagnostic and a nonzero exit. Limits apply per message and do not restrict returned Affinity previews.
- Excessive proxy stderr could cause the connection smoke test to retain unbounded output. It now fails beyond 1 MiB of raw stderr and drains the rest without retaining it; the existing 8 MiB stdout limit and fallback diagnostic priority within the stderr limit remain unchanged.

## 2026-12-03

### 0.6.0-dev.2

#### Added

- The bundled Skill adds recipes for reading text-flow overflow and toggling `hideOverflow`, and explains how to shrink an unlinked, unrotated, unsheared, fixed-width frame to a known height, resize it successively, or check a proposed bottom edge.

#### Changed

- Previously, the bundled configuration set a 60-second timeout for ZCode and no explicit tool-call timeout for Codex or Claude Code, and it now sets a 30-second limit per call to this plugin on all three hosts, with separate 30-second limits for ZCode connection and initial tool discovery.
- Previously, the bundled Skill called for checking the last visible line and clipping in an unlinked frame, and it now also requires reading `textFlow.getOverflowInfo().state` and rejecting a proposed height if the baseline already overflows, the state cannot be read, or the candidate returns `Safe`, `Warn`, or `Unknown`, even when the ink bounds or render appear unchanged.
- Clarified in the bundled Skill and both READMEs that no general automatic-height SDK command is verified, and noted in the bundled Skill that frame insets, first-baseline advance, columns, and per-line layout rectangles remain unavailable in the inspected SDK interfaces.

## 2026-12-01

### 0.6.0-dev.1

#### Added

- Added a text and typography guide (`text-and-typography.md`) for choosing a text tool, evaluating container dimensions and aligning text.

#### Changed

- The bundled Skill now groups references by task and links directly to the text and typography guide.
- Previously, the bundled Skill called for checking container constraints after creating or editing text, and its guidance now asks the agent to classify width and height separately, assess adjustable dimensions, and report wording and formatting, visible layout and overflow, and dimension fit separately, allowing a wording-only result when dimensions are fixed or a reliable target size or verified resize method is unavailable.

### 0.5.5-dev.5

#### Fixed

- When an endpoint returned valid SDK preamble text with a string or other non-boolean `isError`, the connection checker could report success. It now exits with a nonzero status and reports the invalid flag type without printing its value.
- A trailing slash in the configured MCP base URL could send discovery to the wrong path. Omitting the trailing slash from a base URL with a path prefix could also send requests for a directory-relative endpoint to the wrong directory. The proxy now uses the same discovery path with or without the trailing slash and resolves directory-relative endpoints against the configured base directory.

## 2026-11-30

### 0.5.5-dev.4

#### Fixed

- When a successful SDK preamble response mixed valid text with a value that was not a JSON object or a block without a nonblank string `type`, the connection checker could report success or display a JavaScript error. It now exits with a nonzero status and a fixed diagnostic.
- With a relative proxy path, the connection checker could accept a configuration that the host could not launch. For a relative path, the Codex check now requires an explicit `cwd` that points to the plugin root and verifies that it can enter that directory. For Claude Code and ZCode, the shared check requires an absolute proxy path after variable expansion and accepts an omitted `cwd` or `.`. If a configuration file contains only `null`, the diagnostic names the file. If the installation directory or proxy script is missing, it reports the filesystem error code and omits the private path.
- After a successful preamble read, the connection checker could report a tool call failure if the proxy exited unsuccessfully, wrote an extra line, or left incomplete output. It now reports these as cleanup failures. If discovery used the fallback tool list, a subsequent cleanup failure still leaves discovery as the primary failure.

## 2026-11-27

### 0.5.5-dev.3

#### Fixed

- Fixed the proxy trying to send requests when Affinity supplied an empty endpoint. Tool calls now report an `endpoint` error immediately.
- Fixed outstanding HTTP requests staying open after the connection to Affinity failed. The proxy now closes those requests and reports the first failure it detected to calls that are still waiting.

### 0.5.5-dev.2

#### Fixed

- When the proxy returned a JSON-RPC error during the connection check, the checker reported only the stage and numeric error code without the proxy's failure details. Now it also includes the proxy's recognized failure phase and submission outcome when available.
- When the configured MCP endpoint returned a tool error (`isError`) while reading the SDK preamble, the connection checker reported only that the preamble tool returned `isError`. The checker now states that the configured MCP endpoint returned an error from `read_sdk_documentation_topic` and includes a recognized safe diagnostic when available.
- When tool discovery fell back to the offline tool list and another error occurred in the same connection check, the checker dropped the fallback-discovery warning. Now it appends that warning to the failure message.

## 2026-11-26

### 0.5.5-dev.1

#### Changed

- Clarify in the READMEs and bundled Skill that a passing connection check verifies only the selected manifest, launch configuration, proxy version, online tool discovery, and SDK preamble; it does not verify complete package files or file integrity.

#### Fixed

- When a client sent a valid `notifications/cancelled` notification while a `tools/call` was still waiting for a connection, the call could still be submitted. Now the proxy prevents that call from being submitted while keeping other calls and the shared connection active; calls already attempted may still run and are not rolled back.
- If a client reused a request ID while the first `tools/call` was still waiting for a connection, both calls could proceed. The proxy now rejects the second call with `-32600`.

## 2026-10-27

### 0.5.4

#### Added

- Add bundled Skill workflow recipes with bounded sample limits for basic rectangle Boolean operations (union, subtract, intersect, XOR), ordinary character insertion, detached values and RGBA8 pixel readback, synchronous PNG/JPEG/SVG/PDF/WebP and asynchronous PNG export of the current spread (without Bleed), and synchronous native save-as and reopen of a task-owned file.
- Add bundled Skill workflow recipes with documented limits for three-frame linked text across spreads, resizing a text frame to a known height without automatic height calculation, two-page whole-document and selected-page PDF export, transparent mixed Chinese and Latin text export (including explicit native `Size` and asynchronous PNG for the current page), and asynchronous native save-as, overwrite, and reopen of a task-owned file.
- Add a bundled Skill recipe for asynchronous resource packaging with `PackageResourcesPolicy.None` on a task-owned sample without external linked resources: packaging keeps the live document's original path and leaves pre-existing unsaved changes marked dirty, so users who want to save the current project must still execute a save.
- Add a bundled Skill recipe for reusing an existing `PathBrush`. First apply a brush preset to the source curve in the UI, then clone its `PathBrush`, adjust the width, and apply the brush to another curve using single-field line-style masks. In the sample, both `PathBrush.createDefault()` and `RasterBrush.createDefault()` threw errors. The SDK interfaces checked offered no other way to obtain a `RasterBrush` instance, so cloning, modifying, and painting with one were not tested.

#### Changed

- Reorganize both READMEs around quick start, usage notes, and common questions, and update the bundled Skill to treat recipes as shared across operating systems when runtime APIs and preconditions match, using recorded OS labels as provenance rather than an allowlist.
- Update the bundled Privacy Policy to state that your AI client will typically send document text, script outputs, and canvas previews returned by tools to your chosen AI model provider, where they may be logged or retained; how that data is handled depends on the terms and account settings of your AI client and model provider.
- Update the bilingual Terms of Service wording to state that operations involving file writes, network calls, paid AI tools, hint sharing, or issue reporting must remain within explicit user authorization (instead of "should remain within the relevant authorization"), while noting that the bundled Skill only guides the AI and the local proxy does not independently audit permissions or verify script intent.
- Previously, the 0.5.3 READMEs listed frame linking as unverified, and the 0.5.4 READMEs and bundled Skill now advise excluding the first frame from ordinary unlinking based on the tested cases (unlinking the destination in the two-frame sample left the merged text in the source without restoring the original texts, while unlinking the middle frame in the three-frame chain left all text upstream and emptied the middle and downstream frames, and unlinking the first frame cleared the entire Story).
- Update the bundled Skill and README guidance to require deciding whether to save or discard unsaved work before an asynchronous close, as tested `closeAsync` and `promises.close` calls discarded unsaved content directly without showing a save prompt.
- Update the bundled Skill's text editing guidance to note that whole-Story or cross-run `createSetText` replacement does not guarantee that mixed formatting is preserved: even when the call succeeds (including replacing with the same string or equal-length text across a style boundary), character runs can merge or shift, so formatting tasks must verify character and paragraph runs before and after editing.
- Update the bundled Skill's export guidance to require reading back native Bleed settings and inspecting actual output dimensions or PDF boxes whenever complete Bleed is required: default areas (`CurrentSpread`) and print presets (such as print PDF `WholeDocument`) can omit outer Bleed even when Bleed was requested at creation and export records report `OK`, and no general include-Bleed option is verified.
- Update the bundled Skill's packaging guidance with an offline fidelity verification requirement for linked images: in a separate `PackageResourcesPolicy.IncludeImages` sample, reopening a package via `Document.load` after the linked source image became unavailable (such as being renamed, moved, or removed) kept text, geometry, and resource metadata intact while the exported image region degraded; verify actual original files and an offline render before portable delivery, and do not delete source files still in use.

#### Fixed

- Earlier bundled Skill references recorded ordinary character insertion as failing at construction, while older SDK hints claimed every Mac asynchronous PNG export fails with `NO_ENVIRONMENT` (earlier bundled references had already recorded asynchronous `PNG/CurrentPage`, but not `PNG/CurrentSpread`). Now the references record passing bounded 3.3.1.4940 MacOS samples for ordinary character insertion and asynchronous `PNG/CurrentSpread` export via `promises.export` (alongside updated asynchronous `PNG/CurrentPage` coverage), while keeping `FileSystemPromises.copyFile` as failing and recording two `ExportScale` factory counterexamples.
- Earlier bundled Skill references pointed to `VectorBrush` and `lineStyle.vectorBrush`. Now the references record that `lineStyle.vectorBrush` was undefined and `/vectorbrush.js` failed to load on 3.3.1.4940 MacOS, and update brush references to `PathBrush` and `lineStyle.pathBrush`. In that build, `PathBrush.createDefault()` and `RasterBrush.createDefault()` both threw a “not yet implemented in C++ API” error. No other way to obtain a `RasterBrush` instance was found in the SDK interfaces checked.

### 0.5.4-dev.8

No user-visible changes.

## 2026-10-26

### 0.5.4-dev.7

No user-visible changes.

### 0.5.4-dev.6

No user-visible changes.

## 2026-10-25

### 0.5.4-dev.5

#### Changed

- Update the usage notes in both READMEs to state the tested behavior for unlinking non-front text frames, warn that unlinking the front frame can clear the entire Story, and advise rejecting front-frame targets before ordinary unlinking.

### 0.5.4-dev.4

No user-visible changes.

## 2026-10-22

### 0.5.4-dev.3

#### Added

- Add a bundled Skill recipe for reusing an existing `PathBrush`. First apply a brush preset to the source curve in the UI, then clone its `PathBrush`, adjust the width, and apply the brush to another curve using single-field line-style masks. In the sample, both `PathBrush.createDefault()` and `RasterBrush.createDefault()` threw errors. The SDK interfaces checked offered no other way to obtain a `RasterBrush` instance, so cloning, modifying, and painting with one were not tested.
- Add bundled Skill recipes with documented limits for three-frame linked text across spreads, resizing a text frame to a known height without automatic height calculation, two-page whole-document and selected-page PDF export, transparent mixed Chinese and Latin text export (including explicit native `Size` and asynchronous PNG for the current page), and asynchronous native save-as, overwrite, and reopen of a task-owned file.
- Add a bundled Skill recipe for asynchronous resource packaging with `PackageResourcesPolicy.None` on a task-owned sample without external linked resources: packaging keeps the live document's original path and leaves pre-existing unsaved changes marked dirty, so users who want to save the current project must still execute a save.

#### Changed

- Previously, the bundled Skill described unlinking the destination in a two-frame sample, and it now calls for excluding the first frame from ordinary unlinking because, in the tested three-frame chain, unlinking the first frame cleared the entire Story while unlinking the middle frame left all text upstream and emptied the middle and downstream frames.
- Update the bundled Skill's text editing guidance to note that whole-Story or cross-run `createSetText` replacement does not guarantee that mixed formatting is preserved: even when the call succeeds (including replacing with the same string or equal-length text across a style boundary), character runs can merge or shift, so formatting tasks must verify character and paragraph runs before and after editing.
- Update the bundled Skill's export guidance to require reading back native Bleed settings and inspecting actual output dimensions or PDF boxes whenever complete Bleed is required: default areas (`CurrentSpread`) and print presets (such as print PDF `WholeDocument`) can omit outer Bleed even when Bleed was requested at creation and export records report `OK`, and no general include-Bleed option is verified.
- Update the bundled Skill's packaging guidance with an offline fidelity verification requirement for linked images: in a separate `PackageResourcesPolicy.IncludeImages` sample, reopening a package via `Document.load` after the linked source image became unavailable (such as being renamed, moved, or removed) kept text, geometry, and resource metadata intact while the exported image region degraded; verify actual original files and an offline render before portable delivery, and do not delete source files still in use.

## 2026-10-21

### 0.5.4-dev.2

#### Changed

- Update the bundled Privacy Policy to state that your AI client will typically send document text, script outputs, and canvas previews returned by tools to your chosen AI model provider, where they may be logged or retained; how that data is handled depends on the terms and account settings of your AI client and model provider.
- Update the bilingual Terms of Service wording to state that operations involving file writes, network calls, paid AI tools, hint sharing, or issue reporting must remain within explicit user authorization (instead of "should remain within the relevant authorization"), while noting that the bundled Skill only guides the AI and the local proxy does not independently audit permissions or verify script intent.

### 0.5.4-dev.1

#### Added

- Add bundled Skill workflow recipes with bounded sample limits for basic rectangle Boolean operations (union, subtract, intersect, XOR), ordinary character insertion, detached values and RGBA8 pixel readback, synchronous PNG/JPEG/SVG/PDF/WebP and asynchronous PNG export of the current spread (without Bleed), and synchronous native save-as and reopen of a task-owned file.

#### Changed

- Reorganize both READMEs around quick start, usage notes, and common questions, and update the bundled Skill to treat recipes as shared across operating systems when runtime APIs and preconditions match, using recorded OS labels as provenance rather than an allowlist.
- Update the bundled Skill and README guidance to treat linked text frames as one merged Story; in the tested two-frame samples, unlinking the destination left the full merged Story in the source and emptied the destination instead of restoring separate texts.
- Update the bundled Skill and README guidance to require deciding whether to save or discard unsaved work before an asynchronous close, as tested `closeAsync` and `promises.close` calls discarded unsaved content directly without showing a save prompt.

#### Fixed

- Earlier bundled Skill references recorded ordinary character insertion as failing at construction, while older SDK hints claimed every Mac asynchronous PNG export fails with `NO_ENVIRONMENT` (earlier bundled references had already recorded asynchronous `PNG/CurrentPage`, but not `PNG/CurrentSpread`). Now the references record passing bounded 3.3.1.4940 MacOS samples for ordinary character insertion and asynchronous `PNG/CurrentSpread` export via `promises.export`, while keeping `FileSystemPromises.copyFile` as failing and recording two `ExportScale` factory counterexamples.
- Earlier bundled Skill references pointed to `VectorBrush` and `lineStyle.vectorBrush`. Now the references record that `lineStyle.vectorBrush` was undefined and `/vectorbrush.js` failed to load on 3.3.1.4940 MacOS, switch brush references to `PathBrush` and `lineStyle.pathBrush`, and note that default brush factories still throw placeholder errors while acquiring a usable brush instance remains unverified.

## 2026-10-20

### 0.5.3

#### Changed

- Update the bundled Skill's text tool guidance to choose between Frame Text and Artistic Text based on layout constraints (paragraphs, wrapping, containers, and alignment) instead of preferring Artistic Text by default.
- Update the bundled Skill's alignment guidance to distinguish visual alignment of Chinese body text from full-glyph-bounds centering, and note that while single-line samples verified switching optical alignment modes (`None`, `Manual`, `Font`) through the SDK, no SDK entry point was found for custom punctuation hanging rules.

### 0.5.2

No user-visible changes.

### 0.5.1

#### Fixed

- The 0.5.0 installation package accidentally included seven development SDK evidence files (five verification images and two geometry fixtures). Now those files are removed from the release package.

### 0.5.0

#### Added

- Add a bundled local inspection helper (`inspection-preview.mjs`) and Skill guide that generate a standalone SVG inspection preview from a clean complete-Bleed PNG and matching geometry JSON—showing outer Bleed, Trim, and enabled Margin outlines over a transparency checkerboard—without modifying the Affinity document or proxy.
- Add bilingual release notes (`CHANGELOG.md` in English and `CHANGELOG.zh-cn.md` in Simplified Chinese) with links from both READMEs.

#### Changed

- Reorganize the bundled Skill entry point by session path and add execution-efficiency and undo-boundary guidance, including a conditional single-call complete PNG preview recipe for covered small synthetic samples (requiring authorized Desktop file access, host native image forwarding, and a verified complete selection when outer Bleed must be included).
- Add Bleed, enabled Margin, essential-content safety, and full-bleed background coverage preflight checks to the bundled Skill guidance for posters, flyers, covers, new layouts, and redesigns.

## 2026-10-16

### 0.4.3

#### Added

- Add bilingual Privacy Policy and Terms of Service in English and Simplified Chinese, with links in installation guides and plugin listings.

### 0.4.2

No user-visible changes.

### 0.4.2-dev.1

No user-visible changes.

## 2026-10-15

### 0.4.1

#### Changed

- Both READMEs now link to the versioning guide for channel numbering and changelog conventions.

## 2026-10-14

### 0.4.1-dev.1

No user-visible changes.

## 2026-10-13

### 0.4.0

#### Changed

- Previously, the proxy and connection checker shipped in the top-level `scripts/` directory, and they now ship in `skills/affinity-mcp/scripts/`, so run `node skills/affinity-mcp/scripts/affinity-mcp-smoke.mjs` with the same arguments for manual checks and continue to install the complete plugin to register MCP.
- Remove internal development docs, hooks, tests, and developer tools from the release package.

#### Fixed

- When an SSE stream contained a bare `event` or `data` line without a colon, the proxy ignored it. Now bare `event` resets the event type and bare `data` appends a newline.

## 2026-10-12

### 0.4.0-dev.1

#### Changed

- Previously, the proxy and connection checker shipped in the top-level `scripts/` directory, and they now ship in `skills/affinity-mcp/scripts/`, so run `node skills/affinity-mcp/scripts/affinity-mcp-smoke.mjs` with the same arguments for manual checks and continue to install the complete plugin to register MCP.

#### Fixed

- When an SSE stream contained a bare `event` or `data` line without a colon, the proxy ignored it. Now bare `event` resets the event type and bare `data` appends a newline.

### 0.3.0

#### Added

- Add a connection check script (`affinity-mcp-smoke.mjs`) for an explicitly selected plugin installation to verify its launch configuration, manifest and proxy versions, online `tools/list` pagination (failing if offline fallback tools are used), SDK preamble readback, and clean proxy shutdown.

#### Fixed

- Invalid client JSON-RPC IDs, non-object `params`, malformed `tools/list` or `tools/call` parameters, and `c`/`C`-prefixed non-header inputs could bypass local validation or trigger wrong legacy `Content-Length` framing, and an empty-string `cursor` fell back to static tools on error. Now the proxy validates client requests and standalone `Content-Length` headers locally before connecting upstream, and rejects failed `tools/list` calls whenever `cursor` is provided, including `""`.
- The proxy previously accepted unvalidated upstream `initialize` results and JSON-RPC payloads, did not answer upstream requests such as `ping`, and split SSE streams only on LF (`\n`). Now it validates upstream `initialize` fields, protocol version match, and JSON-RPC message shapes, replies to upstream requests (closing that connection and rejecting calls still waiting on it if reply delivery fails), and handles bare CR and split CRLF SSE line endings.

## 2026-10-09

### 0.2.0

#### Added

- Support configuring upstream request and POST timeouts via `AFFINITY_MCP_REQUEST_TIMEOUT_MS` (100–300000 ms, default 30000 ms; invalid values exit at startup) and structured JSON-RPC error diagnostics identifying `phase` (`connect`, `endpoint`, `post`, `response`, `sse`, `upstream`) and `outcome` (`not_submitted` vs. `unknown` for attempted `tools/call` requests).

#### Changed

- Add bundled Skill guidance for choosing between Artistic Text and Frame Text, multiline paragraph centering and glyph-bounds alignment (from tested 3.3.0.4850 Win32 samples), target-scope/parent-coordinate checks and a representative sample gate before bulk text or layout edits, and updated 3.3.0.4850 Win32 boundaries for synchronous disposable document close and plain text replacement.
- Update the bundled Skill to reuse confirmed SDK documentation during an unchanged connection and application build, and add structured session-recovery guidance with mandatory in-script document UUID verification before modifying existing documents.

#### Fixed

- Client `initialize` previously echoed arbitrary `protocolVersion` values without type checks, non-`connect` proxy errors always appended the startup hint, SSE failures during endpoint wait or initialization could be missed, and POST/SSE completion races did not separate `post` and `response` timeouts. Now `initialize` validates `protocolVersion` as a string and returns the proxy's supported version (`2025-11-25`), only `connect` failures show the Affinity startup hint, initialization aborts on stream errors, and the first terminal POST/SSE event settles each request without duplicate responses.

## 2026-09-15

### 0.1.0

#### Added

- Initial release for Codex, ZCode, and Claude Code, including the local Node.js MCP proxy for connecting to Affinity by Canva's local MCP server (forwarding SDK documentation, script execution, spread and selection previews, script library, and hint tools) and the bundled Affinity Skill and references.
