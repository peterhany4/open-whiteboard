/**
 * Open Whiteboard — Milestone 42 Verification Suite
 *
 * Covers:
 * 1. Cross-backend reconciliation (Electron disk + IndexedDB + localStorage scan)
 * 2. IndexedDB transaction commit waiting and self-healing open failures
 * 3. Deletion tombstones + pending auto-save cancellation
 * 4. Transition isolation, serialized flushSave queue, thumbnail timeout
 * 5. System-clipboard-first image paste after copying pen strokes
 * 6. Image-over-text clipboard priority
 * 7. External text invalidation of the in-memory buffer
 * 8. In-memory fallback when the system clipboard write is blocked
 */

import assert from 'node:assert/strict';
import { BoardStorage, boardStore } from '../src/store/boardStore';
import type { BoardRecord } from '../src/store/boardStore';
import { sceneStore } from '../src/store/sceneStore';
import { selectionStore } from '../src/store/selectionStore';
import { canvasStore } from '../src/store/canvasStore';
import { ExportEngine } from '../src/tools/ExportEngine';
import {
  copySelectedToClipboard,
  executeUniversalPaste,
  getClipboardEntities,
  getInMemoryClipboardBuffer,
} from '../src/tools/clipboard';
import type { ImageEntity, InkStrokeEntity, NoteEntity } from '../src/canvas/sceneGraph';

// ================= Browser / Electron mocks =================

const storageMap = new Map<string, string>();
let lastMirrorWriteAt = 0;

const localStorageMock = {
  get length() {
    return storageMap.size;
  },
  key(index: number): string | null {
    return [...storageMap.keys()][index] ?? null;
  },
  getItem(key: string): string | null {
    return storageMap.has(key) ? (storageMap.get(key) as string) : null;
  },
  setItem(key: string, value: string): void {
    if (key.startsWith('whiteboard:board:')) lastMirrorWriteAt = Date.now();
    storageMap.set(key, String(value));
  },
  removeItem(key: string): void {
    storageMap.delete(key);
  },
  clear(): void {
    storageMap.clear();
  },
};

const electronBoards = new Map<string, BoardRecord>();
const electronDeleted = new Set<string>();
let electronSaveDelay = 0;
let electronSaveCalls = 0;
let electronSavesInFlight = 0;
let maxElectronSavesInFlight = 0;
let electronWriteShouldFail = false;
let navigatorWriteShouldFail = false;
let lastTxCompletedAt = 0;

const systemClipboard = {
  text: '',
  imageDataUrl: null as string | null,
  imageMime: null as string | null,
  fileName: null as string | null,
};

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function summaryOf(record: BoardRecord) {
  return {
    id: record.id,
    title: record.title,
    thumbnailDataUrl: record.thumbnailDataUrl,
    createdAt: record.createdAt,
    updatedAt: record.updatedAt,
  };
}

const electronAPI = {
  isElectron: true,
  minimize: async () => {},
  maximize: async () => {},
  close: async () => {},
  isMaximized: async () => false,
  onMaximizeChange: () => () => {},
  saveWhiteboard: async () => ({ success: true }),
  openWhiteboard: async () => ({ success: false }),
  openImage: async () => ({ success: false }),
  openDocument: async () => ({ success: false }),
  listBoards: async () => ({
    summaries: [...electronBoards.values()].map(summaryOf),
    deletedIds: [...electronDeleted],
  }),
  getBoard: async (id: string) => (electronBoards.has(id) ? clone(electronBoards.get(id) as BoardRecord) : null),
  saveBoard: async (record: BoardRecord) => {
    electronSaveCalls += 1;
    electronSavesInFlight += 1;
    maxElectronSavesInFlight = Math.max(maxElectronSavesInFlight, electronSavesInFlight);
    if (electronSaveDelay > 0) {
      await new Promise((resolve) => setTimeout(resolve, electronSaveDelay));
    }
    electronBoards.set(record.id, clone(record));
    electronDeleted.delete(record.id);
    electronSavesInFlight -= 1;
    return true;
  },
  saveBoardSync: (record: BoardRecord) => {
    electronBoards.set(record.id, clone(record));
    electronDeleted.delete(record.id);
    return true;
  },
  deleteBoard: async (id: string) => {
    electronBoards.delete(id);
    electronDeleted.add(id);
    return true;
  },
  readClipboard: async () => ({
    text: systemClipboard.text,
    imageDataUrl: systemClipboard.imageDataUrl,
    imageMime: systemClipboard.imageMime,
    fileName: systemClipboard.fileName,
  }),
  writeClipboardText: async (text: string) => {
    if (electronWriteShouldFail) throw new Error('clipboard write blocked');
    systemClipboard.text = text;
    return true;
  },
};

