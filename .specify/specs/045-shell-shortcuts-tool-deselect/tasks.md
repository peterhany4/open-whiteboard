---
description: "Task checklist for Milestone 45: Shell UX, Shortcuts Guide & Tool-Switch Deselection"
---

# Tasks: Milestone 45 — Shell UX, Shortcuts Guide & Tool-Switch Deselection

**Input**: Design documents from `.specify/specs/045-shell-shortcuts-tool-deselect/`  
**Prerequisites**: `spec.md`, `plan.md`  
**Target Files**:
- `src/assets/icons/GitHubIcon.tsx`
- `src/assets/icons/index.ts`
- `src/components/home/BoardGalleryHeader.tsx`
- `src/tools/ShortcutEngine.ts`
- `src/components/header/TopBar.tsx`
- `src/store/inkingStore.ts`
- `scratch/test_milestone45_shell_shortcuts_deselect.js`
- `Plan.md`

---

## Phase 1: Board Picker GitHub Icon & Shortcuts Catalog

- [x] T001 Create `src/assets/icons/GitHubIcon.tsx` and export `GitHubIcon` from `src/assets/icons/index.ts`.
- [x] T002 Add external GitHub repo link (`https://github.com/peterhany4/open-whiteboard`) in `src/components/home/BoardGalleryHeader.tsx` with `target="_blank"`, `rel="noopener noreferrer"`, and `WebkitAppRegion: 'no-drag'`.
- [x] T003 Expand `src/tools/ShortcutEngine.ts` with `getShortcutCatalog()` covering all implemented keyboard shortcuts and canvas gestures (including `Alt+W`, `Alt+X`, `Middle-Click+Drag`, `Alt+Drag` snap bypass, `Space+Drag`, `Right-Click+Drag`, `Ctrl+Wheel`, `Ctrl++/-`, `Ctrl+Z/Y/A/C/V/D`, `Delete/Backspace`, `Escape`, Ruler `Wheel`/`Shift+Wheel`) while preserving `getRegisteredShortcuts()` compatibility.

---

## Phase 2: TopBar Shortcuts Popover & Tool-Switch Deselection

- [x] T004 Add click-to-toggle Keyboard Shortcuts icon button and categorized Fluent Acrylic popover (`#wb-shortcuts-btn`, `#wb-shortcuts-popover`) in `src/components/header/TopBar.tsx` with outside-click and `Escape` dismissal.
- [x] T005 Update `inkingStore.selectTool(tool)` in `src/store/inkingStore.ts` to call `selectionStore.clearSelection()` when switching to `Pen1`–`Pen5`, `Highlighter`, `Laser`, `Eraser`, or `FreeformLasso`.

---

## Phase 3: Quality Gates, Automated Verification & Build

- [x] T006 Run `clean-code-guard` on all modified files in `src/`.
- [x] T007 Author `scratch/test_milestone45_shell_shortcuts_deselect.js` verifying `getShortcutCatalog()` completeness, `inkingStore.selectTool` auto-deselection across pen/drawing tools (and preservation on `Ruler`/`Select`), and `BoardGalleryHeader` GitHub repo URL; audit with `test-guard`.
- [x] T008 Execute `node scratch/test_milestone45_shell_shortcuts_deselect.js` and `node scratch/test_milestone38_copy_paste_altx.js` (100% pass).
- [x] T009 Execute `npm run build` (0 errors across renderer and electron).
- [x] T010 Update `Plan.md` checkboxes & Section 4, run `docs-guard`, and commit/push changes.
