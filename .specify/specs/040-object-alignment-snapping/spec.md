# Feature Specification: Magnetic Alignment Guides & Object Snapping (Smart Guides)

**Feature Branch**: `040-object-alignment-snapping`  
**Created**: 2026-11-12  
**Status**: Draft  
**Input**: User description: "as a user i want to be able to put objects near each others and they are aligned together horizontally or vertically"

---

## User Scenarios & Testing

### User Story 1 - Horizontal Magnetic Alignment (Top, Center, Bottom) (Priority: P1)
As a user arranging items on the whiteboard, when I drag an object (such as a sticky note, text box, shape, image, or selection group) close to another object horizontally, I want it to magnetically snap so that their top edges, horizontal centers, or bottom edges line up cleanly, and I want to see a visual horizontal guide line spanning between them so that I know they are aligned.

**Why this priority**:
Whiteboards are visual thinking and layout workspaces. Hand-aligning objects pixel-by-pixel is frustrating and inaccurate without magnetic alignment guides. Automatic snapping ensures neat, presentation-ready diagrams, storyboards, and notes.

**Independent Test**:
Place a sticky note at $(100, 100)$ with size $200 \times 200$. Drag a second sticky note near $y = 100$ (top edge), $y = 200$ (vertical center), or $y = 300$ (bottom edge). Within 8px screen distance, the second sticky note must snap to exact alignment, and an SVG horizontal guide line must appear along the aligned axis.

**Acceptance Scenarios**:
1. **Given** a stationary object $A$ and a dragged object $B$, **When** $B$'s top edge is dragged within $\tau$ pixels of $A$'s top edge, **Then** $B$'s vertical position snaps to match $A$'s top edge, and a horizontal guide line is rendered along $y = A.\text{top}$.
2. **Given** stationary object $A$ and dragged object $B$, **When** $B$'s center is dragged within $\tau$ pixels of $A$'s center, **Then** $B$'s vertical position snaps to match $A$'s center, and a horizontal guide line is rendered through their centers.
3. **Given** stationary object $A$ and dragged object $B$, **When** $B$'s bottom edge is dragged within $\tau$ pixels of $A$'s bottom edge, **Then** $B$'s vertical position snaps to match $A$'s bottom edge, and a horizontal guide line is rendered along $y = A.\text{bottom}$.
4. **Given** an active snap, **When** the user releases the pointer, **Then** the object remains at the snapped coordinate, and guide lines immediately disappear.

---

### User Story 2 - Vertical Magnetic Alignment (Left, Center, Right) (Priority: P1)
As a user organizing content on the whiteboard, when I drag an object vertically near another object, I want it to magnetically snap so that their left edges, vertical centers, or right edges line up cleanly, accompanied by a visual vertical guide line.

**Why this priority**:
Vertical alignment is critical for columns of sticky notes, text blocks, flowchart branches, and lists.

**Independent Test**:
Place a card at $(200, 100)$ with size $150 \times 100$. Drag another card near $x = 200$ (left edge), $x = 275$ (center), or $x = 350$ (right edge). Verify that within 8px screen distance, the dragged card snaps to exact horizontal alignment and renders a vertical guide line.

**Acceptance Scenarios**:
1. **Given** stationary object $A$ and dragged object $B$, **When** $B$'s left edge comes within $\tau$ of $A$'s left edge, **Then** $B$ snaps to $A$'s left coordinate, rendering a vertical guide line along $x = A.\text{left}$.
2. **Given** stationary object $A$ and dragged object $B$, **When** $B$'s center comes within $\tau$ of $A$'s center, **Then** $B$ snaps to $A$'s center coordinate, rendering a vertical guide line through both centers.
3. **Given** stationary object $A$ and dragged object $B$, **When** $B$'s right edge comes within $\tau$ of $A$'s right edge, **Then** $B$ snaps to $A$'s right coordinate, rendering a vertical guide line along $x = A.\text{right}$.

---

### User Story 3 - Edge-to-Edge Abutting & Proximity Snapping (Priority: P2)
As a user placing objects side-by-side or stacked on top of one another (e.g. sticky notes touching each other or shapes forming a grid), I want the objects to snap edge-to-edge (right-to-left or bottom-to-top) so they form clean abutting rows or columns without manual zoom-in adjustments.

**Why this priority**:
Creating side-by-side sticky note grids, Kanban columns, and tiled shapes requires snapping where the left edge of one object meets the right edge of another, or the top edge of one meets the bottom edge of another.

