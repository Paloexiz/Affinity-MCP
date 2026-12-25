# Affinity MCP Changelog

English | [简体中文](CHANGELOG.zh-cn.md)

## Unreleased

### 0.7.0-dev.2

#### Changed

- Extended the bundled Skill's text editing guidance for unlinked single frames to cover variable-length and cross-run compound replacements that reapply formatting using post-edit story ranges (attribute and undo readback verified; check visible layout per task, and linked frames remain outside the recorded samples).
- Updated the bundled Skill's font, colour, and fill snapshot guidance to reflect variable-bold object readback (`{ regular, bold }`), non-RGB colour-space preservation alongside silent `rgbauf` conversion, and `GradientFill`, `NoFill`, and `HatchFill` readback (bitmap/mesh/diffusion fills, spot colours, and `isVariableItalic === true` remain outside the recorded samples).
- Updated the bundled Skill's hierarchy guidance to cover populating and moving nodes into non-empty `node.enclosures` separately from `node.children` with single-step undo (check clipping or masking appearance per task).

## 2026-12-24

### 0.7.0-dev.1

#### Changed

- The bundled Skill separates read-only queries, edits and follow-up adjustments. Its reusable examples cover nested objects and before-and-after comparisons, including a text snapshot for an unlinked frame with a one-position paragraph terminator. The example covers selected style attributes.
- By default, the proxy now lists bundled tools and connects to Affinity on the first call (previously `tools/list` connected online at startup) to reduce contention when sessions start together. Set `AFFINITY_MCP_DISCOVERY=online` to fetch the live catalog at startup.
- The connection checker forces online discovery and reports whether the live and bundled catalogs match in `catalogMatchesStatic`.
- The proxy marks SDK topic listing and reading, selection previews and spread previews as read-only. Clients that honor this hint may require fewer approvals. Script execution is unchanged.

#### Fixed

- Clients that only list tools no longer hold an Affinity connection indefinitely. After about 30 idle seconds the proxy releases that connection and can reconnect on demand in the same stdio session. Connections used for tool calls are exempt.
- Fixed separate connection and request timers that could outlast the host deadline. By default, any request that needs a new connection budgets up to 10 seconds for connection setup within 29 seconds total.
- Fixed cancelled handshakes and online tool-list requests continuing to occupy the session or return responses. The proxy now aborts a handshake when the last waiting request is cancelled, suppresses responses and fallbacks for cancelled online `tools/list` requests, and rejects duplicate IDs for active online `tools/list` requests with `-32600` (matching waiting `tools/call` requests).

## 2026-12-15

### 0.6.3

#### Changed

- Updated plugin listing descriptions and search keywords across the Codex, Claude Code, ZCode, and Google Antigravity manifests to name Affinity by Canva (Photo, Designer, Publisher) and cover SDK scripting, typography, layout, exports, and document previews.

### 0.6.2

#### Changed

- On each new upstream Affinity connection (including read-only inventory), the proxy instructions and bundled Skill require reading the SDK preamble and only the affected topics needed for the current script, checking native parameter ranges before constrained calls or struct writes. The bundled Skill defers write declarations until after inventory, routes single-object transforms, batches, geometry, renders, and exports directly, and confirms selection membership before selection renders or node-selection exports.
- When a text replacement reaches the last visible character of a story, the bundled Skill captures glyph and paragraph formatting runs through the end of the story (including any trailing terminator) in the pre-write baseline and compares them after writing (including in any independent readback). For equal-length digit replacements in the final run of an unlinked single text frame, it also covers preserving a differently styled paragraph terminator within the same compound edit (attribute and undo readback verified; visual verification is still required per task).
- For full-bleed PDF and PNG deliveries, the bundled Skill checks PDF page boxes, all four outer edges, and colour tolerances separately per deliverable, and covers a conditional local post-processing route (mapping measured trim and bleed boxes onto a fresh RGB PDF copy and rasterizing full-bleed PNG at target DPI) only when local finishing is permitted on a verified rectangular page; native-only deliverables retain and report native export colour-conversion, selection `TrimBox`, and outer-bleed limits (transparency, spot colours, PDF/X, rotated pages, and multi-page output remain outside the recorded sample).
- The proxy replaces periodic polling for the SSE endpoint with an event-driven wait (keeping the 5-second timeout limit), starting upstream initialization as soon as a valid endpoint arrives.
- After an uncertain write (unknown outcome, empty or truncated output, or error text returned without an error flag), the proxy instructions and bundled Skill require restoring connection prerequisites and target identity, comparing actual state with the original baseline and intended result, and never replaying writes blindly. The bundled Skill also covers re-identifying a reopened document by its persistent identity (when available) alongside recorded spread, parent-chain, target, and protected state.

