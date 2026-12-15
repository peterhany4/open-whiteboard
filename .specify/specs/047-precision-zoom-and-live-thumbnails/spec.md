# Feature Specification: Precision Zoom Controls & Reliable Board Picker Thumbnails

**Feature Branch**: `047-precision-zoom-and-live-thumbnails`  
**Created**: 2026-12-15  
**Status**: Planned (Ready for Implementation)

---

## User Scenarios & Testing

### User Story 1 — Fine-Grained Zoom Control (Priority: P1)
As a user navigating detailed diagrams or PDFs, I want smoother, smaller zoom steps when clicking `+`/`-` or using `Ctrl + Mouse Wheel`, plus a quick slider/preset/% input when clicking the zoom percentage pill so I can reach the exact zoom level I need.

**Acceptance Scenarios**:
1. **Given** the user is on a whiteboard at `100%`, **When** clicking Zoom In/Out or pressing `Ctrl++` / `Ctrl+-`, **Then** zoom changes by a fine `10%` step (`ZOOM_STEP = 1.10`) instead of `25%`.
2. **Given** the user scrolls `Ctrl + Mouse Wheel`, **When** scrolling one standard wheel notch, **Then** zoom changes smoothly by `~7%` (and `~2%` when holding `Shift + Ctrl + Wheel`) with `deltaMode` normalization.
3. **Given** the user clicks the `{zoomPercent}%` pill in `ZoomHUD`, **When** the Zoom Popover opens, **Then** the user can drag a continuous zoom slider, enter a custom `%` value, pick a preset (`50%`, `75%`, `100%`, `125%`, `150%`, `200%`), or click `Reset to 100%`.

### User Story 2 — Live Non-Empty Board Picker Thumbnails (Priority: P1)
As a user browsing the Whiteboard Picker (`BoardGallery`), I want each board card to show a real preview of what's inside that board (including strokes, shapes, notes, images, and PDF page 1) rather than an empty white frame.

**Acceptance Scenarios**:
1. **Given** a board with ink strokes, notes, shapes, images, or a `pdf_document`, **When** `ExportEngine.generateThumbnail()` runs, **Then** PDF page 1 is rasterized and drawn onto the thumbnail alongside legible strokes (minimum screen-space stroke width enforced) and framed around page 1 + annotations.
2. **Given** a user closes the app directly (`beforeunload`) on a PDF/large board that exceeds `localStorage` 5MB quota, **When** `beforeunload` saves synchronously, **Then** it preserves the board's existing in-memory `thumbnailDataUrl` instead of wiping it to `''`.
3. **Given** a non-empty board loaded in `BoardStore` with a missing or stale empty thumbnail, **When** saving, navigating back to gallery, or initializing, **Then** its thumbnail is regenerated and saved.

---

## Requirements

- **FR-001**: In `src/store/canvasStore.ts`, update `ZOOM_STEP` from `1.25` to `1.10` and add `setZoom(targetScale, centerScreenPt?, viewportRect?)` clamped to `[MIN_SCALE, MAX_SCALE]`.
- **FR-002**: In `src/canvas/CanvasViewport.tsx` (`handleWheel`), normalize `e.deltaMode`, clamp large spikes, and tune wheel zoom sensitivity to `Math.pow(1.0007, -normalizedDeltaY)` (with `Math.pow(1.0002, -normalizedDeltaY)` when `e.shiftKey` is held).
- **FR-003**: In `src/components/hud/ZoomHUD.tsx`, turn the `{zoomPercent}%` pill into a click-to-toggle Zoom Popover containing a slider, numeric `%` input, quick presets, and `Reset to 100%`.
- **FR-004**: In `src/tools/ExportEngine.ts`:
  - Render `pdf_document` Page 1 asynchronously (bounded timeout) into an offscreen cache for `generateThumbnail()` and implement `case 'pdf_document':` in `renderEntityToCanvas()`.
  - Frame multi-page `pdf_document` thumbnail bounds to Page 1 + annotations so tall PDFs do not shrink thumbnails to sub-pixel lines.
  - Enforce a minimum screen-space stroke width (`Math.max(stroke.width, 1.25 / scale)`) in `generateThumbnail()`.
- **FR-005**: In `src/store/boardStore.ts`, preserve `this.state.boards.find((b) => b.id === id)?.thumbnailDataUrl` inside `beforeunload` before falling back to `localStorage`, and backfill missing thumbnails for non-empty boards.
