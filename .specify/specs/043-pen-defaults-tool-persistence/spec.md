# Feature Specification: Updated Pen Defaults & Cross-Board Tool Preferences Persistence

**Feature Branch**: `043-pen-defaults-tool-persistence`  
**Created**: 2026-12-08  
**Status**: Ready for Implementation  
**Input**: User request:
- Pen 1 default color: `#EC008C`
- Pen 2 default color: `#914BB8`
- Pen 3 default color: `#7EC400`
- Pen 4 default color: `#3ECCFD`
- Pen 5 default color: `#000000`
- Default thickness for Pen 1–5: level 3 (`4` px in `PEN_THICKNESSES = [1, 2, 4, 6, 8, 12]`)
- Persist customized pen colors, pen thicknesses, arrow modes, effects, and eraser mode (`PointEraser` / `StrokeEraser`) across all whiteboards (existing and newly created) and app restarts, while avoiding the cross-board session contamination bugs that previously caused `resetToDefaults()` to be added in Milestone 24.3.

---

## Historical Context & Why Previous Reset Logic Caused Issues

In Milestone 24.3 (`Plan.md`), `inkingStore.resetToDefaults()` was introduced and invoked inside `boardStore.initialize()`, `boardStore.createNewBoard()`, and `boardStore.deleteBoard()`. That fixed transient board-UI leakage (`selectedTool` remaining on Eraser/Pen, `activePopover` staying open, `isRulerActive` staying on), **but** it also wiped user-configured pen colors, thicknesses, and eraser mode (`PointEraser` / `StrokeEraser`) every time a new board was created or all boards were cleared.

By strictly separating:
1. **Persistent User Tool Preferences** (`pens` slots, `eraser.mode`, `highlighter`, `laser`, `inkWithTouch`) stored under `localStorage` (`openwhiteboard_inking_preferences_v1` + existing `openwhiteboard_ink_with_touch`), from
2. **Ephemeral Board Session UI State** (`selectedTool: 'Select'`, `activePopover: null`, `isRulerActive: false`, `clearCanvasSignal`), reset cleanly via `inkingStore.resetSessionToolState()`,

users keep their customized pens and eraser mode globally across every whiteboard and restart, while every board still opens cleanly in Select mode with closed popovers and hidden ruler.

---

## User Scenarios & Testing

### User Story 1 — Updated Default Colors & Level-3 Thickness for Pens 1–5 (Priority: P1)
As a user opening Open Whiteboard with no prior saved pen preferences, I want Pens 1–5 to default to `#EC008C`, `#914BB8`, `#7EC400`, `#3ECCFD`, and `#000000` at thickness level 3 (`4` px).

**Acceptance Scenarios**:
1. **Given** a fresh profile (no `openwhiteboard_inking_preferences_v1` in `localStorage`), **When** `inkingStore` initializes, **Then**:
   - `Pen1`: `color === '#EC008C'`, `thickness === 4`
   - `Pen2`: `color === '#914BB8'`, `thickness === 4`
   - `Pen3`: `color === '#7EC400'`, `thickness === 4`
   - `Pen4`: `color === '#3ECCFD'`, `thickness === 4`
   - `Pen5`: `color === '#000000'`, `thickness === 4`
2. **Given** the InkToolbar renders Pens 1–5, **When** hovering each pen button, **Then** tooltips reflect slot names (`Pen 1 (Alt+W)`, `Pen 2`, `Pen 3`, `Pen 4`, `Pen 5`) rather than outdated hardcoded color names.

---

### User Story 2 — Global Cross-Board Persistence of Pen & Eraser Settings (Priority: P1)
As a user customizing a pen's color, thickness, effect, arrow mode, or switching the Eraser mode (`PointEraser` vs. `StrokeEraser`), I want those settings saved immediately and applied across all existing boards, newly created boards, and future app launches.

**Acceptance Scenarios**:
1. **Given** the user changes `Pen1` color (solid, custom hex, or Rainbow/Galaxy effect), `Pen2` thickness, `Pen3` arrow mode, or switches Eraser mode to `StrokeEraser`, **When** the user creates a new board (`boardStore.createNewBoard()`), opens another board (`boardStore.openBoard()`), or deletes all boards (`boardStore.deleteBoard()`), **Then** the customized pen settings and eraser mode remain intact.
2. **Given** the user closes and reopens the app (simulated by reloading preferences from `localStorage` into a fresh store state), **When** `inkingStore` hydrates, **Then** all customized pen colors, thicknesses, effects, arrow modes, recent colors, highlighter/laser settings, and eraser mode are restored.
3. **Given** the user had `'Eraser'` selected or a popover open on Board A, **When** creating or opening Board B, **Then** `selectedTool` resets to `'Select'`, `activePopover` resets to `null`, and `isRulerActive` resets to `false` without altering saved pen or eraser preferences.
4. **Given** corrupted, partial, or invalid JSON in `openwhiteboard_inking_preferences_v1`, **When** `inkingStore` loads preferences, **Then** invalid fields safely fall back to Milestone 43 defaults without throwing or leaving any `PenSlot` undefined.

---

## Requirements

- **FR-001**: Update `initialInkingState` defaults in `src/store/inkingStore.ts` to:
  - `Pen1`: `#EC008C`, `thickness: 4`
  - `Pen2`: `#914BB8`, `thickness: 4`
  - `Pen3`: `#7EC400`, `thickness: 4`
  - `Pen4`: `#3ECCFD`, `thickness: 4`
  - `Pen5`: `#000000`, `thickness: 4`
- **FR-002**: Persist user tool preferences (`pens`, `highlighter`, `laser`, `eraser.mode`) to `localStorage` under `openwhiteboard_inking_preferences_v1` immediately on every setter mutation (`setPenColor`, `setPenThickness`, `setPenArrowMode`, `setHighlighterColor`, `setHighlighterThickness`, `setLaserColor`, `setLaserThickness`, `setEraserMode`).
- **FR-003**: Hydrate and validate persisted preferences safely on module initialization (and via an exported `reloadPersistedPreferences()` helper for testability), falling back per-field on missing/invalid values.
- **FR-004**: Add `inkingStore.resetSessionToolState()` to reset only ephemeral UI state (`selectedTool: 'Select'`, `activePopover: null`, `isRulerActive: false`), and update `src/store/boardStore.ts` (`initialize`, `createNewBoard`, `deleteBoard`) to call `inkingStore.resetSessionToolState()` instead of `inkingStore.resetToDefaults()`.
- **FR-005**: Keep `inkingStore.resetToDefaults()` for explicit full factory reset (restoring Milestone 43 defaults and clearing/updating persisted preferences).
- **FR-006**: Update `penSlots` tooltips in `src/components/toolbar/InkToolbar.tsx` to slot-based labels (`Pen 1 (Alt+W)`, `Pen 2`, `Pen 3`, `Pen 4`, `Pen 5`).
