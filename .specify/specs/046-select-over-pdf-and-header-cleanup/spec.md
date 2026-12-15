# Feature Specification: Select Tool Over PDFs & PDF Header Streamlining

**Feature Branch**: `046-select-over-pdf-and-header-cleanup`  
**Created**: 2026-12-15  
**Status**: Planned (Ready for Implementation)

---

## User Scenarios & Testing

### User Story 1 — Normal Select Tool Parity Over PDF Layers (Priority: P1)
As a user who writes ink or places objects on top of an unlocked (or locked) PDF, I want the normal `Select` tool (single-click and rectangular marquee drag) to select those strokes and objects without accidentally selecting or capturing the PDF layer underneath—matching how `LassoTool` behaves.

**Acceptance Scenarios**:
1. **Given** an unlocked `PDFDocumentEntity` with pen strokes, highlighters, or notes drawn on top of it, **When** the user drags a rectangular marquee over the PDF page (even starting directly on PDF text or blank PDF space), **Then** the foreground strokes/objects inside/intersecting the marquee are selected and the PDF is **not** selected unless the marquee encloses all 4 corners of the PDF.
2. **Given** an unlocked PDF with foreground strokes/objects on top, **When** single-clicking a stroke/object on the PDF with the `Select` tool, **Then** that foreground object is selected, not the PDF.
3. **Given** a user wants to select text inside a PDF page, **When** clicking and dragging directly over PDF words/sentences (where no foreground ink/object sits on top and `Shift` is not held), **Then** PDF text selection (`ActivePDFSelection`) activates naturally for `Ctrl+C` copy, while drags starting in blank margins/gaps (or with `Shift`) run rectangular marquee selection over annotated ink/objects.

### User Story 2 — Natural PDF Width & Streamlined PDF Header (Priority: P1)
As a user importing a PDF, I want the PDF uploaded at its true CSS-DPI natural page width (`viewport.width * 96 / 72`, clamped `[420, 1400]`) so no width-toggle button is needed in the header, and I want the redundant Lock and Delete buttons removed from the PDF header since they already exist in the floating Selection Action Bar.

**Acceptance Scenarios**:
1. **Given** a PDF with page 1 width `W_pt` at `scale: 1.0`, **When** imported via `insertPdfDocument`, **Then** `docEntity.width` equals `Math.min(1400, Math.max(420, Math.round(W_pt * (96 / 72))))` and page heights scale proportionally.
2. **Given** a rendered `PDFDocumentWidget`, **When** viewing `.wb-pdf-header` (selected or unselected), **Then** the Fit/Expand Width, Lock/Unlock, and Delete buttons are absent.
3. **Given** a `PDFDocumentEntity` (unlocked or locked), **When** clicking `.wb-pdf-header`, **Then** the PDF is selected and the floating Selection Action Bar (`SelectionOverlay`) appears so the user can Lock/Unlock or Delete it; dragging `.wb-pdf-header` moves the PDF only when `!isLocked`.

---

## Requirements

- **FR-001**: In `CanvasViewport.tsx` (`insertPdfDocument`), compute `targetWidth` using CSS-DPI natural page width (`Math.min(1400, Math.max(420, Math.round(firstVp.width * (96 / 72))))`) and set initial `zIndex: 70` (below highlighters at `90` and pen strokes at `200`).
- **FR-002**: In `CanvasViewport.tsx` (`handlePointerDown` for `Select`), allow pointerdowns over PDF page bodies to initiate `selectTool.onPointerDown`, keeping `.wb-pdf-header`, `#wb-selection-container`, and floating toolbars interactive.
- **FR-003**: In `SelectTool.ts` (`hitTestMarquee`), require full 4-corner bounding-box enclosure (`b.minX >= box.minX && b.maxX <= box.maxX && b.minY >= box.minY && b.maxY <= box.maxY`) before selecting `pdf_document` or `pdf_*` image layers; in `findTopEntityAtPoint`, prioritize non-PDF foreground entities ahead of PDF layers and only allow single-click PDF selection via `.wb-pdf-header` (not page body clicks).
- **FR-004**: In `PDFDocumentWidget.tsx`:
  - Remove `handleToggleFitWidth`, the Fit Width button, the Lock/Unlock button, and the Delete button from `.wb-pdf-header`.
  - Remove page-body PDF selection (`selectionStore.select(docEntity.id)`) in `PDFDocumentWidget.handlePointerDown`.
  - Allow `PDFPageItem` text selection naturally when clicking/dragging directly on PDF text (`findDirectTextGlyph` within tight glyph bounds, or `Alt+Drag` / multi-click) while yielding to foreground objects (`findTopEntityAtPoint`), blank margins/gaps, and `Shift+Drag` so both PDF text copying and marquee selection over PDFs work seamlessly.
  - Allow `handleHeaderPointerDown` to select a locked PDF on click (while skipping drag capture when `isLocked`).
