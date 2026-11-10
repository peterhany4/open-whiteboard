# Feature Specification: Dynamic Per-Stroke Rainbow & Galaxy Inking

**Feature Branch**: `039-rainbow-galaxy-colors`  
**Created**: 2026-11-10  
**Status**: Draft  
**Input**: User description: "i noticed if i use galaxy or rainbow colors, depends on where the camera at in the canva it makes the color of a specific part of that zoom of the camera for some color... what i mean the colors are not random, they are put static depends on the camera zoom and the location of where i write/type."

---

## User Scenarios & Testing

### User Story 1 - Location & Camera Pan Independence (Priority: P1)
As a user writing with the Rainbow or Galaxy pen, I want my ink strokes to display their full dynamic spectrum regardless of where I am positioned on the infinite canvas, so that drawing at coordinate (1000, 1000) produces the same vibrant effect as drawing at (0, 0), without being locked into a single static color band.

**Why this priority**:
Currently, a single global gradient anchored at world origin (0, 0) forces every stroke across the canvas to sample a static coordinate slice. Writing at specific coordinates locks all letters to a single static hue (e.g. all green or all purple), breaking the signature multi-colored appearance of Rainbow and Galaxy pens.

**Independent Test**:
Draw a word with Rainbow pen at coordinate (0, 0), pan the canvas 2000px away, and draw another word with Rainbow pen. Both words must independently display the full spectrum (Red, Orange, Yellow, Green, Blue, Purple) rather than the second word being stuck on a single static color.

**Acceptance Scenarios**:
1. **Given** the canvas is centered at world (0, 0), **When** the user draws with the Rainbow pen, **Then** the stroke exhibits dynamic color progression starting from its own origin.
2. **Given** the camera is panned to world coordinates (2500, -1800), **When** the user draws another stroke with the Rainbow pen, **Then** the stroke exhibits its own dynamic color progression rather than a single static color determined by world position.
3. **Given** an existing Rainbow or Galaxy stroke, **When** the user pans the camera, **Then** the visual colors on the stroke do not shift or distort with camera translation.

---

### User Story 2 - Zoom-Invariant Stroke Color Dynamics (Priority: P1)
As a user writing at various zoom levels (from 0.2x zoomed-out overview to 5.0x detailed handwriting), I want the Rainbow and Galaxy pens to cycle through their vibrant colors proportionally across my strokes, so that zooming into the canvas does not collapse my handwriting into a single monochrome hue.

**Why this priority**:
When zoomed in (e.g., 3x to 5x), physical handwriting movements correspond to very small world-coordinate distances (e.g. 5px–15px). When tested against a static 300px world-space gradient, strokes traverse <5% of the spectrum, appearing completely flat and solid.

**Independent Test**:
Set camera zoom to 3.0x and write a word using Rainbow and Galaxy pens. Verify that even at 3.0x zoom, the stroke traverses multiple distinct color bands rather than remaining locked to a single static hue.

**Acceptance Scenarios**:
1. **Given** camera zoom is set to 1.0x, **When** the user writes a word (e.g. 80px wide), **Then** the stroke transitions across the full spectrum.
2. **Given** camera zoom is set to 3.0x or 5.0x, **When** the user writes at standard visual handwriting scale, **Then** the stroke displays proportional color transitions and does not render as a single flat color.
3. **Given** camera zoom is adjusted (zoom in or zoom out) after inking, **When** the canvas re-renders, **Then** the stroke colors remain visually consistent.

---

### User Story 3 - Per-Stroke Color Phase Variation & Handwriting Vibrancy (Priority: P2)
As a user taking notes or writing sentences with the Rainbow or Galaxy pen, I want consecutive strokes and letters to show varied starting phases and rich multi-colored vibrancy, rather than having every single letter look identical or start at the exact same flat color.

**Why this priority**:
Natural handwriting consists of dozens of short strokes (e.g., letters, crossbars, dots). If every stroke starts at phase 0 with a long gradient, all strokes start at Red, creating repetitive and uninspired text. A per-stroke phase variation ensures rich, dynamic, multi-hued text.

**Independent Test**:
Write three consecutive letters (e.g. "A", "B", "C") with the Rainbow pen. Verify that the strokes display distinct starting color phases across the spectrum while maintaining smooth internal gradients.

**Acceptance Scenarios**:
1. **Given** the user writes multiple strokes in a word, **When** the strokes are created, **Then** each stroke exhibits a distinct, deterministic color phase offset (seeded by stroke ID or timestamp).
2. **Given** a live stroke is being drawn, **When** the pointer moves, **Then** the live overlay immediately displays the dynamic gradient anchored to the stroke's initial point, perfectly matching the final committed stroke upon pointer release.

