# Feature Specification: Reliable Board Persistence & External Image Clipboard Paste Fix

**Feature Branch**: `042-board-persistence-clipboard-fix`  
**Created**: 2026-12-08  
**Status**: Ready for Implementation  
**Input**: User bug reports:
1. *"boards are saved but sometimes i find them disappear in a way i don't understand. they might appear again or never. i want you to identify the issue to fix it."*
2. *"i also noticed an issue with copy and pase images on the board, especially if i copied a word i wrote with a pen using the copy button and then i try to pase a photo, it does not allow me to pase it, and it keeps pasting the words."*

---

## Root Cause Diagnosis

### Issue 1: Saved Boards Disappearing, Reappearing, or Being Lost (`src/store/boardStore.ts`, `src/tools/ExportEngine.ts`, `electron/main.cts`)
Codebase audit of `BoardStorage` and `BoardStore` in `src/store/boardStore.ts` identified seven concrete defects causing boards to disappear intermittently or permanently:
1. **Uncommitted IndexedDB Writes & Broken Fallback (`saveBoard` / `deleteBoard`)**: `BoardStorage.saveBoard` and `BoardStorage.deleteBoard` resolve on `req.onsuccess` rather than `tx.oncomplete`, so closing/reloading before disk commit drops writes. Additionally, both methods `return new Promise(...)` without `await` inside `try/catch`, meaning rejected IndexedDB promises bypass the `localStorage` fallback.
2. **Poisoned `dbPromise` Cache (`getDB`)**: `BoardStorage.getDB` caches `this.dbPromise` forever even if `indexedDB.open` fails once, and does not handle `onblocked`, `db.onclose`, or `db.onversionchange`.
3. **IndexedDB vs. `localStorage` Split-Brain**:
   - `beforeunload` writes only to `localStorage` under `whiteboard:board:<id>` without updating `whiteboard:board_ids` (`LOCALSTORAGE_LIST_KEY`) or IndexedDB.
   - `getAllSummaries()` reads *only* IndexedDB if IndexedDB succeeds (hiding boards saved to `localStorage`), and *only* `LOCALSTORAGE_LIST_KEY` if IndexedDB fails (hiding IndexedDB boards and ignoring orphaned `whiteboard:board:*` entries). Whenever IndexedDB transiently fails or recovers between sessions, boards vanish and older boards reappear.
   - `localStorage` (~5 MB origin cap) silently drops large boards (images/PDFs) via `QuotaExceededError`.
4. **No Electron Filesystem Board Persistence**: In Electron desktop mode, boards are stored only in Chromium IndexedDB/`localStorage` rather than durable JSON files under `app.getPath('userData')`, leaving them vulnerable to origin differences (`localhost` vs `file://`), cache clears, and abrupt window close.
5. **`flushSave()` Concurrency Race & Thumbnail Hang**: Overlapping `flushSave()` calls have no serialization mutex, can overwrite newer saves, can resurrect a deleted board if `deleteBoard()` runs mid-flush, and can hang before saving if `ExportEngine.generateThumbnail()` waits indefinitely on a stalled `loadImage()` call.
6. **Active Board ID Desync During Transitions**: `openBoard()` and `createNewBoard()` call `sceneStore.loadEntities(...)` and `canvasStore.setBoardTitle(...)` before updating `activeBoardId`, which triggers `scheduleAutoSave()` for the *previous* board while the scene is already swapped/cleared.
7. **Pending Auto-Save Timer on Delete**: `deleteBoard()` does not cancel `autoSaveTimer` for the deleted board before deleting from storage, allowing a pending timer to re-save the deleted board.

