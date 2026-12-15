# Implementation Plan: Select Tool Over PDFs & PDF Header Streamlining

**Branch**: `046-select-over-pdf-and-header-cleanup` | **Date**: 2026-12-15 | **Spec**: [.specify/specs/046-select-over-pdf-and-header-cleanup/spec.md](file:///D:/Programming/whiteboard-REA/.specify/specs/046-select-over-pdf-and-header-cleanup/spec.md)

---

## Summary

Milestone 46 brings normal `Select` tool behavior over PDFs into parity with `LassoTool` (so pen strokes and objects written on unlocked or locked PDFs can be click-selected or marquee-selected without capturing the PDF), imports PDFs at their CSS-DPI natural page width, and removes the redundant Fit Width, Lock, and Delete buttons from the PDF header.

---

## Technical Architecture

### 1. Natural PDF Width & Layering (`src/canvas/CanvasViewport.tsx`)
- In `insertPdfDocument`:
  - Query page 1 once at scale 1.0 (`const firstPage = await pdfDoc.getPage(1); const firstVp = firstPage.getViewport({ scale: 1.0 });`) and reuse `firstVp` in the page-height loop.
  - Compute `targetWidth = Math.min(1400, Math.max(420, Math.round(firstVp.width * (96 / 72))))`.
  - Set `zIndex: 70` (matching `PDFDocumentWidget.tsx` visual cap `<= 80`) so `sceneStore.getAllEntities()` places highlighters (`90`) and pen strokes (`200`) cleanly above unlocked PDFs.
- In `handlePointerDown` (`activeTool === 'Select'`):
  - Remove `[id^="pdf-"], [id^="wb-pdf-"]` from the blanket `isInteractive` selector while keeping `.wb-pdf-header`, `#wb-selection-container`, `#wb-selection-context-menu`, etc., so `selectTool.onPointerDown` runs over PDF pages.

### 2. Select Tool PDF Exclusion & Foreground Priority (`src/tools/SelectTool.ts`)
- Extract shared helper `isPdfBackgroundEntity(entity: CanvasEntity): boolean` checking `entity.type === 'pdf_document' || (entity.type === 'image' && entity.id.startsWith('pdf_'))`.
- In `hitTestMarquee(box, isAdditive)`:
  - When `isPdfBackgroundEntity(entity)` is true, select only if `b.minX >= box.minX && b.maxX <= box.maxX && b.minY >= box.minY && b.maxY <= box.maxY` (full enclosure, matching `LassoTool.ts`).
- In `findTopEntityAtPoint(p, hitMargin)`:
  - Skip `isPdfBackgroundEntity` entities in both unlocked and locked passes so a PDF page body never shadows foreground strokes/highlighters/notes; PDFs are selected through their header or a fully enclosing marquee.

### 3. PDF Widget & Header Streamlining (`src/components/canvas/PDFDocumentWidget.tsx`)
- **Header Cleanup**:
  - Remove `handleToggleFitWidth`, `handleToggleLock`, `handleDelete`, and the three right-side `<button>` controls from `.wb-pdf-header` (retaining PDF badge, title, and `{totalPages} Page(s)` badge).
  - Update `handleHeaderPointerDown`: always select `docEntity.id` on left-click (`if (e.button !== 0) return;`, respecting multi-select `Shift`/`Ctrl`) even when `isLocked === true`, and only start `setPointerCapture` / drag state if `!isLocked`. This ensures locked PDFs remain unlockable/deletable via `SelectionOverlay`'s floating action bar.
- **Page-Body Pass-Through**:
  - Remove `selectionStore.select(docEntity.id)` and `e.stopPropagation()` from `PDFDocumentWidget.handlePointerDown`.
  - In `PDFPageItem.handlePointerDown` (with `findDirectTextGlyph` in `src/components/canvas/pdfTextLayout.ts`): yield to `Shift+Drag` and foreground canvas objects (`findTopEntityAtPoint`), engage normal PDF text selection when pressing directly on/near a text glyph quad (or `Alt+Drag` / multi-click), and let blank margins/gaps pass through to `SelectTool` marquee selection in `CanvasViewport`.