### 0.6.2-dev.1

#### Changed

- On each new upstream Affinity connection (including read-only inventory), the proxy instructions and bundled Skill require reading the SDK preamble and only the affected topics needed for the current script, checking native parameter ranges before constrained calls or struct writes. The bundled Skill defers write declarations until after inventory, routes single-object transforms, batches, geometry, renders, and exports directly, and confirms selection membership before selection renders or node-selection exports.
- When a text replacement reaches the last visible character of a story, the bundled Skill captures and compares glyph and paragraph formatting runs through the end of the story (including any trailing terminator). For equal-length digit replacements in the final run of an unlinked single text frame, it also covers preserving a differently styled paragraph terminator within the same compound edit (attribute and undo readback verified; visual verification is still required per task).
- For full-bleed PDF and PNG deliveries, the bundled Skill verifies all four outer edges and colours of each deliverable and distinguishes native Affinity exports from locally post-processed files.
- The proxy replaces periodic polling for the SSE endpoint with an event-driven wait (keeping the 5-second timeout limit), starting upstream initialization as soon as a valid endpoint arrives.
- After an uncertain write (unknown outcome, empty or truncated output, or error text returned without an error flag), the proxy instructions and bundled Skill require restoring connection prerequisites and target identity, comparing actual state with the original baseline and intended result, and never replaying writes blindly. The bundled Skill also covers re-identifying a reopened document by its persistent identity.

## 2026-12-14

### 0.6.1

#### Changed

- For multi-page Layout spreads, the bundled Skill now distinguishes spread-relative and document-wide page indices and limits boundary estimates to contiguous, horizontally arranged rectangular pages, using known dimensions or a fold template as a cross-check. It reports measured content insets separately and marks native trim, margins, or bleed as unknown wherever a reading cannot be tied to the target page.

#### Fixed

- Fixed the connection checker reporting a pass when the SDK preamble included an image block with missing or incorrectly typed data or MIME type.

## 2026-12-09

### 0.6.1-dev.1

#### Changed

- For multi-page Layout spreads, the bundled Skill now distinguishes spread-relative and document-wide page indices and limits boundary estimates to contiguous, horizontally arranged rectangular pages, using known dimensions or a fold template as a cross-check. It reports measured content insets separately and marks native trim, margins, or bleed as unknown wherever a reading cannot be tied to the target page.

#### Fixed

- Fixed the connection checker reporting a pass when the SDK preamble included an image block with missing or incorrectly typed data or MIME type.

## 2026-12-07

### 0.6.0

#### Added

- Added native Google Antigravity plugin support as **Community Tools for Affinity by Canva**, supporting workspace or global installation and `--config antigravity` smoke checks, with the bundled config setting 30-second host limits for connection plus initial discovery and per tool call.
- Added a text and typography guide (`text-and-typography.md`) to the bundled Skill, along with recipes for shrinking an unlinked, unrotated, unsheared, fixed-width single text frame to a known height, checking a proposed bottom edge, reading overflow state, and toggling `hideOverflow` (accepting a candidate height only when baseline and resized overflow states read back as `None`; no verified general automatic-height command is available).
- Added visual alignment guidance to the bundled Skill covering vertical digit alignment when unit letters have descenders (visual assessment only when fixed frames or native table cells lack a verified move route), optical centering for asymmetric shapes and icons, and choosing the first line or whole label for icons beside multiline text.

