# Implementation Plan: Shell UX, Shortcuts Guide & Tool-Switch Deselection

**Branch**: `045-shell-shortcuts-tool-deselect` | **Date**: 2026-12-15 | **Spec**: [.specify/specs/045-shell-shortcuts-tool-deselect/spec.md](file:///D:/Programming/whiteboard-REA/.specify/specs/045-shell-shortcuts-tool-deselect/spec.md)

---

## Summary

Milestone 45 delivers three high-impact shell UX improvements: a GitHub repository button in `BoardGalleryHeader`, a click-to-toggle Keyboard Shortcuts & Gestures guide popover in `TopBar`, and automatic deselection when switching to Pen or other drawing/erasing tools.

---

## Technical Architecture

### 1. GitHub Repository Icon (`src/assets/icons/GitHubIcon.tsx`, `src/components/home/BoardGalleryHeader.tsx`)
- Add `GitHubIcon` (`size?: number`, `color?: string`) to `src/assets/icons/GitHubIcon.tsx` and export from `src/assets/icons/index.ts`.
- Render an `<a href="https://github.com/peterhany4/open-whiteboard" target="_blank" rel="noopener noreferrer" title="Open GitHub Repository" aria-label="GitHub Repository">` inside `BoardGalleryHeader.tsx`'s right action bar (`WebkitAppRegion: 'no-drag'`).
- Electron compatibility is already handled by `electron/main.cts` (`setWindowOpenHandler` intercepts `https:` URLs and calls `shell.openExternal(url)`).

### 2. Categorized Shortcuts & Gestures Popover (`src/tools/ShortcutEngine.ts`, `src/components/header/TopBar.tsx`)
- **UX Design Choice (Click-to-Toggle Popover)**: Click-to-toggle (dismissed via outside-click or `Escape`) rather than hover-only so it works reliably on touch/stylus tablets and never obscures the canvas on accidental pointer pass-over.
- In `src/tools/ShortcutEngine.ts`:
  - Add `ShortcutCategory` (`'Tools' | 'Selection & Editing' | 'Canvas, Zoom & Ruler'`) and `getShortcutCatalog()` returning all verified keyboard shortcuts and pointer/wheel modifier gestures implemented across `ShortcutEngine.ts`, `CanvasViewport.tsx`, `SelectionOverlay.tsx`, and `RulerWidget.tsx`.
  - Keep `getRegisteredShortcuts()` backwards-compatible (or derive from the catalog) so existing Milestone 38 tests continue passing.
- In `src/components/header/TopBar.tsx`:
  - Add `isShortcutsOpen` state with outside-click listener (`shortcutsRef`) and `Escape` key closing.
  - Render a 32×32 Fluent icon button beside Export/Settings opening a `340px`-wide Fluent Acrylic popover listing each category and keycap badges.

### 3. Auto-Deselect on Tool Switch (`src/store/inkingStore.ts`)
- Import `selectionStore` from `./selectionStore` in `src/store/inkingStore.ts` (verified acyclic: `selectionStore.ts` does not import `inkingStore.ts`).
- In `inkingStore.selectTool(tool)`:
  ```ts
  const clearsSelection =
    tool.startsWith('Pen') ||
    tool === 'Highlighter' ||
    tool === 'Laser' ||
    tool === 'Eraser' ||
    tool === 'FreeformLasso';
  if (clearsSelection) {
    selectionStore.clearSelection();
  }
  ```
- Ensures both `InkToolbar` clicks and `ShortcutEngine` hotkeys clear selection consistently, while `Ruler` toggles (early return) and `Select` / `Hand` keep selection intact.