### Issue 2: Copying Pen Strokes Blocks Pasting Photos (`src/tools/clipboard.ts`, `src/tools/ShortcutEngine.ts`, `src/canvas/CanvasViewport.tsx`)
1. When the user selects pen strokes and clicks the Copy button (`#wb-context-copy` in `SelectionOverlay.tsx` calling `copySelectedToClipboard()`), `copyEntitiesToClipboard()` stores the strokes in `inMemoryClipboardBuffer` and writes `open-whiteboard-entities` JSON to `navigator.clipboard.writeText`.
2. When the user later copies a photo externally (e.g., Snipping Tool, browser "Copy image", Photos app, Windows Explorer) and presses `Ctrl+V` on the board, `ShortcutEngine.ts` intercepts `Ctrl+V` (`e.preventDefault()`) and calls `executeUniversalPaste()`.
3. `executeUniversalPaste()` calls `getClipboardEntities()` first. `getClipboardEntities()` calls `navigator.clipboard.readText()`, receives `""` (or an error because the clipboard holds an image, not text), fails `parseClipboardPayload`, and **unconditionally returns `inMemoryClipboardBuffer`** (the pen strokes).
4. Consequently, `executeUniversalPaste()` pastes the old pen strokes and returns `true`, never reaching `navigator.clipboard.read()` for image blobs, and never invalidating `inMemoryClipboardBuffer`.
5. `CanvasViewport.tsx`'s `handlePaste(e: ClipboardEvent)` also checks `getClipboardEntities()` before external plain text (`pastePlainText`) and does not check `e.clipboardData.files` or clear `inMemoryClipboardBuffer` when external images/text are pasted.

---

## User Scenarios & Testing

### User Story 1 — Durable Multi-Backend Board Persistence & Reconciliation (Priority: P1)
As a user creating and editing whiteboards in Electron desktop or the browser, I want every created, renamed, duplicated, and edited board to remain reliably saved across reloads, rapid window closes, and restarts—never disappearing or randomly reverting to older boards.

**Independent Test**:
1. Create a board, draw strokes/add images, rename it, and close/reload immediately (within `< 1200ms` before auto-save debounce).
2. Reopen the app/gallery and verify the board and its latest edits are present.
3. Simulate IndexedDB failure, `beforeunload`-only `localStorage` writes, and Electron disk persistence (`userData/boards/*.json`), and verify `getAllSummaries()` reconciles all stores by `updatedAt` without hiding boards, and `deleteBoard()` removes the board across all stores with a deletion tombstone so it does not reappear.

**Acceptance Scenarios**:
1. **Given** a user creates or edits a board and immediately closes or reloads the app, **When** the app restarts, **Then** the board and its latest state are present in the gallery without data loss.
2. **Given** boards exist across Electron disk storage, IndexedDB, and/or `localStorage` (including legacy `whiteboard:board:*` keys without `whiteboard:board_ids`), **When** `boardStore.initialize()` runs, **Then** all non-deleted boards are reconciled (newest `updatedAt` wins) and migrated cleanly into primary durable storage.
3. **Given** a user deletes a board, **When** `deleteBoard()` completes, **Then** any pending `autoSaveTimer` for that board is cancelled, the board is deleted from all storage backends, and a deletion record prevents stale replicas from resurrecting it.
4. **Given** an entity image fails or stalls during thumbnail generation, **When** `flushSave()` executes, **Then** thumbnail generation times out safely and board data still saves to storage.

---

### User Story 2 — Reliable External Image & Text Paste After Copying Canvas Objects (Priority: P1)
As a user who copied pen strokes (or any canvas object) using the Copy button (`#wb-context-copy`) or `Ctrl+C`, when I subsequently copy a photo (from Snipping Tool, a browser, another app, or an image file) and press `Ctrl+V` on the board, I want the photo to paste onto the board rather than repeatedly pasting the previously copied pen strokes.