#### Changed

- Unified the per-call timeout across Codex, Claude Code, and ZCode to 30 seconds (previously 60 seconds on ZCode and unset on Codex and Claude Code), with separate 30-second limits for ZCode connection and initial discovery; the proxy also strips upstream `_meta.timeoutMs` overrides during online tool discovery.
- Updated the bundled Skill's guidance after creating or editing text (previously a single combined container-constraint check) to classify width and height separately and report wording and formatting, visible layout and overflow, and dimension fit independently, allowing wording-only edits at the original frame size when dimensions are fixed or no reliable target size or verified resize route is available.
- Tightened connection checker validation to reject disabled plugins or servers, invalid enable/disable flags or transport types, local launchers mixed with remote URLs, and proxy script paths containing `..` segments.
- Clarified in both READMEs and the bundled Skill that a passing connection check verifies only the selected copy's manifest, launch configuration, proxy version, online discovery, and SDK preamble, not full package completeness or file integrity.
- Shortened the Codex plugin subtitle and darkened its green accent for better contrast on white.

#### Fixed

- Fixed tool calls still being sent if cancelled while waiting for a connection, or both calls proceeding when a request ID was reused before connection; the proxy now suppresses cancelled pending calls (already submitted calls may still run) and rejects duplicate request IDs while waiting for a connection with `-32600`.
- Fixed discovery and relative-endpoint path resolution for base URLs with a path prefix or trailing slash, and accepting empty endpoints; the proxy now resolves both against the configured base directory and rejects empty endpoints before sending requests.
- Fixed in-flight HTTP requests remaining open after an Affinity connection failure; the proxy now aborts those requests and reports the first observed failure to waiting calls.
- Fixed unbounded proxy buffering on oversized client input; the proxy now exits with an error when a newline-delimited message or legacy frame body exceeds 16 MiB, or a legacy header exceeds 16 KiB (Affinity previews are unaffected).
- Fixed the connection checker accepting unlaunchable proxy paths, passing malformed SDK preamble responses, and retaining unbounded proxy stderr; it now enforces host-specific script path and working-directory rules, rejects malformed content blocks and non-boolean `isError` values, and fails above 1 MiB of raw stderr while draining remaining output.
- Fixed abnormal exits, extra lines, or incomplete output after a valid preamble being reported as tool-call failures, and diagnostic context being dropped on failure; the checker now classifies those outcomes as cleanup failures and preserves failure phase, submission outcome, preamble tool errors, and fallback-discovery warnings.

## 2026-12-05

### 0.6.0-dev.4

#### Changed

- Expanded the bundled Skill's text alignment guidance: numeric entries with descending unit letters now align vertically on the digit body, moving only independently movable text objects, preserving shared baselines and line spacing, and checking clearance below the last line's descenders (visual assessment only and report the limitation when fixed frames or native table cells lack a verified move route).
- Expanded the bundled Skill's layout guidance to cover visual alignment for shapes, icons, and labeled icons: geometric alignment on strict grids, optical centering by visible shape (retaining transparent bounds for positioning and allowing clearance for shadows), and choosing the first line or whole block for icons beside multiline labels before checking placement and agreed safety boundaries in detail views at the same scale and reference.

## 2026-12-04

### 0.6.0-dev.3

#### Added

- Added native Google Antigravity plugin support as **Community Tools for Affinity by Canva** (`.antigravity-plugin/plugin.json` and `mcp_config.json`, with `timeoutSeconds: 30` covering both initial connection/discovery and each tool call), and added `--config antigravity` to the connection checker.

#### Changed

