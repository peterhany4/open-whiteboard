/**
 * Open Whiteboard — Multi-Board Persistence Engine & Gallery Store
 *
 * Reverse-Engineered from REA Evidence:
 * - Module 517955 & 179019 (blueboard/chunks/boardpicker.*.js)
 *   -> BoardPickerConnected, Board list persistence, new board creation, board deletion & duplication
 * - Module 795434 (blueboard/chunks/app-router.*.js)
 *   -> Board routing, transition between BoardPicker gallery and active whiteboard canvas
 */

import { useSyncExternalStore } from 'react';
import type { CanvasEntity } from '../canvas/sceneGraph';
import type { GridPatternType } from '../canvas/grid';
import type { CameraMatrix } from '../canvas/camera';
import { sceneStore } from './sceneStore';
import { canvasStore } from './canvasStore';
import { selectionStore } from './selectionStore';
import { inkingStore } from './inkingStore';
import { historyManager } from '../canvas/history';
import { rulerEngine } from '../tools/RulerEngine';
import { ExportEngine } from '../tools/ExportEngine';

export interface BoardRulerData {
  x: number;
  y: number;
  angle: number;
  isVisible: boolean;
}

export interface BoardCanvasData {
  entities: CanvasEntity[];
  gridPattern?: GridPatternType;
  paperColor?: string;
  camera?: CameraMatrix;
  ruler?: BoardRulerData;
}

export const CURRENT_THUMBNAIL_VERSION = 2;

export interface BoardRecord {
  id: string;
  title: string;
  thumbnailDataUrl: string;
  thumbnailVersion?: number;
  createdAt: string; // ISO 8601
  updatedAt: string; // ISO 8601
  canvasData: BoardCanvasData;
}

export type BoardSummary = Omit<BoardRecord, 'canvasData'>;

export interface BoardStoreState {
  boards: BoardSummary[];
  activeBoardId: string | null;
  currentView: 'gallery' | 'board';
  searchQuery: string;
  isSaving: boolean;
  isLoading: boolean;
  lastSavedAt: number | null;
}

const DB_NAME = 'OpenWhiteboardDB';
const LEGACY_DB_NAME = 'MicrosoftWhiteboardDB';
const DB_VERSION = 1;
const STORE_NAME = 'boards';
const LAST_ACTIVE_KEY = 'whiteboard:lastActiveBoardId';
const LOCALSTORAGE_PREFIX = 'whiteboard:board:';
const LOCALSTORAGE_LIST_KEY = 'whiteboard:board_ids';
const LOCALSTORAGE_DELETED_KEY = 'whiteboard:deleted_boards';

type RecordSource = 'electron' | 'indexeddb' | 'localstorage';

interface MergedRecord {
  record: BoardRecord;
  fullRecord: BoardRecord | null;
  sources: Set<RecordSource>;
}

