# Page geometry and print verification

Use this reference for posters, flyers, covers, new layouts and redesigns, and for native Affinity dimensions, Margins, Bleed, folding and print export. Read the existing project's geometry before you compose any artwork, even when the user has not named these settings. This page describes the checks to perform; it is not a prevalidated script or a fixed print specification.

[Poster preflight](#poster-and-artwork-preflight) · [Dimensions and units](#establish-the-geometry-before-changing-it) · [Native settings](#read-and-apply-the-correct-native-setting) · [Multi-page Layout](#verify-one-page-in-a-multi-page-layout-spread) · [Folded layouts](#refit-content-and-folded-layouts) · [Parent coordinates](#target-scope-and-coordinates) · [Visual alignment](#visual-and-icon-alignment) · [Layout samples](#representative-layout-gate) · [Completion](#completion-evidence)

On each new upstream connection, read `preamble` and the minimal SDK topics needed for the current script; check native signatures and ranges before calling constrained native APIs or writing geometry settings. For an edit, confirm authorization and recheck the independently bound document, spread, target and protection in the write script. For batch text or layout edits, verify a representative sample before expansion. For a single setting, check its own scope, dependencies, prior value and readback. The full poster preflight applies to composition and print layout.

## Poster and artwork preflight

Identify the intended page or artboard, then read its actual trim, per-side Bleed and Margins, whether each one is enabled, and any overrides or master inheritance that apply. Preserve the project's settings unless the user has authorized changes; hidden guides do not mean margins are disabled. For a new document, use the requirements agreed in the brief and verify the state that was created, instead of importing another project's defaults. If the native readback you need is unavailable, report that setting as unknown; do not silently assume zero or claim that the layout is print-ready.

Use the configured, enabled Margins as the first placement guide for essential copy, logos and codes, and respect the agreed print-safety requirement plus any explicitly approved exceptions. Margins are not a clipping boundary. Extend backgrounds and imagery that are meant to print to the trim edge, using the configured Bleed, and keep essential content separate from them. Record the verified trim, the safe-content area and the outer bleed area before you choose positions, and check them again after layout changes. Do not disable margins or remove bleed just to make the composition fit.

## Establish the geometry before changing it

Reuse the latest agreed requirements and read the actual target document. Identify it by session UUID and by name or path; a file open in another application is not the requested Affinity document. State dimensions as **width × height**, with units and orientation.

Keep these quantities separate:

| Quantity | Meaning | Evidence to read |
| --- | --- | --- |
| Page/artboard trim | Finished boundary of one page or artboard | Actual page/artboard geometry, not only document defaults |
| Spread trim | Combined boundary of the arranged pages | Actual spread extents excluding bleed and children |
| Margins | Inward guides for layout; do not enlarge export size or clip objects | Per-side distances, enabled state, overrides and master inheritance |
| Bleed | Extension outside trim for artwork that will be cut | Native per-side bleed settings plus resulting outer extents |
| Export bounds | Region actually exported | Pages vs spreads vs selection, bleed inclusion in the export settings/preset, scale and actual output dimensions |

When the user says “document size,” establish whether they mean page size, spread size or size including bleed. Resolve conflicts from the current document and earlier decisions, and ask only if the intended target is still ambiguous. Do not use bleed to make up for a missing trim dimension.

For a rectangular trim area `W × H`, with left/right/top/bottom distances:

- Margin guide area: `(W - mL - mR) × (H - mT - mB)`; trim remains `W × H`.
- Bounds including bleed, before printer marks or export scaling: `(W + bL + bR) × (H + bT + bB)`.
- When all four sides are 5 mm, bleed adds 10 mm to each dimension and the margin guide area removes 10 mm from each dimension—not 5 mm in total.

Examples (arithmetic only, not recommended defaults):

| Trim, width × height | Margins | Bleed | Trim export | Export including bleed |
| --- | --- | --- | --- | --- |
| 280 × 205 mm | 5 mm each side | 0 | 280 × 205 mm | 280 × 205 mm |
| 210 × 148 mm | disabled | 5 mm each side | 210 × 148 mm | 220 × 158 mm |

Read the SDK units before converting. Prefer `document.unitValueConverter.getConversionFactor(from, to)` from `/units`, with the unit enum values of the live SDK. If you construct a `UnitValueConverter` explicitly, check the getter names: the document exposes `Document.viewdpi`, while the converter uses `viewDpi`.

**`addGuide` units:** the `pixels96` parameter name is misleading. Pass document pixels at the document's DPI: in a 300-DPI document, 300 document pixels give 25.4 mm, whereas fixed 96-DPI pixels would give 79.375 mm. Convert with `document.unitValueConverter.getConversionFactor(UnitType.Millimetre, UnitType.Pixel)` instead of hardcoding 96. It is not established whether `dpi` or `viewdpi` drives the scaling, so verify where the guide actually lands. The live `/examples/addGuides.js` passes spread-space object bounds straight to the guide command, and the enum name differs between sources: `UnitType.Millimetre` in that example, `UnitType.Millimetres` in `tests/documenttests.js`. Confirm the member against the live enum. Different document and view DPI combinations and `moveGuide()` are untested, no guide-position readback was found in the SDK, and a command-success flag proves neither the placement nor the Margins enabled state.

Use `mm × dpi / 25.4` only for coordinates that the documentation defines as document pixels. Do not assume that screen pixels, points, document DPI and view DPI can be converted interchangeably. For a raster, `pixels × 25.4 / export_dpi` checks its physical size at that resolution; it says nothing about the native Margins or Bleed settings. Allow for pixel rounding when you compare raster exports.

## Read and apply the correct native setting

After the live preamble, read the topics needed by the setting, such as spread and page declarations for a page measurement. Check native units, field order and scope before applying the authorized change to the independently identified page or artboard. Search hints before experimenting. A similar name is not proof of equivalent behavior.

The following names are **static lookup leads**; confirm each one against the live SDK and the actual document:

- `NewDocumentOptions.margins` and `marginsEnabled`: creation options; they do not tell you the current document's state.
- `DocumentProperties.margin`, `includeMargins` and `bleed`: separate lookup leads. The 2026-10-20 wrapper marks `margin` and `includeMargins` deprecated and stores them only on the options object; they do not set or read back the native margin state. `bleed` is still native on the property object, but the inspected surface had no route from the active document to that object.
- `SpreadDocumentProperties` extends `ArtboardDocumentProperties`, inheriting `margin` and `useMargin`, and it also exposes `useMasterMargin`. These property objects describe changes; they do not prove the live spread's state.
- For an actual `ArtboardInterface`, read `artboardProperties.marginsInterface.margins`, `useMargins` and `hasMargins`. On 3.3.1.4940 MacOS, observed 2026-10-20, `ArtboardInterface.marginBox` computed its effective box in **spread coordinates** from `spreadBaseBox` and enabled margins. Check Layout spread and master inheritance separately.
- `getSpreadExtents({ includeSpread: true, includeBleed: false, includeChildren: false })`, compared with the same query with `includeBleed: true`, supports the geometry but does not replace reading the native settings.

Verify each field's current meaning, units and accepted struct shape. Apply changes through the documented document command, then read the actual target again; reading a newly constructed options object only confirms the inputs you supplied. A literal `marginsDisabled: true` in a script is not a native-state readback either, even if the tool succeeds. Avoid applying property objects filled with defaults, because they reset unrelated settings. If the SDK cannot read or change a required setting, report that exact gap; do not claim success because the geometry matches.

On historical artboards, `setArtboardDocumentProperties` kept position and size. Check `useMargins`: enabled all-zero margins give `true` with `hasMargins=false`. Disabled distances could not be read back.
The historical `artboardProperties.getMarginBox(EffectiveMarginBehaviour.PageBoxIfDisabled)` returned **artboard-local** coordinates. Check the live wrapper before using it. Ordinary rectangles returned `DISPOSED` on the artboard-properties path.

Handle Margin state explicitly:

- **Hide guides** changes how guides are shown in the view; it does not disable configured margins. No visibility operation has been runtime-verified here. Look for a documented view operation separately; creating or moving guides, and `useMargins`, are not substitutes. If none is available, report the view-control gap.
- **Disable Margins** changes the enabled or use setting that applies. Check page and spread overrides and inherited master margins that could keep the margins active. Do not change a shared master or unrelated pages just to change one target.
- **Set values to zero** changes the distances; by itself it does not prove that the enabled setting is off.

Use the user's context to tell these requests apart. When you only disable or hide margins, preserve their values unless a reset was requested. Bleed and Margins can coexist; enabling bleed does not authorize removing margins. Hiding guides or disabling Margins leaves any agreed content safety distances in effect.

## Verify one page in a multi-page Layout spread

Locate the target by its printed identifier and content. Record the spread and both zero-based page indices. In two three-page spreads tested on Affinity 3.3.3.5004 MacOS on 2026-12-07, `spread.getPageIndexOfPoint(point, true)` returned the index within the spread and `false` returned the document index. Pass the flag explicitly and check a later spread where the two index sequences differ.

For each measurement, record the receiver, arguments, coordinate origin, units and the page it can be tied to. In the 2026-12-07 sample on 3.3.3.5004 MacOS, the spread's `physicalRootPropertiesInterface.pageBoxInterface.getPageBoundingBox(type)` accepted a box type such as `TrimBox` or `BleedBox` and exposed no page selector. Check the signature and scope in the live SDK. If the box cannot be tied to the selected page, mark its page ownership unconfirmed and the native single-page Trim unknown. Retain the actual error from a failed probe.

For contiguous, horizontally arranged rectangular pages, bracket each index change along two horizontal lines at different heights. Narrow each bracket by bisection, report its width in document pixels and compare the inferred page widths with independently known dimensions or the printer's fold template. A spread can contain unequal widths even when its total divides evenly by the page count.

Report the spread extents (including the Bleed and children flags), single-page Trim, measured content inset, native Margins and native Bleed separately. Read native values and switches from a getter or settings panel whose scope you can identify. Record unknown per-page values, enablement, inheritance and overrides individually. Content may sit 5 mm inside a page with document Margins off. Identical spread extents with Bleed included and excluded can coexist with nonzero native Bleed.

## Refit content and folded layouts

For Layout brochures, preserve the intended native page and spread arrangement. Do not substitute Vector artboards, or a flattened external mockup, for a Layout document the user asked for.

Use the print provider's fold template, or the panel widths the user specified. For a roll fold, do not assume equal widths or a single universal outside/inside page order. Record each panel's role, width and fold position; the widths must add up to the spread trim width. A fold is not an extra outer bleed strip, so do not add up every panel's bleed to work out a spread export.

After resizing or moving folds, recalculate the safe area for **each panel**, taking outer edges and fold clearances into account. Convert object bounds into the same page or spread coordinate system before you compare them. When the page origin is local `(0, 0)`, a required safe area is `[mL, mT, W - mR, H - mB]`; for offset pages, include the actual origin. Respect inside and outside margins on facing pages.

When the user reports too much whitespace at the edges, locate the trim and bleed boundaries before you change any artwork: uncovered outer bleed and too much internal content inset are different problems. Measure the content inset from the trim or the folds, not from the outer bleed edge, and do not add the bleed width again as if it were inward padding. Reduce excess whitespace without removing the agreed safety clearance or treating an earlier brochure's inset as a default.

Check visible text, table contents and borders, logos, QR codes (including their quiet zones), headers and footers against the agreed safety constraints. Frame bounds alone do not prove that the text fits: check for overflow, clipping, strokes and visible content. Reflow or reposition as needed; do not quietly remove copy or shrink type below an agreed size. Scaling a whole group uniformly does not prove that the reflow worked, so recheck the physical type and QR sizes, the spacing and the panel balance. When copy must be preserved, compare the text and table entries before and after, not just the object count. If the margins are only guides for body layout, deliberate headers and footers outside them are not automatically defects; check them against the actual print safety requirement.

Treat full-bleed backgrounds and decorative imagery separately from essential content. Extend the backgrounds that need it to the outer bleed edge, check the fold joins for gaps, and recheck the watermark's position and visibility and the panel centering after transforms. Do not force backgrounds into the text safe area.

<a id="target-scope-and-coordinates"></a>
## Target scope and parent coordinates

Build the [target allowlist and parent-coordinate mapping](scripting-pitfalls.md#target-scope-and-coordinates) before writing. Classify layout roles from the brief, text and hierarchy. A section heading and a running header can carry the **same uppercase word**. Text nested under a logo or embedded-content parent stays protected unless explicitly included. Ask only if the role remains materially ambiguous.

For text outlines, use the [spread-coordinate measurement recipe](sdk-verified.md#text-alignment-workflow) with `baseToSpreadTransform` within its sample scope. Frame bounds and visible text bounds answer different layout questions.

For an authorized conversion or reparenting, sample nested/scaled objects, fragmented text and a protected heading or logo. Compare full text, breaks, runs, effective type size, text scales, parent chains, spread bounds and wrapping. Preserve the source until an authorized replacement passes. Creating a node does not establish an in-place, format-preserving conversion.

<a id="visual-and-icon-alignment"></a>
## Visual alignment for icons, shapes and mixed layouts

Before moving anything, confirm the authorized objects, independently bound document UUID, spread, parent mapping and protected neighbors. Check a representative layout before expanding a batch. Use geometric alignment for a strict grid, print specification, pixel grid or fixed coordinates. Apply an optical offset only when the brief allows it. Respect the agreed Margin, Trim and Bleed boundaries.

- **Asymmetric shapes and icons.** Compare the visible shape in its actual container. For a simple solid shape, its area centroid can suggest a candidate position. The comparison determines the direction and amount, including zero. Keep transparent padding as a layout reference while judging the visible shape alone. Exclude shadows and glows from the centering judgment and include them when checking collisions and safety clearances.
- **Overshoot.** Name the reference edge the shape may cross and the safety edge it must respect. Translating a circle cannot extend it past both opposing edges at once. If the requested result needs scaling or outline editing, stop the move-only operation and obtain authorization for that change.
- **Icons with labels.** Choose the text reference axis before placing the icon. For a multiline label, establish whether the icon aligns with the first line or with the whole block. Ask if the brief leaves that choice open. Follow the [text alignment workflow](text-and-typography.md#text-alignment-workflow) for digit bodies, shared baselines and which text objects may move. Confirm the icon’s identity, hierarchy, movement permission and expected spread displacement before moving it.

<a id="representative-layout-gate"></a>
## Representative layout gate

Guard the independently identified document, confirm the authorized target identities, roles and parents, and retain recoverable target and protected baselines. Expand only after a representative sample meets the agreed checks. [Layout role scope](#target-scope-and-coordinates) · [Batch safety](scripting-pitfalls.md#batch-safety-gate) Select the [alignment target](text-and-typography.md#text-alignment-workflow) for each role: container, complete glyph ink, Chinese or numeric body, or shared baseline. Paragraph layout and block position may both need checking.

- Retain text and breaks, character and paragraph runs, font heights, render/UI matrices, frame and content bounds in common coordinates, visibility, clipping and neighbor clearances.
- Match the sample to the task. Compare a plain number with the same digits plus a descending unit. For a single line, check digit placement across entries and clearance for the entire unit. For multiple lines, check digit rhythm, whole-block placement and space below the final descender. Sample an icon beside a multiline label against its chosen axis. For [Chinese hanging punctuation](text-and-typography.md#optical-alignment-and-punctuation), include opening and closing 「」（） and trailing 。， as applicable. Retain narrow Chinese and long English columns, mixed sizes and nested objects where relevant.
- Compare detail views at the same scale and against the same reference. Include the border or gridline, comparison row, full descenders and nearest neighbor. Verify actual pixel dimensions and crop extent before calling a view 1:1. If detail is insufficient and no authorized full-resolution view is available, mark the visual result unverified and stop batch expansion. Record each intentional optical offset only in this batch’s baseline with its object, reference axis and offset value. Keep it out of document tags.
- Compare the sample's visible lines, actual paragraph modes, glyph sizes, frame positions and neighbors. Check each linked frame's visible range and the ending in the final frame. Render details that affect appearance. A complete Story can overflow, and unseen text can still exist. Record mismatches per object before proceeding.

## Completion evidence

For export implementation, `/document` exposes `Document.export(path, exportOptions, exportArea, size)`, `FileExportOptions.allPresetNames` and `createWithPresetName()`, and export areas for spreads, pages, artboards, selections and selection areas. On 3.3.1.4940 MacOS, the [file/export workflow](sdk-verified.md#verified-file-and-export-workflow) records the **2026-10-21** sample with five synchronous formats and async PNG on CurrentSpread. The [2026-10-22 extension](sdk-verified.md#extended-file-and-layout-workflow) separately verifies transparent text, async PNG on CurrentPage, two-page and selected-page PDF, and an explicit Size. That extension's default PNG and PDF-for-print still left out the requested outer region. In the **2026-10-20** [poster](scripting-pitfalls.md#single-call-preview) sample, `createForSelection` covered the exact native Bleed bounds only when the selection had been verified to contain all content and a background; `createForSelectionArea` was not equivalent. Untested presets and scopes, and arbitrary bleed geometry, remain unverified. Inspect the live docs and the actual settings and output; do not invent an `includeBleed` setter, and do not infer completeness from the name of a print preset.

If the export excludes an object by request, follow the [temporary visibility and restoration procedure](scripting-pitfalls.md#visibility-and-export). Confirm restoration before saving. A transparent-capable preset is only a proposed workaround for a translucent overlay on mixed rasterized and sharp vector regions.

For a single setting, read back that setting and the affected scope. For page layout or print delivery, check the following items that apply to the requested result.

1. Read back the actual geometry, the native Margins values and enabled state, and the Bleed values for every affected scope, including inherited values. Distinguish defaults from overrides, and confirm that any temporary change, such as a lock or a hidden node, has been restored.
2. Check every affected panel for content safety, overflow and background coverage, then inspect the rendered spreads and any detail views you need. Export previews normally leave guides out, so missing guides do not prove that Margins were disabled. For a verified rectangular scope, use the separate [inspection preview](inspection-preview.md) to show full Bleed, Trim and the enabled Margin without adding objects to the project; keep the clean image and the actual-bounds checks.
3. If the user asked for an export, verify the actual output at the requested page or spread scope. For a PDF, inspect the trim, bleed and media boxes as applicable, and render the result. For a raster file, inspect the pixels and the resolution. Export boxes alone cannot prove the native document configuration.
4. Save only within the requested workflow, and verify that the save succeeded. Report the trim size, the bleed, the Margins state and the export size separately, and name anything that is still unverified. A correct export does not stand in for a native-document edit the user asked for.

## Sources

- [Affinity Publisher: Margins](https://affinity.help/publisher2/English.lproj/pages/DesignAids/margins.html): guides, master inheritance and visibility controls.
- [Affinity Designer: Document setup](https://s3-eu-west-1.amazonaws.com/affinity-docs/help/designer/en-US.lproj/pages/GetStarted/DocumentSetup.html): separate dimensions, Margins and Bleed settings.

These help pages establish the concepts. Their older UI paths do not establish what the current Affinity by Canva SDK supports; use the live SDK documentation for implementation.
