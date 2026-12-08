---
description: "Task checklist for Milestone 42: Reliable Board Persistence & External Image Clipboard Paste Fix"
---

# Tasks: Milestone 42 — Reliable Board Persistence & External Image Clipboard Paste Fix

**Input**: Design documents from `.specify/specs/042-board-persistence-clipboard-fix/`  
**Prerequisites**: `spec.md`, `plan.md`  
**Target Files**:
- `electron/main.cts`
- `electron/preload.cts`
- `src/types/electron.d.ts`
- `src/store/boardStore.ts`
- `src/tools/ExportEngine.ts`
- `src/tools/clipboard.ts`
- `src/canvas/CanvasViewport.tsx`
- `scratch/test_milestone42_persistence_clipboard.js`
- `Plan.md`

---

## Phase 1: Electron Native Disk Board Persistence & Clipboard IPC

**Purpose**: Give the Electron desktop app crash-safe atomic JSON board storage in `userData/boards/` and reliable native clipboard read/write IPC.

- [x] T001 Add atomic board persistence IPC handlers in `electron/main.cts`:
  - Store boards under `path.join(app.getPath('userData'), 'boards')` with sanitized IDs (`<safeId>.json`) and a `_deleted.json` tombstone list.
  - Implement `ipcMain.handle('boards:list', ...)`: reads all board `.json` files (excluding `_deleted.json`) and returns `{ summaries, deletedIds }`.
  - Implement `ipcMain.handle('boards:get', (_e, id) => ...)`: reads and parses `<safeId>.json` or returns `null`.
  - Implement `ipcMain.handle('boards:save', (_e, record) => ...)`: writes `<safeId>.json.tmp` and atomically renames to `<safeId>.json`; removes `record.id` from `_deleted.json` if present.
  - Implement `ipcMain.on('boards:save-sync', (event, record) => ...)`: synchronous atomic write for `beforeunload` so closing the Electron window right after an edit never drops unsaved data.
  - Implement `ipcMain.handle('boards:delete', (_e, id) => ...)`: deletes `<safeId>.json` if it exists and adds `id` to `_deleted.json`.
- [x] T002 Add native clipboard IPC handlers in `electron/main.cts`:
  - Implement `ipcMain.handle('clipboard:write-text', (_e, text) => ...)` using Electron `clipboard.writeText(text)`.
  - Implement `ipcMain.handle('clipboard:read', async () => ...)` using Electron `clipboard.read()` and `clipboard.readText()`:
    - Return `{ text, imageDataUrl, imageMime }` where `imageDataUrl` extracts any `image/*` item from `clipboard.read()` (or copied local image file path via `text/uri-list` / `FileNameW` inside `try/catch` if the file exists and has an image extension).
- [x] T003 Expose new board and clipboard APIs in `electron/preload.cts` and `src/types/electron.d.ts`:
  - Add `listBoards`, `getBoard`, `saveBoard`, `saveBoardSync`, `deleteBoard`, `readClipboard`, and `writeClipboardText` to `ElectronAPI` interface and `contextBridge.exposeInMainWorld('electronAPI', ...)`.

---

## Phase 2: Durable Multi-Backend Board Storage & Race-Free `BoardStore` (`src/store/boardStore.ts`, `src/tools/ExportEngine.ts`)

**Purpose**: Eliminate IndexedDB transaction/fallback/split-brain bugs, thumbnail hangs, and concurrency races so saved boards never disappear or resurrect.

- [x] T004 Harden `ExportEngine.generateThumbnail` image loading in `src/tools/ExportEngine.ts`:
  - Add a bounded timeout (e.g., `2000ms`) to `loadImage(src, timeoutMs)` so a stalled/corrupt image cannot hang `flushSave()`.
