---
description: "Task checklist for Milestone 41: Rebuild Highlighter Engine (PdfCraft Parity & Text-Selection QuickBar Removal)"
---

# Tasks: Milestone 41 — Rebuild Highlighter Engine

**Input**: Design documents from `.specify/specs/041-highlighter-rebuild/`  
**Prerequisites**: `spec.md`, `plan.md`, REA Evidence (PdfCraft `crates/render/src/text.rs`, `raster.rs`, `crates/ui-egui/src/comments.rs`; Whiteboard Modules 65345, 272120)  
**Target Files**:
- `src/components/canvas/PDFDocumentWidget.tsx`
- `src/canvas/pdfTextRegistry.ts`
- `src/tools/HighlighterTool.ts`
- `src/canvas/CanvasViewport.tsx`
- `src/canvas/CanvasEntities.tsx`
- `src/tools/EraserTool.ts`
- `src/canvas/sceneGraph.ts`
- `src/canvas/pdfHighlightCommands.ts`
- `scratch/test_milestone41_highlighter_rebuild.js`
- `Plan.md`

---

## Phase 1: Removal of Type 1 PDF Text-Selection QuickBar & Annotations

**Purpose**: Completely eliminate the floating text-selection highlight popup bar and custom in-page highlight annotations, making text selection purely for reading and native copying (`Ctrl+C`).

- [x] T001 Remove floating highlight QuickBar (`#wb-pdf-text-toolbar`) and highlight color buttons from `src/components/canvas/PDFDocumentWidget.tsx`:
  - Delete `activeSelection` portal rendering (`wb-pdf-text-toolbar`).
  - Delete `handleApplyHighlight`, `HIGHLIGHT_PRESETS`, and color pill click handlers.
  - Retain translucent blue text selection rectangles (`rects.map`) purely while dragging/selecting text.
  - Verify `Ctrl+C` / clipboard copy continues to copy clean reading-order text from `extractCleanText`.
- [x] T002 Remove `<svg className="wb-pdf-page-highlights">` and legacy highlight annotation rendering from `src/components/canvas/PDFDocumentWidget.tsx`:
  - Delete in-page highlight SVG container and `.wb-pdf-highlight-item` elements.
  - Remove `highlights` prop from `PDFPageItem` and `docEntity.highlights` usage.
- [x] T003 Deprecate or remove legacy highlight commands and clean up `EraserTool.ts`:
  - In `src/tools/EraserTool.ts`: remove `removePDFHighlight` calls and hit-testing against `pdf.highlights`.
  - In `src/canvas/sceneGraph.ts`: remove or mark `highlights?: PDFHighlightAnnotation[]` as deprecated.
  - In `src/canvas/pdfHighlightCommands.ts`: stub or retire unused functions to prevent compiler breakages.

---

## Phase 2: PDF Text Spatial Registry Glyphs Registration

**Purpose**: Allow `HighlighterTool` to query layout glyphs directly from `pdfTextRegistry`.

- [x] T004 Enhance `src/canvas/pdfTextRegistry.ts` with page glyph storage:
  - Add `glyphsByDocPage = new Map<string, PDFGlyphItem[]>()`.
  - Add `registerDocPageGlyphs(docId: string, pageNumber: number, glyphs: PDFGlyphItem[]): void`.
  - Add `getDocPageGlyphs(docId: string, pageNumber: number): PDFGlyphItem[] | undefined`.
  - In `PDFDocumentWidget.tsx`: upon `extractPageGlyphs`, register glyphs via `pdfTextRegistry.registerDocPageGlyphs(docId, pageNumber, glyphs)`.

---

## Phase 3: Core Dual-Mode Pen Highlighter Rebuild (`HighlighterTool.ts`)

**Purpose**: Rebuild `HighlighterToolEngine` with PdfCraft parity: snapping to text lines when dragging across PDF text, and drawing smooth chisel-tip ink when drawing freehand.

- [x] T005 Implement mode detection and pointer down in `src/tools/HighlighterTool.ts`:
  - Check if `worldPt` falls inside any `pdf_document` entity via `pdfTextRegistry.findPageAtWorldPoint(pdf, worldPt)`.
  - If inside a PDF page: query glyphs from `pdfTextRegistry.getDocPageGlyphs(pdf.id, page.pageNumber)`.
  - Use `findNearestGlyph(relX, relY, glyphs)` (PdfCraft 3.0x vertical penalty): if within text proximity ($\le 24\text{px}$ from line), engage `mode = 'pdf_text'` and record `startGlyphIndex`.
  - Otherwise, engage `mode = 'freehand'` and initialize Catmull-Rom tremor filter points.
- [x] T006 Implement pointer move and live preview generation in `src/tools/HighlighterTool.ts`:
  - In `mode === 'pdf_text'`: track `currGlyphIndex = findNearestGlyph(currRelX, currRelY, glyphs)`; compute `computeMergedLineRects(glyphs, startGlyphIndex, currGlyphIndex)`; emit live stroke with rectangular line paths `pathD`.
  - In `mode === 'freehand'`: filter jitter points, compute smooth Bezier path via `penTool.generateSmoothPath(points)`, and emit live stroke.
  - Seamless fallback: if cursor pulls $> 48\text{px}$ away from text line, smoothly transition to freehand mode.