const navigatorClipboard = {
  async writeText(text: string) {
    if (navigatorWriteShouldFail) throw new Error('clipboard write blocked');
    systemClipboard.text = text;
  },
  async readText() {
    return systemClipboard.text;
  },
};

// ---------- Fake IndexedDB ----------

const fakeDbData = new Map<string, BoardRecord>();
let fakeOpenFailures = 0;
let transactionDelay = 0;

function makeRequest<T>(result: T): any {
  const request: any = { result };
  setTimeout(() => request.onsuccess?.(), 0);
  return request;
}

function makeTransaction(mode: string): any {
  const tx: any = { oncomplete: null, onerror: null, onabort: null };
  tx.objectStore = () => ({
    put(value: BoardRecord) {
      if (mode === 'readwrite') fakeDbData.set(value.id, clone(value));
      return makeRequest(undefined);
    },
    delete(id: string) {
      if (mode === 'readwrite') fakeDbData.delete(id);
      return makeRequest(undefined);
    },
    get(id: string) {
      return makeRequest(fakeDbData.has(id) ? clone(fakeDbData.get(id)) : undefined);
    },
    getAll() {
      return makeRequest([...fakeDbData.values()].map(clone));
    },
  });
  setTimeout(() => {
    lastTxCompletedAt = Date.now();
    tx.oncomplete?.();
  }, transactionDelay);
  return tx;
}

const fakeDbObject: any = {
  objectStoreNames: { contains: (name: string) => name === 'boards' },
  createObjectStore: () => ({ createIndex: () => {} }),
  onclose: null,
  onversionchange: null,
  close() {
    this.onclose?.();
  },
  transaction(_storeName: string, mode: string) {
    return makeTransaction(mode);
  },
};

const legacyDbObject: any = {
  objectStoreNames: { contains: () => false },
  close() {},
};

const fakeIndexedDB = {
  open(name: string) {
    const request: any = { result: undefined };
    setTimeout(() => {
      if (name === 'MicrosoftWhiteboardDB') {
        request.result = legacyDbObject;
        request.onsuccess?.();
        return;
      }
      if (fakeOpenFailures > 0) {
        fakeOpenFailures -= 1;
        request.error = new Error('simulated IndexedDB open failure');
        request.onerror?.();
        return;
      }
      request.result = fakeDbObject;
      request.onupgradeneeded?.();
      request.onsuccess?.();
    }, 0);
    return request;
  },
};

// ---------- Fake DOM / Image ----------

class FakeImage {
  naturalWidth = 200;
  naturalHeight = 100;
  crossOrigin = '';
  onload: (() => void) | null = null;
  onerror: ((err: unknown) => void) | null = null;
  private currentSrc = '';

  set src(value: string) {
    this.currentSrc = value;
    if (!value) return;
    if (value.includes('STALL')) return; // Simulates a permanently stalled decode
    setTimeout(() => {
      if (value.startsWith('data:image/')) this.onload?.();
      else this.onerror?.(new Error('unsupported image source'));
    }, 0);
  }

  get src() {
    return this.currentSrc;
  }
}