- [x] T005 Fix IndexedDB transaction commit & connection lifecycle in `BoardStorage` (`src/store/boardStore.ts`):
  - Await `tx.oncomplete` (not `req.onsuccess`) and handle `tx.onerror` / `tx.onabort` for `saveBoard`, `deleteBoard`, and `tryMigrateLegacy`.
  - Always `await` promises inside `try/catch` blocks so IndexedDB failures reliably fall back instead of bypassing `catch`.
  - In `getDB()`, reset `this.dbPromise = null` on `req.onerror`, `req.onblocked`, `db.onclose`, and `db.onversionchange`.
- [x] T006 Implement unified cross-store reconciliation & deletion tombstones in `BoardStorage` (`src/store/boardStore.ts`):
  - Maintain deletion tombstones in `localStorage` (`whiteboard:deleted_boards`) and Electron `_deleted.json` so deleted boards stay deleted across all backends.
  - In `getAllSummaries()` and `getBoard(id)`, collect records from all available backends (Electron IPC disk, IndexedDB, `LOCALSTORAGE_LIST_KEY`, plus scanning all `whiteboard:board:*` keys in `localStorage`), filter out tombstoned IDs, keep the version with the newest `updatedAt`, and backfill missing/newer records into primary stores.
  - In `saveBoard(board)`, clear any tombstone for `board.id`, save to Electron disk (if available) + IndexedDB + best-effort `localStorage` mirror (updating `LOCALSTORAGE_LIST_KEY` without throwing on `QuotaExceededError`).
  - In `deleteBoard(id)`, add `id` to tombstones and remove from Electron disk, IndexedDB, and `localStorage`.
- [x] T007 Eliminate `BoardStore` save races, transition desyncs, and `beforeunload` loss (`src/store/boardStore.ts`):
  - Add a save serialization queue (`saveQueue`) in `BoardStore` so overlapping `flushSave()` calls execute strictly in order.
  - Track `isTransitioning` during `initialize()`, `openBoard()`, `createNewBoard()`, and `importBoard()` so `scheduleAutoSave()` ignores store notifications emitted while swapping `sceneStore` / `canvasStore` / `rulerEngine` before `activeBoardId` updates.
  - Guard `flushSave()` against writing a board that was deleted (`inFlightDeletedIds`) or whose `activeBoardId` changed while `generateThumbnail()` was awaiting, and wrap `ExportEngine.generateThumbnail()` in `try/catch` with `''` fallback.
  - In `deleteBoard(id)`, cancel `autoSaveTimer` before deleting so a pending debounce cannot re-save the deleted board.
  - In `beforeunload`, call `window.electronAPI?.saveBoardSync(...)` when in Electron, AND update `LOCALSTORAGE_LIST_KEY` alongside `LOCALSTORAGE_PREFIX + id` in `localStorage`.

---

## Phase 3: Fix Clipboard Paste Priority & In-Memory Buffer Invalidation (`src/tools/clipboard.ts`, `src/canvas/CanvasViewport.tsx`)

**Purpose**: Ensure copying pen strokes/canvas objects via the Copy button or `Ctrl+C` never blocks pasting external photos or text afterward.

- [x] T008 Refactor `src/tools/clipboard.ts` to extract shared image insertion helper and track system clipboard sync:
  - Extract shared helper `pasteImageDataUrl(dataUrl: string, fileName?: string, worldPos?: { x: number; y: number }): Promise<string | null>` and reuse it inside `pasteImageBlob` to avoid code duplication.
  - Export `clearInMemoryClipboardBuffer()` to reset `inMemoryClipboardBuffer = null` and `consecutivePasteStep = 1`.
  - Track `lastSystemClipboardWriteOk` (and `lastKnownForeignTextOnFailedWrite`) inside `copyEntitiesToClipboard()` using Electron `writeClipboardText` (if available) and `navigator.clipboard.writeText`.