**Independent Test**:
Place a sticky note at $x = 100, \text{width} = 200$ (right edge = $300$). Drag a second sticky note towards $x = 300$. When its left edge is within 8px of $300$, it must snap to exactly $x = 300$ and render a vertical guide line along $x = 300$.

**Acceptance Scenarios**:
1. **Given** object $A$ with right boundary $X_r$, **When** dragged object $B$'s left edge comes within $\tau$ of $X_r$, **Then** $B$'s left edge snaps flush to $X_r$.
2. **Given** object $A$ with bottom boundary $Y_b$, **When** dragged object $B$'s top edge comes within $\tau$ of $Y_b$, **Then** $B$'s top edge snaps flush to $Y_b$.

---

### User Story 4 - Multi-Object Selection & Group Drag Snapping (Priority: P2)
As a user who has selected multiple objects (or an entire group of notes/shapes), when I drag the selection group across the canvas, I want the collective bounding box of the selected objects to snap against other stationary objects on the board.

**Why this priority**:
Users often group-select a cluster of notes or diagrams and move them relative to existing content. Snapping the entire group preserves internal relative coordinates while neatly aligning against the rest of the board.

**Independent Test**:
Select two sticky notes. Drag them towards a stationary third object. The collective selection bounds must snap horizontally and vertically against the stationary object, translating all selected items in lockstep.

**Acceptance Scenarios**:
1. **Given** multiple objects selected, **When** dragging the selection, **Then** the collective selection bounds are used for alignment calculations.
2. **Given** selected objects $B_1, B_2, \dots, B_k$, **When** a snap adjustment $\delta x, \delta y$ is applied, **Then** all selected objects translate by the exact same adjusted delta, keeping their internal distances unchanged.
3. **Given** multiple objects selected, **When** candidate alignment targets are evaluated, **Then** all currently selected objects are strictly excluded from candidate targets (an object never snaps to itself or its co-selected peers).

---

### User Story 5 - Smooth Break-Away & Freeform Bypass Modifier (`Alt` Key) (Priority: P2)
As a user doing precise freeform positioning or dragging past an aligned object, I want the magnetic snap to release smoothly when I pull my cursor past the snap threshold, and I want to be able to hold `Alt` to temporarily disable snapping completely.

**Why this priority**:
Sticky snapping that traps the user or resists fast dragging feels sluggish and frustrating. Snapping must feel magnetic yet effortless to override, and an explicit modifier key allows freeform micro-positioning.

**Independent Test**:
Drag an object into a snap zone. Continue dragging 15px past the snap line. The object must smoothly break out of the snap and follow the mouse cursor. Drag while holding `Alt`; verify zero snapping occurs and no guide lines appear.

**Acceptance Scenarios**:
1. **Given** an object snapped to an axis, **When** the cursor moves further than the break-away threshold ($\approx 12\text{px}$ screen space), **Then** the object releases the snap and tracks the pointer delta directly.
2. **Given** the user holds `Alt` while dragging, **When** the pointer moves near other objects, **Then** all snapping and guide lines are suppressed.

---

### User Story 6 - Equal Spacing / Gap Alignment Guides (Priority: P3)
As a user organizing a series of 3 or more objects, when I position an object between two existing objects or continue a row/column with equal spacing, I want the system to detect matching spacing gaps ($gap_1 \approx gap_2$) and snap to equal spacing with distance markers.

**Why this priority**:
Creating evenly spaced rows or columns of cards is standard in Microsoft Whiteboard (`PositionAlignment` in Module 852bcd1f).

**Independent Test**:
Place Object 1 at $x=0$, Object 2 at $x=150$ (gap = 50px). Drag Object 3 near $x=300$. When its left edge is within 8px of $x=300$ (gap = 50px), it snaps to equal spacing and displays spacing indicators.

**Acceptance Scenarios**:
1. **Given** two stationary objects with distance $G$, **When** a third object is moved to form an adjacent gap within $\tau$ of $G$, **Then** the object snaps to matching gap $G$.

---

### User Story 7 - Settings Toggle Persistence (Priority: P3)
As a user who prefers freeform placement without any automated snapping, I want an option in the Settings menu to toggle "Object snapping & alignment" on or off, with my preference saved across sessions.

