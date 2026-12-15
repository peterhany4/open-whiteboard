# Feature Specification: Shell UX, Shortcuts Guide & Tool-Switch Deselection

**Feature Branch**: `045-shell-shortcuts-tool-deselect`  
**Created**: 2026-12-15  
**Status**: Planned (Ready for Implementation)

---

## User Scenarios & Testing

### User Story 1 — GitHub Repository Link in Board Picker Header (Priority: P1)
As a user on the Whiteboard Picker (`BoardGallery`), I want a GitHub icon button in the header linking directly to `https://github.com/peterhany4/open-whiteboard` so I can inspect the repository, releases, or file issues from both the web app and the Electron desktop app.

**Acceptance Scenarios**:
1. **Given** the user is viewing `BoardGalleryHeader`, **When** clicking the GitHub icon button, **Then** `https://github.com/peterhany4/open-whiteboard` opens externally (`target="_blank" rel="noopener noreferrer"`, routed through Electron's `setWindowOpenHandler` → `shell.openExternal(url)` on desktop).

### User Story 2 — Interactive Keyboard Shortcuts & Gestures Guide (Priority: P1)
As a user inside an active whiteboard, I want an icon in the header that opens a complete reference of every keyboard shortcut and canvas modifier gesture (pen, eraser, zoom, pan, alignment bypass `Alt+Drag`, etc.) when clicked.

**Acceptance Scenarios**:
1. **Given** the user is in the whiteboard editor (`TopBar`), **When** clicking the Keyboard Shortcuts button, **Then** a categorized Fluent Acrylic popover opens displaying all implemented shortcuts and canvas gestures (Tools, Selection & Editing, Canvas / Zoom / Ruler).
2. **Given** the popover is open, **When** clicking outside or pressing `Escape`, **Then** the popover closes cleanly without side effects.

### User Story 3 — Auto-Deselect Active Selection When Switching to Pen / Drawing Tools (Priority: P1)
As a user with one or more canvas objects selected, when I click a Pen slot (or Highlighter, Laser, Eraser, Lasso) in the toolbar, I want the active selection cleared immediately so the selection bounding box and floating context bar do not stay overlaid on the canvas.

**Acceptance Scenarios**:
1. **Given** an entity is selected (`selectionStore.getSelectedCount() > 0`), **When** the user switches to `Pen1`–`Pen5`, `Highlighter`, `Laser`, `Eraser`, or `FreeformLasso` via `InkToolbar` or `ShortcutEngine`, **Then** `selectionStore.getSelectedCount()` becomes `0`.
2. **Given** an entity is selected, **When** toggling `Ruler` or switching to `Select`, **Then** the selection state is not cleared unexpectedly.

---

## Requirements

- **FR-001**: Create `GitHubIcon` in `src/assets/icons/GitHubIcon.tsx` (exported from `src/assets/icons/index.ts`) and add an external repo link (`https://github.com/peterhany4/open-whiteboard`) in `src/components/home/BoardGalleryHeader.tsx` with `WebkitAppRegion: 'no-drag'`.
- **FR-002**: Expand `ShortcutEngine` (`src/tools/ShortcutEngine.ts`) to expose a complete categorized catalog (`getShortcutCatalog()`) covering all implemented shortcuts and pointer gestures (including `Alt+Drag` to move objects without alignment snapping, `Space+Drag` / `Right-Click+Drag`, `Ctrl+Wheel`, `Middle-Click+Drag` quick erase, Ruler `Wheel` / `Shift+Wheel`, `Alt+W`, `Alt+X`, `Ctrl+Z/Y/A/C/V/D`, `Delete/Backspace`, `Escape`).
- **FR-003**: Add a click-to-toggle Keyboard Shortcuts button & popover in `src/components/header/TopBar.tsx` with outside-click and `Escape` dismissal.
- **FR-004**: Update `inkingStore.selectTool(tool)` in `src/store/inkingStore.ts` to call `selectionStore.clearSelection()` whenever `tool` is an inking, erasing, or lasso tool (`Pen1`–`Pen5`, `Highlighter`, `Laser`, `Eraser`, `FreeformLasso`).
