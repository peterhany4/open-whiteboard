---
description: "Task checklist for Milestone 48B: Bundle Splitting, Lazy PDF.js, Preview Cache & Vercel Headers"
---

# Tasks: Milestone 48B — Bundle Splitting, Lazy PDF.js, Preview Cache & Vercel Headers

**Input**: Design documents from `.specify/specs/048b-bundle-splitting-vercel-cache/`  
**Prerequisites**: Milestone 48A complete; `spec.md`, `plan.md`  
**Target Files**:
- `src/canvas/pdfLoader.ts` (NEW)
- `src/canvas/CanvasViewport.tsx`
- `src/components/canvas/PDFDocumentWidget.tsx`
- `src/components/pdf/PdfPagePickerModal.tsx`
- `src/tools/ExportEngine.ts`
- `src/App.tsx`
- `vite.config.ts`
- `vercel.json`
- `scratch/test_milestone48b_bundle_cache.js` (NEW)
- `Plan.md`

---

## Phase 1: Lazy PDF.js & Preview Cache

- [ ] T001 Create `src/canvas/pdfLoader.ts` (`PDF_CMAP_URL`, cached `loadPdfJs()` with worker init).
- [ ] T002 Migrate `CanvasViewport.tsx`, `PDFDocumentWidget.tsx`, `PdfPagePickerModal.tsx`, and `ExportEngine.ts` from static `pdfjs-dist` imports to `import type` + `await loadPdfJs()`, removing duplicated `workerSrc`/`cMapUrl` blocks.
- [ ] T003 Convert `pdfPreviewCache` in `ExportEngine.ts` to a 24-entry LRU cache and export `evictPdfPreview(docId)`.

---

## Phase 2: Code Splitting & Vercel Caching

- [ ] T004 Lazy-load `PdfPagePickerModal` (in `CanvasViewport.tsx`) and `WhiteboardCanvas`/`BoardGallery` (in `App.tsx`) with `React.lazy` + `Suspense`.
- [ ] T005 Configure chunk splitting in `vite.config.ts` (Vite 8.3.5 / Rolldown-compatible) so the main entry chunk drops below `500 kB` with 0 `[INEFFECTIVE_DYNAMIC_IMPORT]` warnings.
- [ ] T006 Add immutable `Cache-Control` headers for `/assets/(.*)` in `vercel.json`.

---

## Phase 3: Quality Gates, Verification, Docs Sync & Push

- [ ] T007 Run `clean-code-guard`, `react-ui-guard`, and `vercel-react-best-practices` / `vercel-optimize` checks on modified files.
- [ ] T008 Author `scratch/test_milestone48b_bundle_cache.js` (verifying `pdfPreviewCache` LRU eviction, `evictPdfPreview`, single `PDF_CMAP_URL` source, and `vercel.json` headers) and audit with `test-guard`.
- [ ] T009 Execute all regression suites + `npm run build`, recording before/after chunk sizes from `dist/assets/`.
- [ ] T010 Run `docs-guard`, tick off checkboxes in `tasks.md` and `Plan.md`, update Section 4 as `APPROVED`, commit, and push to `origin/main`.
