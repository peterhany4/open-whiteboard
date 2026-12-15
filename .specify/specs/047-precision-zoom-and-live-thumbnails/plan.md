# Implementation Plan: Precision Zoom Controls & Reliable Board Picker Thumbnails

**Branch**: `047-precision-zoom-and-live-thumbnails` | **Date**: 2026-12-15 | **Spec**: [.specify/specs/047-precision-zoom-and-live-thumbnails/spec.md](file:///D:/Programming/whiteboard-REA/.specify/specs/047-precision-zoom-and-live-thumbnails/spec.md)

---

## Summary

Milestone 47 refines zoom precision across `canvasStore`, `CanvasViewport`, and `ZoomHUD` (smaller increments + `Shift` micro-zoom + interactive slider/input popover) and fixes the root causes of blank white Board Picker thumbnails in `ExportEngine` and `boardStore`.

---

## Technical Architecture

### 1. Precision Zoom Controls (`src/store/canvasStore.ts`, `src/canvas/CanvasViewport.tsx`, `src/components/hud/ZoomHUD.tsx`)
- **`src/store/canvasStore.ts`**:
  - Change `ZOOM_STEP` from `1.25` to `1.10`.
  - Add `setZoom(targetScale: number, centerScreenPt?: Point, viewportRect?: DOMRect | null)` routing through `zoomAtPoint` at viewport center by default.
- **`src/canvas/CanvasViewport.tsx` (`handleWheel`)**:
  - Normalize `deltaY`:
    - `deltaMode === 1` -> `deltaY * 16`
    - `deltaMode === 2` -> `deltaY * 120`
  - Clamp per-event delta (`Math.max(-240, Math.min(240, normalizedDeltaY))`).
  - Use `const rate = e.shiftKey ? 1.0002 : 1.0007; const zoomFactor = Math.pow(rate, -clampedDelta);` so one standard 100px mouse-wheel notch zooms `~7%` (or `~2%` with `Shift`).
- **`src/components/hud/ZoomHUD.tsx`**:
  - Clicking `{zoomPercent}%` toggles `#wb-zoom-popover` (outside-click & `Escape` dismiss) containing:
    - Continuous slider (`10`–`400%` linear or `10`–`1000%` piecewise/smooth),
    - Numeric `%` input (`10`–`1000`),
    - Preset buttons (`50%`, `75%`, `100%`, `125%`, `150%`, `200%`),
    - `Reset to 100%` button.

### 2. Board Picker Thumbnail Rendering & Persistence (`src/tools/ExportEngine.ts`, `src/store/boardStore.ts`)
- **`src/tools/ExportEngine.ts`**:
  - Add bounded-timeout helper `renderPdfPageOneCanvas(doc: PDFDocumentEntity, timeoutMs = 2500)` using `pdfjs-dist` + `dataUrlToUint8Array` (avoiding circular UI imports by keeping PDF byte decode helper pure or importing from a shared utility).
  - In `generateThumbnail()`:
    - Compute thumbnail framing bounds: for any `pdf_document`, cap the vertical bound contribution to Page 1 (`doc.y + 46 + Math.round(doc.width * 1.414)`) so a 20-page PDF does not shrink the thumbnail to `0.02x` scale.
    - Pre-render Page 1 of `pdf_document` entities into a `pdfPreviewCache: Map<string, HTMLCanvasElement>` and pass it to `renderEntityToCanvas()`.
    - Enforce `minStrokeWidth = 1.25 / scale` for `'stroke'` rendering during thumbnail export so thin ink remains crisp at `320×180`.
  - In `renderEntityToCanvas()`: add `case 'pdf_document':` drawing the cached Page 1 canvas (or a styled PDF card fallback if unavailable).
- **`src/store/boardStore.ts`**:
  - In `beforeunload`: read `const summaryThumb = this.state.boards.find((b) => b.id === id)?.thumbnailDataUrl || '';` and use `summaryThumb || base.thumbnailDataUrl || ''` so PDF/large boards that skipped `localStorage` never overwrite their thumbnail with `''`.
  - In `navigateTo('gallery')` / `openBoard()` / `performFlushSave()`: ensure thumbnails for non-empty boards are regenerated whenever empty or stale.
