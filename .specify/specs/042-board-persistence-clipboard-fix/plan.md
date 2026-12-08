# Implementation Plan: Reliable Board Persistence & External Image Clipboard Paste Fix

**Branch**: `042-board-persistence-clipboard-fix` | **Date**: 2026-12-08 | **Spec**: [.specify/specs/042-board-persistence-clipboard-fix/spec.md](file:///D:/Programming/whiteboard-REA/.specify/specs/042-board-persistence-clipboard-fix/spec.md)

---

## Summary

Milestone 42 resolves two critical reliability bugs discovered through codebase audit:
1. **Multi-Backend Board Persistence & Race-Free Auto-Save (`src/store/boardStore.ts`, `src/tools/ExportEngine.ts`, `electron/main.cts`, `electron/preload.cts`, `src/types/electron.d.ts`)**:
   - Eliminate IndexedDB transaction commit races (`tx.oncomplete`), uncaught promise rejections in `try/catch`, poisoned `dbPromise` caching, `beforeunload` orphaned `localStorage` writes, `flushSave()` concurrency/delete resurrection races, `openBoard`/`createNewBoard` premature `scheduleAutoSave()` triggers, and stalled thumbnail `loadImage()` promises.
   - Add durable atomic JSON file persistence in Electron (`app.getPath('userData')/boards/`) with cross-store reconciliation (Electron disk + IndexedDB + `localStorage` scan) and deletion tombstones so boards never vanish or resurrect.
2. **System-Clipboard-First Universal Paste & In-Memory Buffer Invalidation (`src/tools/clipboard.ts`, `src/canvas/CanvasViewport.tsx`, `electron/main.cts`, `electron/preload.cts`)**:
   - Fix `executeUniversalPaste()` and `getClipboardEntities()` so system clipboard inspection (`open-whiteboard-entities` JSON, `image/*` blobs/files, and external `text/plain`) runs *before* `inMemoryClipboardBuffer` fallback.
   - Clear `inMemoryClipboardBuffer` whenever an external image or external text supersedes an internal copy, and add Electron native `clipboard:read` IPC support (including `image/*`, `text/plain`, and Windows copied image file paths via `FileNameW` / `text/uri-list` when available).

---

## Technical Architecture

### 1. Durable Board Persistence Pipeline (`BoardStorage` + `BoardStore` + Electron IPC)

```
Save / Auto-Save / Close
  │
  ├──► Serialization Queue (BoardStore.saveQueue)
  │      ├── Snapshot activeBoardId + entities + camera + ruler synchronously
  │      ├── ExportEngine.generateThumbnail(entities) [2000ms per-image timeout]
  │      ├── Guard: abort if boardId was deleted or activeBoardId changed while generating thumbnail
  │      └── Write to primary stores:
  │            1. Electron Disk IPC (`boards:save` -> atomic `.tmp` + `renameSync` in `userData/boards/<id>.json`)
  │            2. IndexedDB (`tx.oncomplete` awaited inside `try/catch`; `dbPromise` cleared on error/close)
  │            3. LocalStorage best-effort mirror (updating `LOCALSTORAGE_LIST_KEY`, never crashing on QuotaExceededError)
  │
  └──► Load / Reconcile (`BoardStorage.getAllSummaries` / `getBoard`)
         ├── Load deletion tombstones (`whiteboard:deleted_boards` + Electron `boards/deleted.json`)
         ├── Collect summaries/records from:
         │     (a) Electron Disk (`boards:list`)
         │     (b) IndexedDB (`OpenWhiteboardDB`, plus `tryMigrateLegacy` with `tx.oncomplete`)
         │     (c) LocalStorage (`LOCALSTORAGE_LIST_KEY` + scan of all `whiteboard:board:*` keys)
         ├── Merge by `id`: exclude tombstoned IDs; keep record with latest `updatedAt`
         └── Backfill missing/newer records into primary stores asynchronously
```

#### Key Implementation Details for `BoardStorage` & `BoardStore` (`src/store/boardStore.ts`)
- **IndexedDB Transaction Safety**:
  - Wrap `put`, `delete`, and migration writes in a helper awaiting `tx.oncomplete` (resolving) and `tx.onerror` / `tx.onabort` (rejecting).
  - Always `await` the Promise inside `try { ... } catch` in `getAllSummaries`, `getBoard`, `saveBoard`, and `deleteBoard`.
  - In `getDB()`, clear `this.dbPromise = null` in `req.onerror`, `req.onblocked`, `db.onclose`, and `db.onversionchange` (closing `db` cleanly on versionchange).
- **Deletion Tombstones**:
  - Maintain a small `deletedBoardIds` set in `localStorage` (`whiteboard:deleted_boards`) and in Electron (`userData/boards/_deleted.json` or inside `boards:delete`) so a deleted board is never resurrected by a stale IndexedDB/`localStorage` copy during reconciliation. Clear tombstone if a matching ID is ever explicitly saved again.
- **Transition Isolation (`isTransitioning` guard)**:
  - Introduce `private isLoadingBoard = false` in `BoardStore` around `initialize()`, `openBoard()`, `createNewBoard()`, and `importBoard()` so `sceneStore.loadEntities()`, `canvasStore.setBoardTitle()`, `canvasStore.setCamera()`, and `rulerEngine.reset()`/`restoreState()` do **not** trigger `scheduleAutoSave()` for the previous `activeBoardId`.
  - In `deleteBoard(id)`, cancel `this.autoSaveTimer` immediately if `this.state.activeBoardId === id` (or unconditionally clear it before deleting active board) and add `id` to `inFlightDeletedIds` so any concurrent `flushSave()` for `id` aborts without writing.
- **Electron Main Process (`electron/main.cts` & `electron/preload.cts`)**:
  - Directory: `path.join(app.getPath('userData'), 'boards')`.
  - Sanitize board IDs (`id.replace(/[^a-zA-Z0-9_-]/g, '_')`) for filenames (`<safeId>.json`).
  - `boards:list`: reads all valid `*.json` board files (excluding `_deleted.json`), returns summaries + `deletedIds`.
  - `boards:get`: reads `<safeId>.json`, parses and returns `BoardRecord | null`.
  - `boards:save`: writes `<safeId>.json.tmp` and renames to `<safeId>.json` (`fs.writeFileSync` + `fs.renameSync`), removing `id` from `_deleted.json` if present.
  - `boards:delete`: unlinks `<safeId>.json` if present and records `id` in `_deleted.json`.
  - **Window Close Flush**: In `electron/main.cts`, intercept `mainWindow.on('close', ...)` or add an IPC `boards:save-sync` / `sendSync` (`ipcRenderer.sendSync('boards:save-sync', record)`) usable inside `window`'s `beforeunload` handler! Because `ipcRenderer.sendSync` blocks synchronously until the Electron main process atomically writes `<safeId>.json` to disk, closing the window within `< 1200ms` of an edit will **never** drop unsaved strokes, images, or PDFs (and is completely free of `localStorage`'s 5 MB quota)!