**Independent Test**:
1. Draw a word with the pen, select it, and trigger `copySelectedToClipboard()` (Copy button / `Ctrl+C`).
2. Verify `Ctrl+V` pastes the copied pen strokes when the system clipboard still contains `open-whiteboard-entities` (or when system clipboard is unavailable/denied).
3. Replace the system clipboard with an image blob (e.g., `image/png`, with empty or non-JSON `text/plain`), press `Ctrl+V`, and verify `pasteImageBlob` inserts an `ImageEntity` onto the board and clears `inMemoryClipboardBuffer`.
4. Press `Ctrl+V` again with external plain text on the system clipboard, and verify `pastePlainText` inserts a `TextEntity` rather than stale pen strokes.

**Acceptance Scenarios**:
1. **Given** pen strokes were copied via the Copy button or `Ctrl+C`, **When** the user copies an image externally and presses `Ctrl+V` (or triggers `paste`), **Then** the external image is pasted as an `ImageEntity` and `inMemoryClipboardBuffer` is cleared.
2. **Given** pen strokes were copied and system clipboard contains BOTH an image (`image/*`) and non-whiteboard `text/plain` (e.g., image URL or filename from a browser), **When** pasting, **Then** the image is pasted (not plain text and not stale pen strokes).
3. **Given** pen strokes were copied and system clipboard write failed/was blocked (`lastSystemClipboardWriteOk === false`) and system clipboard has no newer image/JSON, **When** pasting, **Then** `inMemoryClipboardBuffer` fallback still pastes the copied pen strokes cleanly.
4. **Given** Electron desktop runtime, **When** pasting via `Ctrl+V`, **Then** Electron main-process clipboard IPC (`clipboard:read`) can read system clipboard images, text, and copied local image files without browser permission prompts.

---

## Requirements

### Functional Requirements
- **FR-001**: `BoardStorage` MUST await IndexedDB transaction completion (`tx.oncomplete` / `tx.onerror` / `tx.onabort`) for `saveBoard`, `deleteBoard`, and `tryMigrateLegacy`, and MUST `await` promises inside `try/catch` so fallback paths execute on errors.
- **FR-002**: `BoardStorage.getDB` MUST reset `this.dbPromise = null` on open error/block/close/versionchange so transient IndexedDB failures recover automatically.
- **FR-003**: `BoardStorage` MUST reconcile boards across all available storage backends (Electron disk `userData/boards`, IndexedDB, and all `localStorage` `whiteboard:board:*` keys) by `updatedAt`, respecting a deletion tombstone set so deleted boards never reappear.
- **FR-004**: Electron main process (`electron/main.cts`) MUST expose atomic file-based board CRUD IPC handlers (`boards:list`, `boards:get`, `boards:save`, `boards:delete`) storing boards in `path.join(app.getPath('userData'), 'boards')` using temp-file + rename writes, plus a graceful `window:close` / `beforeunload` save flush.
- **FR-005**: `BoardStore` MUST serialize `flushSave()` calls via an async save queue, suppress/pause `scheduleAutoSave()` during `openBoard()` / `createNewBoard()` / `deleteBoard()` state transitions, and enforce a bounded timeout on image loading inside `ExportEngine.generateThumbnail()`.
- **FR-006**: `src/tools/clipboard.ts` (`executeUniversalPaste` and `getClipboardEntities`) MUST inspect the live system clipboard (Electron IPC `readClipboard` and W3C `navigator.clipboard.read` / `readText`) for `open-whiteboard-entities` JSON, `image/*` blobs/files, and external `text/plain` BEFORE falling back to `inMemoryClipboardBuffer`.
- **FR-007**: Detecting any external image or external plain text (when `lastSystemClipboardWriteOk === true` or an image is present) MUST clear `inMemoryClipboardBuffer` so stale copied pen strokes never shadow external clipboard contents on subsequent pastes.
- **FR-008**: `CanvasViewport.tsx` `handlePaste(e: ClipboardEvent)` MUST follow the same priority order (whiteboard JSON -> `clipboardData.items` / `clipboardData.files` images -> external `text/plain` -> `inMemoryClipboardBuffer` fallback) and invalidate `inMemoryClipboardBuffer` on external image/text paste.