- Shortened the Codex plugin subtitle and darkened its green accent for better contrast on white.
- Tightened connection checker validation to reject disabled plugins or servers (`disabled` set to `true` or non-boolean), explicit `enabled` other than `true` or `type` other than `"stdio"`, local launchers mixed with remote `url` or `serverUrl`, and proxy script arguments containing `..` segments.

#### Fixed

- Fixed unbounded proxy buffering on oversized client input: the proxy now exits with an error and a fixed stderr diagnostic when a newline JSON message (excluding LF) or legacy frame body exceeds 16 MiB, or a legacy header (including CRLFCRLF) exceeds 16 KiB (Affinity previews are unaffected).
- Fixed unbounded stderr retention in the connection checker: raw stderr above 1 MiB now fails the check and drains remaining output while preserving the 8 MiB stdout limit and fallback diagnostic priority within the stderr limit.

## 2026-12-03

### 0.6.0-dev.2

#### Added

- Added bundled Skill recipes for reading text-flow overflow state, toggling `hideOverflow`, and shrinking, successively resizing, or checking a proposed bottom edge on an unlinked, unrotated, unsheared, fixed-width single text frame.

#### Changed

- Unified the per-call timeout for Codex, Claude Code, and ZCode to 30 seconds (previously 60 seconds on ZCode and unset on Codex and Claude Code), with separate 30-second limits for ZCode connection and initial discovery; the proxy also strips upstream `_meta.timeoutMs` overrides during online tool discovery.
- Tightened the bundled Skill's unlinked single-frame resize gate: in addition to checking the last visible line and clipping, it now requires reading `textFlow.getOverflowInfo().state` and rejecting any candidate height if the baseline overflows, readback fails, or the state returns `Safe`, `Warn`, or `Unknown`, even when ink bounds or renders appear unchanged.
- Clarified in the bundled Skill and both READMEs that no general automatic-height SDK command is verified, and noted in the bundled Skill that frame insets, first-baseline advance, columns, and per-line layout rectangles remain unavailable in the inspected SDK interfaces.

## 2026-12-01

### 0.6.0-dev.1

#### Added

- Added a text and typography guide (`text-and-typography.md`) to the bundled Skill for choosing a text tool, evaluating container dimensions, and aligning text.

#### Changed

- Reorganized the bundled Skill entry to group references by task and link directly to the text and typography guide.
- Updated the bundled Skill's guidance after creating or editing text to classify width and height constraints separately, assess adjustable dimensions, and report wording and formatting, visible layout and overflow, and dimension fit independently, allowing wording-only edits when dimensions are fixed or no reliable target size or verified resize method is available.

### 0.5.5-dev.5

#### Fixed

- Fixed the connection checker reporting success when an SDK preamble returned valid text with a non-boolean `isError` flag; it now exits with an error reporting the invalid flag type without printing the raw value.
- Fixed discovery and relative-endpoint path resolution when the configured MCP base URL had a trailing slash or a path prefix without one; the proxy now resolves both against the configured base directory.

## 2026-11-30

### 0.5.5-dev.4

#### Fixed

- Fixed the connection checker reporting success or throwing a JavaScript error when a preamble response mixed in non-object blocks or blocks without a nonblank string `type`; it now exits with an error and a fixed diagnostic.
- Fixed the connection checker accepting unlaunchable relative proxy paths: Codex now requires an explicit, accessible plugin-root `cwd` for relative paths, and the shared Claude Code/ZCode config requires an absolute path after variable expansion (`cwd` omitted or `.`); `null`-only configs name the file, and missing paths report the filesystem error code without printing private paths.
- Fixed abnormal proxy exits, extra lines, or incomplete output after a valid preamble being reported as tool-call failures; they are now reported as cleanup failures while keeping fallback discovery as the primary failure when applicable.

## 2026-11-27

### 0.5.5-dev.3

#### Fixed

