---
name: affinity-mcp
description: Connect Codex, ZCode, Claude Code or Antigravity to Affinity by Canva over MCP. Use for Affinity scripting, editable layouts, print geometry, previews, SDK discovery and saved scripts.
---

# Affinity MCP

Use the complete Plugin and its [proxy](scripts/affinity-mcp-proxy.mjs). Use exposed tool names and load only needed schemas. Tool visibility alone cannot establish connectivity.

## Choose the session path

**On each new Affinity upstream connection, read `preamble` first.** Before the first read-only inventory script, read only the minimal public wrappers that inventory imports, such as `document.js` and `nodes.js`. Run the independent inventory first, then read only the additional topics needed for the selected edit before writing.

1. **Inspect.** Read just the requested facts in one pass. A document query needs no layer walk. For layers, return IDs, parent IDs, names and types from the actual tree. For a selection, identify the actual members. Use `.first` or `.at(0)` for collections and stringify native IDs (`String(spread.nodeId)`, `String(node.nodeId)`). Stop once the query is answered. Skip edit references and render tools unless needed.
2. **Edit.** Bind the intended document, spread and targets independently. Include the relevant protected neighbors in the same pass. Retain `persistentUuid` when available for recovery. Defer write declarations and detailed formatting checks until the target is known.
3. **Continue.** On the same upstream connection and build, reuse confirmed declarations and the script structure while prerequisites match. For another adjustment to the same bound target, recheck the UUID and current state in the write script. Combine checks, edit and readback when no decision or approval intervenes. Repeat discovery only when its assumptions change.

## When to read another SDK topic

- Read known filenames directly with `read_sdk_documentation_topic` (only `filename`). Group independent reads for this phase where supported and inspect each complete response. Read `selections.js` only when the script uses selections.
- Read `application.js` only for application members the task requires. Check the build or platform only if the user requests it or it affects how to perform the operation.
- When filtering or summarizing declarations, keep each relevant symbol with its exact `require(...)` path. For public wrappers, remove only the leading slash and preserve the filename's spelling, including plural endings. Never guess a filename from a class name.
- **Stop when the current script's required members and constraints are clear.** For ordinary read-only getters, use the public wrapper. Once it explains the property, do not chase indirect `require(...)` imports or underlying `ts/dom/*InterfaceApi.d.ts` declarations. Open another topic only for a specific unresolved call, constraint, required value or conflicting result.
- For native calls, constrained wrapper arguments and struct writes, check the actual exporting module’s `ts/...d.ts` signature and applicable range or fixed-array JSON before use. Follow the native module and API class the wrapper calls, including callback signatures. Never guess `ts/<wrapper>.d.ts`.
- If a required filename or signature is still missing after checking the wrapper's imports, [look up the name](references/scripting-pitfalls.md#topic-lookup) once. Search hints before experiments. A hint request never authorizes writing or sharing hints.

<a id="document-uuid-guard"></a>
## Execute and verify

Start **every script modifying an existing document** with the independently obtained session UUID. Never derive the expectation from the current document in that script.

```js
const { Document } = require('/document.js');
const doc = Document.current;
if (!doc || doc.sessionUuid !== '<confirmed target UUID>') throw Error('TARGET_DOCUMENT_MISMATCH');
```

- Recheck identity after async work or a context change. For [creation](references/scripting-pitfalls.md#session-recovery), bind the unique new UUID from the before/after inventory before populating. Never reset the current spread.
- Confirm authorization, spread, parent chain, target, selection and protected state. Stop on missing prerequisites. Perform only the agreed edit, refresh affected collections and compare the requested change and protected values directly. When independent verification is required, return a compact immediate readback and make the full comparison in that check. Keep required visual checks.
- **Uncertain result:** empty or truncated output, `Error:` even with `isError=false`, or `outcome=unknown` requires actual state inspection. Apply [all recovery triggers](references/scripting-pitfalls.md#session-recovery), compare baseline and intent, and complete only proven omissions. One unchanged read while work might still run is inconclusive. Stop on ambiguity. Never replay blindly.
- Test unknown potentially destructive operations only with separate authorization on a disposable document before touching originals. Respect separate permissions for Desktop access, overwrites, network, AI or paid retries, script saves, hint writes, sharing and issue reports. Ordinary local edits need no network or Canva AI permission.

<a id="supported-operations"></a>
## Task references and limits

Read only the sections that apply to this step. Reuse sections already read. Apply all relevant safeguards when tasks overlap.

| Task | Read |
| --- | --- |
| Move, transform, reparent or insert | [Coordinates, membership and protected neighbors](references/scripting-pitfalls.md#target-scope-and-coordinates) |
| Change text | [Sizing and preservation](references/text-and-typography.md#editing-existing-text) and [replacement](references/sdk-verified.md#nodes-and-text). Avoid cross-run replacement. For edits reaching the last visible character, compare full glyph and paragraph runs through `node.storyRange.end`, including any terminator, before and after writing and in independent checks. A distinct terminator style rules out ordinary replacement. |
| Create, refit, align, typeset or link/unlink text | [Text and typography](references/text-and-typography.md), [sizing](references/sdk-verified.md#text-tool-choice-and-refit), [flow](references/sdk-verified.md#linked-text-flow), [alignment](references/sdk-verified.md#text-alignment-workflow). Never use ordinary unlink at the chain front. |
| Any batch write | [Representative sample and recovery](references/scripting-pitfalls.md#batch-safety-gate), plus [layout checks](references/page-geometry.md#representative-layout-gate) for text or layout |
| Pages, artboards, margins, bleed or guides, including zero and visibility | [Page geometry](references/page-geometry.md) |
| Align shapes, icons or labels | [Visual axes](references/page-geometry.md#visual-and-icon-alignment) |
| Ordinary preview | [Render the spread or verified selection](references/scripting-pitfalls.md#tool-results-and-previews) |
| Annotated edge checks only | [Inspection preview](references/inspection-preview.md) |
| Save or export files | [File checks](references/sdk-verified.md#verified-file-and-export-workflow), [multi-page and packages](references/sdk-verified.md#extended-file-and-layout-workflow) |
| Close a document | [Async close can discard work](references/scripting-pitfalls.md#async-close) |
| Names, locks or visibility | [Target scope](references/scripting-pitfalls.md#target-scope-and-coordinates), [properties](references/sdk-verified.md#node-properties), [restoration](references/scripting-pitfalls.md#visibility-and-export) |
| Other SDK operations | [Operation index and limits](references/sdk-verified.md) |
