---
description: "Task checklist for Milestone 47: Precision Zoom Controls & Reliable Board Picker Thumbnails"
---

# Tasks: Milestone 47 — Precision Zoom Controls & Reliable Board Picker Thumbnails

**Input**: Design documents from `.specify/specs/047-precision-zoom-and-live-thumbnails/`  
**Prerequisites**: `spec.md`, `plan.md`  
**Target Files**:
- `src/store/canvasStore.ts`
- `src/canvas/CanvasViewport.tsx`
- `src/components/hud/ZoomHUD.tsx`
- `src/tools/ExportEngine.ts`
- `src/store/boardStore.ts`
- `scratch/test_milestone47_zoom_thumbnails.js`
- `Plan.md`

---

## Phase 1: Precision Zoom Controls

- [ ] T001 In `src/store/canvasStore.ts`, update `ZOOM_STEP` from `1.25` to `1.10` and add `setZoom(targetScale, centerScreenPt?, viewportRect?)` clamped to `[MIN_SCALE, MAX_SCALE]`.
- [ ] T002 In `src/canvas/CanvasViewport.tsx` (`handleWheel`), normalize `e.deltaMode`, clamp delta spikes, and tune `Ctrl + Wheel` sensitivity to `Math.pow(1.0007, -delta)` (`Math.pow(1.0002, -delta)` with `e.shiftKey`).
- [ ] T003 In `src/components/hud/ZoomHUD.tsx`, add a click-to-toggle Zoom Popover on the `{zoomPercent}%` pill with a slider, editable `%` input, quick presets (`50%`–`200%`), and `Reset to 100%`.

---

## Phase 2: Reliable Board Picker Live Thumbnails

- [ ] T004 In `src/tools/ExportEngine.ts`, implement `case 'pdf_document':` in `renderEntityToCanvas()` + bounded-timeout Page-1 PDF preview caching in `generateThumbnail()`, cap multi-page PDF thumbnail bounds to Page 1 + annotations, and enforce minimum visible stroke width (`Math.max(stroke.width, 1.25 / scale)`).
- [ ] T005 In `src/store/boardStore.ts`, fix `beforeunload` to fall back to `this.state.boards.find((b) => b.id === id)?.thumbnailDataUrl` before `localStorage` so PDF/large boards never wipe thumbnails to `''`, and backfill missing thumbnails for non-empty boards.

---

## Phase 3: Quality Gates, Automated Verification & Build

- [ ] T006 Run `clean-code-guard` on all modified files in `src/`.
- [ ] T007 Author `scratch/test_milestone47_zoom_thumbnails.js` verifying `ZOOM_STEP = 1.10`, `setZoom` clamping, wheel delta normalization, `ExportEngine` `pdf_document` thumbnail handling + stroke minimum width, and `boardStore` `beforeunload` thumbnail preservation; audit with `test-guard`.
- [ ] T008 Execute `node scratch/test_milestone47_zoom_thumbnails.js` and `node scratch/test_milestone42_persistence_clipboard.js` (100% pass).
- [ ] T009 Execute `npm run build` (0 errors across renderer and electron).
- [ ] T010 Update `Plan.md` checkboxes & Section 4, run `docs-guard`, and commit/push changes.