- **Thumbnail Safety (`src/tools/ExportEngine.ts`)**:
  - Update `loadImage(src: string, timeoutMs = 2000)` in `src/tools/ExportEngine.ts` to reject/resolve cleanly on timeout (`setTimeout`), and wrap `ExportEngine.generateThumbnail()` calls in `boardStore.ts` with a `try/catch` fallback to `''` so thumbnail failures can never abort or stall saving a board.

---

### 2. Universal Paste Priority & Clipboard Invalidation (`src/tools/clipboard.ts`, `src/canvas/CanvasViewport.tsx`, `electron/main.cts`)

```
Ctrl+V (ShortcutEngine -> executeUniversalPaste)  OR  Native Paste (CanvasViewport -> handlePaste)
  │
  ├── Step 1: Check System Clipboard for `open-whiteboard-entities` JSON text
  │           (Electron `readClipboard()` or `navigator.clipboard.readText()` or `clipboardData.getData('text/plain')`)
  │           ──► If valid WhiteboardClipboardPayload: pasteEntities(payload.entities), return true
  │
  ├── Step 2: Check System Clipboard for Images (`image/*`) BEFORE external plain text
  │           (Electron `readClipboard()` imageDataUrl / image file, `navigator.clipboard.read()`, `clipboardData.items` / `clipboardData.files`)
  │           ──► If image found: clearInMemoryClipboardBuffer(), pasteImageBlob / pasteImageDataUrl, return true
  │
  ├── Step 3: Check System Clipboard for External Plain Text (`text/plain` non-empty, non-whiteboard JSON)
  │           (Only treat as fresh external text if `lastSystemClipboardWriteOk === true` OR text differs from `lastFailedWriteSnapshot` OR native ClipboardEvent provided it)
  │           ──► If external text found: clearInMemoryClipboardBuffer(), pastePlainText(text.trim()), return true
  │
  └── Step 4: Fallback to `inMemoryClipboardBuffer`
              (Reached ONLY when system clipboard has no JSON, no image, and no fresh external text — e.g. system clipboard read/write was denied or unavailable)
              ──► If `inMemoryClipboardBuffer?.length`: pasteEntities(inMemoryClipboardBuffer), return true
```

#### Key Implementation Details for Clipboard (`src/tools/clipboard.ts`)
- Track module-level state:
  - `let inMemoryClipboardBuffer: CanvasEntity[] | null = null;`
  - `let lastSystemClipboardWriteOk = false;`
  - `let lastKnownForeignTextOnFailedWrite: string | null = null;`
- Add `export function clearInMemoryClipboardBuffer(): void` setting `inMemoryClipboardBuffer = null` and resetting `consecutivePasteStep = 1`.
- In `copyEntitiesToClipboard(entities)`:
  - Update `inMemoryClipboardBuffer` and `consecutivePasteStep = 1`.
  - Try Electron `window.electronAPI?.writeClipboardText?.(jsonString)` and/or `navigator.clipboard.writeText(jsonString)`.
  - If write succeeds, set `lastSystemClipboardWriteOk = true` and `lastKnownForeignTextOnFailedWrite = null`.
  - If write fails (unavailable or permission denied), set `lastSystemClipboardWriteOk = false` and optionally snapshot current `readText()` into `lastKnownForeignTextOnFailedWrite` so we don't confuse old pre-existing clipboard text with a new external copy.
- In `getClipboardEntities()`:
  - Check live system clipboard text first; if `parseClipboardPayload(text)` matches, return `payload.entities`.
  - Check if system clipboard now holds an `image/*` (via `hasSystemClipboardImage()` / Electron `readClipboard()`) or new external plain text (when `lastSystemClipboardWriteOk` is true and non-empty text != whiteboard JSON): if so, clear `inMemoryClipboardBuffer` and return `null` so callers do NOT return stale copied entities!
  - Only fall back to `inMemoryClipboardBuffer` when no newer external image/text superseded it.
- Export `pasteImageDataUrl(dataUrl: string, fileName?: string, worldPos?: { x: number; y: number }): Promise<string | null>` (shared helper with `pasteImageBlob` to avoid duplicating `Image` sizing/centering/entity creation logic!).
- In `electron/main.cts` & `electron/preload.cts`:
  - Add `clipboard:read` IPC handler using Electron's `clipboard.read()` and `clipboard.readText()`:
    - Checks `item.types` for `image/*` (`image/png`, `image/jpeg`, `image/webp`, `image/gif`, `image/bmp`, `image/svg+xml`) and converts the `Blob` to a `data:<mime>;base64,...` string.
    - Also probes `clipboard.has('electron application/osclipboard;format="FileNameW"')` / `text/uri-list` inside `try/catch` to support pasting an image file copied from Windows File Explorer!
    - Also returns `text` (`clipboard.readText()`).
  - Add `clipboard:write-text` IPC handler using `clipboard.writeText(text)` so Electron copy never depends solely on `navigator.clipboard` focus permissions.
