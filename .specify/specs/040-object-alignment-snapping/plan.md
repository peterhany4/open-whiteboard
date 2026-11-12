# Implementation Plan: Magnetic Alignment Guides & Object Snapping (Smart Guides)

**Branch**: `040-object-alignment-snapping` | **Date**: 2026-11-12 | **Spec**: [.specify/specs/040-object-alignment-snapping/spec.md](file:///D:/Programming/whiteboard-REA/.specify/specs/040-object-alignment-snapping/spec.md)

---

## Summary

Milestone 40 introduces **Magnetic Alignment Guides & Object Snapping (Smart Guides)** for all canvas objects in Open Whiteboard. When users drag objects (sticky notes, text boxes, shapes, reactions, images, PDF documents, or group selections) across the infinite canvas, the system detects proximity to nearby stationary objects and magnetically snaps them into alignment along horizontal (top, center, bottom, abutting) and vertical (left, center, right, abutting) axes.

This is accompanied by live, non-intrusive SVG guide lines rendered across the aligned objects and support for equal spacing / gap alignment, smooth break-away dragging, freeform bypass modifier (`Alt` key), and a user toggle in TopBar Settings.

---

## REA Ground Truth & Evidence

### 1. Module 852bcd1f (`blueboard/chunks/BoardEditorComponent-852bcd1f.d8ba3dff26421f7774a2.js`)
Lines 200–213 define Microsoft Whiteboard's canonical snapping lifecycle and algorithms:

- **Lifecycle Hooks**:
  ```javascript
  {
    onStartAlignmentSnap: P,
    onMoveAlignmentSnap: N,
    onUpdateAlignmentSnap: F,
    onEndAlignmentSnap: H
  }
  ```

- **Simple Alignment Function `T(e, t, n)`**:
  - Searches for nearby candidate objects within spatial search radius $r = E \times \text{scale}$.
  - Tests 3 vertical axes for the dragged object:
    $$[(e.\text{left} + e.\text{right}) / 2, \; e.\text{left}, \; e.\text{right}]$$
  - Tests 3 horizontal axes for the dragged object:
    $$[(e.\text{top} + e.\text{bottom}) / 2, \; e.\text{top}, \; e.\text{bottom}]$$
  - Matches against candidate bounding box edges and centers.
  - Generates `dxSuggested`, `dySuggested`, `verticalAlignmentGuideDisplayInfoList`, and `horizontalAlignmentGuideDisplayInfoList`.

- **Position (Gap) Alignment Function `L(e, t, n)`**:
  - Tests equal spacing between adjacent bounding boxes.
  - Detects matching gaps ($gap_1 \approx gap_2$) and produces `arrowAlignmentGuideDisplayInfoList`.

- **Alignment Reconciliation Function `B(e, t)`**:
  - Compares position alignment and simple alignment suggested offsets.
  - Chooses the offset with minimum absolute displacement within threshold `l.kz`.

- **Guide Display Info Deduplication Function `O(e)`**:
  - Groups collinear guide lines by `axisValue`.
  - Merges their start and end bounds:
    ```javascript
    start = Math.min(prev.start, curr.start);
    end = Math.max(prev.end, curr.end);
    ```

- **Snap State Tracking**:
  - `isObjectSnappedHorizontally` & `isObjectSnappedVertically`.
  - Metrics: `ObjectSnappedToAlignment`, `ObjectSnappedToPositionAlignment`, `ObjectSnappedToPositionAndSimpleAlignment`.

### 2. Module 3257753e (`blueboard/chunks/BoardEditorComponent-3257753e.053108f92d8bfec9c03b.js`)
Lines 6 & 16:
```javascript
const { EnableAlignmentSnapping: y, EnablePositionAlignmentSnapping: b } = ecsFlags;
// Inside drag handler:
if ((y || b) && !e.isPanning) {
  const r = onMoveAlignmentSnap(candidates, e.dx, e.dy);
  dx = r?.dxAdjusted ?? dx;
  dy = r?.dyAdjusted ?? dy;
}
```

### 3. Module 44315 (`blueboard/chunks/44315.d3e7ae0323801382738f.js`)
ECS configuration flags:
- `EnableAlignmentSnapping`: "Snap and align"
- `EnablePositionAlignmentSnapping`: "Enable position snap and alignment"
- `BoardLoadingScreen.Tips.ObjectSnappingAlignment`: Teaching tip for object snapping.

---

## Technical Architecture & Mathematical Formulations

### 1. Bounding Box & Alignment Axis Extraction
Every canvas entity has a world-space bounding box:
$$B = [x_{\min}, y_{\min}, x_{\max}, y_{\max}]$$
From which 6 primary alignment axes are derived:
- **Vertical Alignment Axes (X coordinates)**:
  - $X_{\text{left}} = x_{\min}$
  - $X_{\text{center}} = (x_{\min} + x_{\max}) / 2$
  - $X_{\text{right}} = x_{\max}$
- **Horizontal Alignment Axes (Y coordinates)**:
  - $Y_{\text{top}} = y_{\min}$
  - $Y_{\text{center}} = (y_{\min} + y_{\max}) / 2$
  - $Y_{\text{bottom}} = y_{\max}$

### 2. Zoom-Invariant Magnetic Snap Threshold
To ensure snapping feels physically identical on screen regardless of camera zoom:
$$\tau_{\text{screen}} = 8\text{px}, \quad \tau_{\text{world}} = \frac{\tau_{\text{screen}}}{\text{camera.scale}}$$
Break-away threshold for cursor release:
$$\tau_{\text{break\_screen}} = 14\text{px}, \quad \tau_{\text{break\_world}} = \frac{\tau_{\text{break\_screen}}}{\text{camera.scale}}$$

### 3. Axis Snapping & Suggested Delta Calculation
Let $B_{\text{drag}}$ be the proposed bounding box of the dragged selection at unconstrained delta $(\Delta x, \Delta y)$:
$$B_{\text{drag}} = [x_{\min} + \Delta x, \; y_{\min} + \Delta y, \; x_{\max} + \Delta x, \; y_{\max} + \Delta y]$$

For all candidate boxes $C \in \text{StationaryCandidates}$:

#### Vertical Snapping (X-axis alignment):
For each dragged test point $x_d \in \{ X_{\text{left}}, X_{\text{center}}, X_{\text{right}} \}$ of $B_{\text{drag}}$:
For each target point $x_t \in \{ C.X_{\text{left}}, C.X_{\text{center}}, C.X_{\text{right}} \}$:
$$\text{diff} = x_t - x_d$$
If $|\text{diff}| \le \tau_{\text{world}}$ and $|\text{diff}| < |\delta x_{\text{best}}|$, record candidate snap:
$$\delta x_{\text{best}} = \text{diff}, \quad \text{axisX} = x_t$$

#### Horizontal Snapping (Y-axis alignment):
For each dragged test point $y_d \in \{ Y_{\text{top}}, Y_{\text{center}}, Y_{\text{bottom}} \}$ of $B_{\text{drag}}$:
For each target point $y_t \in \{ C.Y_{\text{top}}, C.Y_{\text{center}}, C.Y_{\text{bottom}} \}$:
$$\text{diff} = y_t - y_d$$
If $|\text{diff}| \le \tau_{\text{world}}$ and $|\text{diff}| < |\delta y_{\text{best}}|$, record candidate snap:
$$\delta y_{\text{best}} = \text{diff}, \quad \text{axisY} = y_t$$

#### Adjusted Movement Delta:
$$\Delta x_{\text{adjusted}} = \Delta x + \delta x_{\text{best}}$$
$$\Delta y_{\text{adjusted}} = \Delta y + \delta y_{\text{best}}$$

### 4. Guide Line Coordinate Construction (Module 852bcd1f Function `O`)
When a snap occurs on an axis:
- **Vertical Guide Line**:
  $$x = \text{axisX}$$
  $$y_{\text{start}} = \min(B_{\text{drag}}.y_{\min}, C.y_{\min}) - 16 / \text{scale}$$
  $$y_{\text{end}} = \max(B_{\text{drag}}.y_{\max}, C.y_{\max}) + 16 / \text{scale}$$
- **Horizontal Guide Line**:
  $$y = \text{axisY}$$
  $$x_{\text{start}} = \min(B_{\text{drag}}.x_{\min}, C.x_{\min}) - 16 / \text{scale}$$
  $$x_{\text{end}} = \max(B_{\text{drag}}.x_{\max}, C.x_{\max}) + 16 / \text{scale}$$

When multiple objects align along the same axis, guide lines are merged into a single continuous segment covering all aligned objects.

---

## Component Architecture

### 1. `src/tools/AlignmentEngine.ts`
Pure TypeScript service module containing:
- `AlignmentGuideLine`: `{ id, orientation: 'horizontal' | 'vertical', axisValue, start, end }`.
- `AlignmentResult`: `{ dxAdjusted, dyAdjusted, isSnappedX, isSnappedY, guideLines: AlignmentGuideLine[] }`.
- `computeObjectAlignment(...)`:
  - Accepts `(selectionBounds, unconstrainedDx, unconstrainedDy, candidateEntities, scale, options)`.
  - Filters candidates to stationary non-selected objects.
  - Performs simple edge-and-center alignment.
  - Performs edge-to-edge abutting checks.
  - Performs equal-gap spacing checks.
  - Returns adjusted deltas and active guide lines.

### 2. `src/components/canvas/AlignmentGuidesOverlay.tsx`
Dedicated SVG overlay rendered inside `CanvasViewport`:
- Renders active guide lines in world coordinates:
  ```xml
  <line
    x1={line.orientation === 'vertical' ? line.axisValue : line.start}
    y1={line.orientation === 'vertical' ? line.start : line.axisValue}
    x2={line.orientation === 'vertical' ? line.axisValue : line.end}
    y2={line.orientation === 'vertical' ? line.end : line.axisValue}
    stroke="#0078D4"
    strokeWidth={1.5 / camera.scale}
    strokeDasharray={`${4 / camera.scale} ${4 / camera.scale}`}
    opacity={0.85}
  />
  ```
- Renders subtle endpoint ticks or dots at aligned object boundaries.
- Clean unmount / empty render when no guide lines are active.

### 3. `src/components/canvas/SelectionOverlay.tsx`
Integration with object dragging:
- In `handleBodyPointerDown`:
  - Extract stationary candidates from `sceneStore.entities`.
- In `handlePointerMove`:
  - When `isDraggingBodyRef.current`:
    - Check if snapping is enabled in `canvasStore` and `!e.altKey`.
    - Call `AlignmentEngine.computeObjectAlignment(...)`.
    - Apply `dxAdjusted, dyAdjusted` to translate entities.
    - Set active guide lines in local state or store.
- In `handlePointerUp`:
  - Clear active guide lines.

### 4. `src/store/canvasStore.ts` & `src/components/header/TopBar.tsx`
- State: `isObjectSnappingEnabled: boolean` (persisted in `localStorage`, default `true`).
- Action: `toggleObjectSnapping()`, `setObjectSnapping(boolean)`.
- UI: Fluent Toggle Switch in Settings popover in TopBar.

---

## Verification & Test Plan

- **Test Suite**: `scratch/test_milestone40_object_alignment.js`
- Test cases:
  1. Horizontal edge alignment (top, center, bottom).
  2. Vertical edge alignment (left, center, right).
  3. Abutting alignment (right-to-left flush, bottom-to-top flush).
  4. Multi-object selection bounds snapping.
  5. Zoom invariance (threshold scales with $1/\text{scale}$).
  6. Break-away threshold when dragging past snap limit.
  7. Alt-key bypass suppression.
  8. Collinear guide line merging.
  9. Equal spacing / gap detection.
- **Build Verification**: `npm run build` passes with 0 TypeScript/lint errors.
