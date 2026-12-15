---
description: "Retroactive task record for Milestone 44: Multi-Object Lasso Over PDFs, Pure Black/White Swatches & Reaction Stamp Fixes"
---

# Tasks: Milestone 44 — Lasso Over PDFs, Pure Black/White Swatches & Reaction Stamp Fixes

**Input**: Commits `69642c6`, `5020ae4`, `2915009` on `main`  
**Target Files**:
- `src/tools/LassoTool.ts`
- `src/components/canvas/SelectionOverlay.tsx`
- `src/store/inkingStore.ts`
- `src/components/toolbar/PenPopover.tsx`
- `src/canvas/sceneGraph.ts`
- `src/components/canvas/ReactionWidget.tsx`
- `src/tools/ExportEngine.ts`
- `Plan.md`

---

## Phase 1: Multi-Object Lasso Selection Over PDF Layers (`69642c6`)

- [x] T001 Track peak client drag distance (`maxClientDragDistance`) in `LassoToolEngine` (`src/tools/LassoTool.ts`) so closed-loop lassos are not treated as single clicks on pointer release.
- [x] T002 Iterate all `stroke.points` in `LassoToolEngine.hitTestPolygon` (`src/tools/LassoTool.ts`) so short/sparse strokes are always hit-tested.
- [x] T003 Require full 4-corner polygon containment (`pdfCorners.every(...)`) for `pdf_document` and `pdf_*` image layers in `LassoToolEngine.hitTestPolygon` (`src/tools/LassoTool.ts`).
- [x] T004 Guard selection transfer in `SelectionOverlay.tsx` (`handleBodyPointerDown`) with `topEntity.type !== 'pdf_document' && !isTopLocked && topOrder > maxSelectedOrder` so dragging foreground selections over PDFs preserves the foreground selection.

---

## Phase 2: Pure Black & White Palette Swatches (`5020ae4`)

- [x] T005 Update `PEN_COLOR_SWATCHES` in `src/store/inkingStore.ts`: change `Black` to `#000000` and replace `Light Gray` (`#EBEBEB`) with `White` (`#FFFFFF`).
- [x] T006 Update selected swatch indicator dot contrast check in `src/components/toolbar/PenPopover.tsx` to include `#000000` alongside `#1F1F1F` and `isRainbow`.

---

## Phase 3: Reaction Stamp Rendering & Export Fixes (`2915009`)

- [x] T007 Extend `ReactionKind` in `src/canvas/sceneGraph.ts` with `'smile' | 'star' | 'fire'`.
- [x] T008 Remove the circular white background and box shadow from `src/components/canvas/ReactionWidget.tsx`, scale `iconSize` to `Math.max(20, size * 0.78)`, and render `smile` (`😊`), `star` (`⭐`), and `fire` (`🔥`).
- [x] T009 Add `smile`, `star`, and `fire` emoji mappings to `ExportEngine.ts` (`case 'reaction':`).

---

## Phase 4: Documentation Sync & Build Verification

- [x] T010 Document commits `69642c6`, `5020ae4`, and `2915009` in `.specify/specs/044-lasso-pdf-palette-reactions-fixes/` and `Plan.md` (Section 2, Section 3, Section 4).
- [ ] T011 Optional follow-up: author `scratch/test_milestone44_lasso_palette_reactions.js` if automated regression coverage is desired for these fixes.