function toTime(value: string | undefined | null): number {
  if (!value) return 0;
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

function getElectronAPI(): Window['electronAPI'] {
  return typeof window !== 'undefined' ? window.electronAPI : undefined;
}

/**
 * Chooses the thumbnail to persist during `beforeunload`. The in-memory summary
 * is authoritative: a PDF/large board can exceed the 5MB localStorage quota, so
 * the stored mirror may be stale while the live summary still holds a preview.
 */
export function resolveUnloadThumbnail(
  summaryThumbnail: string | undefined,
  storedThumbnail: string | undefined
): string {
  return summaryThumbnail || storedThumbnail || '';
}

/** True when a non-empty board has a missing or pre-M47/stale Board Picker preview. */
export function needsThumbnailBackfill(
  thumbnailDataUrl: string | undefined,
  entityCount: number,
  thumbnailVersion?: number
): boolean {
  return (
    entityCount > 0 &&
    (!thumbnailDataUrl || (thumbnailVersion ?? 1) < CURRENT_THUMBNAIL_VERSION)
  );
}

function normalizeRecord(candidate: unknown): BoardRecord | null {
  if (!candidate || typeof candidate !== 'object') return null;
  const raw = candidate as Partial<BoardRecord>;
  if (typeof raw.id !== 'string' || raw.id.length === 0) return null;
  const canvasData: Partial<BoardCanvasData> =
    raw.canvasData && typeof raw.canvasData === 'object' ? raw.canvasData : {};
  return {
    id: raw.id,
    title: typeof raw.title === 'string' ? raw.title : 'Untitled whiteboard',
    thumbnailDataUrl: typeof raw.thumbnailDataUrl === 'string' ? raw.thumbnailDataUrl : '',
    ...(typeof raw.thumbnailVersion === 'number'
      ? { thumbnailVersion: raw.thumbnailVersion }
      : {}),
    createdAt: typeof raw.createdAt === 'string' ? raw.createdAt : new Date(0).toISOString(),
    updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : new Date(0).toISOString(),
    canvasData: {
      ...canvasData,
      entities: Array.isArray(canvasData.entities) ? canvasData.entities : [],
    },
  };
}

// ================= Multi-Backend Storage Engine =================
export class BoardStorage {
  private dbPromise: Promise<IDBDatabase> | null = null;
  private hasIndexedDB = typeof window !== 'undefined' && 'indexedDB' in window;

  // ---------- Deletion tombstones ----------

  private readLocalTombstones(): string[] {
    if (typeof localStorage === 'undefined') return [];
    try {
      const raw = localStorage.getItem(LOCALSTORAGE_DELETED_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed)
        ? parsed.filter((id): id is string => typeof id === 'string')
        : [];
    } catch {
      return [];
    }
  }

  private writeLocalTombstones(ids: string[]): void {
    if (typeof localStorage === 'undefined') return;
    try {
      localStorage.setItem(LOCALSTORAGE_DELETED_KEY, JSON.stringify([...new Set(ids)]));
    } catch (err) {
      console.warn('[BoardStorage] Could not persist deletion tombstones:', err);
    }
  }

  private addLocalTombstone(id: string): void {
    const ids = this.readLocalTombstones();
    if (!ids.includes(id)) {
      ids.push(id);
      this.writeLocalTombstones(ids);
    }
  }

  private removeLocalTombstone(id: string): void {
    const ids = this.readLocalTombstones();
    if (ids.includes(id)) {
      this.writeLocalTombstones(ids.filter((existing) => existing !== id));
    }
  }

  private async collectTombstones(): Promise<Set<string>> {
    const tombstones = new Set<string>(this.readLocalTombstones());
    const api = getElectronAPI();
    if (api?.listBoards) {
      try {
        const result = await api.listBoards();
        for (const id of result?.deletedIds ?? []) tombstones.add(id);
      } catch (err) {
        console.warn('[BoardStorage] Could not read Electron deletion tombstones:', err);
      }
    }
    return tombstones;
  }

  // ---------- IndexedDB helpers ----------

  private getDB(): Promise<IDBDatabase> {
    if (!this.hasIndexedDB) {
      return Promise.reject(new Error('IndexedDB not supported'));
    }
    if (this.dbPromise) return this.dbPromise;

    const openPromise = new Promise<IDBDatabase>((resolve, reject) => {
      let req: IDBOpenDBRequest;
      try {
        req = window.indexedDB.open(DB_NAME, DB_VERSION);
      } catch (err) {
        reject(err);
        return;
      }

      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          const store = db.createObjectStore(STORE_NAME, { keyPath: 'id' });
          store.createIndex('updatedAt', 'updatedAt', { unique: false });
        }
      };

      req.onsuccess = () => {
        const db = req.result;
        db.onclose = () => {
          if (this.dbPromise === openPromise) this.dbPromise = null;
        };
        db.onversionchange = () => {
          try {
            db.close();
          } catch {
            // Connection already closing
          }
          if (this.dbPromise === openPromise) this.dbPromise = null;
        };
        resolve(db);
      };

      req.onerror = () => reject(req.error || new Error('IndexedDB open failed'));
      req.onblocked = () => reject(new Error('IndexedDB open blocked'));
    });

    this.dbPromise = openPromise;
    // Never cache a failed connection: the next call retries the open.
    openPromise.catch(() => {
      if (this.dbPromise === openPromise) this.dbPromise = null;
    });
    return openPromise;
  }

  private transactionDone(tx: IDBTransaction): Promise<void> {
    return new Promise((resolve, reject) => {
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error || new Error('IndexedDB transaction failed'));
      tx.onabort = () => reject(tx.error || new Error('IndexedDB transaction aborted'));
    });
  }

  private async writeRecord(db: IDBDatabase, record: BoardRecord): Promise<void> {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).put(record);
    await this.transactionDone(tx);
  }

  private async deleteRecord(db: IDBDatabase, id: string): Promise<void> {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).delete(id);
    await this.transactionDone(tx);
  }

  private async readRecord(db: IDBDatabase, id: string): Promise<BoardRecord | null> {
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(id);
      req.onsuccess = () => resolve(normalizeRecord(req.result));
      req.onerror = () => reject(req.error);
    });
  }

  private async readAllRecords(db: IDBDatabase): Promise<BoardRecord[]> {
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).getAll();
      req.onsuccess = () => {
        const records = Array.isArray(req.result) ? req.result : [];
        resolve(
          records
            .map((record) => normalizeRecord(record))
            .filter((record): record is BoardRecord => record !== null)
        );
      };
      req.onerror = () => reject(req.error);
    });
  }

  private async tryMigrateLegacy(targetDb: IDBDatabase): Promise<BoardRecord[]> {
    if (!this.hasIndexedDB) return [];

    const records = await new Promise<BoardRecord[]>((resolve) => {
      try {
        const req = window.indexedDB.open(LEGACY_DB_NAME);
        req.onerror = () => resolve([]);
        req.onblocked = () => resolve([]);
        req.onsuccess = () => {
          const legacyDb = req.result;
          try {
            if (!legacyDb.objectStoreNames.contains(STORE_NAME)) {
              legacyDb.close();
              resolve([]);
              return;
            }
            const tx = legacyDb.transaction(STORE_NAME, 'readonly');
            const getReq = tx.objectStore(STORE_NAME).getAll();
            getReq.onsuccess = () => {
              const migrated = (getReq.result as BoardRecord[]) || [];
              legacyDb.close();
              resolve(
                migrated
                  .map((record) => normalizeRecord(record))
                  .filter((record): record is BoardRecord => record !== null)
              );
            };
            getReq.onerror = () => {
              legacyDb.close();
              resolve([]);
            };
          } catch {
            try {
              legacyDb.close();
            } catch {
              // Ignore close failures
            }
            resolve([]);
          }
        };
      } catch {
        resolve([]);
      }
    });

    if (records.length > 0) {
      try {
        const tx = targetDb.transaction(STORE_NAME, 'readwrite');
        const store = tx.objectStore(STORE_NAME);
        for (const record of records) {
          store.put(record);
        }
        await this.transactionDone(tx);
      } catch (err) {
        console.warn('[BoardStorage] Legacy IndexedDB migration failed:', err);
      }
    }

    return records;
  }

  // ---------- LocalStorage helpers ----------

  private readLocalBoard(id: string): BoardRecord | null {
    if (typeof localStorage === 'undefined') return null;
    try {
      const raw = localStorage.getItem(LOCALSTORAGE_PREFIX + id);
      return raw ? normalizeRecord(JSON.parse(raw)) : null;
    } catch {
      return null;
    }
  }

  private readLocalIds(): string[] {
    if (typeof localStorage === 'undefined') return [];
    try {
      const raw = localStorage.getItem(LOCALSTORAGE_LIST_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed)
        ? parsed.filter((id): id is string => typeof id === 'string')
        : [];
    } catch {
      return [];
    }
  }

  /**
   * Collects every `whiteboard:board:*` record, including legacy/orphaned keys that
   * were written by `beforeunload` without updating `whiteboard:board_ids`.
   */
  private readLocalStorageRecords(): BoardRecord[] {
    if (typeof localStorage === 'undefined') return [];
    const records: BoardRecord[] = [];
    const seen = new Set<string>();

    for (const id of this.readLocalIds()) {
      if (seen.has(id)) continue;
      seen.add(id);
      const record = this.readLocalBoard(id);
      if (record) records.push(record);
    }

    try {
      const length = localStorage.length ?? 0;
      for (let index = 0; index < length; index += 1) {
        const key = localStorage.key(index);
        if (!key || !key.startsWith(LOCALSTORAGE_PREFIX)) continue;
        const id = key.slice(LOCALSTORAGE_PREFIX.length);
        if (seen.has(id)) continue;
        seen.add(id);
        const record = this.readLocalBoard(id);
        if (record) records.push(record);
      }
    } catch (err) {
      console.warn('[BoardStorage] Could not scan localStorage boards:', err);
    }

    return records;
  }

  private writeLocalStorageMirror(board: BoardRecord): void {
    if (typeof localStorage === 'undefined') return;
    try {
      localStorage.setItem(LOCALSTORAGE_PREFIX + board.id, JSON.stringify(board));
      const ids = this.readLocalIds();
      if (!ids.includes(board.id)) {
        ids.push(board.id);
        localStorage.setItem(LOCALSTORAGE_LIST_KEY, JSON.stringify(ids));
      }
    } catch (err) {
      // Large image/PDF boards can exceed the ~5MB origin quota; the durable
      // backends (Electron disk / IndexedDB) still hold the authoritative copy.
      console.warn('[BoardStorage] LocalStorage mirror skipped (quota or unavailable):', err);
    }
  }

  // ---------- Cross-backend reconciliation ----------

  private mergeRecord(
    merged: Map<string, MergedRecord>,
    record: BoardRecord,
    source: RecordSource,
    hasFullData: boolean
  ) {
    const existing = merged.get(record.id);
    if (!existing) {
      merged.set(record.id, {
        record,
        fullRecord: hasFullData ? record : null,
        sources: new Set([source]),
      });
      return;
    }

    existing.sources.add(source);
    if (hasFullData) {
      if (!existing.fullRecord || toTime(record.updatedAt) > toTime(existing.fullRecord.updatedAt)) {
        existing.fullRecord = record;
      }
    }
    if (toTime(record.updatedAt) > toTime(existing.record.updatedAt)) {
      existing.record = record;
    }
  }

  private async collectMergedRecords(): Promise<{
    merged: Map<string, MergedRecord>;
    tombstones: Set<string>;
  }> {
    const merged = new Map<string, MergedRecord>();
    const tombstones = await this.collectTombstones();
    const api = getElectronAPI();

    if (api?.listBoards) {
      try {
        const result = await api.listBoards();
        for (const summary of result?.summaries ?? []) {
          const record = normalizeRecord(summary);
          // `boards:list` returns summaries without canvasData — never use them
          // to overwrite a full record in another backend.
          if (record) this.mergeRecord(merged, record, 'electron', false);
        }
      } catch (err) {
        console.warn('[BoardStorage] Electron board listing failed:', err);
      }
    }

    if (this.hasIndexedDB) {
      try {
        const db = await this.getDB();
        let records = await this.readAllRecords(db);
        if (records.length === 0) {
          records = await this.tryMigrateLegacy(db);
        }
        for (const record of records) {
          this.mergeRecord(merged, record, 'indexeddb', true);
        }
      } catch (err) {
        console.warn('[BoardStorage] IndexedDB read failed, using other backends:', err);
      }
    }

    for (const record of this.readLocalStorageRecords()) {
      this.mergeRecord(merged, record, 'localstorage', true);
    }

    for (const id of tombstones) {
      merged.delete(id);
    }

    return { merged, tombstones };
  }

  private async backfillMergedRecords(merged: Map<string, MergedRecord>): Promise<void> {
    const writes: Promise<void>[] = [];
    const canWriteElectron = !!getElectronAPI()?.saveBoard;
    for (const entry of merged.values()) {
      const fullRecord = entry.fullRecord;
      if (!fullRecord) continue;
      // Never let an older full record clobber a newer authoritative summary.
      if (toTime(fullRecord.updatedAt) < toTime(entry.record.updatedAt)) continue;
      const missingElectron = canWriteElectron && !entry.sources.has('electron');
      const missingIndexedDB = this.hasIndexedDB && !entry.sources.has('indexeddb');
      if (!missingElectron && !missingIndexedDB) continue;
      writes.push(
        this.saveBoard(fullRecord).catch((err) => {
          console.warn('[BoardStorage] Reconciliation backfill failed:', err);
        })
      );
    }
    await Promise.allSettled(writes);
  }

  public async getAllSummaries(): Promise<BoardSummary[]> {
    const { merged } = await this.collectMergedRecords();

    // Migrate records that only exist in one backend into the durable stores.
    await this.backfillMergedRecords(merged);

    return [...merged.values()]
      .map(({ record }) => ({
        id: record.id,
        title: record.title,
        thumbnailDataUrl: record.thumbnailDataUrl,
        ...(typeof record.thumbnailVersion === 'number'
          ? { thumbnailVersion: record.thumbnailVersion }
          : {}),
        createdAt: record.createdAt,
        updatedAt: record.updatedAt,
      }))
      .sort((a, b) => toTime(b.updatedAt) - toTime(a.updatedAt));
  }

  public async getBoard(id: string): Promise<BoardRecord | null> {
    if (!id) return null;
    const tombstones = await this.collectTombstones();
    if (tombstones.has(id)) return null;

    const merged = new Map<string, MergedRecord>();
    const api = getElectronAPI();

    if (api?.getBoard) {
      try {
        const record = normalizeRecord(await api.getBoard(id));
        if (record) this.mergeRecord(merged, record, 'electron', true);
      } catch (err) {
        console.warn('[BoardStorage] Electron board read failed:', err);
      }
    }

    if (this.hasIndexedDB) {
      try {
        const db = await this.getDB();
        const record = await this.readRecord(db, id);
        if (record) {
          this.mergeRecord(merged, record, 'indexeddb', true);
        } else {
          const migrated = await this.tryMigrateLegacy(db);
          for (const candidate of migrated) {
            if (candidate.id === id) this.mergeRecord(merged, candidate, 'indexeddb', true);
          }
        }
      } catch (err) {
        console.warn('[BoardStorage] IndexedDB read failed, using other backends:', err);
      }
    }

    const localRecord = this.readLocalBoard(id);
    if (localRecord) this.mergeRecord(merged, localRecord, 'localstorage', true);

    const entry = merged.get(id);
    if (!entry) return null;

    const apiHasSave = !!getElectronAPI()?.saveBoard;
    const missingElectron = apiHasSave && !entry.sources.has('electron');
    const missingIndexedDB = this.hasIndexedDB && !entry.sources.has('indexeddb');
    if (missingElectron || missingIndexedDB) {
      await this.saveBoard(entry.record).catch((err) => {
        console.warn('[BoardStorage] Board backfill failed:', err);
      });
    }

    return entry.record;
  }

  public async saveBoard(board: BoardRecord): Promise<void> {
    if (!board || typeof board.id !== 'string' || board.id.length === 0) return;
    const record = normalizeRecord(board);
    if (!record) return;

    // Explicitly saving a board revives it: drop any deletion tombstone.
    this.removeLocalTombstone(record.id);

    const api = getElectronAPI();
    if (api?.saveBoard) {
      try {
        await api.saveBoard(record);
      } catch (err) {
        console.warn('[BoardStorage] Electron disk save failed:', err);
      }
    }

    if (this.hasIndexedDB) {
      try {
        const db = await this.getDB();
        await this.writeRecord(db, record);
      } catch (err) {
        console.warn('[BoardStorage] IndexedDB save failed, using other backends:', err);
      }
    }

    this.writeLocalStorageMirror(record);
  }

  public async deleteBoard(id: string): Promise<void> {
    if (!id) return;
    this.addLocalTombstone(id);

    const api = getElectronAPI();
    if (api?.deleteBoard) {
      try {
        await api.deleteBoard(id);
      } catch (err) {
        console.warn('[BoardStorage] Electron disk delete failed:', err);
      }
    }

    if (this.hasIndexedDB) {
      try {
        const db = await this.getDB();
        await this.deleteRecord(db, id);
      } catch (err) {
        console.warn('[BoardStorage] IndexedDB delete failed, using other backends:', err);
      }
    }

    if (typeof localStorage !== 'undefined') {
      try {
        localStorage.removeItem(LOCALSTORAGE_PREFIX + id);
        const remaining = this.readLocalIds().filter((existing) => existing !== id);
        localStorage.setItem(LOCALSTORAGE_LIST_KEY, JSON.stringify(remaining));
      } catch (err) {
        console.warn('[BoardStorage] LocalStorage delete failed:', err);
      }
    }
  }
}

