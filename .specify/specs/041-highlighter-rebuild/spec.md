# Feature Specification: Rebuild Highlighter Engine (PdfCraft Parity & Text-Selection QuickBar Removal)

**Feature Branch**: `041-highlighter-rebuild`  
**Created**: 2026-11-12  
**Status**: Ready for Implementation  
**Input**: User description:
1. "we have 2 types of the highlighter, type number 1 is when i select a text from the pdf... i want to remove that highlighter completely"
2. "highlighter number 2 is the pen highlighter tool, i want to rebuild it completely and make it the exact same to PDFCraft pen highlighter."

---

## User Scenarios & Testing

### User Story 1 — Complete Removal of Type 1 PDF Text-Selection QuickBar & Highlight Annotations (Priority: P1)
As a user reading or studying a PDF document placed on the canvas, when I drag across text using the Select tool, I want to select text purely for reading and copying (`Ctrl+C` / clipboard copy) without any floating highlight popup bar, color pills, or automatic in-page highlight annotations cluttering my screen.

**Why this priority**:
The user explicitly requested the total elimination of the text-selection highlighter quickbar. Previously, releasing a text selection in a PDF summoned a 5-color popup toolbar (`#wb-pdf-text-toolbar`) and created bespoke `PDFHighlightAnnotation` objects stored inside `docEntity.highlights`. This broke native text copying expectations, generated unwanted popups, and created an architectural split between canvas strokes and PDF annotations.

**Independent Test**:
Place a multi-page PDF document on the canvas. With the Select tool active, drag to select a paragraph. Verify:
1. Clean translucent selection rectangles appear indicating the active character span.
2. No floating toolbar (`#wb-pdf-text-toolbar`), color pills, or highlight action buttons appear anywhere on screen.
3. Pressing `Ctrl+C` copies the clean, reading-order plain text to the clipboard.
4. Clicking outside deselects the text.
5. No `PDFHighlightAnnotation` entries or `wb-pdf-page-highlights` SVG elements exist in DOM or scene state.

**Acceptance Scenarios**:
1. **Given** a PDF document on the canvas and the `Select` tool active, **When** the user drags across words or lines of text, **Then** blue selection rects appear highlighting the selected characters without rendering any floating toolbar.
2. **Given** selected PDF text, **When** the user presses `Ctrl+C` or triggers native copy, **Then** the reading-order string is placed in `navigator.clipboard`.
3. **Given** any PDF document on the board, **When** inspecting DOM and state, **Then** `#wb-pdf-text-toolbar` is completely absent and `PDFDocumentEntity` does not store or render `highlights`.

---

### User Story 2 — Rebuilt Pen Highlighter Tool with Smart PDF Text Alignment (PdfCraft Parity) (Priority: P1)
As a user marking up a document, when I activate the Pen Highlighter tool (`InkingTool.Highlighter` / shortcut `X`) and drag across PDF text, I want the stroke to automatically snap and align to the text baseline and line bounding box (matching PdfCraft's `CommentTool::Highlight` and Acrobat's text highlight), generating clean, rectangular highlight banners with zero jagged freehand wobble.

**Why this priority**:
This is the core user requirement: making the Pen Highlighter tool functionally identical to PdfCraft's highlight tool. In PdfCraft (`crates/render/src/text.rs` and `crates/ui-egui/src/comments.rs`), dragging over text snaps to glyph boundaries using nearest-glyph search with a 3.0x vertical penalty and merges consecutive glyphs into continuous line rectangles (`merged_rects`).

**Independent Test**:
1. Select the Highlighter tool from the toolbar (or press `X`).
2. Drag across a line of text in a PDF document.
3. Verify that during live drawing, a clean rectangular highlight banner expands smoothly across the characters.
4. On pointer release, verify that a crisp, straight, line-aligned `InkStrokeEntity` is committed.
5. Drag diagonally across 2 lines of text: verify 2 distinct line-aligned highlight strokes are created and committed as a single atomic undo group (`Ctrl+Z` removes both together).

**Acceptance Scenarios**:
1. **Given** the Highlighter tool is active and the pointer starts near PDF text ($\le 24\text{px}$ world distance from text line), **When** dragging along the line, **Then** the stroke tracks the line's vertical center and bounding height using `findNearestGlyph` and `computeMergedLineRects`.
2. **Given** a drag across multiple lines of text, **When** pointer releases, **Then** each line generates an independent horizontal `InkStrokeEntity` whose height matches the line font height and whose width matches the traversed text span.
3. **Given** multi-line highlight strokes created in one drag, **When** the user presses `Ctrl+Z`, **Then** all generated strokes for that drag are undone together in a single atomic step.

---

### User Story 3 — Authentic Freehand Chisel-Tip Highlighter Over Canvas, Diagrams & Margins (Priority: P1)
As a user annotating outside of text (e.g. circling diagrams, writing handwritten notes, drawing in margins, or highlighting items on the canvas outside of PDFs), I want the Pen Highlighter tool to smoothly transition to natural freehand chisel-tip inking using Catmull-Rom smoothing and authentic rectangular nib geometry.

**Why this priority**:
Highlighters are used both for text mark-up and freehand visual annotations. When the user draws over empty canvas space, sticky notes, shapes, images, or PDF margins away from text, the tool must function seamlessly as a fluid freehand marker without failing, locking, or throwing errors.

**Independent Test**:
1. With the Highlighter tool active, draw a freehand loop or arrow on the empty canvas.
2. Verify fluid Catmull-Rom smoothing, chisel-nib live cursor preview, and committed `InkStrokeEntity`.
3. Draw in the blank margin of a PDF document: verify it draws freehand strokes without snapping to distant text.