function makeCanvasMock(): any {
  const ctx = new Proxy(
    {},
    {
      get(target: any, prop: string) {
        if (prop in target) return target[prop];
        return () => {};
      },
      set(target: any, prop: string, value: unknown) {
        target[prop] = value;
        return true;
      },
    }
  );
  return {
    width: 0,
    height: 0,
    getContext: () => ctx,
    toDataURL: () => 'data:image/jpeg;base64,TESTTHUMBNAIL',
  };
}

const windowMock: any = {
  innerWidth: 1920,
  innerHeight: 1080,
  addEventListener: () => {},
  removeEventListener: () => {},
  dispatchEvent: () => true,
  localStorage: localStorageMock,
  indexedDB: fakeIndexedDB,
  electronAPI,
};

(globalThis as any).window = windowMock;
(globalThis as any).localStorage = localStorageMock;
(globalThis as any).indexedDB = fakeIndexedDB;
(globalThis as any).Image = FakeImage;
(globalThis as any).HTMLElement = class HTMLElement {};
Object.defineProperty(globalThis, 'navigator', {
  value: { clipboard: navigatorClipboard },
  configurable: true,
  writable: true,
});

(globalThis as any).document = {
  activeElement: null,
  querySelector: () => null,
  querySelectorAll: () => [],
  createElement: (tag: string) => (tag === 'canvas' ? makeCanvasMock() : { style: {}, click: () => {} }),
  body: { appendChild: () => {}, removeChild: () => {} },
};

// ================= Test helpers =================

let assertions = 0;

function check(name: string, fn: () => void) {
  fn();
  assertions += 1;
  console.log(`✓ ${name}`);
}

async function checkAsync(name: string, fn: () => Promise<void>) {
  await fn();
  assertions += 1;
  console.log(`✓ ${name}`);
}