const storage = new BoardStorage();

interface SaveSnapshot {
  boardId: string;
  title: string;
  entities: CanvasEntity[];
  gridPattern: GridPatternType;
  camera: CameraMatrix;
  ruler: BoardRulerData;
  capturedAt: string;
}

// ================= Reactive Board Store =================
class BoardStore {
  private state: BoardStoreState = {
    boards: [],
    activeBoardId: null,
    currentView: 'gallery',
    searchQuery: '',
    isSaving: false,
    isLoading: true,
    lastSavedAt: null,
  };

  private listeners = new Set<() => void>();
  private autoSaveTimer: ReturnType<typeof setTimeout> | null = null;
  private isInitialized = false;
  private isTransitioning = false;
  private saveQueue: Promise<void> = Promise.resolve();
  private inFlightDeletedIds = new Set<string>();
  /** Board whose entities currently live in `sceneStore`; null while the canvas is cleared. */
  private loadedBoardId: string | null = null;

  constructor() {
    this.setupAutoSaveSubscriptions();
  }

  public subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  public getSnapshot = (): BoardStoreState => {
    return this.state;
  };

  public getState = (): BoardStoreState => {
    return this.state;
  };

  private notify() {
    for (const listener of this.listeners) {
      listener();
    }
  }

  private setState(partial: Partial<BoardStoreState>) {
    this.state = { ...this.state, ...partial };
    this.notify();
  }