- Fixed the proxy attempting requests when Affinity supplied an empty endpoint; tool calls now immediately report an `endpoint` error.
- Fixed in-flight HTTP requests remaining open after an Affinity connection failure; the proxy now closes those requests and reports the first observed failure to waiting calls.

### 0.5.5-dev.2

#### Fixed

- Fixed the connection checker dropping proxy failure details on JSON-RPC errors; it now includes recognized failure phases and submission outcomes.
- Fixed generic `isError` reporting when reading the SDK preamble; the checker now names `read_sdk_documentation_topic` on the configured endpoint and appends a recognized safe diagnostic when available.
- Fixed fallback-discovery warnings being dropped when another error occurred in the same connection check; the checker now appends the warning to the failure message.

## 2026-11-26

### 0.5.5-dev.1

#### Changed

- Clarified in both READMEs and the bundled Skill that a passing connection check verifies only the selected manifest, launch configuration, proxy version, online tool discovery, and SDK preamble, not full package completeness or file integrity.

#### Fixed

- Fixed a `tools/call` still being submitted when a valid `notifications/cancelled` arrived while waiting for a connection; the proxy now suppresses that call without affecting other calls or the shared connection (calls already attempted may still run without rollback).
- Fixed both calls proceeding when a client reused a request ID while the first `tools/call` was still waiting for a connection; the proxy now rejects the second call with `-32600`.

## 2026-10-27

### 0.5.4

#### Added

- Added bundled Skill recipes with documented sample limits for basic rectangle Booleans (union, subtract, intersect, XOR), ordinary character insertion, detached values and RGBA8 pixel readback, synchronous PNG/JPEG/SVG/PDF/WebP and asynchronous PNG exports of the current spread (without Bleed), and synchronous native save-as and reopen plus asynchronous native save-as, overwrite, and reopen of task-owned files.
- Added bundled Skill recipes with documented limits for three-frame linked text across spreads, known-height frame resizing (without automatic height calculation), two-page whole-document and selected-page PDF export, transparent mixed Chinese/Latin text export (including explicit native `Size` and current-page async PNG), and `PackageResourcesPolicy.None` async packaging without external links (retaining the live path and dirty flag, so saving the current project still requires a separate save).
- Added a bundled Skill recipe for reusing an existing `PathBrush` (apply a preset to a source curve in the UI, then clone, adjust width, and apply via single-field line-style masks); in tests, `PathBrush.createDefault()` and `RasterBrush.createDefault()` both threw errors, and no other route to obtain a `RasterBrush` instance was found in the inspected SDK interfaces.

#### Changed

- Reorganized both READMEs around quick start, usage notes, and common questions, and clarified in the bundled Skill that recipes apply across operating systems whenever runtime APIs and preconditions match, with recorded OS labels serving as provenance rather than an allowlist.
- Updated the bundled Privacy Policy to state that AI clients typically send tool-returned document text, script outputs, and canvas previews to the chosen model provider, where they may be logged or retained depending on the client's and provider's terms and account settings.
- Updated the bundled Terms of Service to require explicit user authorization for file writes, network calls, paid AI tools, hint sharing, and issue reporting (replacing "should remain within the relevant authorization"), while noting that the bundled Skill only guides the AI and the local proxy does not audit permissions or verify script intent.
- Updated the linked-frame guidance in both READMEs and the bundled Skill (previously listed as unverified in the 0.5.3 READMEs) to exclude the first frame from ordinary unlinking: in tested chains, unlinking a non-front frame left the merged text upstream and emptied the unlinked and downstream frames without restoring separate texts, while unlinking the first frame cleared the entire Story.
- Updated the bundled Skill and both READMEs to require deciding whether to save or discard unsaved work before an async close, as tested `closeAsync` and `promises.close` calls discarded unsaved content directly without a save prompt.
- Updated the bundled Skill's text editing guidance to note that whole-Story or cross-run `createSetText` replacement does not guarantee mixed-formatting preservation (even with identical or equal-length text across a style boundary), so character and paragraph runs must be verified before and after editing.
- Updated the bundled Skill's export guidance to require reading back native Bleed settings and checking actual output dimensions or PDF boxes whenever complete Bleed is required, as default areas (`CurrentSpread`) and print presets can omit outer Bleed and no general include-Bleed option is verified.
- Updated the bundled Skill's packaging guidance for linked images: in a separate `PackageResourcesPolicy.IncludeImages` sample, reopening a package offline after the linked source image became unavailable kept text, geometry, and metadata intact without error while degrading the exported image region; verify original files and an offline render before portable delivery, and do not delete source files in use.

