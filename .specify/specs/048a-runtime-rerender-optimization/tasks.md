---
description: "Task checklist for Milestone 48A: Runtime Re-Renders, Drag Snapshots & Memoization"
---

# Tasks: Milestone 48A — Runtime Re-Renders, Drag Snapshots & Memoization

**Input**: Design documents from `.specify/specs/048a-runtime-rerender-optimization/`  
**Prerequisites**: `spec.md`, `plan.md`  
**Target Files**:
- `src/canvas/entitySnapshot.ts` (NEW)
- `src/components/canvas/SelectionOverlay.tsx`
- `src/components/canvas/PDFDocumentWidget.tsx`
- `src/canvas/CanvasViewport.tsx`
- `src/store/sceneStore.ts`
- `src/canvas/CanvasEntities.tsx`
- `src/store/boardStore.ts`
- `src/store/inkingStore.ts`
- `src/store/selectionStore.ts`
- `src/App.tsx`
- `src/components/home/BoardGallery.tsx`
- `src/components/header/TopBar.tsx`
- `src/components/create/CreateFlyout.tsx`
- `src/components/hud/ZoomHUD.tsx`
- `src/components/pdf/PdfPagePickerModal.tsx`
- `src/components/canvas/StickyNoteWidget.tsx`
- `src/components/canvas/TextBoxWidget.tsx`
- `src/components/canvas/ShapeWidget.tsx`
- `src/components/canvas/NoteGridWidget.tsx`
- `src/components/canvas/ReactionWidget.tsx`
- `src/components/canvas/ImageWidget.tsx`
- `scratch/test_milestone48a_runtime_opt.js` (NEW)
- `Plan.md`

---

## Phase 1: Hot-Path Rendering & Drag Snapshots

- [x] T001 Create `src/canvas/entitySnapshot.ts` (`cloneEntitySnapshot`) and replace all 5 `JSON.parse(JSON.stringify(...))` snapshot calls in `SelectionOverlay.tsx` and `PDFDocumentWidget.tsx`.
- [x] T002 Remove `hoverPoint` / `isHoveringCanvas` `useState` from `src/canvas/CanvasViewport.tsx` and drive the hover cursor via DOM refs / `requestAnimationFrame` (skipping non-inking tools).
- [x] T003 Memoize `useVisibleEntities` in `src/store/sceneStore.ts` and partition/sort + `RenderStroke` paths in `src/canvas/CanvasEntities.tsx`.

---

## Phase 2: Granular Store Selectors

- [x] T004 Add `useBoardSelector`, `useInkingSelector`, `useIsEntitySelected`, and `useIsEntityEditing` in `boardStore.ts`, `inkingStore.ts`, and `selectionStore.ts`.
- [x] T005 Migrate `App.tsx`, `BoardGallery.tsx`, `TopBar.tsx`, `CreateFlyout.tsx`, `ZoomHUD.tsx`, and `PdfPagePickerModal.tsx` to granular selectors / deferred `getState()` reads.
- [x] T006 Migrate canvas widgets (`StickyNoteWidget`, `TextBoxWidget`, `ShapeWidget`, `NoteGridWidget`, `ReactionWidget`, `ImageWidget`, `PDFDocumentWidget`) to per-entity boolean selectors.

---

## Phase 3: Quality Gates, Verification, Docs Sync & Push

- [x] T007 Run `clean-code-guard` and `react-ui-guard` on all modified files in `src/`.
- [x] T008 Author `scratch/test_milestone48a_runtime_opt.js` (verifying `cloneEntitySnapshot` reference sharing vs geometry cloning and memoized `useVisibleEntities` / selector stability) and audit with `test-guard`.
- [x] T009 Execute Milestone 38, 41, 42, 45, 46, 47, and 48A suites plus `npm run build` (0 errors).
- [x] T010 Run `docs-guard`, tick off checkboxes in `tasks.md` and `Plan.md`, update Section 4 pointing to Milestone 48B, commit, and push to `origin/main`.
