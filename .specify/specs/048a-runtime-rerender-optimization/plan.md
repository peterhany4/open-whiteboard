# Implementation Plan: Runtime Re-Renders, Drag Snapshots & Memoization

**Branch**: `048a-runtime-rerender-optimization` | **Date**: 2026-12-28 | **Spec**: [.specify/specs/048a-runtime-rerender-optimization/spec.md](file:///D:/Programming/whiteboard-REA/.specify/specs/048a-runtime-rerender-optimization/spec.md)

---

## Phase 1: Hot-Path Rendering & Drag Snapshot Fixes

### 1. Structural Entity Snapshot Helper (`src/canvas/entitySnapshot.ts` — NEW)
- Export `cloneEntitySnapshot(entity: CanvasEntity): CanvasEntity`:
  - Clone mutable geometry (`bounds: { ...entity.bounds }`, `points: stroke.points.map((p) => ({ ...p }))`, `notes` for `noteGrid`, `reactions` for `note`).
  - Share immutable heavy payloads (`pdfData`, `src`, `title`, `id`) by reference.
- Replace all 5 `JSON.parse(JSON.stringify(...))` calls in:
  - `src/components/canvas/SelectionOverlay.tsx` (lines 137, 189, 214, 238)
  - `src/components/canvas/PDFDocumentWidget.tsx` (line 727)

### 2. Isolate Hover Cursor Updates (`src/canvas/CanvasViewport.tsx`)
- Remove `hoverPoint` / `isHoveringCanvas` `useState` from `CanvasViewport` (lines 53–54).
- Drive the hover cursor SVG directly via DOM refs / `requestAnimationFrame` (or a dedicated lightweight `HoverCursorOverlay` child component) and skip updates when the active tool is `Select`, `Hand`, or `FreeformLasso`.

### 3. Memoize Visibility Culling & Stroke Geometry (`src/store/sceneStore.ts`, `src/canvas/CanvasEntities.tsx`)
- In `useVisibleEntities(camera, viewportSize)`: wrap `sceneStore.getVisibleEntities(camera, viewportSize)` in `useMemo` keyed on `[snapshotVersion, camera.scale, camera.positionX, camera.positionY, viewportSize.width, viewportSize.height]`.
- In `CanvasEntities.tsx`: wrap partitioning/sorting (`effectStrokes`, `effectGradientIds`, `highlighterStrokes`, `penStrokes`, `otherEntities`) in `useMemo([entities])`.
- In `RenderStroke`: wrap `outlineD`, `pathD`, `startArrow`, and `endArrow` in `useMemo` keyed on `[stroke.points, stroke.width, isHighlighter, stroke.arrowStart, stroke.arrowEnd]`.

---

## Phase 2: Granular Store Selectors

### 1. Selector Hooks
- `src/store/boardStore.ts`: add `useBoardSelector<T>(selector: (state: BoardStoreState) => T): T`.
- `src/store/inkingStore.ts`: add `useInkingSelector<T>(selector: (state: InkingState) => T): T`.
- `src/store/selectionStore.ts`: add `useIsEntitySelected(id: string): boolean` and `useIsEntityEditing(id: string): boolean`.

### 2. Component Migrations
- `src/App.tsx`: `useBoardSelector((s) => s.currentView)`.
- `src/components/home/BoardGallery.tsx`: select only `searchQuery` and `isLoading`.
- `src/components/header/TopBar.tsx`: use `useCanvasSelector` (no `camera`/`zoom` subscription), `useBoardSelector((s) => s.isSaving)`, `useInkingSelector((s) => s.inkWithTouch)`.
- `src/components/create/CreateFlyout.tsx`: select only `isCreatePanelOpen` and `activeCreateCategory`.
- `src/components/hud/ZoomHUD.tsx`: `useCanvasSelector((s) => s.zoom)`.
- `src/components/pdf/PdfPagePickerModal.tsx`: defer camera read to `canvasStore.getState().camera` inside insertion handler.
- Canvas widgets (`StickyNoteWidget`, `TextBoxWidget`, `ShapeWidget`, `NoteGridWidget`, `ReactionWidget`, `ImageWidget`, `PDFDocumentWidget`): migrate to `useIsEntitySelected(id)`, `useIsEntityEditing(id)`, and `useInkingSelector((s) => s.selectedTool === 'Select')`.