- [x] T009 Fix `executeUniversalPaste()` and `getClipboardEntities()` priority order in `src/tools/clipboard.ts`:
  - Read system clipboard (Electron `window.electronAPI?.readClipboard()` and/or `navigator.clipboard.readText()` + `navigator.clipboard.read()`) BEFORE consulting `inMemoryClipboardBuffer`.
  - Priority 1: `open-whiteboard-entities` JSON text -> `pasteEntities(payload.entities)`.
  - Priority 2: System clipboard image (`imageDataUrl` or `image/*` Blob) -> `clearInMemoryClipboardBuffer()`, then `pasteImageDataUrl` / `pasteImageBlob`.
  - Priority 3: External non-empty `text/plain` (when `lastSystemClipboardWriteOk === true` or different from `lastKnownForeignTextOnFailedWrite`) -> `clearInMemoryClipboardBuffer()`, then `pastePlainText(text.trim())`.
  - Priority 4: Only when system clipboard has no JSON, no image, and no fresh external text (e.g., permission denied / empty after failed write) -> fall back to `inMemoryClipboardBuffer`.
  - Update `getClipboardEntities()` so if system clipboard contains an image or newer external text, it clears `inMemoryClipboardBuffer` and returns `null` rather than returning stale pen strokes.
- [x] T010 Align `CanvasViewport.tsx` `handlePaste(e: ClipboardEvent)` with unified priority:
  - Check `parseClipboardPayload(clipboardText)` -> `pasteEntities`.
  - Check `e.clipboardData?.items` AND `e.clipboardData?.files` for `image/*` -> call `clearInMemoryClipboardBuffer()` and `pasteImageBlob(file)`.
  - Check external non-empty `clipboardText` -> call `clearInMemoryClipboardBuffer()` and `pastePlainText(clipboardText.trim())` BEFORE falling back to `getInMemoryClipboardBuffer()`.
  - Only fall back to `getInMemoryClipboardBuffer()` if `e.clipboardData` had no payload, image, or text.

---

## Phase 4: Quality Gates, Automated Verification & Build

**Purpose**: Run clean-code-guard, test-guard, automated test suite, production build, and Git synchronization.

- [x] T011 Run `clean-code-guard` on all modified files in `src/` and `electron/`.
- [x] T012 Author automated test suite `scratch/test_milestone42_persistence_clipboard.js` (and TS helper if bundled via Vite like `scratch/test_milestone38_copy_paste_altx.js`) verifying:
  1. IndexedDB + `localStorage` + Electron IPC reconciliation: boards written only to `localStorage` (including `beforeunload` without `whiteboard:board_ids`) or Electron disk appear in `getAllSummaries()`, newest `updatedAt` wins.
  2. Transient IndexedDB failure recovery (`dbPromise` not permanently poisoned) and `saveBoard` awaiting `tx.oncomplete`.
  3. Deletion tombstones prevent deleted boards from reappearing from secondary stores, and `deleteBoard` cancels pending `autoSaveTimer`.
  4. `openBoard` / `createNewBoard` transitions do not trigger spurious `scheduleAutoSave` on the previous board, and stalled thumbnail images time out cleanly without blocking board saves.
  5. Clipboard scenario: copy pen stroke (`copySelectedToClipboard`), then paste external `image/png` (`executeUniversalPaste`) -> pastes `ImageEntity` (NOT pen stroke!) and clears `inMemoryClipboardBuffer`.
  6. Clipboard scenario: copy pen stroke, then system clipboard has BOTH `image/png` and `text/plain` URL -> pastes `ImageEntity` (image prioritized over plain text).
  7. Clipboard scenario: copy pen stroke, then copy external plain text -> pastes `TextEntity` and clears `inMemoryClipboardBuffer`.
  8. Clipboard fallback scenario: copy pen stroke when `navigator.clipboard.writeText` fails (`lastSystemClipboardWriteOk = false`), then paste -> `inMemoryClipboardBuffer` fallback pastes pen stroke; and re-run `node scratch/test_milestone38_copy_paste_altx.js` to confirm zero regressions.