  private cancelAutoSaveTimer() {
    if (this.autoSaveTimer) {
      clearTimeout(this.autoSaveTimer);
      this.autoSaveTimer = null;
    }
  }

  /**
   * Regenerates and persists a preview for a non-empty board whose thumbnail is
   * missing or stale (pre-M47 / unloaded mid-edit). Returns the updated thumbnail.
   */
  private async regenerateMissingThumbnail(record: BoardRecord): Promise<string> {
    if (
      !needsThumbnailBackfill(
        record.thumbnailDataUrl,
        record.canvasData.entities.length,
        record.thumbnailVersion
      )
    ) {
      return record.thumbnailDataUrl;
    }
    try {
      const thumbnail = await ExportEngine.generateThumbnail(record.canvasData.entities);
      if (!thumbnail) return record.thumbnailDataUrl;
      await storage.saveBoard({
        ...record,
        thumbnailDataUrl: thumbnail,
        thumbnailVersion: CURRENT_THUMBNAIL_VERSION,
      });
      return thumbnail;
    } catch (err) {
      console.warn('[BoardStore] Thumbnail backfill failed:', err);
      return record.thumbnailDataUrl;
    }
  }

  /** Backfills missing or stale previews for board summaries at startup. */
  private async backfillMissingThumbnails(
    summaries: BoardSummary[]
  ): Promise<BoardSummary[]> {
    const candidates = summaries.filter(
      (summary) =>
        !summary.thumbnailDataUrl ||
        (summary.thumbnailVersion ?? 1) < CURRENT_THUMBNAIL_VERSION
    );
    if (candidates.length === 0) return summaries;

    const refreshed = new Map<string, string>();
    for (const summary of candidates) {
      const record = await storage.getBoard(summary.id);
      if (!record) continue;
      const thumbnail = await this.regenerateMissingThumbnail(record);
      if (thumbnail && needsThumbnailBackfill(summary.thumbnailDataUrl, record.canvasData.entities.length, summary.thumbnailVersion)) {
        refreshed.set(summary.id, thumbnail);
      }
    }

    return summaries.map((summary) => {
      const thumbnail = refreshed.get(summary.id);
      return thumbnail
        ? {
            ...summary,
            thumbnailDataUrl: thumbnail,
            thumbnailVersion: CURRENT_THUMBNAIL_VERSION,
          }
        : summary;
    });
  }