**Acceptance Scenarios**:
1. **Given** the Highlighter tool is active and the pointer is NOT within proximity of PDF text glyphs, **When** the user draws, **Then** smooth freehand ink points are recorded using the tremor filter and Catmull-Rom Bezier curves.
2. **Given** a freehand highlighter stroke, **When** committed, **Then** it is added to `sceneStore` as an `InkStrokeEntity` with `tool: 'highlighter'`, `isHighlighter: true`, and the configured chisel thickness.

---

### User Story 4 — Unified Inking Entity Model, Multiply Blending & Layering (Priority: P1)
As a user viewing highlighted text in either Light Mode or Dark Mode, I want the highlight color to blend naturally with the text underneath so that the underlying text remains 100% crisp, sharp, and legible, matching PdfCraft's `/BM /Multiply` blending.

**Why this priority**:
In PdfCraft (`crates/render/src/raster.rs` #1968), text highlights composite directly using `/BM /Multiply` with calibrated alpha. In Open Whiteboard, highlighters must live in `sceneStore` as standard `InkStrokeEntity` objects rendered at `zIndex: 90` (below pen strokes and sticky notes, above the document background) with `mixBlendMode: isDark ? 'screen' : 'multiply'`.

**Independent Test**:
1. Highlight black text on a white PDF page using Yellow highlighter (`#FFF100`).
2. Verify that the black text remains pitch black and razor sharp, while the white background is tinted yellow.
3. Switch to Dark Mode: verify the highlight renders with legible screen/overlay blending without washing out the content.

**Acceptance Scenarios**:
1. **Given** any highlighter mark (text-aligned or freehand), **When** rendered in the canvas, **Then** its SVG layer applies `mixBlendMode: isDark ? 'screen' : 'multiply'` with `opacity: isDark ? 0.55 : 0.38`.
2. **Given** highlighters and pen strokes overlapping, **When** rendered, **Then** pen strokes (`zIndex: 200`) always paint on top of highlighters (`zIndex: 90`).
3. **Given** an unlocked PDF document moved across the canvas, **When** dragging the PDF, **Then** all overlapping highlighter strokes translate in lockstep via standard spatial document anchoring.

---

### User Story 5 — Eraser Tool Parity & Undo/Redo Integration (Priority: P2)
As a user making corrections, when I swipe the Eraser Tool (Stroke Eraser or Point Eraser) across any highlighter mark (whether text-aligned or freehand), I want the highlighter to be erased smoothly, with full Undo/Redo (`Ctrl+Z` / `Ctrl+Y`) support.

**Why this priority**:
Previously, PDF highlights required custom code in `EraserTool.ts` that called `removePDFHighlight` and often failed to hit-test or desynchronized history. Because all highlighters are now unified `InkStrokeEntity` objects in `sceneStore`, standard stroke erasing operates universally.

**Independent Test**:
1. Create a text highlight over a PDF and a freehand highlight on the canvas.
2. Switch to the Eraser Tool (`StrokeEraser` mode).
3. Swipe across both highlights: verify both are deleted instantly and recorded in `historyManager`.
4. Press `Ctrl+Z`: verify both highlights reappear in their exact positions.

**Acceptance Scenarios**:
1. **Given** any highlighter mark on the board, **When** touched by the Eraser Tool in Stroke mode, **Then** the stroke is removed from `sceneStore` via standard `RemoveEntityCommand`.
2. **Given** a removed highlighter stroke, **When** the user triggers Undo (`Ctrl+Z`), **Then** the stroke is restored with identical geometry, color, and layer ordering.

---

### User Story 6 — Vector SVG & High-Resolution Canvas Export Parity (Priority: P2)
As a user exporting a whiteboard with PDF documents and highlighter annotations to standalone Vector SVG or High-Resolution PNG (2x / 3x), I want all highlighter marks to export faithfully with multiply blending and crisp vector geometry.

**Why this priority**:
Whiteboard exports must reflect the exact visual fidelity of the interactive canvas.

**Independent Test**:
Export board to Vector SVG and High-Res PNG. Open exported files in a browser or image viewer. Verify highlighters render cleanly over PDF text with identical color and blending.

**Acceptance Scenarios**:
1. **Given** text highlights and freehand highlighters on canvas, **When** exporting to SVG via `ExportEngine`, **Then** highlighter elements include `mix-blend-mode: multiply` (or equivalent opacity) with square line caps.
2. **Given** export to PNG, **When** rasterized, **Then** `ctx.globalCompositeOperation = 'multiply'` composites highlighters cleanly over underlying PDF canvas pages.

---

## Edge Cases & Invariants

1. **Zoom Scale Invariance**:
   - Highlighting behaves identically across camera zoom scales from `0.1x` to `10.0x`.
   - Text proximity threshold scales cleanly with camera matrix: $\tau_{\text{world}} = 24 / \text{camera.scale}$.
2. **Rapid Diagonal Drag**:
   - If the user whips the stylus diagonally across multiple lines at high speed, the engine must extract the traversed lines and produce clean horizontal rectangles for each line crossed, without diagonal artifacts.
3. **Empty or Scanned PDF Pages**:
   - If a PDF page has no extractable text glyphs (e.g. pure scanned image), the tool automatically falls back to smooth freehand inking with zero errors or UI pauses.
4. **Unlocked PDF Movement**:
   - When an unlocked PDF is moved or dragged across the canvas, all overlapping highlighter strokes translate in unison via spatial anchoring.
5. **Locked PDF Selection**:
   - Selecting text in a locked or unlocked PDF allows clean text selection and copying without altering document position or triggering unwanted drag sessions.
6. **Zero Drift Rule**:
   - No bespoke `PDFHighlightAnnotation` or `highlights` array in `PDFDocumentEntity`. All whiteboard marks are first-class canvas entities in `sceneStore`.