- [x] T007 Implement pointer up and `InkStrokeEntity` generation in `src/tools/HighlighterTool.ts`:
  - If `mode === 'pdf_text'` with active merged line rectangles:
    - Open atomic undo group if multi-line: `historyManager.beginUndoGroup('Add PDF Highlight Strokes')`.
    - For each line rectangle: create an `InkStrokeEntity` with 2-point horizontal stroke geometry:
      - $p_0 = (\text{pdf.x} + r.x + \text{width} / 2, \text{pdf.y} + \text{pageOffsetY} + r.y + r.height / 2)$
      - $p_1 = (\text{pdf.x} + r.x + r.width - \text{width} / 2, \text{pdf.y} + \text{pageOffsetY} + r.y + r.height / 2)$
      - `width: Math.max(12, Math.round(r.height))`
      - `tool: 'highlighter'`, `isHighlighter: true`, `zIndex: 90`
      - Add entity to `sceneStore`.
    - Close atomic undo group: `historyManager.endUndoGroup()`.
  - If `mode === 'freehand'` with points:
    - Create standard `InkStrokeEntity` (`tool: 'highlighter'`, `isHighlighter: true`, `width: config.thickness`, `zIndex: 90`, `points: filteredPoints`).
    - Add entity to `sceneStore`.
  - Reset state, cancel live stroke.
- [x] T008 Verify ruler edge snapping integration:
  - When the magnetic ruler is active, highlighter strokes snap to ruler edges in freehand mode without interfering with PDF text snapping.

---

## Phase 4: Canvas Layering, Live Preview & Blend Mode Parity

**Purpose**: Ensure live preview and committed strokes render with authentic multiply blending across themes.

- [x] T009 Verify and refine live preview in `src/canvas/CanvasViewport.tsx`:
  - `#liveHighlighterOverlay` rendered at `zIndex: 90` with `mixBlendMode: isDark ? 'screen' : 'multiply'`, `strokeLinecap="square"`, `strokeLinejoin="bevel"`, `opacity: isDark ? 0.55 : 0.38`.
  - Multi-line paths from `pathD` render with zero flickering.
  - Live chisel nib cursor follows pointer smoothly with $-45^\circ$ rotation.

---

## Phase 5: EraserTool, Spatial Anchoring & ExportEngine Parity

**Purpose**: Guarantee that highlighters integrate seamlessly with erasing, moving documents, and exporting.

- [x] T010 Verify EraserTool integration:
  - Both text highlights and freehand highlighters are standard `InkStrokeEntity` objects in `sceneStore`.
  - Ensure Stroke Eraser (`deleteWholeStroke`) deletes highlighter strokes in 1 swipe.
  - Ensure Point Eraser splits highlighter strokes cleanly.
  - Full Undo (`Ctrl+Z`) and Redo (`Ctrl+Y`) restores erased highlighters.
- [x] T011 Verify Spatial Document Anchoring & ExportEngine:
  - Moving an unlocked PDF document translates overlapping highlighter strokes in lockstep via `SelectionOverlay.tsx`.
  - `ExportEngine.ts` exports highlighters to SVG and PNG with `mix-blend-mode: multiply` and square caps.

---

## Phase 6: Automated Test Verification, Clean Production Build & Git Commit / Push

**Purpose**: Deliver rigorous test coverage, clean compilation, and git synchronization.

- [x] T012 Author comprehensive automated test suite `scratch/test_milestone41_highlighter_rebuild.js`:
  - Test 1: Verify Type 1 QuickBar removal (no `#wb-pdf-text-toolbar`, no `docEntity.highlights`).
  - Test 2: Verify `findNearestGlyph` with 3.0x vertical penalty locks to text lines accurately.
  - Test 3: Verify `computeMergedLineRects` creates continuous, merged bounding rectangles.
  - Test 4: Verify Pen Highlighter over PDF text generates crisp `InkStrokeEntity` objects with `zIndex: 90`.
  - Test 5: Verify multi-line dragging creates discrete strokes within an atomic undo group.
  - Test 6: Verify freehand drawing outside text creates valid chisel-tip strokes.
  - Test 7: Verify EraserTool deletes highlighter strokes and supports Undo/Redo.
  - Test 8: Verify spatial document anchoring translates highlighter strokes when PDF moves.
  - Test 9: Verify zoom scale invariance (0.1x to 10.0x).
- [x] T013 Execute test suite and verify 100% assertions pass:
  - Run `node scratch/test_milestone41_highlighter_rebuild.js`.
- [x] T014 Execute clean production build:
  - Run `npm run build` and ensure 0 TypeScript and lint errors across renderer and electron targets.
- [x] T015 Update `Plan.md` and commit/push changes:
  - Mark completed tasks in `Plan.md`.
  - Commit with descriptive message `feat(milestone-41): rebuild highlighter engine with pdfcraft parity and remove text selection quickbar`.
  - Push to remote `main`.