  /**
   * Runs a board swap with auto-save suppressed so `sceneStore` / `canvasStore`
   * notifications emitted before `activeBoardId` updates can never save the
   * previous board with the new board's contents.
   */
  private async runTransition<T>(task: () => Promise<T>): Promise<T> {
    this.isTransitioning = true;
    try {
      return await task();
    } finally {
      this.isTransitioning = false;
    }
  }

  /**
   * Initializes multi-board repository on application start.
   * Seamlessly seeds an initial board if none exists.
   */
  public async initialize() {
    if (this.isInitialized) return;
    this.isInitialized = true;
    this.setState({ isLoading: true });

    try {
      await this.runTransition(async () => {
        const storedSummaries = await storage.getAllSummaries();
        const summaries = await this.backfillMissingThumbnails(storedSummaries);

        if (summaries.length === 0) {
          // No boards saved in storage — start cleanly at the board picker
          this.loadedBoardId = null;
          sceneStore.loadEntities([]);
          canvasStore.setCamera({ scale: 1.0, positionX: 0, positionY: 0 });
          rulerEngine.reset(0, 0, 0, false);
          historyManager.clear();
          selectionStore.clearSelection();
          inkingStore.resetSessionToolState();
          localStorage.removeItem(LAST_ACTIVE_KEY);
          this.setState({
            boards: [],
            activeBoardId: null,
            isLoading: false,
            currentView: 'gallery',
          });
          return;
        }

        // Boards exist — preload target record in background
        const lastActiveId = localStorage.getItem(LAST_ACTIVE_KEY);
        const targetId =
          lastActiveId && summaries.some((b) => b.id === lastActiveId)
            ? lastActiveId
            : summaries[0].id;

        const targetRecord = await storage.getBoard(targetId);
        this.loadedBoardId = targetRecord ? targetId : null;
        if (targetRecord) {
          sceneStore.loadEntities(targetRecord.canvasData.entities || []);
          canvasStore.setBoardTitle(targetRecord.title);
          if (targetRecord.canvasData.gridPattern) {
            canvasStore.setGridPattern(targetRecord.canvasData.gridPattern);
          }
          if (targetRecord.canvasData.camera) {
            canvasStore.setCamera(targetRecord.canvasData.camera);
          } else {
            canvasStore.setCamera({ scale: 1.0, positionX: 0, positionY: 0 });
          }
          if (targetRecord.canvasData.ruler) {
            rulerEngine.restoreState(targetRecord.canvasData.ruler);
          } else {
            rulerEngine.reset(0, 0, 0, false);
          }
        }

        this.setState({
          boards: summaries,
          activeBoardId: targetId,
          isLoading: false,
          currentView: 'gallery', // Always start at Whiteboard Picker
        });
      });
    } catch (err) {
      console.error('[BoardStore] Initialization error:', err);
      this.setState({ isLoading: false });
    }
  }

  /**
   * Generates a unique board identifier matching Open Whiteboard naming style
   */
  private generateId(): string {
    return `board_${Date.now()}_${Math.random().toString(36).substring(2, 8)}`;
  }

  /**
   * Sets search filter query for gallery
   */
  public setSearchQuery(query: string) {
    this.setState({ searchQuery: query });
  }

  /**
   * Gets filtered list of boards matching current search query
   */
  public getFilteredBoards(): BoardSummary[] {
    const q = this.state.searchQuery.trim().toLowerCase();
    if (!q) return this.state.boards;
    return this.state.boards.filter((b) => b.title.toLowerCase().includes(q));
  }

  /**
   * Navigates between Gallery ('gallery') and Canvas ('board')
   */
  public async navigateTo(view: 'gallery' | 'board') {
    if (this.state.currentView === 'board' && view === 'gallery') {
      // Flush save before leaving canvas
      await this.flushSave();
    }
    this.setState({ currentView: view });
  }

  /**
   * Creates a new blank whiteboard and transitions immediately to canvas
   */
  public async createNewBoard(customTitle?: string): Promise<string> {
    // Flush the active board only while its canvas is actually mounted.
    if (this.state.currentView === 'board') {
      await this.flushSave();
    } else {
      await this.saveQueue;
    }

    const newId = this.generateId();
    const title = customTitle || 'Untitled whiteboard';
    const now = new Date().toISOString();

    await this.runTransition(async () => {
      // Pristine board initialization (Milestone 18.1)
      sceneStore.loadEntities([]);
      this.loadedBoardId = newId;
      canvasStore.setBoardTitle(title);
      canvasStore.setCamera({ scale: 1.0, positionX: 0, positionY: 0 });
      rulerEngine.reset(0, 0, 0, false);
      historyManager.clear();
      selectionStore.clearSelection();
      inkingStore.resetSessionToolState();

      // Blank boards use BoardCard's adaptive Light/Dark dot grid (empty string)
      // so stale empty JPEGs never masquerade as rendered board previews.
      const newBoard: BoardRecord = {
        id: newId,
        title,
        thumbnailDataUrl: '',
        thumbnailVersion: CURRENT_THUMBNAIL_VERSION,
        createdAt: now,
        updatedAt: now,
        canvasData: {
          entities: [],
          gridPattern: canvasStore.getState().gridPattern,
          camera: { scale: 1.0, positionX: 0, positionY: 0 },
          ruler: { x: 0, y: 0, angle: 0, isVisible: false },
        },
      };

      await storage.saveBoard(newBoard);
      localStorage.setItem(LAST_ACTIVE_KEY, newId);

      const newSummary: BoardSummary = {
        id: newId,
        title,
        thumbnailDataUrl: '',
        thumbnailVersion: CURRENT_THUMBNAIL_VERSION,
        createdAt: now,
        updatedAt: now,
      };

      this.setState({
        boards: [newSummary, ...this.state.boards],
        activeBoardId: newId,
        currentView: 'board',
      });
    });

    return newId;
  }

