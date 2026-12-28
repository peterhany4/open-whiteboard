# Feature Specification: Bundle Splitting, Lazy PDF.js, Preview Cache & Vercel Headers

**Feature Branch**: `048b-bundle-splitting-vercel-cache`  
**Created**: 2026-12-28  
**Status**: Planned (Queued After Milestone 48A)  
**Skills Gate**: `vercel-react-best-practices`, `vercel-optimize` (platform/static rules), `clean-code-guard`, `react-ui-guard`, `test-guard`, `docs-guard`

---

## Baseline (Measured 2026-12-28)

- `dist/assets/index-D1LaR45U.js`: **1,001.5 kB** (`~292.3 kB` gzip) — exceeds Vite's `500 kB` chunk warning because `pdfjs-dist` is statically imported in `CanvasViewport.tsx`, `PDFDocumentWidget.tsx`, and `PdfPagePickerModal.tsx`.
- `dist/assets/pdf.worker.min-CjEcRF4W.mjs`: **1,234.7 kB**.
- Vite emits `[INEFFECTIVE_DYNAMIC_IMPORT]` on `ExportEngine.ts:614`.
- `pdfPreviewCache` in `ExportEngine.ts:50` has no eviction cap.
- `vercel.json` has no `Cache-Control: immutable` headers for hashed `/assets/*` files.

## Resolved Design Decision (`cMapUrl`)

- Keep the existing `https://unpkg.com/pdfjs-dist@6.4.299/cmaps/` constant **centralized as-is** inside `src/canvas/pdfLoader.ts` (avoiding copying 169 CJK font files / `~1.11 MB` from `node_modules/pdfjs-dist/cmaps` into web builds and Electron installers; swappable in one place later if offline CJK PDFs are ever required).

---

## Acceptance Scenarios

1. Opening the Board Picker does **not** eagerly download `pdfjs-dist` until a PDF board/import or PDF thumbnail render requires it.
2. `npm run build` produces **0 `[INEFFECTIVE_DYNAMIC_IMPORT]` warnings** and splits vendor/PDF code so the main entry chunk is `< 500 kB` raw.
3. `pdfPreviewCache` is bounded (LRU max 24 entries) and evicts deleted/unmounted documents cleanly via `evictPdfPreview(docId)`.
4. `vercel.json` serves `/assets/(.*)` with `Cache-Control: public, max-age=31536000, immutable`.
5. All existing regression suites (Milestones 38–48A) plus the new Milestone 48B suite pass 100%, and `npm run build` exits `0`.
