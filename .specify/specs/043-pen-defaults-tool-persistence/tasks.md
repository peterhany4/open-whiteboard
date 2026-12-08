---
description: "Task checklist for Milestone 43: Updated Pen Defaults & Cross-Board Tool Preferences Persistence"
---

# Tasks: Milestone 43 — Updated Pen Defaults & Cross-Board Tool Preferences Persistence

**Input**: Design documents from `.specify/specs/043-pen-defaults-tool-persistence/`  
**Prerequisites**: `spec.md`, `plan.md`  
**Target Files**:
- `src/store/inkingStore.ts`
- `src/store/boardStore.ts`
- `src/components/toolbar/InkToolbar.tsx`
- `scratch/test_milestone43_pen_defaults_persistence.js`
- `scratch/verify_m43_pen_defaults_persistence.ts`
- `Plan.md`

---

## Phase 1: Pen Defaults & Schema-Validated Tool Preference Persistence (`src/store/inkingStore.ts`)

- [x] T001 Update `initialInkingState` / `createDefaultInkingState()` in `src/store/inkingStore.ts`:
  - Set `Pen1` to `color: '#EC008C'`, `thickness: 4`, `arrowMode: 'NoArrow'`.
  - Set `Pen2` to `color: '#914BB8'`, `thickness: 4`, `arrowMode: 'NoArrow'`.
  - Set `Pen3` to `color: '#7EC400'`, `thickness: 4`, `arrowMode: 'NoArrow'`.
  - Set `Pen4` to `color: '#3ECCFD'`, `thickness: 4`, `arrowMode: 'NoArrow'`.
  - Set `Pen5` to `color: '#000000'`, `thickness: 4`, `arrowMode: 'NoArrow'`.
  - Keep `PEN_THICKNESSES = [1, 2, 4, 6, 8, 12]` (level 3 = `4`).
- [x] T002 Implement `localStorage` persistence & safe hydration in `src/store/inkingStore.ts`:
  - Add `INKING_PREFS_STORAGE_KEY = 'openwhiteboard_inking_preferences_v1'`.
  - Implement `loadPersistedPreferences(baseState)` with strict per-field validation for `pens` (`Pen1`–`Pen5`, `PenEffect`), `highlighter`, `laser`, and `eraser.mode` (`'PointEraser' | 'StrokeEraser'`), safely ignoring corrupt JSON or invalid fields.
  - Implement `persistPreferences(state)` (called in `setPenThickness`, `setPenColor`, `setPenArrowMode`, `setHighlighterThickness`, `setHighlighterColor`, `setLaserThickness`, `setLaserColor`, `setEraserMode`).
  - Export `reloadPersistedPreferences()` on `inkingStore` for deterministic reload verification.
- [x] T003 Separate ephemeral session UI reset from factory preference reset in `src/store/inkingStore.ts`:
  - Add `resetSessionToolState()` on `inkingStore` resetting only `selectedTool: 'Select'`, `activePopover: null`, `isRulerActive: false` while preserving user tool preferences.
  - Keep `resetToDefaults()` for explicit factory resets (restoring defaults and clearing `INKING_PREFS_STORAGE_KEY`).

---

## Phase 2: Board Lifecycle & Toolbar Integration (`src/store/boardStore.ts`, `src/components/toolbar/InkToolbar.tsx`)

- [x] T004 Update `src/store/boardStore.ts` to preserve user pen/eraser preferences across boards:
  - Replace `inkingStore.resetToDefaults()` calls in `initialize()`, `createNewBoard()`, and `deleteBoard()` with `inkingStore.resetSessionToolState()`.
  - Verify `openBoard()` and `importBoard()` continue resetting ephemeral session tool state (`Select`, closed popovers, board-scoped ruler) without touching saved pen/eraser preferences.
- [x] T005 Update `penSlots` tooltips in `src/components/toolbar/InkToolbar.tsx`:
  - Replace hardcoded color labels (`'Black Pen (Alt+W)'`, `'Red Pen'`, etc.) with slot-based labels (`'Pen 1 (Alt+W)'`, `'Pen 2'`, `'Pen 3'`, `'Pen 4'`, `'Pen 5'`).

---

## Phase 3: Quality Gates, Automated Verification & Build

- [x] T006 Run `clean-code-guard` on all modified files in `src/`.
- [x] T007 Author automated test suite `scratch/test_milestone43_pen_defaults_persistence.js` + `scratch/verify_m43_pen_defaults_persistence.ts` verifying:
  1. Fresh defaults: `Pen1..Pen5` colors (`#EC008C`, `#914BB8`, `#7EC400`, `#3ECCFD`, `#000000`) and thickness `4` (level 3), `eraser.mode === 'PointEraser'`.
  2. Mutating pen colors (preset, custom hex, Rainbow/Galaxy effect), thicknesses, arrow modes, and eraser mode (`StrokeEraser` / `PointEraser`) persists immediately to `localStorage`.
  3. Creating a new board (`createNewBoard`), opening another board (`openBoard`), and deleting all boards (`deleteBoard`) preserves all customized pen & eraser settings while resetting ephemeral `selectedTool` to `'Select'`, `activePopover` to `null`, and `isRulerActive` to `false`.
  4. Simulating app restart (`reloadPersistedPreferences()`) restores all saved pen and eraser settings.
  5. Corrupt/partial `localStorage` payloads fall back safely per-field to Milestone 43 defaults without crashing.
  6. `resetToDefaults()` explicitly restores factory defaults and clears persisted overrides.
- [x] T008 Run `test-guard` on the Milestone 43 test suite and execute `node scratch/test_milestone43_pen_defaults_persistence.js`, `node scratch/test_milestone42_persistence_clipboard.js`, and `node scratch/test_milestone38_copy_paste_altx.js` (100% pass).
- [x] T009 Execute `npm run build` (0 errors across renderer and electron).
- [x] T010 Update `Plan.md` checkboxes and Section 4, run `docs-guard`, and commit/push changes.