  /**
   * Imports an external .whiteboard or JSON bundle into the repository and opens it
   */
  public async importBoard(title: string, canvasData: any): Promise<string> {
    if (this.state.currentView === 'board') {
      await this.flushSave();
    } else {
      await this.saveQueue;
    }

    const newId = this.generateId();

    await this.runTransition(async () => {
      const entities = canvasData?.entities || [];
      let thumbnail = '';
      try {
        thumbnail = await ExportEngine.generateThumbnail(entities);
      } catch (err) {
        console.warn('[BoardStore] Import thumbnail failed:', err);
      }
      const now = new Date().toISOString();
      const boardTitle = title || 'Imported Whiteboard';

      const camera = canvasData?.camera || { scale: 1.0, positionX: 0, positionY: 0 };
      const ruler = canvasData?.ruler || { x: 0, y: 0, angle: 0, isVisible: false };

      const record: BoardRecord = {
        id: newId,
        title: boardTitle,
        thumbnailDataUrl: thumbnail,
        thumbnailVersion: CURRENT_THUMBNAIL_VERSION,
        createdAt: now,
        updatedAt: now,
        canvasData: {
          entities,
          gridPattern: canvasData?.gridPattern || 'Dot',
          camera,
          ruler,
        },
      };

      await storage.saveBoard(record);
      localStorage.setItem(LAST_ACTIVE_KEY, newId);

      const summary: BoardSummary = {
        id: newId,
        title: boardTitle,
        thumbnailDataUrl: thumbnail,
        thumbnailVersion: CURRENT_THUMBNAIL_VERSION,
        createdAt: now,
        updatedAt: now,
      };

      sceneStore.loadEntities(entities);
      this.loadedBoardId = newId;
      canvasStore.setBoardTitle(boardTitle);
      if (record.canvasData.gridPattern) {
        canvasStore.setGridPattern(record.canvasData.gridPattern);
      }
      canvasStore.setCamera(camera);
      if (canvasData?.ruler) {
        rulerEngine.restoreState(canvasData.ruler);
      } else {
        rulerEngine.reset(0, 0, 0, false);
      }

      historyManager.clear();
      selectionStore.clearSelection();
      inkingStore.resetSessionToolState();

      this.setState({
        boards: [summary, ...this.state.boards],
        activeBoardId: newId,
        currentView: 'board',
      });
    });

    return newId;
  }

  /**
   * Opens an existing board by ID
   */
  public async openBoard(id: string): Promise<void> {
    if (this.state.activeBoardId === id && this.state.currentView === 'board') {
      return;
    }

    // Flush the active board only while its canvas is actually mounted.
    if (this.state.currentView === 'board') {
      await this.flushSave();
    } else {
      await this.saveQueue;
    }

    const record = await storage.getBoard(id);
    if (!record) {
      console.error('[BoardStore] Board not found:', id);
      return;
    }

    const prevVersion = record.thumbnailVersion;
    record.thumbnailDataUrl = await this.regenerateMissingThumbnail(record);
    if (record.thumbnailDataUrl && needsThumbnailBackfill('', record.canvasData.entities.length, prevVersion)) {
      record.thumbnailVersion = CURRENT_THUMBNAIL_VERSION;
    }

    await this.runTransition(async () => {
      // Isolate per-board canvas state (Milestone 18.2)
      selectionStore.clearSelection();
      historyManager.clear();
      inkingStore.resetSessionToolState();

      // Load board contents
      sceneStore.loadEntities(record.canvasData.entities || []);
      this.loadedBoardId = id;
      canvasStore.setBoardTitle(record.title);
      if (record.canvasData.gridPattern) {
        canvasStore.setGridPattern(record.canvasData.gridPattern);
      }

      // Restore isolated camera matrix
      if (record.canvasData.camera) {
        canvasStore.setCamera(record.canvasData.camera);
      } else {
        canvasStore.setCamera({ scale: 1.0, positionX: 0, positionY: 0 });
      }

      // Restore isolated ruler state
      if (record.canvasData.ruler) {
        rulerEngine.restoreState(record.canvasData.ruler);
      } else {
        rulerEngine.reset(0, 0, 0, false);
      }

      localStorage.setItem(LAST_ACTIVE_KEY, id);

      this.setState({
        activeBoardId: id,
        currentView: 'board',
        boards: this.state.boards.map((summary) =>
          summary.id === id
            ? {
                ...summary,
                thumbnailDataUrl: record.thumbnailDataUrl,
                ...(typeof record.thumbnailVersion === 'number'
                  ? { thumbnailVersion: record.thumbnailVersion }
                  : {}),
              }
            : summary
        ),
      });
    });
  }

  /**
   * Renames a whiteboard
   */
  public async renameBoard(id: string, newTitle: string): Promise<void> {
    const trimmed = newTitle.trim() || 'Untitled whiteboard';
    const record = await storage.getBoard(id);
    if (!record) return;

    record.title = trimmed;
    record.updatedAt = new Date().toISOString();
    await storage.saveBoard(record);

    if (id === this.state.activeBoardId) {
      canvasStore.setBoardTitle(trimmed);
    }

    const updatedBoards = this.state.boards.map((b) =>
      b.id === id ? { ...b, title: trimmed, updatedAt: record.updatedAt } : b
    );

    this.setState({ boards: updatedBoards });
  }

