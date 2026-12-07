---
name: affinity-mcp
description: Connect Codex, ZCode, Claude Code or Antigravity to Affinity by Canva over MCP. Use for Affinity scripting, editable layouts, print geometry, previews, SDK discovery and saved scripts.
---

# Affinity MCP

Install the complete Plugin to register the MCP server and start its [proxy](scripts/affinity-mcp-proxy.mjs).

## Choose the session path

| Session | Action |
| --- | --- |
| First script | Read `preamble`, list SDK topics, read required wrappers/native ranges, record build/platform and identify the target. |
| Continuing | Reuse confirmed topics and identity. Combine writes and readback when authorized. |
| New operation | Read live topics and search hints. Prefer public wrappers. Check native imports, signatures and ranges. Test uncertain destructive behavior only when authorized and on a disposable document—never on the original (even its first representative sample) or an unrelated open document. |
| Refusal, stale UUID, timeout or changed build/connection | [Recover](references/scripting-pitfalls.md#session-recovery) and inspect actual state before writing. Never replay uncertain edits. |

Use common recipes across platforms with matching prerequisites. Log results with `console.log()`. Check for `Error:` even with `isError=false`. Empty or truncated output is unverified: request a compact readback. A failed read cannot establish an empty collection.

<a id="supported-operations"></a>
## Task references and limits

Follow all matching rows. Batch poster text edits and export need text, protection, geometry, sampling and file checks.

| Task | Read |
| --- | --- |
| Create, edit or align text, including numeric columns and hanging punctuation | [Text and typography](references/text-and-typography.md) |
| Align shapes, icons or icons with text | [Visual alignment and grid constraints](references/page-geometry.md#visual-and-icon-alignment) |
| Edit objects or work in batches | [Target scope](references/scripting-pitfalls.md#target-scope-and-coordinates) and [batch safety](references/scripting-pitfalls.md#batch-safety-gate). For batch text or layout edits, also follow the [representative layout gate](references/page-geometry.md#representative-layout-gate). |
| Page layout, resize, Margin, Bleed, guides or print | [Check trim, Margin, Bleed and guides](references/page-geometry.md) before placement or geometry changes, even without a print request. |
| Edge safety | [Inspection previews](references/inspection-preview.md) |
| SDK operations and exports | [Verified recipes](references/sdk-verified.md) and [file checks](references/sdk-verified.md#verified-file-and-export-workflow) |

## Execute and verify

Guard the UUID in-script. Verify spread and protected objects. For authorized creation compare before/after inventories and bind the new UUID. Recheck after async boundaries or document switches. Never reset the current spread (clears selection). History can coalesce. Never infer undo counts from scripts or position differences.

- [First collection item](references/scripting-pitfalls.md#execution-efficiency) uses `.first` or `.at(0)`. `[0]` returns `undefined`. Refresh after mutation.
- [Insertion](references/scripting-pitfalls.md#target-scope-and-coordinates) via `Document.addNode()` returns `undefined`. Match builder `command.newNodes` by identity.
- [Measurement](references/scripting-pitfalls.md#geometry-units-and-text) requires common coordinates and document-pixel/pt conversion for type.
- [Renders](references/scripting-pitfalls.md#tool-results-and-previews) cap the long side at 1024 px. Read measurable geometry numerically and check optical placement in a [detail view](references/page-geometry.md#representative-layout-gate).

Keep a recoverable batch baseline. Stop expansion on sample failure or rejection. Exclude the [chain front](references/sdk-verified.md#linked-text-flow) from ordinary unlinking: it can empty the Story. [Async close](references/scripting-pitfalls.md#async-close) discards unsaved work. Settle save or discard first.

## Connection and permissions

| Independent setting | Scope |
| --- | --- |
| Enable Affinity MCP | Local transport |
| Desktop files | SDK Desktop access. Overwrites need authorization. |
| Networks / Canva AI Studio | Separate controls; do not request them just to connect or edit ordinary document content. Authorize chargeable retries. |
| Read/save scripts, keep/share hints | Four controls. Authorize saves, hint writes, sharing and issue reports. |

Fallback tools cannot prove the app is online. Inspect proxy stderr, the SSE endpoint and a live preamble. The [connection checker](scripts/affinity-mcp-smoke.mjs) checks only the selected manifest, launcher configuration, proxy version, online discovery and preamble. It does not verify the complete file set or file integrity.