#### Fixed

- Corrected outdated bundled Skill references on ordinary character insertion and async PNG export using passing bounded 3.3.1.4940 MacOS samples for character insertion and `promises.export` async PNG on the current spread and page (clarifying older SDK hints claiming all Mac async PNG exports fail with `NO_ENVIRONMENT`), while retaining `FileSystemPromises.copyFile` failure and two `ExportScale` factory counterexamples.
- Corrected obsolete `VectorBrush` and `lineStyle.vectorBrush` references in the bundled Skill to `PathBrush` and `lineStyle.pathBrush` (on 3.3.1.4940 MacOS, the former was undefined and `/vectorbrush.js` failed to load), while noting that `PathBrush.createDefault()` and `RasterBrush.createDefault()` both threw `not yet implemented in C++ API` and no other `RasterBrush` route was found in the inspected SDK interfaces.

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

- Updated the usage notes in both READMEs with tested non-front unlinking behavior, warning that unlinking the front frame can clear the entire Story and advising excluding front-frame targets from ordinary unlinking.

### 0.5.4-dev.4

No user-visible changes.

## 2026-10-22

### 0.5.4-dev.3

#### Added

- Added a bundled Skill recipe for reusing an existing `PathBrush` (apply a preset to a source curve in the UI, then clone, adjust width, and apply via single-field line-style masks); in tests, `PathBrush.createDefault()` and `RasterBrush.createDefault()` both threw errors, and no other route to obtain a `RasterBrush` instance was found in the inspected SDK interfaces.
- Added bundled Skill recipes with documented limits for three-frame linked text across spreads, known-height frame resizing (without automatic height calculation), two-page whole-document and selected-page PDF export, transparent mixed Chinese/Latin text export (including explicit native `Size` and current-page async PNG), and asynchronous native save-as, overwrite, and reopen of task-owned files.
- Added a bundled Skill recipe for `PackageResourcesPolicy.None` async packaging on a task-owned sample without external links: packaging keeps the live path and pre-existing dirty flag, so saving the current project still requires a separate save.

#### Changed

- Updated the bundled Skill's unlinking guidance (previously covering only unlinking the destination in a two-frame sample) to exclude the first frame from ordinary unlinking, as in the tested three-frame chain unlinking the first frame cleared the entire Story while unlinking the middle frame left all text upstream and emptied the middle and downstream frames.
- Updated the bundled Skill's text editing guidance to note that whole-Story or cross-run `createSetText` replacement does not guarantee mixed-formatting preservation (even with identical or equal-length text across a style boundary), so character and paragraph runs must be verified before and after editing.
- Updated the bundled Skill's export guidance to require reading back native Bleed settings and checking actual output dimensions or PDF boxes whenever complete Bleed is required, as default areas (`CurrentSpread`) and print presets can omit outer Bleed and no general include-Bleed option is verified.
- Updated the bundled Skill's packaging guidance for linked images: in a separate `PackageResourcesPolicy.IncludeImages` sample, reopening a package offline after the linked source image became unavailable kept text, geometry, and metadata intact without error while degrading the exported image region; verify original files and an offline render before portable delivery, and do not delete source files in use.

## 2026-10-21

### 0.5.4-dev.2

#### Changed