  /**
   * Duplicates an existing whiteboard
   */
  public async duplicateBoard(id: string): Promise<string> {
    const original = await storage.getBoard(id);
    if (!original) throw new Error('Original board not found');

    const newId = this.generateId();
    const now = new Date().toISOString();
    const clonedTitle = `${original.title} (Copy)`;

    // Clone all canvas entities with new IDs to prevent collisions
    const clonedEntities: CanvasEntity[] = (original.canvasData.entities || []).map((ent) => ({
      ...ent,
      id: `${ent.id}_copy_${Math.random().toString(36).substring(2, 6)}`,
    }));

    let clonedThumbnail = '';
    try {
      clonedThumbnail = await ExportEngine.generateThumbnail(clonedEntities);
    } catch (err) {
      console.warn('[BoardStore] Duplicate thumbnail failed:', err);
    }

    const duplicatedRecord: BoardRecord = {
      id: newId,
      title: clonedTitle,
      thumbnailDataUrl: clonedThumbnail,
      thumbnailVersion: CURRENT_THUMBNAIL_VERSION,
      createdAt: now,
      updatedAt: now,
      canvasData: {
        ...original.canvasData,
        entities: clonedEntities,
        camera: original.canvasData.camera
          ? { ...original.canvasData.camera }
          : { scale: 1.0, positionX: 0, positionY: 0 },
        ruler: original.canvasData.ruler
          ? { ...original.canvasData.ruler }
          : { x: 0, y: 0, angle: 0, isVisible: false },
      },
    };

    await storage.saveBoard(duplicatedRecord);

    const duplicatedSummary: BoardSummary = {
      id: newId,
      title: clonedTitle,
      thumbnailDataUrl: clonedThumbnail,
      thumbnailVersion: CURRENT_THUMBNAIL_VERSION,
      createdAt: now,
      updatedAt: now,
    };

    this.setState({
      boards: [duplicatedSummary, ...this.state.boards],
    });

    return newId;
  }

  /**
   * Clears the canvas and forgets which board was loaded. Must be called inside
   * `runTransition()` so the resulting store notifications cannot auto-save.
   */
  private clearLoadedBoard() {
    this.loadedBoardId = null;
    sceneStore.loadEntities([]);
    canvasStore.setBoardTitle('Untitled whiteboard');
    canvasStore.setCamera({ scale: 1.0, positionX: 0, positionY: 0 });
    rulerEngine.reset(0, 0, 0, false);
    historyManager.clear();
    selectionStore.clearSelection();
  }

  /**
   * Deletes a whiteboard by ID
   */
  public async deleteBoard(id: string): Promise<void> {
    // A pending debounce must never re-save the board we are deleting.
    this.cancelAutoSaveTimer();
    this.inFlightDeletedIds.add(id);

    try {
      await storage.deleteBoard(id);

      const remaining = this.state.boards.filter((b) => b.id !== id);
      const wasActive = this.state.activeBoardId === id;
      const hadLoadedBoard = this.loadedBoardId === id;
      const isGallery = this.state.currentView === 'gallery';

      // The canvas may still hold the deleted board's entities even when
      // `activeBoardId` moved on, so drop them before any further save.
      if (wasActive || hadLoadedBoard) {
        await this.runTransition(async () => {
          this.clearLoadedBoard();
          if (remaining.length === 0) {
            inkingStore.resetSessionToolState();
          }
        });
      }

      if (remaining.length === 0) {
        // No boards left — stay in (or return to) the board picker gallery.
        localStorage.removeItem(LAST_ACTIVE_KEY);
        this.setState({
          boards: [],
          activeBoardId: null,
          currentView: 'gallery',
        });
        return;
      }

      if (isGallery) {
        // Stay in gallery; never point `activeBoardId` at a board whose
        // contents are not loaded — that would let `flushSave()` overwrite it.
        if (wasActive) {
          localStorage.removeItem(LAST_ACTIVE_KEY);
        }
        this.setState({
          boards: remaining,
          activeBoardId: wasActive ? null : this.state.activeBoardId,
          currentView: 'gallery',
        });
        return;
      }

      // Board view: switch to the next available board when the deleted one was open.
      this.setState({ boards: remaining });
      if (wasActive) {
        await this.openBoard(remaining[0].id);
      }
    } finally {
      // The board is fully gone once every pending flush has observed the guard.
      this.inFlightDeletedIds.delete(id);
    }
  }

  /**
   * Immediately saves the currently active board to storage.
   * Calls are serialized so overlapping saves cannot interleave or resurrect data.
   */
  public flushSave(): Promise<void> {
    // An explicit flush supersedes any debounced save that is still pending.
    this.cancelAutoSaveTimer();
    const snapshot = this.captureSnapshot();
    const task = this.saveQueue.then(() => this.performFlushSave(snapshot));
    // Keep the chain alive even if a single save fails.
    this.saveQueue = task.catch((err) => {
      console.error('[BoardStore] Save queue error:', err);
    });
    return this.saveQueue;
  }

  private captureSnapshot(): SaveSnapshot | null {
    const boardId = this.state.activeBoardId;
    if (
      !boardId ||
      this.loadedBoardId !== boardId ||
      this.inFlightDeletedIds.has(boardId)
    ) {
      return null;
    }

    const currentRuler = rulerEngine.getState();
    const camera = canvasStore.getState().camera;
    return {
      boardId,
      title: canvasStore.getState().boardTitle || 'Untitled whiteboard',
      entities: sceneStore.serializeEntities(),
      gridPattern: canvasStore.getState().gridPattern,
      camera: { ...camera },
      ruler: {
        x: currentRuler.x,
        y: currentRuler.y,
        angle: currentRuler.angle,
        isVisible: currentRuler.isActive,
      },
      capturedAt: new Date().toISOString(),
    };
  }