**Why this priority**:
Matches Microsoft Whiteboard's `EnableAlignmentSnapping` preference toggle and empowers users with full workflow control.

**Independent Test**:
Open Settings from TopBar. Toggle "Object snapping & alignment" off. Drag objects near each other; verify no snapping occurs and no guide lines appear. Refresh the page; verify the setting remains disabled.

**Acceptance Scenarios**:
1. **Given** the Settings menu in TopBar, **When** the user clicks "Object snapping & alignment", **Then** the state toggles and is stored in `localStorage`.
2. **Given** the toggle is disabled, **When** dragging objects, **Then** snapping and guide lines are completely bypassed.

---

## Edge Cases

- **Camera Zoom Levels (0.1x to 10.0x)**:
  The snap threshold in world coordinates must be computed as $\tau_{\text{world}} = \tau_{\text{screen}} / \text{camera.scale}$ (where $\tau_{\text{screen}} \approx 8\text{px}$). At 0.2x zoom, $\tau_{\text{world}} = 40\text{px}$; at 4.0x zoom, $\tau_{\text{world}} = 2\text{px}$. This guarantees snapping feels physically consistent on the physical display regardless of zoom level.
- **Self-Snapping Exclusion**:
  When calculating candidate alignment lines, all entities in `selectionStore.selectedIds` (and their spatially anchored children) MUST be excluded from the candidate target set.
- **Fast / Rapid Dragging**:
  Pointer move events may jump by large pixel distances during fast flicks. The engine must evaluate relative distance to the snap point on every frame, cleanly breaking snap when cursor distance exceeds the threshold.
- **Multiple Simultaneous Aligned Objects**:
  When multiple stationary objects share the same alignment coordinate (e.g. 3 notes all aligned at $y=100$), the guide line must span from the minimum coordinate across all aligned objects to the maximum coordinate, rendering a single continuous line rather than overlapping duplicates.
- **Inking Mode Isolation**:
  Alignment snapping operates strictly during object selection translation (Select tool / `SelectionOverlay`). Freeform inking (`Pen`, `Highlighter`, `Laser`, `Eraser`) is never obstructed or snapped by this engine.

---

## Requirements

### Functional Requirements
- **FR-001**: System MUST calculate horizontal alignment against nearby stationary canvas objects for: Top-to-Top, Center-to-Center, Bottom-to-Bottom, Top-to-Bottom, and Bottom-to-Top.
- **FR-002**: System MUST calculate vertical alignment against nearby stationary canvas objects for: Left-to-Left, Center-to-Center, Right-to-Right, Left-to-Right, and Right-to-Left.
- **FR-003**: System MUST adjust dragged object coordinates by $\Delta x_{\text{adjusted}}, \Delta y_{\text{adjusted}}$ when within magnetic snap threshold $\tau_{\text{world}} = 8 / \text{camera.scale}$.
- **FR-004**: System MUST render visual SVG guide lines (Fluent Blue `#0078D4`, 1px width, dashed or subtle solid) showing active alignment axes spanning across both the dragged object and target object(s).
- **FR-005**: System MUST support multi-object selection bounds snapping, translating all selected entities in lockstep with the snapped delta.
- **FR-006**: System MUST break out of snap when pointer displacement exceeds break-away threshold ($\approx 12 / \text{camera.scale}$).
- **FR-007**: Holding `Alt` during drag MUST bypass all snapping and guide lines for freeform micro-placement.
- **FR-008**: System MUST support equal spacing / gap snapping when placing objects at matching intervals.
- **FR-009**: System MUST provide a toggle in TopBar Settings ("Object snapping & alignment") with persistent state in `localStorage` defaulting to enabled (`true`).
- **FR-010**: System MUST clear all active guide lines immediately upon pointer release (`pointerup` / `pointercancel`).

---

## Success Criteria

- **SC-001**: Clean horizontal and vertical magnetic snapping during object dragging across all entity types (notes, text, shapes, images, PDFs, selection groups).
- **SC-002**: Crisp, non-intrusive SVG alignment guide lines rendered in real-time during snapping and cleanly dismissed on release.
- **SC-003**: Zoom-independent snap feel: identical physical $\approx 8\text{px}$ screen-space snap radius from 0.1x to 10.0x zoom.
- **SC-004**: Automated test suite in `scratch/test_milestone40_object_alignment.js` passes with 100% assertions.
- **SC-005**: `npm run build` succeeds with 0 TypeScript and lint errors.