- [x] T013 Run `test-guard` on the Milestone 42 test suite and execute `node scratch/test_milestone42_persistence_clipboard.js` and `node scratch/test_milestone38_copy_paste_altx.js` (100% pass).
- [x] T014 Execute `npm run build` (0 TypeScript/lint errors across renderer and electron).
- [x] T015 Update `Plan.md` checkboxes and Section 4 (Session Handoff Tracker), run `docs-guard`, and commit/push changes.

---

## Phase 5: Prevent Deleted / Stale Canvas State From Overwriting Existing Boards (Regression Fix)

**Root Cause Found in Manual Testing**:
When the user creates new boards (`b1`, `b2`) after an existing board (`b0`), returns to Gallery (`b2` remains `activeBoardId` and `sceneStore` still holds `b2`'s entities), and deletes `b2` then `b1` from the Gallery:
1. `BoardStore.deleteBoard()` (`src/store/boardStore.ts`) reassigns `activeBoardId` to `remaining[0].id` (`b0`) when `wasActive` is true, **without clearing `sceneStore` or tracking which board is loaded**.
2. Clicking `b0` invokes `openBoard(b0)`, which unconditionally calls `await this.flushSave()` *before* loading `b0`.
3. `captureSnapshot()` serializes `sceneStore` (still containing the deleted `b2`'s entities and title) under `activeBoardId = b0`, **overwriting `b0`** on disk, IndexedDB, and `localStorage` before `storage.getBoard(b0)` is read.

- [x] T016 Track `loadedBoardId` and harden state transitions in `src/store/boardStore.ts`:
  - Add `private loadedBoardId: string | null = null` to `BoardStore`, updated strictly when `sceneStore.loadEntities(...)` actually loads a board (`initialize`, `createNewBoard`, `importBoard`, `openBoard`), and cleared (`null`) when clearing the canvas.
  - In `captureSnapshot()`: refuse to snapshot (`return null`) unless `boardId` is non-null, `this.loadedBoardId === boardId`, and `!this.inFlightDeletedIds.has(boardId)`. Also apply the `this.loadedBoardId === this.state.activeBoardId` guard inside `beforeunload`.
  - In `openBoard()`, `createNewBoard()`, and `importBoard()`: only call `await this.flushSave()` when `this.state.currentView === 'board'`; otherwise `await this.saveQueue` so any prior background save finishes without flushing stale gallery canvas state.
  - In `deleteBoard(id)`: whenever `wasActive || this.loadedBoardId === id`, clear `this.loadedBoardId = null`, reset canvas stores (`sceneStore.loadEntities([])`, `canvasStore.setBoardTitle('Untitled whiteboard')`, `canvasStore.setCamera(...)`, `rulerEngine.reset(...)`, `historyManager.clear()`, `selectionStore.clearSelection()`) inside `runTransition()`, and in Gallery view set `activeBoardId: null` (updating only `LAST_ACTIVE_KEY` if needed) instead of pointing `activeBoardId` at `remaining[0].id`.
- [x] T017 Add regression test in `scratch/verify_m42_persistence_clipboard.ts` (executed via `node scratch/test_milestone42_persistence_clipboard.js`):
  - Create/save `b0` with its own distinct note (`"Original Board 0"`), create `b1` and `b2` with distinct notes, navigate to `'gallery'`, delete `b2` and `b1`, then call `openBoard(b0)`.
  - Assert `b0` still contains `"Original Board 0"` (title and entities intact across Electron disk, IndexedDB, `localStorage`, and `sceneStore`) and was NOT overwritten with `b2`'s or `b1`'s contents.
  - Also test deleting `b2`/`b1` in gallery and then calling `createNewBoard('b3')` — assert `b0` remains untouched.
- [x] T018 Run `clean-code-guard`, `test-guard`, `node scratch/test_milestone42_persistence_clipboard.js`, `node scratch/test_milestone38_copy_paste_altx.js`, and `npm run build`; update `Plan.md` and commit/push.
