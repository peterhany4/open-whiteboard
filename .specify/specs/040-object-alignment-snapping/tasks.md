---
description: "Task checklist for Milestone 40: Magnetic Alignment Guides & Object Snapping (Smart Guides)"
---

# Tasks: Milestone 40 — Magnetic Alignment Guides & Object Snapping

**Input**: Design documents from `.specify/specs/040-object-alignment-snapping/`  
**Prerequisites**: `spec.md`, `plan.md`, REA Evidence (Modules 852bcd1f, 3257753e, 422723, 44315)  
**Target Files**:
- `src/tools/AlignmentEngine.ts`
- `src/components/canvas/AlignmentGuidesOverlay.tsx`
- `src/components/canvas/SelectionOverlay.tsx`
- `src/canvas/CanvasViewport.tsx`
- `src/store/alignmentStore.ts`
- `src/store/canvasStore.ts`
- `src/components/header/TopBar.tsx`
- `scratch/test_milestone40_object_alignment.js`
- `Plan.md`

---

## Phase 1: Core Magnetic Alignment Engine (`AlignmentEngine.ts`)

**Purpose**: Implement pure mathematical alignment, proximity detection, delta adjustment, and guide line generation.

- [x] T001 Implement entity bounding box and axis extraction utilities in `src/tools/AlignmentEngine.ts`:
  - Reuse `computeEntityBounds` from `src/canvas/sceneGraph.ts` for authoritative bounds covering strokes, notes, noteGrids, text, shapes, reactions, images, and pdfDocuments.
  - Extract vertical alignment axes: `left`, `centerX`, `right`.
  - Extract horizontal alignment axes: `top`, `centerY`, `bottom`.
- [x] T002 Implement Simple Edge-and-Center Alignment Calculation (`computeSimpleAlignment`):
  - Screen-invariant threshold: $\tau_{\text{world}} = 8 / \text{camera.scale}$.
  - Compare proposed dragged box against stationary candidate boxes.
  - Find closest horizontal alignment (top-to-top, center-to-center, bottom-to-bottom, top-to-bottom, bottom-to-top) and vertical alignment (left-to-left, center-to-center, right-to-right, left-to-right, right-to-left).
  - Calculate `dxAdjusted` and `dyAdjusted` offsets.
- [x] T003 Implement Guide Line Construction & Collinear Merging (Module 852bcd1f Function `O`):
  - Generate horizontal and vertical `AlignmentGuideLine` records with `{ orientation, axisValue, start, end }`.
  - Span guide lines from min to max extents across both the dragged object and all aligned target objects plus a subtle visual margin ($16 / \text{scale}$).
  - Merge collinear guide lines along the same axis into unified segments.
- [x] T004 Implement Break-Away Threshold and `Alt` Key Bypass:
  - When raw cursor offset from snap position exceeds break threshold ($14 / \text{scale}$), release snap and track cursor freely.
  - When `bypassSnapping` is true (e.g. `e.altKey`), return unadjusted deltas with empty guide lines.
- [x] T005 Implement Equal-Gap / Position Alignment (Module 852bcd1f Function `L`):
  - Detect matching spacing gaps between consecutive adjacent objects along horizontal and vertical axes and snap to equal intervals.

---

## Phase 2: Visual Alignment Guides SVG Overlay (`AlignmentGuidesOverlay.tsx`)

**Purpose**: Render non-intrusive, crisp Fluent guide lines on the canvas when objects snap.

- [x] T006 Implement `src/components/canvas/AlignmentGuidesOverlay.tsx`:
  - Render SVG `<line>` elements in canvas world coordinates.
  - Fluent theme styling: stroke `#0078D4` (Light) or `#2899F5` (Dark), `strokeWidth={1.5 / camera.scale}`, `strokeDasharray={`${4 / camera.scale} ${4 / camera.scale}`}`.
  - Optional small terminal tick marks at object edge intersections.
  - Return `null` when no guide lines are active with zero render overhead.
- [x] T007 Mount `AlignmentGuidesOverlay` in `CanvasViewport.tsx` inside the canvas transform group:
  - Position above canvas entities and below the floating HUD / ribbon.

---

## Phase 3: Interactive Drag Snapping Integration (`SelectionOverlay.tsx`)

**Purpose**: Wire alignment calculations into live object dragging during body translation.

- [x] T008 Hook `AlignmentEngine` into `SelectionOverlay.tsx`:
  - On `handleBodyPointerDown`: initialize drag session; collect stationary candidate entities from `sceneStore` excluding all selected entities.
  - In `handlePointerMove`:
    - Calculate candidate delta `(dx, dy)`.
    - If `canvasStore.isObjectSnappingEnabled && !e.altKey`, call `computeObjectAlignment`.
    - Apply `dxAdjusted, dyAdjusted` to translate all selected entities in `sceneStore`.
    - Update active guide lines state for `AlignmentGuidesOverlay`.
  - In `handlePointerUp`:
    - Clear active guide lines.
    - Commit adjusted final positions to `historyManager` as an atomic undo group.

---

## Phase 4: Settings Menu Toggle & Persistence (`canvasStore.ts`, `TopBar.tsx`)

**Purpose**: Provide user preference control matching Whiteboard's `EnableAlignmentSnapping` ECS flag.

- [x] T009 Add `isObjectSnappingEnabled` state to `src/store/canvasStore.ts`:
  - Persist preference to `localStorage` under key `wb_object_snapping_enabled` (default `true`).
  - Add actions `toggleObjectSnapping()` and `setObjectSnapping(enabled: boolean)`.
- [x] T010 Add "Snap and align objects" toggle in `src/components/header/TopBar.tsx`:
  - Add Fluent toggle row in Settings menu popover with snap icon and descriptive label.
  - Wire to `canvasStore.toggleObjectSnapping()`.

---

## Phase 5: Test Suite, Build Verification & Documentation

**Purpose**: Automated test verification, build health check, and Spec Kit synchronization.

- [x] T011 Author comprehensive automated test suite `scratch/test_milestone40_object_alignment.js`:
  - Test 1: Bounds and six-axis extraction for every entity type.
  - Test 2: Horizontal alignment (top, center, bottom).
  - Test 3: Vertical alignment (left, center, right).
  - Test 4: Abutting edge-to-edge alignment.
  - Test 5: Multi-object selection bounds snapping and centre-to-edge exclusion.
  - Test 6: Zoom invariance (8px screen threshold across 0.2x, 1.0x, 3.0x).
  - Test 7: Break-away distance past snap threshold.
  - Test 8: Alt key bypass suppression.
  - Test 9: Collinear guide line merging.
  - Test 10: Equal gap detection.
  - Test 11: Production wiring across overlays, stores, and settings.
- [x] T012 Run test runner and production build:
  - Run `node scratch/test_milestone40_object_alignment.js` (must pass 100%).
  - Run `npm run build` (must compile with 0 TypeScript/lint errors).
- [x] T013 Update `Plan.md`:
  - Record Milestone 40 in Section 3 checklist.
  - Update Section 2 REA Evidence Registry.
  - Update Section 4 Session Handoff Tracker.
