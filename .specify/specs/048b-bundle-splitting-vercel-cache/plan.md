# Implementation Plan: Bundle Splitting, Lazy PDF.js, Preview Cache & Vercel Headers

**Branch**: `048b-bundle-splitting-vercel-cache` | **Date**: 2026-12-28 | **Spec**: [.specify/specs/048b-bundle-splitting-vercel-cache/spec.md](file:///D:/Programming/whiteboard-REA/.specify/specs/048b-bundle-splitting-vercel-cache/spec.md)

---

## Phase 1: Shared Lazy PDF.js Loader & LRU Preview Cache

### 1. `src/canvas/pdfLoader.ts` (NEW)
- Export `PDF_CMAP_URL = 'https://unpkg.com/pdfjs-dist@6.4.299/cmaps/'` (centralized; avoids bundling 169 CJK files / ~1.11 MB).
- Export `loadPdfJs()` which lazily runs `import('pdfjs-dist')` once (cached promise), configures `GlobalWorkerOptions.workerSrc` from the bundled `pdfjs-dist/build/pdf.worker.min.mjs?url` asset (with CDN fallback), and returns the initialized module.

### 2. Migrate All PDF.js Call Sites
- Update `CanvasViewport.tsx`, `PDFDocumentWidget.tsx`, `PdfPagePickerModal.tsx`, and `ExportEngine.ts` to use `import type * as pdfjsLib from 'pdfjs-dist'` for types and `await loadPdfJs()` at runtime.
- Remove duplicated `workerSrc` and `cMapUrl` blocks across those 4 files.

### 3. Bound `pdfPreviewCache` (`src/tools/ExportEngine.ts`)
- Cap `pdfPreviewCache` at 24 entries using `Map` insertion order (delete + re-set on hit, evict oldest key on overflow).
- Export `evictPdfPreview(docId: string)` and call it when a `PDFDocumentWidget` is removed from `sceneStore`.

---

## Phase 2: Route/Modal Lazy Loading, Vite Chunk Splitting & Vercel Headers

### 1. Lazy Shell & Modal Boundaries (`src/App.tsx`, `src/canvas/CanvasViewport.tsx`)
- Lazy-load `PdfPagePickerModal` (only fetched when `pdfPickerFile !== null`).
- Lazy-load `WhiteboardCanvas` / `BoardGallery` via `React.lazy` + `Suspense` with minimal layout fallback matching theme background.

### 2. Vite 8 Chunk Splitting (`vite.config.ts`)
- Configure vendor chunk splitting compatible with Vite 8.3.5 (Rolldown `build.rolldownOptions.output.codeSplitting` or `manualChunks`, verified directly with `npm run build`) to separate `react-vendor` and `pdfjs` from the main entry chunk so `dist/assets/index-*.js` is `< 500 kB`.

### 3. Vercel Immutable Asset Caching (`vercel.json`)
- Add `headers` entry setting `Cache-Control: public, max-age=31536000, immutable` on `/assets/(.*)`.
