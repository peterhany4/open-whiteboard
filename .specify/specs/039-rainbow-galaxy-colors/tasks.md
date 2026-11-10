---
description: "Task checklist for Milestone 39: Dynamic Per-Stroke Rainbow & Galaxy Inking"
---

# Tasks: Milestone 39 — Dynamic Per-Stroke Rainbow & Galaxy Inking

**Input**: Design documents from `.specify/specs/039-rainbow-galaxy-colors/`  
**Prerequisites**: `spec.md`, `plan.md`, REA Evidence (Modules 917068, 133066, 40049)  
**Target Files**:
- `src/canvas/effectGradients.ts`
- `src/canvas/CanvasEntities.tsx`
- `src/canvas/CanvasViewport.tsx`
- `src/tools/ExportEngine.ts`
- `scratch/test_milestone39_effect_colors.js`
- `Plan.md`

---

## Phase 1: Core Per-Stroke Shader Architecture (`CanvasEntities.tsx`)

**Purpose**: Replace the static world-origin gradient with dynamic, per-stroke anchored gradient definitions.

- [x] T001 [P] Implement `calculateStrokeGradientCoords(stroke: InkStrokeEntity)` helper function in `src/canvas/effectGradients.ts` (consumed by `CanvasEntities.tsx`):
  - Extract start point $p_0 = \text{stroke.points}[0]$ (fallback to $(0, 0)$ if points empty).
  - Compute deterministic phase $\phi \in [0, 1)$ from `stroke.id` hash.
  - Compute diagonal vector with period $L = 100\text{px}$ at $45^\circ$ ($\Delta x = \Delta y \approx 70.71\text{px}$).
  - Calculate $(x_1, y_1) = (p_0.x + \phi \cdot 70.71, p_0.y + \phi \cdot 70.71)$ and $(x_2, y_2) = (x_1 + 70.71, y_1 + 70.71)$.
  - Return `{ id: 'wb-effect-' + sanitized(stroke.id), x1, y1, x2, y2, phase }`.
- [x] T002 Render per-stroke `<linearGradient>` definitions in `CanvasEntities.tsx`:
  - Filter `entities` (viewport-culled visible entities) for strokes where `stroke.effect === 'rainbow' || stroke.effect === 'galaxy'`.
  - For each effect stroke, render a `<linearGradient>` in `<defs>` using `calculateStrokeGradientCoords(stroke)` with `gradientUnits="userSpaceOnUse"` and `spreadMethod="repeat"`.
  - Ensure seamless color stop wrapping (first and last stop colors match).
- [x] T003 Bind stroke element rendering to the per-stroke gradient ID:
  - In `RenderStroke`: resolve stroke fill/stroke to `url(#wb-effect-${stroke.id})` for rainbow and galaxy strokes.
  - Maintain fallback color (`#FF4E00` for Rainbow, `#AE198D` for Galaxy) if gradient definition is absent.

---

## Phase 2: Live Inking Viewport Synchronization (`CanvasViewport.tsx`)

**Purpose**: Ensure the live inking preview is anchored to the live stroke's starting coordinate and seamlessly matches the committed stroke.

- [x] T004 Dynamically anchor live inking gradients in `CanvasViewport.tsx`:
  - When `liveStroke` is active, derive anchor point from `liveStroke.points[0]`.
  - Calculate $(x_1, y_1)$ and $(x_2, y_2)$ matching the $L = 100\text{px}$ diagonal period.
  - Update `liveRainbowGradient` and `liveGalaxyGradient` definitions in `#liveStrokeOverlay` with these coordinates.
- [x] T005 Seamless Pen-Up Transition:
  - Verify that upon `pointerup`, the committed stroke in `sceneStore` inherits the same visual color alignment as the live inking trail with zero visual jump or color flashing.

---

## Phase 3: Translation Invariance & Vector SVG Export (`ExportEngine.ts`)

**Purpose**: Guarantee that moving strokes does not distort colors and that exported SVGs preserve per-stroke gradient anchoring.

- [x] T006 Verify Spatial Translation Invariance:
  - Confirm that moving strokes via `SelectionOverlay.tsx` updates `stroke.points[0]`, thereby shifting the gradient anchor in exact lockstep without color drift.
  - Confirm `clipboard.ts` clone/paste preserves stroke effect properties and generates fresh per-stroke gradient IDs.
- [x] T007 Update `src/tools/ExportEngine.ts` SVG Export:
  - When exporting to standalone vector SVG, generate per-stroke `<linearGradient>` definitions for all effect strokes matching `calculateStrokeGradientCoords`.
  - Replace static `#wbRainbowGradient` and `#wbGalaxyGradient` in exported SVG defs.

---

## Phase 4: Test Suite, Build Verification & Documentation

**Purpose**: Automated verification, build health check, and Spec Kit synchronization.

- [x] T008 Author automated test suite `scratch/test_milestone39_effect_colors.js`:
  - Verify gradient anchor shifts with stroke starting position (location independence).
  - Verify stroke length and zoom independence (proportional color cycle).
  - Verify deterministic phase variation between consecutive strokes.
  - Verify zero-width vertical lines and single-point dots maintain non-zero gradient vector length.
  - Verify translation invariance (colors remain identical when points shift by $\Delta x, \Delta y$).
- [x] T009 Run test suite and production build verification:
  - Run `node scratch/test_milestone39_effect_colors.js` (must pass 100%).
  - Run `npm run build` (must succeed with 0 errors).
- [x] T010 Update Master Plan (`Plan.md`):
  - Add Milestone 39 to Section 3.
  - Record REA Module 917068 / 133066 details in Section 2 Evidence Registry.
  - Update Section 4 Session Handoff Tracker.