---

### User Story 4 - Translation & Drag-and-Drop Color Preservation (Priority: P2)
As a user rearranging content on the canvas, when I select and drag/translate a Rainbow or Galaxy stroke, I want its colors to stay locked to the stroke geometry and not slide or morph through the background grid.

**Why this priority**:
In the current implementation, moving a stroke across the canvas shifts its world coordinates across the static global gradient, altering its colors. Moving an object must never mutate its appearance.

**Independent Test**:
Select an existing Rainbow stroke, note its color distribution, drag it 300px to the right, and release. Verify that the colors on the stroke remain 100% identical before and after translation.

**Acceptance Scenarios**:
1. **Given** a selected Rainbow or Galaxy stroke, **When** the user translates it using the Selection tool, **Then** the gradient origin moves in exact lockstep with `stroke.points[0]`, preserving identical colors.
2. **Given** a stroke duplicated via `Ctrl+D` or copied/pasted via `Ctrl+C` / `Ctrl+V`, **When** the duplicate is placed at an offset, **Then** it retains authentic effect rendering with its own anchored coordinates.

---

### User Story 5 - Export Engine Visual Parity (Priority: P3)
As a user exporting my whiteboard to SVG or PNG, I want Rainbow and Galaxy strokes in the exported file to look identical to what was rendered on the interactive canvas.

**Why this priority**:
Exported vector documents must provide exact visual parity with the canvas renderer.

**Independent Test**:
Export a canvas containing Rainbow and Galaxy strokes to SVG via `ExportEngine.ts`. Verify that the SVG `<defs>` contain per-stroke anchored gradient definitions and matching fills.

**Acceptance Scenarios**:
1. **Given** a board with Rainbow and Galaxy strokes, **When** exported to SVG, **Then** the SVG contains per-stroke gradient definitions matching the on-screen colors.

---

## Edge Cases

- **Zero-distance dots and single-tap points (`points.length === 1` or all points identical)**:
  Must generate a non-zero gradient vector (fallback vector length $\ge 30\text{px}$) so the gradient never collapses to 0-width (which causes Chromium SVG rendering to fail/disappear).
- **Purely vertical strokes ($\Delta x = 0$) and purely horizontal strokes ($\Delta y = 0$)**:
  The gradient vector must use a diagonal angle ($\approx 45^\circ$) so both vertical and horizontal strokes cross gradient boundaries and display multiple colors.
- **Micro-strokes and tiny punctuation (dots on "i", commas)**:
  Must receive a vibrant color based on their stroke phase rather than collapsing or rendering blank.
- **Large multi-stroke boards with >500 strokes**:
  Per-stroke gradient generation must be lightweight, using minimal SVG defs only for visible strokes with `effect === 'rainbow'` or `'galaxy'`.

---

## Requirements

### Functional Requirements
- **FR-001**: System MUST anchor Rainbow and Galaxy gradient coordinates to each individual stroke's starting point (`stroke.points[0]`), eliminating static world-coordinate dependency.
- **FR-002**: System MUST render live inking preview (`liveStrokeOverlay`) with an anchored gradient starting at `liveStroke.points[0]`, ensuring seamless visual transition upon pen-up.
- **FR-003**: System MUST apply an adaptive repetition period ($L \approx 80\text{px} - 120\text{px}$) along a diagonal trajectory vector ($\approx 45^\circ$) so handwriting strokes naturally cycle through multiple color stops.
- **FR-004**: System MUST apply a deterministic per-stroke color phase offset $\phi \in [0, 1)$ derived from stroke identity/order so consecutive strokes in handwriting display varied, vibrant hues.
- **FR-005**: Translating strokes via Selection Tool or Paste MUST automatically translate the gradient anchor in lockstep with the stroke points, preserving stroke colors during movement.
- **FR-006**: ExportEngine MUST export per-stroke gradient defs to SVG with identical formulas and coordinates.

---

## Success Criteria

- **SC-001**: 100% elimination of location-dependent color locking: drawing anywhere on the infinite canvas produces full-spectrum Rainbow / Galaxy strokes.
- **SC-002**: 100% elimination of zoom-dependent color collapse: writing at 3.0x or 5.0x zoom displays multiple distinct colors across the stroke.
- **SC-003**: Zero color shift when translating or moving strokes on the canvas.
- **SC-004**: Automated test suite in `scratch/test_milestone39_effect_colors.js` passes with 100% assertions.
- **SC-005**: `npm run build` succeeds with 0 TypeScript or lint errors.
