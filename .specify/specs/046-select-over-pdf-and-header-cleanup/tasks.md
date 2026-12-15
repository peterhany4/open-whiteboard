---
description: "Task checklist for Milestone 46: Select Tool Over PDFs & PDF Header Streamlining"
---

# Tasks: Milestone 46 — Select Tool Over PDFs & PDF Header Streamlining

**Input**: Design documents from `.specify/specs/046-select-over-pdf-and-header-cleanup/`  
**Prerequisites**: `spec.md`, `plan.md`  
**Target Files**:
- `src/canvas/CanvasViewport.tsx`
- `src/tools/SelectTool.ts`
- `src/components/canvas/PDFDocumentWidget.tsx`
- `scratch/test_milestone46_select_pdf_header.js`
- `Plan.md`

---

## Phase 1: Select Tool Parity Over PDF Layers

- [x] T001 In `src/canvas/CanvasViewport.tsx` (`insertPdfDocument`), set `docEntity.zIndex = 70` (below highlighters at `90` and pen strokes at `200`) and compute `targetWidth = Math.min(1400, Math.max(420, Math.round(firstVp.width * (96 / 72))))`.
- [x] T002 In `src/canvas/CanvasViewport.tsx` (`handlePointerDown` for `Select`), remove `[id^="pdf-"], [id^="wb-pdf-"]` from the blanket `isInteractive` block (retaining `.wb-pdf-header`) so rectangular marquee drags can start anywhere over PDF pages.
- [x] T003 In `src/tools/SelectTool.ts`, update `hitTestMarquee` so `pdf_document` and `pdf_*` image layers are selected only when all 4 corners are enclosed inside `box` (`b.minX >= box.minX && b.maxX <= box.maxX && b.minY >= box.minY && b.maxY <= box.maxY`), and update `findTopEntityAtPoint` to prioritize foreground non-PDF entities ahead of PDF backgrounds.

---

## Phase 2: PDF Header Cleanup & Locked Header Selectability

- [x] T004 In `src/components/canvas/PDFDocumentWidget.tsx`, remove `handleToggleFitWidth`, `handleToggleLock`, `handleDelete`, and the right-side action buttons (Fit Width, Lock/Unlock, Delete) from `.wb-pdf-header`.
- [x] T005 In `src/components/canvas/PDFDocumentWidget.tsx` and `src/components/canvas/pdfTextLayout.ts`, remove page-body PDF auto-selection from `PDFDocumentWidget.handlePointerDown`, add `findDirectTextGlyph` so direct clicks/drags on PDF text select words/sentences while foreground objects (`findTopEntityAtPoint`), blank margins/gaps, and `Shift+Drag` pass through to `SelectTool`, and allow `handleHeaderPointerDown` to select locked PDFs (without dragging) so Unlock/Delete remain accessible via `SelectionOverlay`.

---

## Phase 3: Quality Gates, Automated Verification & Build

- [x] T006 Run `clean-code-guard` on all modified files in `src/`.
- [x] T007 Author `scratch/test_milestone46_select_pdf_header.js` verifying `SelectTool.hitTestMarquee` over unlocked PDFs (selects foreground ink/notes, skips PDF unless fully enclosed), foreground `findTopEntityAtPoint` priority over PDFs, CSS-DPI natural PDF width formula, and removal of Fit Width/Lock/Delete buttons from `PDFDocumentWidget.tsx`; audit with `test-guard`.
- [x] T008 Execute `node scratch/test_milestone46_select_pdf_header.js` and `node scratch/test_milestone41_highlighter_rebuild.js` (100% pass).
- [x] T009 Execute `npm run build` (0 errors across renderer and electron).
- [x] T010 Update `Plan.md` checkboxes & Section 4, run `docs-guard`, and commit/push changes.
