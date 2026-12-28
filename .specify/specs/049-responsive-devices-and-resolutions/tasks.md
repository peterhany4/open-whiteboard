---
description: "Task checklist for Milestone 49: Responsive Design Across Phones, Tablets & Device Resolutions"
---

# Tasks: Milestone 49 — Responsive Design Across Phones, Tablets & Device Resolutions

**Input**: Design documents from `.specify/specs/049-responsive-devices-and-resolutions/`  
**Prerequisites**: Milestones 48A & 48B complete; `spec.md`, `plan.md`  
**Target Files**:
- `index.html`
- `src/index.css`
- `src/theme/tokens.ts`
- `src/hooks/useViewport.ts` (NEW)
- `src/components/header/TopBar.tsx`
- `src/components/toolbar/InkToolbar.tsx`
- `src/components/toolbar/PenPopover.tsx`
- `src/components/toolbar/EraserPopover.tsx`
- `src/components/hud/ZoomHUD.tsx`
- `src/components/create/CreateFlyout.tsx`
- `src/components/common/Toast.tsx`
- `src/components/home/BoardGalleryHeader.tsx`
- `src/components/home/BoardGallery.tsx`
- `src/components/home/BoardCard.tsx`
- `src/components/home/NewBoardCard.tsx`
- `src/components/pdf/PdfPagePickerModal.tsx`
- `src/canvas/CanvasViewport.tsx`
- `src/canvas/GridBackground.tsx`
- `src/store/canvasStore.ts`
- `src/components/canvas/SelectionOverlay.tsx`
- `src/tools/RulerEngine.ts`
- `scratch/test_milestone49_responsive.js` (NEW)
- `Plan.md`

---

## Phase 1: Viewport Foundations, Safe-Area Tokens & Shared Hook

- [ ] T001 Add `viewport-fit=cover` and light/dark `theme-color` meta tags in `index.html`; add `--wb-safe-*` tokens, `100dvh`, `overscroll-behavior: none`, `.wb-hide-scrollbar`, and `wbMenuFadeIn` / `wbSheetSlideUp` / `wbPortalPopoverFadeIn` keyframes in `src/index.css`; expose `--wb-header-height` / `--wb-ribbon-height` in `src/theme/tokens.ts`.
- [ ] T002 Create `src/hooks/useViewport.ts` with pure `classifyViewport` and `clampPopoverBox`, singleton `resize`/`visualViewport`/`matchMedia` listener (rAF-throttled), and granular `useViewportSelector` hooks (`useIsPhone`, `useIsCompactHud`, `useIsShortViewport`, `useIsCoarsePointer`).

---

## Phase 2: Collision-Free Whiteboard Shell

- [ ] T003 Update `src/components/header/TopBar.tsx` to use `useViewportSelector`, safe-area padding, phone `More (...)` overflow menu (`#wb-mobile-header-menu`), responsive title input width, and clamped Export/Settings/Shortcuts popovers with `wbMenuFadeIn`.
- [ ] T004 Update `src/components/toolbar/InkToolbar.tsx` to offset bottom with `--wb-safe-bottom`, preserve full `-8px` active button lift without top clipping, and clamp `maxWidth` with safe-area insets.
- [ ] T005 Update `src/components/toolbar/PenPopover.tsx` and `src/components/toolbar/EraserPopover.tsx` to reuse `clampPopoverBox()`, add `maxWidth`/`maxHeight` + `overflowY: 'auto'`, observe `visualViewport`, and use `wbPortalPopoverFadeIn`.
- [ ] T006 Update `src/components/hud/ZoomHUD.tsx`, `src/components/create/CreateFlyout.tsx`, and `src/components/common/Toast.tsx` (elevate `ZoomHUD` when `width < 1080`, top-right on landscape phones, `wbSheetSlideUp` + `72dvh` bottom sheet on `CreateFlyout`, clamped `Toast` width & safe-area offsets).

---

## Phase 3: Responsive Gallery & PDF Modal

- [ ] T007 Update `src/components/home/BoardGalleryHeader.tsx` (stacked 2-row header on `< 640px`, compact tablet row, desktop layout preserved, safe-area padding).
- [ ] T008 Update `src/components/home/BoardGallery.tsx`, `src/components/home/BoardCard.tsx`, and `src/components/home/NewBoardCard.tsx` (responsive padding/gaps/grid `minmax(min(260px, 100%), 1fr)`, `210px` phone card height, disable `onMouseLeave` menu dismiss on `isCoarsePointer`, clamped menu width).
- [ ] T009 Update `src/components/pdf/PdfPagePickerModal.tsx` (phone bottom sheet using `wbSheetSlideUp`, wrapping toolbar & footer, flexible scroll container replacing `maxHeight: '480px'`, keeping lazy `loadPdfJs()` intact).

---

## Phase 4: Canvas Sizing, `fitToScreen` Insets, Selection & Ruler

- [ ] T010 Switch `src/canvas/CanvasViewport.tsx` and `src/canvas/GridBackground.tsx` to `ResizeObserver` (+ `window` `resize` fallback) and `visualViewport` resize; write `--wb-inv-scale` via DOM ref on camera updates.
- [ ] T011 Extend `fitToScreen` in `src/store/canvasStore.ts` with optional backwards-compatible `safeInsets`, and pass chrome insets from `src/components/hud/ZoomHUD.tsx`.
- [ ] T012 Update `src/components/canvas/SelectionOverlay.tsx` to counter-scale resize handles & `#wb-selection-context-menu` via `var(--wb-inv-scale, 1)` and clamp the menu inside viewport bounds.
- [ ] T013 Update `src/tools/RulerEngine.ts` to dynamically size initial ruler length on `< 1024px` (`Math.min(960, Math.max(280, Math.round(windowWidth - 48)))`), preserving `960px` desktop default.

---

## Phase 5: Quality Gates, Verification, Docs Sync & Push

- [ ] T014 Run `clean-code-guard` and `react-ui-guard` on all modified files in `src/`.
- [ ] T015 Author `scratch/test_milestone49_responsive.js` and audit with `test-guard`.
- [ ] T016 Execute Milestone 38, 41, 42, 45, 46, 47, 48A, 48B, and 49 suites plus `npm run build` (0 errors).
- [ ] T017 Complete manual verification across phone portrait, landscape phone, tablet portrait/split, and desktop/Electron window resolutions.
- [ ] T018 Run `docs-guard`, tick off checkboxes in `tasks.md` and `Plan.md`, update Section 4 as `APPROVED` (and queue post-milestone optimization audit), commit, and push to `origin/main`.