function delay(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function resetBackends() {
  storageMap.clear();
  electronBoards.clear();
  electronDeleted.clear();
  fakeDbData.clear();
  fakeOpenFailures = 0;
  transactionDelay = 0;
  lastMirrorWriteAt = 0;
  lastTxCompletedAt = 0;
}

let boardSeq = 0;

function makeBoard(id: string, updatedAt: string, title = id): BoardRecord {
  boardSeq += 1;
  return {
    id,
    title,
    thumbnailDataUrl: '',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt,
    canvasData: {
      entities: [
        {
          id: `note_${id}_${boardSeq}`,
          type: 'note',
          x: 10,
          y: 10,
          width: 100,
          height: 100,
          text: title,
          color: '#FFF1A8',
          zIndex: 10,
          bounds: { minX: 10, minY: 10, maxX: 110, maxY: 110 },
          createdAt: 1,
          updatedAt: 1,
        } as NoteEntity,
      ],
      gridPattern: 'Dot',
      camera: { scale: 1, positionX: 0, positionY: 0 },
      ruler: { x: 0, y: 0, angle: 0, isVisible: false },
    },
  };
}

function makeStroke(id: string): InkStrokeEntity {
  return {
    id,
    type: 'stroke',
    tool: 'pen',
    color: '#1F1F1F',
    width: 4,
    points: [
      { x: 20, y: 20, pressure: 1 },
      { x: 80, y: 50, pressure: 1 },
    ],
    zIndex: 10,
    bounds: { minX: 20, minY: 20, maxX: 80, maxY: 50 },
    createdAt: 1,
    updatedAt: 1,
  };
}

async function copyStrokeThenClearScene(): Promise<void> {
  sceneStore.clearEntities(false);
  selectionStore.clearSelection();
  const stroke = makeStroke(`stroke_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`);
  sceneStore.addEntity(stroke, false);
  selectionStore.select(stroke.id);
  const copied = await copySelectedToClipboard();
  assert.equal(copied, true, 'copySelectedToClipboard must succeed');
  sceneStore.clearEntities(false);
  selectionStore.clearSelection();
}

function makeNoteEntity(id: string, text: string): NoteEntity {
  return {
    id,
    type: 'note',
    x: 40,
    y: 40,
    width: 160,
    height: 120,
    text,
    color: '#FFF1A8',
    zIndex: 10,
    bounds: { minX: 40, minY: 40, maxX: 200, maxY: 160 },
    createdAt: 1,
    updatedAt: 1,
  };
}

function boardNoteTexts(record: BoardRecord | null | undefined): string[] {
  const entities = record?.canvasData?.entities ?? [];
  return entities
    .filter((entity): entity is NoteEntity => entity.type === 'note')
    .map((entity) => entity.text);
}

function sceneNoteTexts(): string[] {
  return sceneStore
    .getAllEntities()
    .filter((entity): entity is NoteEntity => entity.type === 'note')
    .map((entity) => entity.text);
}

async function assertBoardPersistedEverywhere(
  boardId: string,
  expectedTitle: string,
  expectedNotes: string[]
): Promise<void> {
  const localRecord = JSON.parse(
    localStorageMock.getItem(`whiteboard:board:${boardId}`) || 'null'
  );
  // The boardStore singleton predates the test DOM mocks, so read through a
  // fresh BoardStorage to exercise the IndexedDB backend too.
  const idbRecord = await new BoardStorage().getBoard(boardId);

  assert.equal(electronBoards.get(boardId)?.title, expectedTitle);
  assert.deepEqual(boardNoteTexts(electronBoards.get(boardId)), expectedNotes);
  assert.equal(idbRecord?.title, expectedTitle);
  assert.deepEqual(boardNoteTexts(idbRecord), expectedNotes);
  assert.equal(fakeDbData.get(boardId)?.title, expectedTitle);
  assert.deepEqual(boardNoteTexts(fakeDbData.get(boardId)), expectedNotes);
  assert.equal(localRecord?.title, expectedTitle);
  assert.deepEqual(boardNoteTexts(localRecord), expectedNotes);
}

// ================= Suite =================

async function runAllTests(): Promise<void> {
  console.log('=== Milestone 42: Persistence & Clipboard Verification ===\n');

  // -------------------------------------------------------------------------
  console.log('1. Cross-backend reconciliation (Electron + IndexedDB + localStorage)');
  // -------------------------------------------------------------------------
  resetBackends();
  const storage = new BoardStorage();

  const b1Older = makeBoard('b1', '2026-01-01T00:00:00.000Z', 'B1 older');
  const b1Newer = makeBoard('b1', '2026-03-01T00:00:00.000Z', 'B1 newer local');
  const b2 = makeBoard('b2', '2026-02-01T00:00:00.000Z', 'B2 orphan without list key');
  const b3 = makeBoard('b3', '2026-04-01T00:00:00.000Z', 'B3 electron only');

  fakeDbData.set('b1', b1Older);
  localStorageMock.setItem('whiteboard:board:b1', JSON.stringify(b1Newer));
  localStorageMock.setItem('whiteboard:board_ids', JSON.stringify(['b1']));
  // Orphaned beforeunload-style write: record exists but list key does not mention it.
  localStorageMock.setItem('whiteboard:board:b2', JSON.stringify(b2));
  electronBoards.set('b3', b3);

  const summaries = await storage.getAllSummaries();
  check('localStorage orphan (no whiteboard:board_ids) is discovered', () => {
    assert.ok(summaries.some((summary) => summary.id === 'b2'));
  });
  check('Electron disk-only board is discovered', () => {
    assert.ok(summaries.some((summary) => summary.id === 'b3'));
  });
  check('newest updatedAt wins across IndexedDB and localStorage', () => {
    const mergedB1 = summaries.find((summary) => summary.id === 'b1');
    assert.ok(mergedB1);
    assert.equal(mergedB1?.updatedAt, b1Newer.updatedAt);
    assert.equal(mergedB1?.title, 'B1 newer local');
  });
  check('records are sorted by newest updatedAt', () => {
    assert.deepEqual(
      summaries.map((summary) => summary.id),
      ['b3', 'b1', 'b2']
    );
  });
  await checkAsync('local-only records are backfilled into Electron disk', async () => {
    assert.ok(electronBoards.has('b1'));
    assert.ok(electronBoards.has('b2'));
    assert.equal(electronBoards.get('b1')?.title, 'B1 newer local');
  });
  await checkAsync('electron summary does not clobber full Electron canvas data', async () => {
    assert.equal(electronBoards.get('b3')?.canvasData.entities.length, b3.canvasData.entities.length);
  });

  // -------------------------------------------------------------------------
  console.log('\n2. IndexedDB transaction commit + self-healing connection');
  // -------------------------------------------------------------------------
  resetBackends();
  const retryStorage = new BoardStorage();
  fakeOpenFailures = 1;
  const retryBoard = makeBoard('retry1', '2026-05-01T00:00:00.000Z');

  await checkAsync('IndexedDB open failure falls back to durable backends', async () => {
    await retryStorage.saveBoard(retryBoard);
    assert.ok(electronBoards.has('retry1'), 'Electron fallback write expected');
    assert.equal(fakeDbData.has('retry1'), false, 'Failed IndexedDB write must not commit');
  });

  await checkAsync('dbPromise is reset so the next call recovers IndexedDB', async () => {
    const recovered = await retryStorage.getBoard('retry1');
    assert.ok(recovered);
    assert.equal(
      (retryStorage as any).hasIndexedDB,
      true,
      'IndexedDB should be available in this environment'
    );
    assert.ok(
      fakeDbData.has('retry1'),
      `Recovered connection must backfill IndexedDB (keys: ${[...fakeDbData.keys()].join(',')})`
    );
  });

  resetBackends();
  const commitStorage = new BoardStorage();
  transactionDelay = 25;
  const commitBoard = makeBoard('commit1', '2026-06-01T00:00:00.000Z');
  await checkAsync('saveBoard awaits tx.oncomplete before the localStorage mirror', async () => {
    await commitStorage.saveBoard(commitBoard);
    assert.ok(lastTxCompletedAt > 0, 'Transaction completion must be observed');
    assert.ok(
      lastMirrorWriteAt >= lastTxCompletedAt,
      'Mirror write must happen after the IndexedDB transaction committed'
    );
  });
  transactionDelay = 0;

  // -------------------------------------------------------------------------
  console.log('\n3. Deletion tombstones');
  // -------------------------------------------------------------------------
  resetBackends();
  const tombstoneStorage = new BoardStorage();
  const doomed = makeBoard('doomed', '2026-07-01T00:00:00.000Z');
  await tombstoneStorage.saveBoard(doomed);
  await tombstoneStorage.deleteBoard('doomed');

  check('deleteBoard records a localStorage tombstone and Electron tombstone', () => {
    const stored = JSON.parse(localStorageMock.getItem('whiteboard:deleted_boards') || '[]');
    assert.ok(Array.isArray(stored) && stored.includes('doomed'));
    assert.ok(electronDeleted.has('doomed'));
  });

  // Simulate stale replicas reappearing in every secondary backend.
  fakeDbData.set('doomed', doomed);
  localStorageMock.setItem('whiteboard:board:doomed', JSON.stringify(doomed));
  electronBoards.set('doomed', doomed);

  await checkAsync('tombstoned boards never reappear in getAllSummaries()', async () => {
    const reconciled = await tombstoneStorage.getAllSummaries();
    assert.equal(
      reconciled.some((summary) => summary.id === 'doomed'),
      false
    );
  });

  await checkAsync('tombstoned boards return null from getBoard()', async () => {
    assert.equal(await tombstoneStorage.getBoard('doomed'), null);
  });

  await checkAsync('explicitly saving a board revives it and clears its tombstone', async () => {
    await tombstoneStorage.saveBoard({
      ...doomed,
      title: 'Revived',
      updatedAt: '2026-08-01T00:00:00.000Z',
    });
    const stored = JSON.parse(localStorageMock.getItem('whiteboard:deleted_boards') || '[]');
    assert.equal(stored.includes('doomed'), false);
    assert.equal(electronDeleted.has('doomed'), false);
  });

  // -------------------------------------------------------------------------
  console.log('\n4. BoardStore transitions, save queue, delete timer, thumbnail timeout');
  // -------------------------------------------------------------------------
  resetBackends();
  await boardStore.initialize();

  const boardA = await boardStore.createNewBoard('Board A');
  const boardB = await boardStore.createNewBoard('Board B');

  await checkAsync('openBoard suppresses spurious auto-save on the new board', async () => {
    await boardStore.openBoard(boardA);
    await delay(40);
    await boardStore.openBoard(boardB);
    const boardBUpdatedAt = electronBoards.get(boardB)?.updatedAt;
    const boardAUpdatedAt = electronBoards.get(boardA)?.updatedAt;
    assert.ok(boardAUpdatedAt && boardBUpdatedAt);
    await delay(1400);
    assert.equal(
      electronBoards.get(boardB)?.updatedAt,
      boardBUpdatedAt,
      'Transition must not schedule a delayed save for the newly opened board'
    );
    assert.equal(electronBoards.get(boardA)?.updatedAt, boardAUpdatedAt);
  });

  await checkAsync('saveQueue persists the newest snapshot last', async () => {
    electronSaveDelay = 40;
    electronSavesInFlight = 0;
    maxElectronSavesInFlight = 0;

    const note1 = makeBoard('tmp', '2026-01-01T00:00:00.000Z').canvasData.entities[0] as NoteEntity;
    note1.id = 'note_queue_1';
    note1.text = 'First';
    sceneStore.addEntity(note1, false);

    const first = boardStore.flushSave();
    const note2 = { ...note1, id: 'note_queue_2', text: 'Second', x: 200, bounds: { minX: 200, minY: 10, maxX: 300, maxY: 110 } };
    sceneStore.addEntity(note2, false);
    const second = boardStore.flushSave();

    await Promise.all([first, second]);
    electronSaveDelay = 0;

    assert.equal(maxElectronSavesInFlight, 1, 'flushSave must never run concurrently');
    const saved = electronBoards.get(boardB);
    assert.ok(saved);
    const ids = saved!.canvasData.entities.map((entity) => entity.id);
    assert.ok(ids.includes('note_queue_1'));
    assert.ok(ids.includes('note_queue_2'));
  });

  // Let the debounced auto-save from the mutations above settle before timing tests.
  await delay(1400);

  await checkAsync('deleteBoard cancels pending auto-save and never resurrects the board', async () => {
    const savedBeforeDelete = electronSaveCalls;
    const pendingNote = makeBoard('tmp2', '2026-01-01T00:00:00.000Z').canvasData.entities[0] as NoteEntity;
    pendingNote.id = 'note_pending_delete';
    sceneStore.addEntity(pendingNote, false); // schedules a 1200ms auto-save for Board B

    await boardStore.deleteBoard(boardB);
    const callsAfterDelete = electronSaveCalls;
    await delay(1400);

    assert.equal(electronSaveCalls, callsAfterDelete, 'No save may run after the auto-save timer is cancelled');
    assert.ok(callsAfterDelete >= savedBeforeDelete);
    assert.equal(electronBoards.has(boardB), false, 'Deleted board must not be re-saved');
    assert.equal(boardStore.getState().boards.some((board) => board.id === boardB), false);
  });

  const stalledImage: ImageEntity = {
    id: 'image_stalled',
    type: 'image',
    x: 0,
    y: 0,
    width: 120,
    height: 80,
    src: 'data:image/png;base64,STALL',
    isLockedToBackground: false,
    isLocked: false,
    fileName: 'stalled.png',
    zIndex: 100,
    bounds: { minX: 0, minY: 0, maxX: 120, maxY: 80 },
    createdAt: Date.now(),
    updatedAt: Date.now(),
  };

  await checkAsync('stalled image decodes time out and board saves still complete', async () => {
    await boardStore.navigateTo('gallery'); // avoid scheduling debounce for this mutation
    sceneStore.addEntity(stalledImage, false);

    const startedAt = Date.now();
    await boardStore.flushSave();
    const elapsed = Date.now() - startedAt;

    assert.ok(elapsed >= 1800, `Expected the 2000ms image timeout, got ${elapsed}ms`);
    assert.ok(elapsed < 4000, `Board save must not hang, took ${elapsed}ms`);

    const savedA = electronBoards.get(boardA);
    assert.ok(savedA);
    assert.ok(savedA!.canvasData.entities.some((entity) => entity.id === 'image_stalled'));
  });

  // -------------------------------------------------------------------------
  console.log('\n5. Clipboard: copy pen stroke -> paste external image');
  // -------------------------------------------------------------------------
  resetBackends();
  globalThis.window.electronAPI = electronAPI;
  electronWriteShouldFail = false;
  navigatorWriteShouldFail = false;
  systemClipboard.text = '';
  systemClipboard.imageDataUrl = null;
  systemClipboard.imageMime = null;

  await copyStrokeThenClearScene();
  systemClipboard.text = '';
  systemClipboard.imageDataUrl = 'data:image/png;base64,IMAGEDATA';
  systemClipboard.imageMime = 'image/png';

  await checkAsync('external image is pasted instead of the copied pen stroke', async () => {
    const pasted = await executeUniversalPaste();
    assert.equal(pasted, true);
    const entities = sceneStore.getAllEntities();
    assert.equal(entities.length, 1);
    assert.equal(entities[0].type, 'image');
    assert.equal(getInMemoryClipboardBuffer(), null, 'in-memory buffer must be invalidated');
  });

  // -------------------------------------------------------------------------
  console.log('\n6. Clipboard: image wins over accompanying text/plain');
  // -------------------------------------------------------------------------
  sceneStore.clearEntities(false);
  selectionStore.clearSelection();
  systemClipboard.text = '';
  systemClipboard.imageDataUrl = null;
  await copyStrokeThenClearScene();
  systemClipboard.text = 'https://example.com/photo.png';
  systemClipboard.imageDataUrl = 'data:image/png;base64,IMAGEDATA2';
  systemClipboard.imageMime = 'image/png';

  await checkAsync('image is prioritized over text/plain (no TextEntity pasted)', async () => {
    const pasted = await executeUniversalPaste();
    assert.equal(pasted, true);
    const entities = sceneStore.getAllEntities();
    assert.equal(entities.length, 1);
    assert.equal(entities[0].type, 'image');
    assert.equal(getInMemoryClipboardBuffer(), null);
  });

  // -------------------------------------------------------------------------
  console.log('\n7. Clipboard: external plain text invalidates pen strokes');
  // -------------------------------------------------------------------------
  sceneStore.clearEntities(false);
  selectionStore.clearSelection();
  systemClipboard.imageDataUrl = null;
  systemClipboard.imageMime = null;
  systemClipboard.text = '';
  await copyStrokeThenClearScene();
  systemClipboard.text = 'Hello from another application';

  await checkAsync('external text pastes a TextEntity and clears the buffer', async () => {
    const pasted = await executeUniversalPaste();
    assert.equal(pasted, true);
    const entities = sceneStore.getAllEntities();
    assert.equal(entities.length, 1);
    assert.equal(entities[0].type, 'text');
    assert.equal((entities[0] as any).text, 'Hello from another application');
    assert.equal(getInMemoryClipboardBuffer(), null);
  });

  await checkAsync('getClipboardEntities() returns null when an external image/text supersedes', async () => {
    sceneStore.clearEntities(false);
    selectionStore.clearSelection();
    systemClipboard.text = '';
    await copyStrokeThenClearScene();
    systemClipboard.text = 'new external text';
    const entities = await getClipboardEntities();
    assert.equal(entities, null);
    assert.equal(getInMemoryClipboardBuffer(), null);
  });

  // -------------------------------------------------------------------------
  console.log('\n8. Clipboard: blocked system write keeps in-memory fallback');
  // -------------------------------------------------------------------------
  sceneStore.clearEntities(false);
  selectionStore.clearSelection();
  systemClipboard.text = '';
  systemClipboard.imageDataUrl = null;
  electronWriteShouldFail = true;
  navigatorWriteShouldFail = true;

  await copyStrokeThenClearScene();

  await checkAsync('in-memory buffer still pastes copied strokes when writes are blocked', async () => {
    const pasted = await executeUniversalPaste();
    assert.equal(pasted, true);
    const entities = sceneStore.getAllEntities();
    assert.equal(entities.length, 1);
    assert.equal(entities[0].type, 'stroke');
  });

  electronWriteShouldFail = false;
  navigatorWriteShouldFail = false;

  // -------------------------------------------------------------------------
  console.log('\n9. Regression: deleted board state must not overwrite reopened boards');
  // -------------------------------------------------------------------------
  const boardZero = await boardStore.createNewBoard('Original Board 0');
  sceneStore.addEntity(makeNoteEntity('regression_b0_note', 'Original Board 0'), false);
  await boardStore.flushSave();

  const newBoardOne = await boardStore.createNewBoard('New 1');
  sceneStore.addEntity(makeNoteEntity('regression_b1_note', 'Contents of board 1'), false);
  await boardStore.flushSave();

  const newBoardTwo = await boardStore.createNewBoard('New 2');
  sceneStore.addEntity(makeNoteEntity('regression_b2_note', 'Contents of board 2'), false);
  await boardStore.flushSave();

  await boardStore.navigateTo('gallery');
  await boardStore.deleteBoard(newBoardTwo);
  await boardStore.deleteBoard(newBoardOne);

  await checkAsync('gallery deletion clears the stale canvas and active board', async () => {
    assert.equal(boardStore.getState().activeBoardId, null);
    assert.deepEqual(sceneNoteTexts(), []);
    assert.deepEqual(boardNoteTexts(electronBoards.get(boardZero)), ['Original Board 0']);
  });

  await boardStore.openBoard(boardZero);

  await checkAsync('reopened board keeps its title and entities in sceneStore', () => {
    assert.equal(canvasStore.getState().boardTitle, 'Original Board 0');
    const texts = sceneNoteTexts();
    assert.ok(texts.includes('Original Board 0'));
    assert.ok(!texts.some((text) => text.startsWith('Contents of board')));
  });

  await checkAsync('reopened board is unchanged on every backend', async () => {
    await assertBoardPersistedEverywhere(boardZero, 'Original Board 0', ['Original Board 0']);
  });

  // Deleting the newer boards then creating a new one must not flush stale
  // gallery canvas state into the previously opened board.
  const newBoardOneB = await boardStore.createNewBoard('New 1b');
  sceneStore.addEntity(makeNoteEntity('regression_b1b_note', 'Contents of board 1b'), false);
  await boardStore.flushSave();

  const newBoardTwoB = await boardStore.createNewBoard('New 2b');
  sceneStore.addEntity(makeNoteEntity('regression_b2b_note', 'Contents of board 2b'), false);
  await boardStore.flushSave();

  await boardStore.navigateTo('gallery');
  await boardStore.deleteBoard(newBoardTwoB);
  await boardStore.deleteBoard(newBoardOneB);
  const boardThree = await boardStore.createNewBoard('New 3');

  await checkAsync('creating a board after gallery deletions loads a blank canvas', () => {
    assert.equal(boardStore.getState().activeBoardId, boardThree);
    assert.equal(canvasStore.getState().boardTitle, 'New 3');
    assert.deepEqual(sceneNoteTexts(), []);
  });

  await checkAsync('createNewBoard leaves the previous board untouched on every backend', async () => {
    await assertBoardPersistedEverywhere(boardZero, 'Original Board 0', ['Original Board 0']);
  });

  console.log(`\n🎉 ALL ${assertions} MILESTONE 42 ASSERTIONS PASSED! 🎉\n`);
}

runAllTests().catch((err) => {
  console.error('\nMilestone 42 verification failed:', err);
  process.exit(1);
});