- Updated the bundled Privacy Policy to state that AI clients typically send tool-returned document text, script outputs, and canvas previews to the chosen model provider, where they may be logged or retained depending on the client's and provider's terms and account settings.
- Updated the bundled Terms of Service to require explicit user authorization for file writes, network calls, paid AI tools, hint sharing, and issue reporting (replacing "should remain within the relevant authorization"), while noting that the bundled Skill only guides the AI and the local proxy does not audit permissions or verify script intent.

### 0.5.4-dev.1

#### Added

- Added bundled Skill recipes with documented sample limits for basic rectangle Booleans (union, subtract, intersect, XOR), ordinary character insertion, detached values and RGBA8 pixel readback, synchronous PNG/JPEG/SVG/PDF/WebP and asynchronous PNG exports of the current spread (without Bleed), and synchronous native save-as and reopen of a task-owned file.

#### Changed

- Reorganized both READMEs around quick start, usage notes, and common questions, and clarified in the bundled Skill that recipes apply across operating systems whenever runtime APIs and preconditions match, with recorded OS labels serving as provenance rather than an allowlist.
- Updated the bundled Skill and both READMEs to treat linked text frames as one merged Story: in tested two-frame samples, unlinking the destination left the merged Story in the source and emptied the destination instead of restoring separate texts.
- Updated the bundled Skill and both READMEs to require deciding whether to save or discard unsaved work before an async close, as tested `closeAsync` and `promises.close` calls discarded unsaved content directly without a save prompt.

#### Fixed

- Corrected outdated bundled Skill references on ordinary character insertion and async PNG export using passing bounded 3.3.1.4940 MacOS samples for character insertion and `promises.export` async `PNG/CurrentSpread` export (clarifying older SDK hints claiming all Mac async PNG exports fail with `NO_ENVIRONMENT`), while retaining `FileSystemPromises.copyFile` failure and two `ExportScale` factory counterexamples.
- Corrected obsolete `VectorBrush` and `lineStyle.vectorBrush` references in the bundled Skill to `PathBrush` and `lineStyle.pathBrush` (on 3.3.1.4940 MacOS, the former was undefined and `/vectorbrush.js` failed to load), while noting that default brush factories still throw placeholder errors and acquiring a usable brush instance remains unverified.

## 2026-10-20

### 0.5.3

#### Changed

- Updated the bundled Skill's text tool guidance to choose between Frame Text and Artistic Text based on paragraph, wrapping, container, and alignment constraints instead of defaulting to Artistic Text.
- Expanded the bundled Skill's alignment guidance to distinguish Chinese body visual alignment from full-glyph-bounds centering, noting verified SDK switching of optical alignment modes (`None`, `Manual`, `Font`) on single-line samples and no inspected SDK entry point for custom punctuation hanging rules.

### 0.5.2

No user-visible changes.

### 0.5.1

#### Fixed

- Removed seven development SDK evidence files (five verification images and two geometry fixtures) accidentally included in the 0.5.0 release package.

### 0.5.0

#### Added

- Added a bundled local inspection helper (`inspection-preview.mjs`) and Skill guide that generate a standalone SVG inspection preview showing Bleed, Trim, and enabled Margin outlines over a transparency checkerboard from a complete-Bleed PNG and matching geometry JSON, without modifying the Affinity document or proxy.
- Added bilingual changelogs (`CHANGELOG.md` and `CHANGELOG.zh-cn.md`) with links from both READMEs.

#### Changed

- Reorganized the bundled Skill entry by session path, added execution-efficiency and undo-boundary guidance, and added a conditional single-call complete PNG preview recipe for covered small synthetic samples (requiring authorized Desktop file access, host native image forwarding, and a verified complete selection when outer Bleed is needed).
- Added preflight checks for Bleed, enabled Margin, essential-content safety, and full-bleed background coverage to the bundled Skill guidance for posters, flyers, covers, new layouts, and redesigns.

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

