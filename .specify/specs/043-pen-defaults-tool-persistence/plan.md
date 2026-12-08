# Implementation Plan: Updated Pen Defaults & Cross-Board Tool Preferences Persistence

**Branch**: `043-pen-defaults-tool-persistence` | **Date**: 2026-12-08 | **Spec**: [.specify/specs/043-pen-defaults-tool-persistence/spec.md](file:///D:/Programming/whiteboard-REA/.specify/specs/043-pen-defaults-tool-persistence/spec.md)

---

## Summary

Milestone 43 updates the default pen slots (`Pen1`–`Pen5`) to the requested palette and thickness level 3 (`4` px), and introduces safe, schema-validated `localStorage` persistence for pen and eraser preferences across all whiteboards without reintroducing cross-board session UI leaks.

---

## Technical Architecture

### 1. State Separation in `src/store/inkingStore.ts`

```
InkingState
 ├── Persistent Tool Preferences (saved in localStorage: 'openwhiteboard_inking_preferences_v1')
 │     ├── pens (Pen1..Pen5, PenEffect: color, thickness, arrowMode, effect, recentColors)
 │     ├── highlighter (color, thickness, opacity)
 │     ├── laser (color, thickness)
 │     └── eraser (mode: 'PointEraser' | 'StrokeEraser')
 │     (plus existing 'openwhiteboard_ink_with_touch' for inkWithTouch)
 │
 └── Ephemeral Board-Session UI State (NOT persisted; reset via resetSessionToolState())
       ├── selectedTool: 'Select'
       ├── lastSelectedPenSlot: 'Pen1' (or kept valid)
       ├── activePopover: null
       ├── isRulerActive: false
       └── clearCanvasSignal: 0
```

#### Key Implementation Details (`src/store/inkingStore.ts`)
1. **Milestone 43 Defaults (`createDefaultInkingState()`)**:
   - Helper factory returning fresh cloned defaults:
     - `Pen1`: `{ color: '#EC008C', thickness: 4, arrowMode: 'NoArrow', recentColors: ['#EC008C', '#914BB8', '#7EC400', '#3ECCFD'] }`
     - `Pen2`: `{ color: '#914BB8', thickness: 4, arrowMode: 'NoArrow', recentColors: ['#914BB8', '#EC008C', '#7EC400', '#3ECCFD'] }`
     - `Pen3`: `{ color: '#7EC400', thickness: 4, arrowMode: 'NoArrow', recentColors: ['#7EC400', '#EC008C', '#914BB8', '#3ECCFD'] }`
     - `Pen4`: `{ color: '#3ECCFD', thickness: 4, arrowMode: 'NoArrow', recentColors: ['#3ECCFD', '#EC008C', '#914BB8', '#7EC400'] }`
     - `Pen5`: `{ color: '#000000', thickness: 4, arrowMode: 'NoArrow', recentColors: ['#000000', '#EC008C', '#914BB8', '#3ECCFD'] }`
     - `PenEffect`: `{ color: '#AE198D', thickness: 2, arrowMode: 'NoArrow', effect: 'galaxy', recentColors: ['#AE198D', '#FF4E00', '#000000', '#3ECCFD'] }`
     - `eraser`: `{ mode: 'PointEraser' }`
2. **Schema-Validated Hydration (`loadPersistedPreferences(defaults)`)**:
   - Storage key: `INKING_PREFS_STORAGE_KEY = 'openwhiteboard_inking_preferences_v1'`.
   - Reads `window.localStorage.getItem(INKING_PREFS_STORAGE_KEY)` inside `try/catch`.
   - Validates every pen slot (`Pen1`..`Pen5`, `PenEffect`):
     - `color`: non-empty string, else default slot color.
     - `thickness`: finite number `> 0`, else default slot thickness (`4`).
     - `arrowMode`: `'NoArrow' | 'InkSingleArrow' | 'InkDoubleArrow'`, else `'NoArrow'`.
     - `effect`: `'rainbow' | 'galaxy' | undefined`.
     - `recentColors`: array of strings (max 4), else default `recentColors`.
   - Validates `eraser.mode`: `'PointEraser' | 'StrokeEraser'`, else `'PointEraser'`.
   - Validates `highlighter` and `laser` color/thickness/opacity with safe numeric/string guards.
3. **Immediate Write-Through (`persistPreferences(state)`)**:
   - Serializes `{ version: 1, pens, highlighter, laser, eraser }` to `localStorage` inside `try/catch` whenever any preference setter (`setPenThickness`, `setPenColor`, `setPenArrowMode`, `setHighlighterThickness`, `setHighlighterColor`, `setLaserThickness`, `setLaserColor`, `setEraserMode`) runs.
4. **Session Reset vs. Factory Reset**:
   - `resetSessionToolState()`: resets `selectedTool: 'Select'`, `activePopover: null`, `isRulerActive: false`, keeping persisted `pens`, `highlighter`, `laser`, `eraser`, and `inkWithTouch` untouched.
   - `resetToDefaults()`: restores `createDefaultInkingState()` and removes/updates `INKING_PREFS_STORAGE_KEY` in `localStorage`.
   - `reloadPersistedPreferences()`: re-hydrates `currentState` from `localStorage` (used by tests to simulate app restart).

### 2. Board Lifecycle Integration (`src/store/boardStore.ts`)
- Replace `inkingStore.resetToDefaults()` calls in `initialize()`, `createNewBoard()`, and `deleteBoard()` (`clearLoadedBoard()` / empty-gallery reset) with `inkingStore.resetSessionToolState()`.
- As a result, switching boards, creating new boards, or deleting all boards never erases the user's customized pen colors, thicknesses, or eraser mode, while every board still starts cleanly in `Select` mode with closed popovers and hidden ruler.

### 3. Toolbar Labels (`src/components/toolbar/InkToolbar.tsx`)
- Update `penSlots` tooltips in `src/components/toolbar/InkToolbar.tsx` to slot-based labels (`Pen 1 (Alt+W)`, `Pen 2`, `Pen 3`, `Pen 4`, `Pen 5`) so tooltips remain accurate regardless of the default or customized pen colors.
