# Behaviours and limits

The cases below are operation-specific records; they are not guarantees for a whole module. On each new upstream connection, read `preamble`, then the minimal SDK topics needed for the current script (check native signatures and applicable ranges before invoking constrained native calls or setting struct fields). Reuse them during an unchanged session. Revalidate the affected assumptions after a build or connection change, or when results conflict.

**Common recipes, recorded environments:** use the same recipe on any operating system that has the required runtime APIs, permissions and object preconditions. The OS in a sample is provenance, not a restriction: do not require an OS match, and do not reject a route only because another system has no recorded test. Actual cross-platform equivalence is not claimed. Verify the current capability and post-state, and split behavior by OS only when an official restriction or a confirmed difference calls for it. Affinity's [official script tutorial](https://www.affinity.studio/help/scripting-tutorial-swap-objects/) presents a single JavaScript example for Mac and Windows, and the [SDK is beta](https://sdk.affinity.studio/), so a shared API is not proof that every implementation behaves the same.

[Builds and evidence](#version-boundaries) · [Node and text edits](#nodes-and-text) · [Text snapshot](#text-snapshot) · [Insertion](#ordinary-character-insertion) · [Text flow](#linked-text-flow) · [Sizing](#text-tool-choice-and-refit) · [Alignment](#text-alignment-workflow) · [Punctuation](#optical-alignment-and-punctuation) · [Booleans](#basic-boolean-operations) · [Pixels](#bounded-value-objects) · [Brushes](#existing-path-brush-workflow) · [Selection and effects](#selection-and-appearance) · [Lifecycle](#lifecycle-documents-and-export) · [Save and export](#verified-file-and-export-workflow) · [Pages and packages](#extended-file-and-layout-workflow) · [AI](#ai)

All document-write examples assume authorization and an in-script check of the independently bound UUID, spread, targets and protected state. Complete the applicable representative sample before expanding a batch. Use the live declarations for the selected recipe and check actual post-state.

<a id="version-boundaries"></a>
## Version boundaries

Unless an entry below is explicitly marked 3.3, it keeps the historical 3.2-era reference observation, and its original per-case build and platform metadata is incomplete. Such an entry is a lookup lead for a different build, not an inherited test pass. The 3.2.3.4646 Windows close failure is historical. The 2026-10-08 samples specifically used **3.3.0.4850 Win32**, and no independent SDK version was obtained. The plugin version and the application build are separate.

Two separate sets of **3.3.1.4940 MacOS** samples are bounded in [execution efficiency](scripting-pitfalls.md#execution-efficiency), [single-call preview](scripting-pitfalls.md#single-call-preview) and [native geometry](page-geometry.md#read-and-apply-the-correct-native-setting). One set is the batch, undo and rectangle samples (**2026-10-19**). The other covers the poster previews with editable text, an embedded bitmap and native Margin/Bleed (**2026-10-20**). In the poster, default renders left out the outer Bleed; only the verified complete-selection PNG covered the full Bleed. These samples do not upgrade the unrelated historical cases below.

Separate **3.3.1.4940 MacOS** single-line text samples (**2026-10-20**) distinguish [optical modes, UI hanging rules and punctuation-sensitive alignment](#optical-alignment-and-punctuation). They do not establish multiline reflow, SDK access to the rule table, or general font and glyph mapping.

Separate **3.3.1.4940 MacOS** two-frame samples (**2026-10-21**, plugin **0.5.3**) verified [link/unlink and restoration](#linked-text-flow), and also [callback/Promise close that discards unsaved content](scripting-pitfalls.md#async-close). They do not extend the optical-rule tests to linked text, and they do not establish arbitrary formatting edits, other chain shapes or recovery from a close error.

Separate **3.3.1.4940 MacOS, 2026-10-21** samples verified [ordinary character insertion](#ordinary-character-insertion), [four basic Boolean operations](#basic-boolean-operations), [detached values](#bounded-value-objects) and [files, export and save-reopen](#verified-file-and-export-workflow). The runtime's `Environment.sdkVersionStr="0.1"`, the application's `buildVersion=1`, the website path `/33001/` and plugin `0.5.3` are different identity fields; SDK fields that earlier samples did not record stay unrecorded.

A separate **3.3.3.5004 MacOS, 2026-12-02** sample (`app.buildVersion=3`, `Environment.sdkVersionStr="0.1"`, runtime installed plugin and proxy `0.5.4`) recorded [unlinked single-frame shrinking, overflow state detection, candidate bottom-tightening gates, the trailing-empty-paragraph counterexample and inspected frame-metric gaps](#text-tool-choice-and-refit). It does not upgrade unrelated historical entries or establish general automatic fitting.

The [multi-page Layout sample](page-geometry.md#verify-one-page-in-a-multi-page-layout-spread) on **3.3.3.5004 MacOS, 2026-12-07** covered page indices and boundaries in two horizontal three-page spreads. Native Trim for an individual page remained unknown.

Separate **3.3.4.5118 MacOS** samples (**2026-12-18**, **2026-12-21**, **2026-12-23**, and **2026-12-24**, `app.buildVersion=4`, `Environment.sdkVersionStr="0.1"`, proxy `0.6.4-dev.1` with control proxy `0.6.3` on 2026-12-18 and 2026-12-21, and proxy `0.7.0-dev.1` on 2026-12-24) recorded [text snapshot getters, variable-font guards and `VariableFontBold { regular, bold }` readback, non-RGB solid colours alongside silent `rgbauf` conversion, `GradientFill`/`NoFill`/`HatchFill` readback, terminator fields, equal-length (`Rate 123` to `Rate 456`), variable-length and two-run cross-run compound replacements in unlinked frames, non-empty `node.enclosures` writes/moves/undo separated from `node.children`, and `brushFillInterface.allDescriptors`](#text-snapshot). `isVariableItalic === true`, `BitmapFill`/`MeshFill`/`DiffusionFill`, spot colours (`Named`/`Registration`), independent visual renders for the 2026-12-24 enclosure, fill/colour, and variable-length/cross-run cases, and linked-frame edits remain untested.

Inspect descriptors and prototype chains. An empty own-property list can hide inherited methods, and a callable entry still needs a behavioral check. The inspected surface lacked derived `fromNodeDefinition` entries and `CommandApi.areEqual`. The `/vectorbrush.js` topic failed to load. Keep missing entries, unverified calls and observed failures distinct.

Reading the preamble as required does not make every preamble or hint claim correct. Prefer the current public wrapper, check the exact native imports and ranges when you need them, and compare the result you asked for with the actual post-state. An `ALWAYS add hint` suggestion does not override the user's authorization. The 3.3 samples used `app.userDesktopPath`. On Collection, `.first` and `.at(0)` worked while `[0]` did not. The absence of a `DocumentApi.getDocumentProperties` entry does not prove that all native property reads are missing. Spread prerequisites vary by command; use [the operation-specific notes](scripting-pitfalls.md#documents-and-spreads), not a blanket switch before every edit.

## Nodes and text

Before an authorized replacement, independently bind the document UUID, spread, target node, Story, range and protected state. Recheck them in the writing script. Verify a representative sample before expanding a batch. Retain text, breaks and runs and check the result against them. Whole-Story or cross-run replacement can lose mixed styles even for identical text. When wording and fit must succeed together, establish the resize route or agree an alternative before the edit.

After inventory, [check signatures and applicable constraints](../SKILL.md#when-to-read-another-sdk-topic) for the calls the edit uses. If a hint conflicts with the current wrapper, follow its native import. `commands.js` imports `DocumentCommandApi` and `CompoundCommandBuilderApi` from `affinity:commands`. Both are declared in `ts/commands.d.ts`. Only APIs from `affinity:dom` use `ts/dom/<ApiName>.d.ts`, such as `DocumentApi.executeCommand` in `ts/dom/DocumentApi.d.ts`.

**Preserving a styled terminator when replacing the final digits.** In an unlinked single-frame sample on **2026-12-09, 3.3.3.5004 MacOS**, the final three digits shared one style, but the paragraph terminator had a different height. Ordinary `createSetText` changed that height. Read glyph and paragraph runs through `node.storyRange.end` using their run-end accessors. The visible-text run iterators can omit the terminator.

For an equal-length digit replacement in that final run, when the terminator occupies `[story.length, node.storyRange.end)` and has distinct glyph attributes, prepare both sub-selections on the same node before writing. Use `CompoundCommandBuilder` from `commands.js`: add `createSetText` for the visible range, then `createFormatText` for the terminator with `StoryDelta.createFromGlyphAtts(story.getGlyphAtts(story.length))` from `storydelta.js`. Execute the built command once. Compare the complete run ranges and attributes, frame geometry, overflow and visible text against the baseline and intended edit. The sample passed attribute readback and one undo restored the baseline. No independent visual check was recorded for it. Check the visible layout on the actual task. Other text, linked frames, changes in length or breaks and replacements spanning styles need their own representative check.

**Variable-length and cross-run replacements in an unlinked single frame.** In synthetic **2026-12-24, 3.3.4.5118 MacOS** samples (`480 × 320` px, `96 DPI`, unlinked `FrameTextNode`), plain `createSetText` across a run boundary inherited the starting run's style across the replacement, and growing through the final character overwrote a distinct terminator height. Inside a single `CompoundCommandBuilder`, queuing `createSetText` followed by `createFormatText` commands using the **post-edit** Story coordinates (for each restored run segment and the shifted terminator `[newLength, newLength + 1)`), with cloned pre-edit `GlyphAtts` passed via `StoryDelta.createFromGlyphAtts(...)`, preserved the distinct 1 px terminator across grow (`Rate 123` → `Rate 12345`) and shrink (`Rate 123` → `Rate 12`) edits and preserved both styled runs plus the terminator in a two-run cross-run edit, with `overflow=None` and exact single-step undo back to the baseline. Attribute, run, overflow, and undo readback passed; no independent visual render check was recorded, so inspect visible layout on the actual task. Linked frames, paragraph breaks, and other fonts or builds need their own representative check.

- `AddChildNodesCommandBuilder` inserts nodes and returns them in `command.newNodes`. `Document.addNode()` returns `undefined`, so do not read `.newNodes` from it.
- `createMoveNodes` with `NodeMoveType.Inside` and `NodeChildType.Main` moves nodes without changing spread bounds. Setting and clearing a selection both work.
- `applyTransform(Transform.createTranslate(x, y), node)` moves a node by exactly (x, y). `Transform.data` holds six values with the translation at indices 2 and 5. Transform and inverse point round trips work, as do RGBA8 colour clone/alpha/tint/noise and the `HandleObject` null guard.
- Shape parameters such as `ShapeStar.points`, `innerRadius` and `curvedEdges` survive creation and readback. Curve entry counts include control and closure entries, so do not equate them with visible corners. A readable compound-operation value is not evidence that Boolean geometry was executed.
- `StoryBuilder` creates frame text with the default style; `createSetText` replaces it. `Story.text`, the glyph accessors, `StoryInterface` and single-frame `TextFrameInterface` are readable. A `StoryInterface` range can contain one more entry than `Story.length`, and an empty special-glyph collection does not prove that every special glyph type works. Do not treat these as interchangeable.
- Use an explicit text sub-selection. This fragment replaces the entire visible Story. Use it only after those checks, with authorization for that whole range and no mixed runs or distinct terminator styling to preserve.

```js
const { Selection, TextSelection } = require('/selections');
const { DocumentCommand } = require('/commands');
const selection = Selection.create(document, textNode);
selection.addSubSelectionForNode(textNode,
  TextSelection.create({ begin: 0, end: textNode.story.length }));
document.executeCommand(DocumentCommand.createSetText(selection, 'Replacement'));
```

- The inspected 3.3.0.4850 Win32 `Node.setText` wrapper uses `TextSelection.create(this.storyRange)`, and plain full replacement passed on the 2026-10-08 sample. `begin` and `end` identify endpoints, not a start and a length. Use the actual story range and verify the target text; linked and partial ranges need their own checks.
- Plain replacement does not preserve formatting: in the 2026-10-08 sample on 3.3.0.4850 Win32, a full replacement merged 20px and 12px runs into 20px. When formatting must survive, capture the character and paragraph runs first, then verify the intended edit and range on a sample. The same-length, single-run artistic edit below passed only in its limited case. `canHideOverflow` is a capability getter; neither its value nor a complete Story proves that content is visible or that it was permanently deleted. To detect real overflow state and toggle overflow visibility on a frame, use `textFrameInterface.textFlow.getOverflowInfo()` and `createSetTextFrameHideOverflow` within the bounds recorded in [Text tool choice and refit](#text-tool-choice-and-refit).
- `Font.all` enumerates the installed fonts, and `StoryDelta.createPostscriptName` with `createFormatText` selects one. Glyph height, character spacing, alignment and indents can be set on live text and read back. A character-spacing value of 2 produces very wide spacing and wrapping; it is not a recipe for two pixels.
- Historically, `CharGlyph.create(33)`, cloning and readback succeeded, while `createInsertGlyph` failed at construction with `expected GlyphHandle`. The ordinary-character sample below passed; keep the old failure only within its historical scope.

<a id="text-snapshot"></a>
## Text snapshot for a single frame

This optional read-only example illustrates the [2026-12-09 single-frame case](#nodes-and-text) on 3.3.3.5004 MacOS. That sample established the styled terminator and replacement result. Check the helper on the target build. After independently binding the frame and Story, use it only for an equal-length edit in an unlinked frame. Verify the frame count, range and one-position terminator at the start of the read-only baseline script. Stop if any prerequisite fails.

Reuse the same explicit getters for the baseline and readback. The example captures text, run boundaries through the terminator, selected character and paragraph attributes, frame geometry, scales and overflow. It does not establish complete style equality on its own.

```js
function textSnapshot(node) {
  const s = node.story, range = node.storyRange;
  const flow = node.textFrameInterface.textFlow;
  const end = range.end, b = node.spreadBaseBox;
  const id = node.nodeId, text = s.text, length = s.length;
  if (flow.frameCount !== 1 || range.begin !== 0 ||
      !Number.isSafeInteger(length) || length < 0 ||
      !Number.isSafeInteger(end) || end !== length + 1)
    throw Error('UNSUPPORTED_STORY_RANGE');
  if (id == null || typeof text !== 'string') throw Error('INVALID_TEXT_OR_ID');
  const overflow = flow.getOverflowInfo().state.value;
  if (!Number.isSafeInteger(overflow)) throw Error('INVALID_OVERFLOW_STATE');
  function numbers(path, values) {
    const bad = values.findIndex(v => !Number.isFinite(v));
    if (bad !== -1) throw Error(path + '[' + bad + ']');
    return values;
  }
  function matrix(path, transform) {
    const values = Array.from(transform.data);
    if (values.length !== 6) throw Error(path);
    return numbers(path, values);
  }
  function runs(next, read) {
    const result = [];
    for (let i = 0; i < end;) {
      const j = next(i, end);
      if (!Number.isSafeInteger(j) || j <= i || j > end) throw Error('INVALID_RUN');
      result.push([i, j, read(i)]);
      i = j;
    }
    return result;
  }
  return {
    id: String(id), text, length, end, overflow,
    box: numbers('box', [b.x, b.y, b.width, b.height]),
    transform: matrix('transform', node.localToSpreadTransform),
    render: matrix('render', node.storyInterface.textRenderScale),
    ui: matrix('ui', node.storyInterface.textUiScale),
    glyph: runs((i, limit) => s.getGlyphAttsRunEnd(i, limit), i => {
      const g = s.getGlyphAtts(i);
      const font = g.font, postscriptName = font.postscriptName, style = g.styleName;
      if (typeof postscriptName !== 'string' || typeof style !== 'string') throw Error('glyph names at ' + i);
      return [postscriptName, ...numbers('glyph metrics at ' + i, [g.height, g.scaleX, g.scaleY,
        g.characterSpacing, g.baselineAdvance]), style];
    }),
    paragraph: runs((i, limit) => s.getParagraphAttsRunEnd(i, limit), i => {
      const p = s.getParagraphAtts(i), style = p.styleName;
      if (typeof style !== 'string') throw Error('paragraph style at ' + i);
      return [...numbers('paragraph metrics at ' + i, [p.alignXType.value, p.leadingType.value,
        p.relativeLeading, p.absoluteLeading, p.leftIndent, p.rightIndent, p.firstLineIndent]), style];
    })
  };
}
```

Call `textSnapshot(node)` on the resolved node. Compare the numeric `overflow` with `TextFlowOverflowState.None.value` for a no-overflow check. Validate required fields before JSON serialization. Extend the baseline and readback only for the remaining preservation requirements, including raw breaks, fills, colour, strokes and font variations where applicable. Reuse confirmed getters such as `g.underlineType.value` and `p.spaceAfter`. Resolve only missing fields.

The getter notes below come from **3.3.4.5118 MacOS** samples (**2026-12-18** to **2026-12-24**) and live wrapper declarations. Confirm them on the target build. `isVariableItalic === true`, bitmap/mesh/diffusion fills and spot colours remain untested.

- When preserving font width and weight, capture `{ width: font.width.value, normalizedWidth: font.normalizedWidth, weight: font.weight, normalizedWeight: font.normalizedWeight }` from `g.font`. Only `width` is an enum here. Check each value with `Number.isFinite` before serialization. Zero is valid for normalized metrics.
- For font variations, check and record each required flag first, and reject any non-boolean value (`typeof flag !== 'boolean'`). Read `font.variableBold` or `font.variableItalic` only when its flag is `true`, and record `null` only on an explicit `false`. An unguarded read can raise `INVALID_OP`. Never enumerate font properties. When `font.isVariableBold === true` (`KefaIII-Bold` sample on 2026-12-24), `font.variableBold` returned a `VariableFontBold` object (`{ regular, bold }`, not a scalar number); `ts/fonts.d.ts` declares `VariableFontItalic { regular, italic }`, untested live because zero installed fonts in that sample environment reported `isVariableItalic === true`.
- For glyph fills and strokes, use `g.brushFill`, `g.penFill`, `g.transparency`, `g.highlightFill`, `g.underlineFill`, `g.strikeoutFill` and `g.lineStyleDescriptor` where applicable. Skip raw handles when these getters suffice. For ordinary fill reads, stop at `fills.js` if it resolves the required types and nullability. Preserve all applicable fills and strokes on protected objects, including multiple descriptors.
- For a solid fill's colour, read `const rgba = colour.rgbauf` once and capture `[rgba.r, rgba.g, rgba.b, rgba.alpha]`. Using `rgba.a` can yield `undefined`. Non-RGB colours (`CMYKA8`/`CMYKAf`, `HSLAf`, `IA8`, `LABA16`) preserve their native `colour.type` and `colour.colourSpace` on both `ShapeNode` and `GlyphAtts` (2026-12-24 `RGBA8` document sample), while `colour.rgbauf` silently converts them to float RGBA without throwing. When colour space must be preserved, record `colour.type.value`, `colour.colourSpace.value`, and the space-matching component getters (in the 2026-12-24 sample, `LABA16` input `a=40000` read back as `32767`; `b` and negative clamping were not separately tested). For non-solid fills, `GradientFill` (linear, mixed RGB and CMYK stops, and transform) and `NoFill` round-tripped on both `ShapeNode` and `GlyphAtts`, and `HatchFill` round-tripped on `ShapeNode` (where the application recentered the fill transform to the shape center).
- Include required break and terminator details in the same baseline. Use `s.getGlyphType(i)` and `s.isParagraphBreak(i)` to distinguish positions. If the check also needs character codes, confirm the getters in `glyphs.js` before the baseline and check `s.getGlyph(i).isCharGlyph` before reading character fields. Keep the full glyph and paragraph run comparison through `node.storyRange.end`.
- If a required getter throws or returns an unreadable value, report the run range, field path and original error. Stop before writing. Never substitute `null` for a failed read. Check the script output for `Error:` even when `isError` is false.

For a full-format request, cover every applicable attribute on every run, including the terminator. Stop before writing if coverage is uncertain or a required value cannot be read reliably. For linked frames, different ranges or length changes, establish a separate representative check. [Compare the intended change and protected values](scripting-pitfalls.md#compare-snapshots) directly, then check the visible result separately.

<a id="ordinary-character-insertion"></a>
### Ordinary character insertion

In the **2026-10-21 character sample on 3.3.1.4940 MacOS**, a single frame containing AB in ArialMT at 16 document pixels accepted a typed CharGlyph at an explicit insertion range and rendered A!B:

```js
const { Selection, TextSelection } = require('/selections.js');
const { DocumentCommand } = require('/commands.js');
const { CharGlyph } = require('/glyphs.js');
// doc/textNode are authorized and UUID/spread/type/content-checked.
const selection = Selection.create(doc, textNode);
selection.addSubSelectionForNode(textNode,
  TextSelection.create({ begin: 1, end: 1 }));
doc.executeCommand(DocumentCommand.createInsertGlyph(selection, CharGlyph.create(33)));
```

Before an authorized insertion, guard the independently bound document UUID, spread, target Story and range. For a batch verify a representative sample first. Capture the full text, character runs, frame box and transform, textRenderScale and the protected nodes. Check the new full text and the unchanged font, height, scales and geometry, then render. Verified undo, redo and another undo restored the retained sample. Derive ranges from the target Story, not from a guessed frame-local index. The sample does not establish special glyphs, arbitrary code points, missing-font mapping, mixed runs or linked-frame ranges.

<a id="linked-text-flow"></a>
## Linked text flow

On **3.3.1.4940 MacOS, 2026-10-21**, two disposable 640 × 480px, 96 DPI, single-spread samples used a 240 × 86px source frame and a 240 × 360px destination. `DocumentCommand.createLinkTextFrame(source, destination)` and `createUnlinkTextFrame(destination)`, run through `doc.executeCommand`, passed the following cases:

| Destination before linking | Link result | Unlinking the destination |
| --- | --- | --- |
| Empty | The 57-character source Story flowed across both frames; destination `textBegin=39` | Destination empty; all 57 characters and original formatting remain in the source Story, overflowing its frame |
| 11 characters with distinct formatting | Source text + a paragraph break + destination text form a 69-character Story; destination text starts at 58 | Destination empty; the full merged 69-character Story remains in the source |

Linking preserved the original characters' fonts (`PingFangSC-Regular`/`PingFangSC-Semibold`), the heights (24/16/20/18 document pixels), the Left/Right/Centre paragraph modes, the indents and the paragraph spacing in these cases. Frame boxes, transforms and text render and UI scales stayed unchanged. After linking, the source and destination ranges were [0,39) and [39,58) in the empty case, or [0,39) and [39,70) in the populated case; the final ends include the Story terminator. `node.story` is the whole shared Story, while `storyRange` and `textBegin` describe the frame's scope and may include overflow or terminator entries, so neither full Story equality nor a range on its own proves visible fit.

Before an authorized link or unlink, recheck the independently bound document UUID, spread, affected chains, both target identities and protected frames. Verify a representative chain before expanding a batch. Before linking, retain each original Story, its character and paragraph runs, the frame geometry and the scales. Before unlinking, work out where the text is meant to go: **the unlink tested here is not a split of visible text and does not reverse linking**. If separate, independent texts are needed, do not claim that unlink alone produces them; find another authorized operation and verify it on a sample. Re-read the flow members, their order and the front and back flags, the actual ranges, the full text and the required formatting; render both frames to check the visible flow and the overflow.

Each tested link and unlink operation had a verified one-step undo and redo boundary, and another undo of the unlink restored the linked state. Undoing a link restored the original separate stories, including the destination's original text, and the restored linked renders matched their baseline JPEG bytes. Check actual values on the target history instead of inferring a rollback count, and do not use unlink to undo a merge. These two-frame results do not establish other chain shapes or recovery after a close.

The **2026-10-22, 3.3.1.4940 MacOS** sample separately linked three frames A→B→C across two spreads. Linking preserved its 178-character mixed Chinese and Latin Story, the 24/16/18px runs, the frame geometry and the text scales; textBegin was 0/45/134. A Story-coordinate Height=20 write over [40,55), which crosses the A/B flow boundary, changed only the compared glyph attributes of that range. Undo and redo restored the checked values. Async save and reopen also preserved the chain and the compared state; see [file persistence](#extended-file-and-layout-workflow).

**Unlink before the target frame, and never assume a split of visible text.** Unlinking B left the full Story in A and an empty but still-linked B/C chain. Worse, unlinking **the front frame A cleared the entire Story while A/B/C stayed linked**. That preservation target failed, although undo recovered the disposable sample. Reject targets where `textFrameInterface.isTextFlowFront` is true before ordinary unlinking; removing a front frame, or splitting text, needs its own authorized and verified procedure. Capture the full Story and runs and a recoverable baseline before any unlink, and check every chain that results. The current [official split-story example](https://www.affinity.studio/help/scripting-tutorial-split-story/) unlinks from the back and excludes the front. No guarantee covers arbitrary history, all formatting properties or recovery after closing.

<a id="text-tool-choice-and-refit"></a>
## Text tool choice and refit

Before creating or editing text, confirm the authorized tool and classify each axis as Fixed, Bounded, Free or Unknown. Establish a route for any required fit, guard the target and protection, and use the applicable case below. [Text tool choice and content adaptation](text-and-typography.md#text-tool-choice-and-refit)

In the creation sample on 3.3.0.4850 Win32 (2026-10-08), Artistic Text accepts `position` and Frame Text requires `frameBox`. A single three-line Artistic Text object retained mixed font heights and a same-length replacement inside one run. Whole-Story `createSetText` on the linked sample from 3.3.1.4940 MacOS (2026-10-22) collapsed 24/16/18px runs to 24px even with identical text. An equal-length replacement spanning a run boundary inherited the starting style across the inserted range. Undo restored the samples. A general capture-and-reapply procedure remains unverified.

**2026-10-22, 3.3.1.4940 MacOS.** Only the first frame of a three-frame chain across two spreads was enlarged to a known height, 140 → 180. The [transform parameters and readbacks](#extended-file-and-layout-workflow) apply to that direction and object. Compare the node transform with the compensating `textRenderScale` produced by the application, and read `textUiScale` separately. Never apply an additional inverse. That 2026-10-22 test did not verify automatic height measurement or shrinking an unlinked frame after deletion; see the separate 2026-12-02 unlinked single-frame records below. No general automatic-height SDK command has been verified.

For the two-line Art-to-Frame UI conversion via **Layer → Convert → Convert to Text Frame** on the same build, the 25 characters, compared 24/16px runs, paragraph mode and scales survived. The bounds changed. Undo and redo restored the two states. Neither the inspected public commands wrapper nor the native DocumentCommandApi list exposed the corresponding in-place conversion command. Rebuilding with StoryBuilder creates a different object.

On **3.3.0.4850 Win32 (2026-10-08)**, the inspected wrappers, related native prototypes and commands exposed no read or write entry for native vertical frame Align; moving or tightening a frame does not set that mode. The desktop UI supports vertical alignment within a text frame. Initial Advance controls first-baseline spacing, FirstLineIndent controls horizontal indentation, and insets, leading and baseline-grid settings are separate inputs.

**2026-12-02, 3.3.3.5004 MacOS (unlinked single-frame overflow, known-height shrinking and candidate tightening):** separate 640 × 480px, 96 DPI disposable single-spread samples verified the bounded workflows below on unlinked, unrotated, unsheared, fixed-width `FrameTextNode` objects:

- **Overflow state detection and `hideOverflow`:**

```js
const { TextFlowOverflowState } = require('/textflow.js');
const { DocumentCommand } = require('/commands.js');
const { Selection } = require('/selections.js');
// doc and textNode are already identified, authorized and scope-checked.
const flow = textNode.textFrameInterface.textFlow;
// Reading overflow state does not require changing hideOverflow.
const overflow = flow.getOverflowInfo();
// overflow.state: None (1), Safe (2), Warn (3), Unknown (0); compare .value against TextFlowOverflowState.None.value.
// Only toggle hideOverflow when authorized; capture the prior value and restore it afterwards:
// const wasHidden = flow.hideOverflow;
// doc.executeCommand(DocumentCommand.createSetTextFrameHideOverflow(Selection.create(doc, textNode), true));
```

`None=1`, `Safe=2` and `Warn=3` were observed in live samples (`Unknown=0` was read on the enum only); `getOverflowInfoAsync` was discovered on the prototype chain but not executed. On a 44px overflowing single frame, `story.text`, `node.storyRange`, `storyInterface.storyRange` and `canHideOverflow=true` stayed identical to the 220px baseline, and `overflow.position` returned `-1` under `Warn` when `hideOverflow=false` (switching to character offset `10` when `hideOverflow=true`). Always check `overflow.state`, not `position`, `storyRange` or `canHideOverflow`. Both `curvesInterface.polyPolyCurves.getExactBoundingBox(baseToSpreadTransform)` and `getExactSpreadVisibleBox(false, false)` included overflowing lines drawn outside the frame when `hideOverflow=false` (giving 0 decoded pixel difference against 220px), and clipped to visible lines only when `hideOverflow=true`; ordinary `getSpreadVisibleBox(false)` also included frame geometry. `createSetTextFrameHideOverflow(Selection.create(doc, textNode), true)` was verified by readback, pixel difference and undo. Reading `getOverflowInfo()` itself requires no toggle; toggling `hideOverflow` mutates document visibility (clipping an overflowing 44px frame from three visible lines to title-only until restored), so if you switch it temporarily on an authorized sample for diagnosis, record the original `flow.hideOverflow`, restore it afterwards (for example via verified undo), and read `flow.hideOverflow` back to confirm restoration.

- **Bounded known-height shrinking and chained resizing:**

```js
const { DocumentCommand } = require('/commands.js');
const { Selection } = require('/selections.js');
const { Transform } = require('/geometry.js');
// Unlinked, unrotated, unsheared, fixed-width single FrameTextNode; doc/node scope-checked.
const b = textNode.getSpreadBaseBox(false);
if (!b || !Number.isFinite(b.height) || b.height <= 0 || !Number.isFinite(targetHeight) || targetHeight <= 0) {
  throw new Error('INVALID_RESIZE_HEIGHT');
}
// Also confirm b.x, b.y, b.width and b.height match the expected baseline before writing.
const sy = targetHeight / b.height;
const tr = Transform.createTranslate(0, b.y * (1 - sy)).multiply(Transform.createScale(1, sy));
const options = { correctChildren: false, mergeable: false, cloneRaster: false, duplicateNodes: false };
doc.executeCommand(DocumentCommand.createTransform(Selection.create(doc, textNode), tr, options));
const actualHeight = textNode.getSpreadBaseBox(false)?.height;
if (!Number.isFinite(actualHeight) || Math.abs(actualHeight - targetHeight) >= 1e-7) {
  throw new Error('HEIGHT_MISMATCH_AFTER_TRANSFORM');
}
```

On a 56-character mixed 24/16px single frame (`220 → 120 → 150 → 110`), both `correctChildren: false` and `true` produced matching spread height (exact on 220→120 and ~1e-14 floating-point tail on chained steps), a per-step inverse factor of `1 / sy` accumulated into the compensating `textRenderScale` Y against the cumulative node Y scale (`1.83333…` against `0.54545…` at 120, `1.46666…` against `0.68181…` at 150, and ~`2.0` against ~`0.5` at 110; compare cumulative `textRenderScale` against the cumulative node transform, never against a single step's `1 / sy`), identity `textUiScale`, preserved text, breaks, runs and stored font sizes, 0 decoded pixel difference, and exact `120 ↔ 220` `undo → redo → undo → redo` snapshots plus height-checked unwind (`110 → 150 → 120 → 220`) back to the full 220px snapshot. Read current frame height from `getSpreadBaseBox(false)` because raw `baseBox` keeps the pre-transform local rect. Do not combine transforms with a generic multiplication formula or apply an extra inverse.

- **Bounded candidate bottom-edge tightening and trailing-empty-paragraph counterexample:** `inkSpan = (glyphBox.y + glyphBox.height) - frameTop` (with `topInset = glyphBox.y - frameTop`) can **propose candidate heights**, never certify a lossless fit on its own. In a decisive negative control with a trailing empty paragraph (`spaceAfter=12`), `topInset` was negative (`-0.1875px`); shrinking to `inkSpan` (`14.828125px`) or `inkSpan + topInset` (`14.640625px`) yielded `0` `glyphBox` diff and `0` decoded pixel diff, yet `getOverflowInfo().state` returned **`Safe`** (removing only the trailing paragraph break turned `14.828125px` into `None` with identical pixels). Conversely, some `None` candidates still exhibited small pixel differences in FFmpeg-decoded RGB24 renders of the JPEG output (up to `6–7/255` per channel; the stage causing the difference was not isolated), so compare numerically or pixel-by-pixel whenever strict visual identity is required. On a fixed-width, unrotated, unsheared, unlinked single frame whose baseline has `state === None`, test the candidate on a recoverable sample and accept it only when readback confirms `state === None` AND frame position/width, ink bottom within frame bottom, `glyphBox`, text/breaks/runs, compensating `textRenderScale`, `textUiScale`, visible last line and render all pass; reject on `Safe`, `Warn`, `Unknown`, readback failure or an already-overflowing baseline.

- **Inspected API gaps (3.3.3.5004 MacOS):** inspected `FrameTextNode`, `TextFrameInterface`, `StoryInterface`, `Story`, `TextFlow`, related native APIs and `DocumentCommand`/`DocumentCommandApi` exposed no read/write entry for frame insets/padding, first baseline (Initial Advance), columns, a direct fit-frame-to-text command or per-line layout rectangles (`getLineBox(false)` returned object-level bounds in live reads; `getTransformedLineBox` was discovered during inspection and not executed). Paragraph indents, glyph `baselineAdvance` and baseline grid are separate. Other builds, writing directions, linked chains, text wraps, rotations/shears and parent clipping require independent verification.

<a id="text-alignment-workflow"></a>
## Text alignment workflow

Before positioning text, recheck the independently bound UUID, spread, protected nodes and authorized text targets. Identify the reference axis, the boundary to align and whether paragraph alignment or block translation is authorized. Bind the target and verify a representative sample before expanding to other objects. [Text alignment decision and workflow](text-and-typography.md#text-alignment-workflow)

The recipe below was verified on **3.3.0.4850 Win32, 2026-10-08** with two unlinked, multiline `FrameTextNode` objects. Native paragraph `Centre` followed by a horizontal translation aligned the complete text blocks and preserved the text, font-height runs, text scale matrices, frame width and height and vertical position. It measures **all glyph ink, including punctuation**; it is not a recipe for centering a body that excludes punctuation, for native vertical frame alignment or for automatic frame fitting.

1. Guard the document UUID, spread and two unlinked text nodes. Retain the text, font-height runs, text scale matrices, frame size and y. If the reference is the selection's combined content midpoint, capture it before formatting.
2. For internal paragraph centering, format each target's explicit text sub-selection:

   ```js
   const { Selection, TextSelection } = require('/selections.js');
   const { DocumentCommand } = require('/commands.js');
   const { StoryDelta, ParagraphAlignXType } = require('/storydelta.js');
   // doc and textNode have already been identified and scope-checked.
   const selection = Selection.create(doc, textNode);
   selection.addSubSelectionForNode(textNode,
     TextSelection.create(textNode.storyRange));
   doc.executeCommand(DocumentCommand.createFormatText(selection,
     StoryDelta.createAlignX(ParagraphAlignXType.Centre)));
   ```

   Before positioning, read `story.getParagraphAttRunsFrom(0)` and check that `paragraphAtts.alignXType.value === 1` for the intended paragraphs. Linked frames need separately verified story and paragraph ranges; do not assume that their ranges start at zero or affect only one frame.
3. After paragraph formatting, measure the outlines in spread coordinates. This box includes **all glyph ink, including punctuation**:

   ```js
   const glyphBox = textNode.curvesInterface.polyPolyCurves
     .getExactBoundingBox(textNode.baseToSpreadTransform);
   ```

   Reject null, empty or non-finite bounds. This reads the glyph outlines without converting the editable text to curves or changing those outlines; the method accepts the transform directly, so you do not need to clone and transform. `getExactSpreadVisibleBox(false, false)` matched these glyph bounds in the verified plain-frame samples, whereas ordinary `getSpreadVisibleBox(false)` included frame geometry and was unsuitable as a content-center proxy. Do not assume these equivalences for decorated or clipped objects.
4. Compute each block's center as `glyphBox.x + glyphBox.width / 2`, then `dx = targetX - centerX`. Use the agreed reference for `targetX`; for alignment within the current selection, the midpoint of the original combined content bounds keeps the selection's overall horizontal placement. Capture that reference before paragraph formatting. Apply pure horizontal translations with `DocumentCommand.createTransform(Selection.create(doc, textNode), Transform.createTranslate(dx, 0))`, importing `Transform` from `/geometry.js`. Batch each phase with `CompoundCommandBuilder`: format, remeasure, then translate in one script, instead of iterating from screenshots.
5. Read back the paragraph modes and content centers, and the unchanged text, font-height runs, frame y, width and height, and text scale matrix components; compare values, not object identity. Render to check that short and long lines are centered within each paragraph and that the blocks share the requested axis. Checking only the combined outer bounds misses paragraphs that are left-aligned inside an otherwise centered block.

Native paragraph centering uses typographic spacing, so it does not guarantee identical optical centers for the ink of every glyph. The inspected `GroupTransformData` exposes object align and distribute settings but no glyph-bounds switch; do not substitute native object alignment for content alignment without verifying how it treats the boundary. Native vertical frame Align is still an unexposed entry point in the inspected SDK surfaces, and moving a frame does not set that mode. Before you apply this recipe to linked or overflowing text, text on a path, clipping, effects or color fonts, revalidate those cases. No timing benchmark shows that measuring glyph outlines is faster than an already verified exact-visible query.

<a id="optical-alignment-and-punctuation"></a>
## Optical alignment and punctuation

For punctuation-sensitive edits, guard the independently bound document, target and protection, then verify a representative sample before expanding a batch. Agree on the paragraph reference, anchor and body boundary. Confirm the authorized range and preserve its runs. [Optical alignment and Chinese punctuation](text-and-typography.md#optical-alignment-and-punctuation)

On **3.3.1.4940 MacOS, 2026-10-20**, two batches of 84 single-line Art and Frame objects used `PingFangSC-Regular` and `STSongti-SC-Regular`, with a glyph height of 24 document pixels at 96 DPI. `GlyphAtts.opticalAlignmentType` exposes a getter and a setter; writes to detached attribute objects were checked separately from actual document formatting. The document route below passed mode readback and rendering with `None=0`, `Manual=1` and `Font=2` ([SDK getter](https://sdk.affinity.studio/33001/js/apis/GlyphAttsApi/getOpticalAlignmentType.html), [setter](https://sdk.affinity.studio/33001/js/apis/GlyphAttsApi/setOpticalAlignmentType.html), [delta](https://sdk.affinity.studio/33001/js/apis/StoryDeltaApi/createOpticalAlignmentTypeDelta.html), [enum](https://sdk.affinity.studio/33001/js/enums/OpticalAlignmentType.html)):

```js
const { Selection, TextSelection } = require('/selections.js');
const { DocumentCommand } = require('/commands.js');
const { StoryDelta, OpticalAlignmentType } = require('/storydelta.js');
// doc and textNode are already identified, authorized and scope-checked.
const selection = Selection.create(doc, textNode);
selection.addSubSelectionForNode(textNode,
  TextSelection.create(textNode.storyRange));
doc.executeCommand(DocumentCommand.createFormatText(selection,
  StoryDelta.createOpticalAlignmentType(OpticalAlignmentType.Manual)));
```

Read `story.getGlyphAttRunsFrom(0)` and each `glyphAtts.opticalAlignmentType`, then measure and render the intended effect. This applies a **mode**, not character rules; linked and partial story ranges need their own checks.

The inspected wrappers, the related native modules and prototypes, and the official symbol inventories did not expose access to the custom character and left/right percentage rule table. This is a gap in the inspected SDK entry points, not a restriction of the MCP protocol. When the result depends on such rules, use an available UI check or edit within the task's authorization, or report the specific gap. Do not invent a setter, and do not treat a Manual readback as proof that the rules are covered.

In the limited sample, Manual without customization improved the quotes but did not resolve `「」（）。，`, and the effect of Font varied with the font and the operation. With UI rules at 100% left and right, the tested Chinese-body offsets became zero relative to the same-font, unpunctuated baseline, for fixed-anchor Art and for fixed-frame paragraph Left, Right and Centre. **Custom** was a label for that UI-configured Manual group, not another enum value, and 100% was a controlled test parameter, not a universal recommendation. Repositioning Art by `getSpreadVisibleBox(false)` still left body offsets in None, Manual and Custom. Selecting Frame, or measuring complete glyph ink, cannot substitute for the intended body alignment.

The same-font, unpunctuated control measures a relative offset. Font side bearings remain. The one-outline-per-codepoint mapping was checked only on the sample strings. Other fonts and sizes, multiline or linked flow, rule copying, saving and printing remain unverified. Use the [Publisher V2 optical alignment help](https://affinity.help/publisher2/en-US.lproj/pages/Text/opticalAlignment.html) only as a conceptual reference. It does not establish which UI or SDK routes are available in 3.3.

## Structure and geometry

<a id="basic-boolean-operations"></a>
### Basic Boolean operations

In the **2026-10-21 Boolean sample on 3.3.1.4940 MacOS**, `Selection.create(doc, [a,b])` passed to `DocumentCommand.createBoolOpUnion`, `createBoolOpSubtract`, `createBoolOpIntersect` or `createBoolOpXor`, followed by `doc.executeCommand`, produced real PolyCurve nodes from pairs of overlapping black rectangles. With A=(40,y,120,50) and B=(100,y,120,50), the resulting x/width values were Union=40/180, Subtract=40/60, Intersect=100/60 and Xor=40/180; coverage at x=70/130/190 was 111/100/010/101. The geometry, the rendered interior pixels and the actual undo, redo, undo, redo sequence matched the retained target and protected snapshots.

For an authorized Boolean edit, check the independently bound UUID, spread, node types and operand order. Test unfamiliar destructive geometry only on a separately authorized disposable document. Verify the representative sample before expanding a batch. Capture the target and protected membership, types, boxes and six transform components. Read the actual output nodes and the rendered coverage; a command object or a compound-operation enum is not enough. Re-fetch handles after node replacement or history changes, and verify the actual history boundary before restoration. Complex or open curves, decorations, effects, arbitrary operand orders and other histories remain unverified.

### Node properties

For an authorized rename, lock or visibility edit, guard the independently bound UUID, spread, node set and protected neighbors. Verify a representative sample before expanding a batch and compare the actual properties afterwards.

The observations below come from the [3.2-era records](#version-boundaries). Exact dates, builds and platforms are incomplete. For a single page in a multi-page Layout spread, follow the [per-page checks](page-geometry.md#verify-one-page-in-a-multi-page-layout-spread).

- Renaming through `descriptionInterface.userDescription`, locking through `Document.setEditable` and visibility through `createSetVisibility` are readable; restore the lock and visibility after a temporary change. Tag data (`TagInterface`: custom and predefined keys, and the decoration flag) is readable, but that is not evidence that arbitrary tag writes work.
- `setSpreadSizeWithAnchor` and `setSpreadDocumentProperties` resize a spread and its properties. The historical 3.2-era sample (exact build and date unrecorded) used `SpatialAnchor.TopLeft` and `reflowPages = false`, and `getSpreadExtents()` confirmed the result. Other property combinations are untested.
- The historical sample returned the same box for every `PageBoundingBoxType` variant. Read the trim, bleed and page boxes separately and check them against the print requirement.
- The sample created a real artboard with `createAddArtboard` and read back its margins. [Page geometry](page-geometry.md) explains enabled, nonzero and zero values and the local coordinates. An ordinary shape returned `DISPOSED` on that properties path.
- Check `isArtboardEnabled` before you use an ordinary shape's artboard-properties path. Adding an artboard moves the spread and the export-preview geometry to the artboard area, and deleting it does not restore the previous spread size on its own; use a verified history boundary instead. Do not substitute artboards for Layout pages.
- Use the document's unit converter instead of assuming that the getters agree (`Document.viewdpi` against the converter's `viewDpi`). Guide placement with unequal document and view DPI is untested. Application version metadata, `DrawingScale` (1:100 and 11 metric defaults), and `Collection` map, filter, reverse and reduce are readable.

## Raster, fills and files

<a id="bounded-value-objects"></a>
### Detached values and RGBA8 pixels

On **3.3.1.4940 MacOS, 2026-10-21**, the following bounded paths passed: Point (0,0)→(3,4) with distance=5 and squared=25; translate by (10,20) and the inverse round trip; and a rectangle Curve clone and translate with the original bounds unchanged. An RGBA8 Colour clone (12,34,56,alpha=200), a UTF-8 Buffer clone and the default Font name ArialMT also passed. A 4×4 RGBA8 Bitmap with pixel (1,2)=(12,34,56,255) kept that pixel through `createCompatibleBitmap(true)` and a `PixelReaderRGBA8` readback; dispose the pixel accessors after use. These results do not establish all matrices, colour spaces, encodings or raster formats.

`create()` and `clone()` returned matching shapeType values for ShapeArrow, ShapeCalloutEllipse, ShapeCalloutRectangle, ShapeCat/Cat2/Cat3/Cat4, ShapeCloud, ShapeCog, ShapeCrescent, ShapeDiamond, ShapeDoubleStar, ShapeEllipse, ShapeHeart, ShapePie, ShapePolygon, ShapeRectangle, ShapeSegment, ShapeSpiral, ShapeSquareStar, ShapeStar, ShapeTear, ShapeTrapezoid, ShapeTriangle and ShapeQRCode. This establishes detached creation, cloning and type acceptance only, not parameter editing, document rendering or QR decoding. Verify the values you need and that the clone is independent; do not treat a non-null handle as success.

- `Bitmap`, `PixelBuffer`, `PixelReaderRGBA8`, `PixelReaderWriterRGBA8` and `copyTo` work for reading and writing pixels, and a compatible buffer exposes its bytes. `Buffer` round-trips UTF-8 text, and cloning, a shared span and an independent slice behave as expected.
- Raster domain size, content bounds and placed size are different quantities, so do not equate them. Image resources report the original and placed size along with format and placement metadata. A generated bitmap reports an original DPI of 0 and no external file path, so do not assume either. File size is a BigInt and must be converted before it is logged as JSON. Command transforms moved and scaled the raster and image content boxes, which was confirmed in a preview.
- Historical solid, gradient, hatch and anchoring cases keep their original scope. On **3.3.1.4940 MacOS, 2026-10-21**, `LineStyle.createDefaultWithWeight(2)` read back weight=2; the current property is `lineStyle.pathBrush`, and an ordinary solid stroke returned null. The old `vectorBrush` property was undefined, and `/vectorbrush.js` failed to load. `PathBrush.createDefault()` and `RasterBrush.createDefault()` throw wrapper placeholders that say `not yet implemented in C++ API`; neither is a successful native creation. That experiment did not obtain a usable instance; the later [existing-PathBrush workflow](#existing-path-brush-workflow) requires a real brushed source. Never fabricate handles.
- `Bitmap.loadFromFile` and the callback-based `loadFromFileAsync` decode images. `NodeRenderingEngine.createDefault` plus a compatible buffer produces actual raster output that you can inspect.
- Historical Desktop file, seek, directory, status and async-read cases keep their own scope. The [owned-file sample](#verified-file-and-export-workflow) passed UTF-8 write and read and synchronous `copyFile`, but `FileSystemPromises.copyFile` still returned `NO_ENVIRONMENT` and wrote no destination file. Do not generalize that failure to async PNG or to all asynchronous methods. No ACL or permission mutations were exercised.
- A synchronous `HttpRequest` GET to a local server works with **Access networks** enabled, and timers and callbacks work.
- Historical script-library reads and writes, and local `saveAsPackage` observations, keep incomplete build metadata. The later [package/load counterexample](#extended-file-and-layout-workflow) did not preserve the original image pixels after the source was removed; do not equate creating a package with portable resources. Permission for local writes does not authorize `report_sdk_issue` or sharing hints externally, and local hints need the matching Affinity setting.

<a id="existing-path-brush-workflow"></a>
### Reuse an existing PathBrush

The **2026-10-22 sample on 3.3.1.4940 MacOS** verified reading a real PathBrush from a curve that had been prepared in the UI with a built-in image path-brush preset. This is an SDK reuse workflow that starts from a prepared source; it is not SDK preset enumeration or creation from scratch. It does not establish RasterBrush acquisition.

1. Confirm permission to change the target. Guard the independently bound document UUID, spread, protected nodes and a real brushed source. Verify a representative sample before expanding a batch. Read `source.lineStyleInterface.lineStyle.pathBrush`, and stop if it is null. Record the source and target geometry, transforms, line style and the brush fields that matter for the edit.
2. Clone the PathBrush and the source LineStyle. The sample changed the clone's `brushWidth` from 120 to 60, set the cloned style's `pathBrush` to the clone and `weight` to 60, and verified that the source stayed at 120.
3. Apply the cloned style to the target with three `doc.setLineStyle(style, target, options)` calls, using `LineStyleMask.Weight`, `.Brush` and `.Type` separately. The tested options also set `contentType: ContentType.Main`, `useTextSelection: false` and `defaultsMode: LineCommandDefaultsMode.None`. Import the mask from `/linestyle.js`, ContentType from `affinity:dom` and LineCommandDefaultsMode from `affinity:commands`; check the current signatures and ranges before you use native imports.
4. Re-fetch the nodes and verify the target's Texture(3), weight=60 and brushWidth=60, the remaining compared brush fields, the unchanged source and both centreline boxes and transforms; then render the result. In the sample, the target showed a smaller repeating texture. The actual undo, redo, undo, redo sequence restored the compared baseline and applied states; those three separate history entries are evidence from this sample, not a general rollback count.

Keep the failures: both default brush factories still throw wrapper placeholders. No create, load or preset-enumeration route was found in the brush wrappers, the native brush API prototypes or the published brush symbols that were checked. `LineStyle.create` with Texture returned `INVALID_ARGS`, both without a brush and with the existing brush, while an explicit Solid control passed. `setLineStyle` with All did not change the sample even with the explicit options above; use only the verified single-field route and read back the actual effects. These observations do not prove that every Texture factory, or every use of the All mask, fails. Other presets, RasterBrush instances, save and reopen, and arbitrary brush attributes remain outside this sample.

## Selection and appearance

Before changing pixels, effects or outlines, guard the independently bound UUID and recheck the authorized selection, its parents and protected neighbors. Take a baseline and verify the representative result before expanding a batch.

- Raster selection commands (rectangular mask, grow, feather, smooth, inside-outline, select-all and deselect) change pixels; verify the result instead of trusting that the command constructs. Other sub-selection types return `INVALID_OP`.
- An outer shadow, a Multiply blend mode and gamma 1.8 can be applied, read back and removed with `removeAllLayerEffects`; other effects were not exercised. A solid fill requested with reduced alpha normalises to None, so do not assume that any solid fill gives live transparency.
- Filter and adjustment parameter commands modify the fields that were tested; only the tested field and value of each filter is covered.
- `createImageTrace` produces real vector geometry (PolyCurve nodes) from a bitmap; an unchanged document selection does not prove that there was no output.

## Lifecycle, documents and export

For authorized creation, inventory open documents first and bind the new UUID before populating it. For an existing document, guard its independently bound UUID, authorized scope, targets and protected state in the write script. Check a representative sample before expanding a batch. For close, settle save or discard before submitting.

- `Document.createFromOptions()` with `NewDocumentOptions` creates a new document, including one with multiple spreads, but it does not add pages to an existing document. Read the actual geometry after creation. Inserting pages into an existing document and multi-page stitching remain unverified.
- On **3.3.1.4940 MacOS, 2026-10-21**, the historical `ExportScale.createWithWidthHeight(600,800)` counterexample was reproduced: Square(3), size=800, multiplier=600, width=800, height=0. `createWithMultiplierSquare(2,600)` returned WidthHeight(4), size=2, multiplier=0, with width and height not recorded. Both fail the intended semantics, and the root cause is not established. Do not swap factory names as a workaround. Single-argument Width(600), Height(800), Square(600) and Multiplier(2) objects passed type and effective-field readback; use `.size` for Width, Height and Square, not inactive fields. No actual custom-scale export was tested.

- On 3.3.0.4850 Win32 (2026-10-08), synchronous `Document.close()` closed modified, unsaved disposable samples, confirmed by re-enumeration. Async and Promise close, and business documents, remain unverified on that Win32 sample. On **3.3.1.4940 MacOS, 2026-10-21**, `closeAsync(callback)` and `document.promises.close()` each closed a dirty, unsaved sample directly without saving or prompting, discarding its unsaved content. The callback error and the Promise result were `undefined`, and re-enumeration confirmed removal. Follow [the save/discard authorization and completion checks](scripting-pitfalls.md#async-close); the Mac success does not upgrade the historical Windows close failures or establish recovery after a close.

- Historical save, async-save and package cases, and `executeCommandAsync` cases, keep their original incomplete build metadata; they are not new test passes. The save and export samples below are bounded. The 2026-10-22 async PNG and CurrentPage sample is separate from the older failures, and these samples leave `exportMacro` unverified.
- The **2026-10-19, 3.3.1.4940 MacOS** small-spread sample separately verified synchronous PNG/CurrentSpread export, `File.readAll(...).toString('base64')`, cleanup of the owned temporary file, and explicit host image handoff in the edit call. Apply the [single-call preview gates](scripting-pitfalls.md#single-call-preview); this does not extend the async, print or arbitrary-document cases.
- `ExportConfig` appears only once a slice exists on the node, for example one created in the UI. `ExportableInterface` on its own can report a null config, and no public factory was found. Change a size with `format.replaceSize(index, size)`, change the format list with the append, replace or delete methods, write the format back through `config.replaceFormat`, and apply the config with `DocumentCommand.createSetExportConfig(selection, config)`. A fresh read can still return the old value until the change is written back.
- `DocumentProperties.create()` returns detached defaults, not a snapshot of the document, so set only the fields you intend to change. Setting a single field through `setDocumentProperties`, for example units Millimetre → Inch, applies without changing the DPI, the view DPI or the extents.
- Sub-selection counts, such as CurveEdge or CurveNode ranges, are not counts of visible vertices. Repeated commands of the same kind coalesce into fewer history entries, so check the actual history and refuse an ambiguous rollback; do not infer undo counts from the number of API calls.
- For embedded documents, `EmbeddedDocumentNode` reads page and layer metadata. The available page boxes are TrimBox, MinimumContent and MaximumContent, and requesting the unavailable MediaBox does not change the value. `createSetEmbeddedDocumentSelectedSpreadID` and `createSetEmbeddedDocumentSelectedArtboardID` switch between valid enumerated IDs, and restoring the original ID restores the rendered output. Writing an empty `selectedArtboardId` returns `COMMAND_FAILED`, even though an empty value represents the whole document; restore it with a checked single-step undo instead.
- UI actions, such as creating a picture frame, preparing a sample for export or clicking a dialog, can produce state that the SDK then reads. They are not evidence of an SDK entry point. Picture frame reads expose the enabled state and content, the anchor and the constraints (`calculateAnchor` → Centre, `calculateConstraints(..., ConstraintType.Default)` → ForceAspectMax), and `frameContents` is a raw `NodeHandle`, so wrap it with `createTypedNode`. SDK dialogs stay live after an MCP timeout: clicking a button fires its callback once, OK returns result Ok, and the dialog's own result, not the transport timeout, tells you when it finished.

<a id="verified-file-and-export-workflow"></a>
### Verified file/export/save workflow

In the **2026-10-21 file sample on 3.3.1.4940 MacOS**, an explicitly authorized, owned Desktop directory and a 640×480px, 96 DPI spread with a white background and three black rectangles passed these paths:

| Path | Accepted result |
| --- | --- |
| File.create/writeStringAsUtf8/flush/close + File.readAll | 17-byte UTF-8 synthetic text roundtrip; synchronous `fs.copyFile(source,destination,CopyOptions.None)` was byte-identical |
| Synchronous PNG, JPEG, SVG, PDF, WebP / CurrentSpread | Returned export records OK, correct paths and independently readable content/geometry |
| `await doc.promises.export(path, options, area)` / PNG / CurrentSpread | Actual file and OK record after Promise completion, decoded pixels matched the synchronous PNG and expected geometry |
| `doc.saveAs(path)` then close/reopen | Correct path and real file, dirty/needsSaving false; all four nodes, geometry, transforms, DPI and rendered output preserved |

Before writing, confirm the independently identified document, the requested output, its scope and the authorized path. For batch edits preceding export, require an accepted representative sample. Use `app.userDesktopPath` and a directory or path you own, and reject collisions; do not test on user files or overwrite them. Enumerate `FileExportOptions.allPresetNames` and choose the **actual** preset name you intend. This sample used `PNG`, `JPEG (最佳质量)`, `SVG (用于导出)`, `PDF (用于导出)` and `WebP (无损，默认值)`; the names depend on the installation and language. `createWithPresetName('JPEG')` is not an established universal choice.

Guard the document UUID and spread, then export with `FileExportArea.createForCurrentSpread()` from `/document.js`. The synchronous route is `doc.export(path, options, area)`. The async route is `await doc.promises.export(path, options, area)` inside a returned async IIFE, not with top-level await. Keep the options and area alive until the export completes, and recheck the target before you write again. Inspect every returned record in `records.all`: the path, `isSuccess` or the result, the warning and the error. Require the intended file to exist, and decode it at the expected dimensions and area; metadata or a completed Promise alone is not enough. When the delivery requires Bleed, apply [the complete Bleed checks](page-geometry.md#completion-evidence).

For these rectangles, PNG and WebP preserved the expected pixels, JPEG preserved the interior, SVG kept four rectangles and its viewBox, and PDF produced one 480×360pt page with the expected rendered geometry. Sync and async PNG had matching IDAT and decoded pixels but different iTXt metadata. Check decoded output for visual equality. Text, fonts, photos, transparency, complex effects, Bleed, other presets, areas, scales and multiple pages were outside this sample.

For a node selection export, confirm the getters in the live `selections.js` wrapper. Require a nonnegative integer `selection.length` and iterable `selection.nodes`. Read `Array.from(selection.nodes)` and record the member IDs. Stop if a field is missing or the array length differs from `selection.length`. Before an authorized temporary switch, capture the original state, including key objects and item sub-selections. Switch only if you can fully restore that state. Select the exact nodes verified for export. `selectAll` can select different members. Before export, match the selected IDs and bounds to the intended set and extent. In `finally`, restore and verify the original selection only if the bound document UUID and spread still match. If either identity changed, stop and report the pending restoration. If only membership or bounds differed, complete restoration before rechecking the original node identities and authorized scope. Never adopt the mismatched IDs or bounds as expected values.

**Full Bleed and colour.** For a page or spread delivery start with the corresponding export area. On 2026-12-09, a 3.3.3.5004 MacOS single-spread RGB sample had four distinct bleed bands. On CurrentSpread the installed print-ready preset produced the correct PDF TrimBox and BleedBox. Its rendered blue band differed from the source by 58 on an 8-bit channel. Native PNG on CurrentSpread stopped at Trim. Check the boxes, all four rendered edges and the requested colour tolerance separately for each file. Rasterizing a print PDF carries its colour conversion into the PNG. Transparency, spot colours, PDF/X, rotated pages and multi-page output were outside this RGB sample.

When source RGB must survive, a selection export needs its own proof. A detached selection returned `INVALID_OP` on an equivalent sample. With permission to change the application selection, record its restorable state, select the intended visible content, read back actual membership and bounds, then use `FileExportArea.createForSelection(doc.selection)` with the installed PDF-for-export preset. On success or failure, follow the UUID and spread checks above before restoring and verifying the original selection. The resulting RGB PDF covered all four edges but its TrimBox equalled the outer box. Both native selection PNG areas produced the expected dimensions with missing edge content.

If local finishing is allowed, use a fresh temporary RGB PDF and independently establish its page count, origin, rotation, units and full artwork coverage. For a verified rectangular page, map the measured native Trim and Bleed into PDF coordinates, preserve its content and colour resources, and set the boxes on a new output. For PNG, rasterize the verified full BleedBox at the requested DPI. Check the final PDF boxes and render, then decode the actual PNG and check its dimensions, edge content, colour and any required transparency. Use owned paths, reject collisions and report each unmet requirement. For a native-only deliverable or an ambiguous mapping, report the limits of the native files.

The 2026-10-21 sample completed an async PNG export despite older hints that predicted `NO_ENVIRONMENT` on MacOS. The separate `FileSystemPromises.copyFile` sample still failed with that error and produced no output. Record the method, the build and the post-state separately; do not substitute a JPEG render for a requested PNG, and do not retry a failed write without reading the actual state.

For saving, verify the intended path, a real file and its content, and both save-state flags; `undefined` is not a success value. Reopen only a task-owned sample, or when the user authorized that lifecycle operation; do not close and reopen user documents just to check saving. If reopening is outside the scope, report the content-persistence check as unverified. Delete only authorized, owned temporary outputs, and only after the evidence is retained; confirm the cleanup without touching unrelated files. Async save, savePackage, overwriting existing files and linked resources were not part of the 2026-10-21 sample; the later sample below covers only the named extensions.

<a id="extended-file-and-layout-workflow"></a>
### Extended file and layout workflow

The **2026-10-22, 3.3.1.4940 MacOS** two-page sample with transparent, mixed Chinese and Latin text added these bounded results. Guard the independently bound document UUID, the pages or frames authorized for the operation, and protected content. Verify a representative sample before expanding a layout batch. For files, confirm path authorization and collision handling, then verify the actual saved or decoded output. These prerequisites apply wherever the runtime supports the operation.

| Route | Result and operational limit |
| --- | --- |
| PNG/CurrentSpread; `await doc.promises.export(...)` PNG/CurrentPage; lossless WebP/CurrentSpread | All 640×480 decoded RGBA pixels matched, including transparent corners, 50% blue interior and blurred edges. JPEG flattened onto white. This does not cover every effect or preset. |
| `doc.export(path, options, area, {width:320,height:240})` | Produced 320×240 from the 640×480 spread. The argument is native Size, not an ExportScale handle; the two historical factory counterexamples remain. |
| PDF/WholeDocument; PDF/`createForPages('2')` | Two 480×360pt pages versus one selected second page; extracted complete text matched the Story after layout-whitespace removal, and PingFangSC-Regular/Arial-BoldMT subset font streams were embedded. Check font licensing/actual embedding and pages per output. |
| SVG/CurrentSpread | Text elements retained font-family references; blur became an embedded image. Font references do not prove embedded fonts, portability or an entirely vector effect. |
| `await doc.promises.saveAs(ownedPath)`; edit; `await doc.promises.save()` | Created then overwrote only the owned native file; both save-state flags became false. Close/reopen preserved the three-frame chain, full text, compared glyph/paragraph attributes, geometry and scales. No failure-path or user-file overwrite acceptance. |
| `await doc.promises.saveAsPackage(ownedPackagePath, PackageResourcesPolicy.None)` | Actual package reopened with matching compared state and identical decoded before/after PNG pixels. The live document path remained the original path and pre-existing dirty flags stayed true: packaging is not confirmation that the current document is saved. External-resource collection/relocation remains unverified. |
| Known-height frame resize | First frame A=(40,40,250,140) of A→B→C across two spreads. `DocumentCommand.createTransform(selection, transform, options)` with Y scale 9/7 and Y translation -80/7 anchored the top left and increased height to 180. Both values of `correctChildren` passed with `mergeable=false`, `cloneRaster=false` and `duplicateNodes=false`. B/C textBegin moved from 45/134 to 97/160. Undo restored the baseline. |

Compare the node Y scale (9/7) with the application's compensating textRenderScale Y (7/9), the rendered glyphs, line layout and stored runs. Read textUiScale independently (identity in this sample). Do not apply another inverse. Check visible copy and overflow separately. This known-height increase does not validate automatic measurement, shrinking after deletion, rotation, shear or arbitrary transforms. For the separate 2026-12-02 unlinked single-frame shrinking and overflow-state sample on 3.3.3.5004 MacOS, see [Text tool choice and refit](#text-tool-choice-and-refit).

An additional 320×240 sample requested L/T/R/B Bleed=10/12/14/16 and had a background box (-10,-12,344,268). PNG/CurrentSpread stayed 320×240, while Selection exported 344×268. PDF (for print)/WholeDocument had MediaBox, TrimBox and BleedBox all at the 240×180pt trim size. **A preset name or an OK record does not establish complete Bleed.** Creation options and background extents do not independently confirm the active native Bleed settings. Inspect the actual configuration and output bounds using [page geometry](page-geometry.md#completion-evidence). No general include-Bleed option was verified.

An additional UI-placed Linked PNG sample failed the offline-original-fidelity target. `await doc.promises.saveAsPackage(path, PackageResourcesPolicy.IncludeImages)` produced a package. After the owned source was renamed and the package copied to another directory, `Document.load` kept the text, geometry and resource metadata, while the exported page differed across the image region. `imageResourceInterface.saveOriginalFile` wrote a PNG with the same dimensions but different pixels. Restoring the source path and reopening the original package restored the exact page pixels. This is a bounded package and load counterexample, not proof that every packaging route fails; its cause, UI unpacking and other resource policies remain unverified. Require the actual originals and an offline render before portable delivery; a cache preview, dimensions, resource metadata or a successfully created package is not enough. Do not guess bit shifts for the policy enum.

Do not retry a submitted placement that is uncertain, and do not delete source files that are still in use. A text-chain save and reopen does not validate custom optical-rule persistence, arbitrary mixed-format replacement or every package resource policy.

## AI

Obtain explicit authorization for this AI request, including any data sharing and potential charge. Before editing, recheck the independently bound document, spread, target and protected state in the script. Verify the result and any charge before deciding what remains. Apply the representative sample gate before expanding a batch.

A historical attempt with `Document.generateImage` alone returned `PERMISSION_DENIED` during command construction, before execution. Its exact date and build were not recorded. A saved permission setting is not runtime permission, and switching between the sync and async paths does not fix a construction failure. Do not retry a potentially chargeable request automatically, and do not infer a platform-wide restriction from one refusal.
