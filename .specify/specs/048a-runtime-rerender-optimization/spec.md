# Feature Specification: Runtime Re-Renders, Drag Snapshots & Memoization

**Feature Branch**: `048a-runtime-rerender-optimization`  
**Created**: 2026-12-28  
**Status**: Planned (Ready for Execution)  
**Skills Gate**: `vercel-react-best-practices`, `react-ui-guard`, `clean-code-guard`, `test-guard`, `docs-guard`

---

## Goal & Strict Behavior Contract

Eliminate high-frequency React re-renders and synchronous base64 cloning during pointer movement, panning, zooming, selection changes, and dragging — with **zero behavioral or visual regressions** (`clean-code-guard` Rule 24).

---

## Verified Bottlenecks

1. **`CanvasViewport` hover-cursor re-render storm (`src/canvas/CanvasViewport.tsx:53-54, 705, 857-863, 1558`)**: `setHoverPoint` fires on every `pointermove` (even in `Select`/`Hand`/`Lasso`), re-rendering all 1,715 lines of `CanvasViewport` and returning a new sorted array from `useVisibleEntities()`, defeating `React.memo(CanvasEntities)`.
2. **Base64 deep-clones on `pointerdown` (`src/components/canvas/SelectionOverlay.tsx:137, 189, 214, 238`; `src/components/canvas/PDFDocumentWidget.tsx:727`)**: `JSON.parse(JSON.stringify(entity))` synchronously clones multi-megabyte `pdfData` and `image.src` strings whenever dragging or transforming PDFs/images.
3. **Whole-store subscriptions**:
   - `TopBar.tsx:30`, `CreateFlyout.tsx:20`, `ZoomHUD.tsx:169`, `PdfPagePickerModal.tsx:49` subscribe to full `useCanvasStore()` (`useCanvasSelector` already exists at `src/store/canvasStore.ts:412` with 0 callers).
   - `App.tsx:61` and `BoardGallery.tsx:10` subscribe to full `useBoardStore()`.
   - Canvas widgets (`NoteGridWidget.tsx:23`, `PDFDocumentWidget.tsx:511-513`, `ReactionWidget.tsx:21`, `ShapeWidget.tsx:23-25`, `StickyNoteWidget.tsx:33-35`, `TextBoxWidget.tsx:23-25`, `ImageWidget.tsx:23`) subscribe to full `useSelectionStore()` and/or `useInkingStore()`.
4. **Unmemoized `CanvasEntities` / `RenderStroke` / `useVisibleEntities` (`src/canvas/CanvasEntities.tsx:29-30, 108-130`; `src/store/sceneStore.ts:346-374`)**: `filter`/`sort` and stroke path generation (`generateStrokeOutline` / `generateSmoothPath`) run on every render.

---

## Acceptance Scenarios

1. Moving the pointer across the canvas in `Select`, `Hand`, `Lasso`, or inking modes does **not** re-render `CanvasViewport` or `CanvasEntities`.
2. Dragging an unlocked PDF or image with anchored ink uses structural cloning (`cloneEntitySnapshot`) without cloning `pdfData` or `src` strings by value.
3. Panning or zooming does **not** re-render `TopBar` or `CreateFlyout`; panning does **not** re-render `ZoomHUD`.
4. Selecting one entity does **not** re-render unrelated widgets on the canvas.
5. All existing Milestone 38–47 regression suites and the new Milestone 48A suite pass 100%, and `npm run build` exits `0`.