- Moved the bundled proxy and connection checker from top-level `scripts/` to `skills/affinity-mcp/scripts/` (run `node skills/affinity-mcp/scripts/affinity-mcp-smoke.mjs` with the same arguments for manual checks; registering MCP still requires installing the complete plugin).
- Excluded internal development docs, hooks, tests, and developer tools from the release package.

#### Fixed

- Fixed the proxy ignoring bare `event` or `data` lines without a colon in SSE streams; bare `event` now resets the event type and bare `data` appends a newline.

## 2026-10-12

### 0.4.0-dev.1

#### Changed

- Moved the bundled proxy and connection checker from top-level `scripts/` to `skills/affinity-mcp/scripts/` (run `node skills/affinity-mcp/scripts/affinity-mcp-smoke.mjs` with the same arguments for manual checks; registering MCP still requires installing the complete plugin).

#### Fixed

- Fixed the proxy ignoring bare `event` or `data` lines without a colon in SSE streams; bare `event` now resets the event type and bare `data` appends a newline.

### 0.3.0

#### Added

- Added a connection check script (`affinity-mcp-smoke.mjs`) for a selected plugin installation to verify launch config, manifest/proxy version parity, online `tools/list` pagination (failing on offline fallback), SDK preamble readback, and clean proxy exit.

#### Fixed

- Fixed unvalidated client inputs and empty-`cursor` fallback on `tools/list`: the proxy now validates JSON-RPC IDs, object `params`, `tools/list` and `tools/call` arguments, and standalone `Content-Length` headers locally before connecting (preventing `c`/`C`-prefixed non-header inputs from triggering legacy framing), and fails without falling back when a `tools/list` call provides `cursor` (including `""`).
- Fixed unvalidated upstream handshakes and unanswered upstream requests: the proxy now validates upstream `initialize` fields, protocol version match, and JSON-RPC shapes, and replies to upstream requests such as `ping` (closing the connection and rejecting waiting calls if reply delivery fails).
- Fixed LF-only SSE parsing: the proxy now handles bare CR and split CRLF SSE line endings.

## 2026-10-09

### 0.2.0

#### Added

- Added `AFFINITY_MCP_REQUEST_TIMEOUT_MS` to configure upstream request and POST timeouts (100–300000 ms, default 30000 ms; invalid values exit at startup).
- Added structured JSON-RPC error diagnostics identifying failure `phase` (`connect`, `endpoint`, `post`, `response`, `sse`, `upstream`) and submission `outcome` (`not_submitted` vs. `unknown` for attempted `tools/call` requests).

#### Changed

- Updated the bundled Skill with guidance for text tool selection, multiline paragraph centering and glyph-bounds alignment (from bounded 3.3.0.4850 Win32 samples), and pre-batch scope, parent-coordinate, and representative sample checks, updating boundaries for synchronous close of unsaved task-owned documents and plain text replacement on that build.
- Updated the bundled Skill's session guidance to reuse confirmed SDK docs during an unchanged connection and build, and added structured session recovery with mandatory in-script document UUID verification before modifying existing documents.

#### Fixed

- Fixed client `initialize` echoing arbitrary unvalidated `protocolVersion` values and non-`connect` errors appending the startup hint: `initialize` now requires a string `protocolVersion` and returns the proxy's supported version (`2025-11-25`), and only `connect` failures show the startup hint.
- Fixed missed SSE failures during endpoint wait or initialization and POST/SSE completion races: endpoint wait and initialization now abort on stream errors, each request settles on the first terminal POST/SSE event without duplicate responses, and `post` and `response` timeouts are separated.

## 2026-09-15

### 0.1.0

#### Added

- Initial release for Codex, ZCode, and Claude Code, including the local Node.js MCP proxy for connecting to Affinity by Canva's local MCP server (forwarding SDK documentation, script execution, spread and selection previews, script library, and hint tools) and the bundled Affinity Skill and references.