  private async performFlushSave(snapshot: SaveSnapshot | null): Promise<void> {
    if (!snapshot) return;
    const { boardId } = snapshot;
    if (this.inFlightDeletedIds.has(boardId)) return;
    if (this.state.activeBoardId !== boardId) return;

    this.setState({ isSaving: true });

    try {
      let thumbnail = '';
      try {
        // Regenerating on every flush is also the thumbnail backfill path:
        // boards that skipped it (quota, large PDFs) get a fresh preview here.
        thumbnail = await ExportEngine.generateThumbnail(snapshot.entities);
      } catch (err) {
        console.warn('[BoardStore] Thumbnail generation failed, saving without it:', err);
        thumbnail = '';
      }

      // The board may have been deleted or swapped while the thumbnail was generated.
      if (this.inFlightDeletedIds.has(boardId)) return;
      if (this.state.activeBoardId !== boardId) return;

      const existing = await storage.getBoard(boardId);
      if (this.inFlightDeletedIds.has(boardId)) return;
      if (this.state.activeBoardId !== boardId) return;

      const record: BoardRecord = {
        id: boardId,
        title: snapshot.title,
        thumbnailDataUrl:
          snapshot.entities.length === 0
            ? ''
            : thumbnail || existing?.thumbnailDataUrl || '',
        thumbnailVersion:
          snapshot.entities.length === 0 || thumbnail
            ? CURRENT_THUMBNAIL_VERSION
            : existing?.thumbnailVersion ?? 1,
        createdAt: existing?.createdAt || snapshot.capturedAt,
        updatedAt: snapshot.capturedAt,
        canvasData: {
          entities: snapshot.entities,
          gridPattern: snapshot.gridPattern,
          camera: snapshot.camera,
          ruler: snapshot.ruler,
        },
      };

      await storage.saveBoard(record);

      const updatedBoards = this.state.boards.map((b) =>
        b.id === boardId
          ? {
              ...b,
              title: snapshot.title,
              thumbnailDataUrl: record.thumbnailDataUrl,
              thumbnailVersion: record.thumbnailVersion,
              updatedAt: record.updatedAt,
            }
          : b
      );

      // Re-sort boards so most recently updated is first
      updatedBoards.sort((a, b) => toTime(b.updatedAt) - toTime(a.updatedAt));

      this.setState({
        boards: updatedBoards,
        lastSavedAt: Date.now(),
      });
    } catch (err) {
      console.error('[BoardStore] Failed to flush save:', err);
    } finally {
      this.setState({ isSaving: false });
    }
  }

  /**
   * Schedules debounced auto-save (1200ms) on user inking or entity modification
   */
  public scheduleAutoSave() {
    if (this.isTransitioning) return;
    if (this.state.currentView !== 'board' || !this.state.activeBoardId) return;

    if (this.autoSaveTimer) {
      clearTimeout(this.autoSaveTimer);
    }

    this.autoSaveTimer = setTimeout(() => {
      this.autoSaveTimer = null;
      this.flushSave().catch((err) =>
        console.error('[BoardStore] Auto-save failed:', err)
      );
    }, 1200);
  }

  private setupAutoSaveSubscriptions() {
    // Listen to changes in sceneStore
    sceneStore.subscribe(() => {
      this.scheduleAutoSave();
    });

    // Listen to title, camera & grid changes in canvasStore
    let prevCamera = canvasStore.getState().camera;
    let prevGrid = canvasStore.getState().gridPattern;
    canvasStore.subscribe(() => {
      const state = canvasStore.getState();
      const activeSummary = this.state.boards.find((b) => b.id === this.state.activeBoardId);
      if (activeSummary && activeSummary.title !== state.boardTitle) {
        this.scheduleAutoSave();
      }
      if (state.camera !== prevCamera || state.gridPattern !== prevGrid) {
        prevCamera = state.camera;
        prevGrid = state.gridPattern;
        this.scheduleAutoSave();
      }
    });

    // Listen to ruler changes
    rulerEngine.subscribe(() => {
      this.scheduleAutoSave();
    });

    // Save before window unload
    if (typeof window !== 'undefined') {
      window.addEventListener('beforeunload', () => {
        if (
          !this.state.activeBoardId ||
          this.state.currentView !== 'board' ||
          this.loadedBoardId !== this.state.activeBoardId ||
          this.inFlightDeletedIds.has(this.state.activeBoardId)
        ) {
          return;
        }

        try {
          const id = this.state.activeBoardId;
          const now = new Date().toISOString();
          const entities = sceneStore.serializeEntities();
          const currentCamera = canvasStore.getState().camera;
          const currentRuler = rulerEngine.getState();
          const raw = localStorage.getItem(LOCALSTORAGE_PREFIX + id);
          const base = raw ? JSON.parse(raw) : { createdAt: now, thumbnailDataUrl: '' };
          const summaryEntry = this.state.boards.find((board) => board.id === id);
          const summaryThumbnail = summaryEntry?.thumbnailDataUrl || '';
          const hasPendingEdits = this.autoSaveTimer !== null && entities.length > 0;

          const record: BoardRecord = {
            id,
            title: canvasStore.getState().boardTitle || 'Untitled whiteboard',
            thumbnailDataUrl:
              entities.length === 0
                ? ''
                : resolveUnloadThumbnail(summaryThumbnail, base.thumbnailDataUrl),
            // If edits occurred after the last flushed thumbnail, mark version stale (1)
            // so the next startup backfills a fresh preview.
            thumbnailVersion: hasPendingEdits
              ? 1
              : summaryEntry?.thumbnailVersion ?? base.thumbnailVersion,
            createdAt: base.createdAt || now,
            updatedAt: now,
            canvasData: {
              entities,
              gridPattern: canvasStore.getState().gridPattern,
              camera: currentCamera,
              ruler: {
                x: currentRuler.x,
                y: currentRuler.y,
                angle: currentRuler.angle,
                isVisible: currentRuler.isActive,
              },
            },
          };

          // Electron: synchronous IPC write is atomic and quota-free.
          try {
            window.electronAPI?.saveBoardSync?.(record);
          } catch (err) {
            console.warn('[BoardStore] Synchronous Electron save failed:', err);
          }

          // Browser/localStorage: keep both the record and the id list in sync so
          // the board is not orphaned during the next reconciliation.
          localStorage.setItem(LOCALSTORAGE_PREFIX + id, JSON.stringify(record));
          const idsRaw = localStorage.getItem(LOCALSTORAGE_LIST_KEY);
          const ids: string[] = idsRaw ? JSON.parse(idsRaw) : [];
          if (!ids.includes(id)) {
            ids.push(id);
            localStorage.setItem(LOCALSTORAGE_LIST_KEY, JSON.stringify(ids));
          }
        } catch {
          // Best effort during unload; Electron already received the sync save.
        }
      });
    }
  }
}

export const boardStore = new BoardStore();

export function useBoardStore() {
  return useSyncExternalStore(boardStore.subscribe, boardStore.getSnapshot);
}

export function useBoardSelector<T>(selector: (state: BoardStoreState) => T): T {
  return useSyncExternalStore(boardStore.subscribe, () => selector(boardStore.getState()));
}
