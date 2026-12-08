/**
 * Open Whiteboard — Canvas Object Clipboard Serialization & Clipboard Engine
 *
 * Reverse-Engineered from REA Evidence:
 * - Evidence ID: ev_831acd44c31a321e3a17ab3924bd5869f9570d8df2628d65420e4a83373549de
 * - Source Modules: Module 517955 & 84781932 (Entity duplication & clipboard serialization)
 */

import type {
  CanvasEntity,
  InkStrokeEntity,
  NoteEntity,
  NoteGridEntity,
  TextEntity,
  ShapeEntity,
  ImageEntity,
  ReactionEntity,
  PDFDocumentEntity,
} from '../canvas/sceneGraph';
import { computeStrokeBounds, computeEntityBounds } from '../canvas/sceneGraph';
import { sceneStore } from '../store/sceneStore';
import { selectionStore } from '../store/selectionStore';
import { canvasStore } from '../store/canvasStore';
import { screenToWorld } from '../canvas/camera';
import { historyManager } from '../canvas/history';

export const CLIPBOARD_PAYLOAD_TYPE = 'open-whiteboard-entities';
export const CLIPBOARD_PAYLOAD_VERSION = 1;

export interface WhiteboardClipboardPayload {
  type: typeof CLIPBOARD_PAYLOAD_TYPE;
  version: number;
  entities: CanvasEntity[];
  copiedAt: number;
}

// In-memory fallback buffer (ensures copy/paste works even when system clipboard permissions are blocked)
let inMemoryClipboardBuffer: CanvasEntity[] | null = null;

// Cumulative offset tracker for consecutive Ctrl+V pastes
let consecutivePasteStep = 1;

// Tracks whether the most recent canvas copy actually reached the system clipboard.
let lastSystemClipboardWriteOk = false;

// Snapshot of pre-existing clipboard text captured when a canvas copy write failed,
// so stale text is not mistaken for a brand-new external copy.
let lastKnownForeignTextOnFailedWrite: string | null = null;

interface SystemClipboardSnapshot {
  text: string | null;
  imageDataUrl: string | null;
  imageMime: string | null;
  imageBlob: Blob | null;
  fileName: string | null;
}

const EMPTY_CLIPBOARD: SystemClipboardSnapshot = {
  text: null,
  imageDataUrl: null,
  imageMime: null,
  imageBlob: null,
  fileName: null,
};

function getElectronAPI(): Window['electronAPI'] {
  return typeof window !== 'undefined' ? window.electronAPI : undefined;
}

function cloneEntities(entities: CanvasEntity[]): CanvasEntity[] {
  return JSON.parse(JSON.stringify(entities)) as CanvasEntity[];
}

/**
 * Serializes an array of canvas entities into the standard Open Whiteboard clipboard format.
 */
export function serializeEntitiesToClipboard(entities: CanvasEntity[]): string {
  const payload: WhiteboardClipboardPayload = {
    type: CLIPBOARD_PAYLOAD_TYPE,
    version: CLIPBOARD_PAYLOAD_VERSION,
    entities: JSON.parse(JSON.stringify(entities)),
    copiedAt: Date.now(),
  };
  return JSON.stringify(payload, null, 2);
}

/**
 * Validates and parses a string to see if it represents an Open Whiteboard clipboard payload.
 */
export function parseClipboardPayload(text: string): WhiteboardClipboardPayload | null {
  if (!text || typeof text !== 'string') return null;
  const trimmed = text.trim();
  if (!trimmed.startsWith('{') || !trimmed.endsWith('}')) return null;

  try {
    const data = JSON.parse(trimmed);
    if (
      data &&
      data.type === CLIPBOARD_PAYLOAD_TYPE &&
      Array.isArray(data.entities) &&
      data.entities.length > 0
    ) {
      return data as WhiteboardClipboardPayload;
    }
  } catch {
    // Non-JSON clipboard data
  }
  return null;
}

/**
 * Reads the live system clipboard through Electron IPC first (no permission prompts),
 * then through the W3C async clipboard API in the browser.
 */
async function readSystemClipboard(): Promise<SystemClipboardSnapshot> {
  const snapshot: SystemClipboardSnapshot = { ...EMPTY_CLIPBOARD };
  const api = getElectronAPI();

  if (api?.readClipboard) {
    try {
      const result = await api.readClipboard();
      if (result) {
        if (typeof result.text === 'string') snapshot.text = result.text;
        if (result.imageDataUrl) {
          snapshot.imageDataUrl = result.imageDataUrl;
          snapshot.imageMime = result.imageMime || 'image/png';
        }
        if (result.fileName) snapshot.fileName = result.fileName;
      }
    } catch (err) {
      console.warn('[Clipboard] Electron clipboard read failed:', err);
    }
    return snapshot;
  }

  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.read) {
      const items = await navigator.clipboard.read();
      for (const item of items) {
        const imageType = item.types.find((type) => type.startsWith('image/'));
        if (imageType) {
          snapshot.imageBlob = await item.getType(imageType);
          snapshot.imageMime = imageType;
          break;
        }
      }
    }
  } catch (err) {
    // Permission denied / unsupported clipboard payload types
  }

  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.readText) {
      snapshot.text = await navigator.clipboard.readText();
    }
  } catch (err) {
    // Permission denied / not focused
  }

  return snapshot;
}

/**
 * Detects external plain text that should supersede an in-memory canvas copy.
 */
function isFreshExternalText(text: string | null): boolean {
  const trimmed = (text ?? '').trim();
  if (trimmed.length === 0) return false;
  if (parseClipboardPayload(trimmed)) return false;
  if (lastSystemClipboardWriteOk) return true;
  if (lastKnownForeignTextOnFailedWrite !== null) {
    return trimmed !== lastKnownForeignTextOnFailedWrite.trim();
  }
  return true;
}

/**
 * Resets the internal fallback buffer so stale canvas copies never shadow
 * freshly copied external images or text.
 */
export function clearInMemoryClipboardBuffer(): void {
  inMemoryClipboardBuffer = null;
  consecutivePasteStep = 1;
}

/**
 * Copies the provided entities to both system clipboard and in-memory buffer.
 */
export async function copyEntitiesToClipboard(entities: CanvasEntity[]): Promise<boolean> {
  if (!entities || entities.length === 0) return false;

  // Reset consecutive paste offset step on new copy
  consecutivePasteStep = 1;

  // Always update in-memory buffer
  inMemoryClipboardBuffer = cloneEntities(entities);

  const jsonString = serializeEntitiesToClipboard(entities);
  let wroteToSystemClipboard = false;

  // Prefer Electron's main-process clipboard: it works regardless of renderer focus.
  const api = getElectronAPI();
  if (api?.writeClipboardText) {
    try {
      const ok = await api.writeClipboardText(jsonString);
      wroteToSystemClipboard = ok !== false;
    } catch (err) {
      console.warn('[Clipboard] Electron clipboard write unavailable:', err);
    }
  }

  if (!wroteToSystemClipboard) {
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(jsonString);
        wroteToSystemClipboard = true;
      }
    } catch (err) {
      console.warn('[Clipboard] System clipboard writeText unavailable or permission denied:', err);
    }
  }

  lastSystemClipboardWriteOk = wroteToSystemClipboard;

  if (wroteToSystemClipboard) {
    lastKnownForeignTextOnFailedWrite = null;
  } else {
    // Remember what was already on the clipboard so old text is not treated as fresh.
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.readText) {
        const previousText = await navigator.clipboard.readText();
        lastKnownForeignTextOnFailedWrite = typeof previousText === 'string' ? previousText : '';
      }
    } catch {
      // Clipboard read unavailable — leave the snapshot unset.
    }
  }

  return true;
}

/**
 * Copies all currently selected canvas entities to clipboard.
 */
export async function copySelectedToClipboard(): Promise<boolean> {
  const selected = selectionStore.getSelectedEntities();
  if (selected.length === 0) return false;
  return copyEntitiesToClipboard(selected);
}

/**
 * Reads Open Whiteboard entities from the live system clipboard.
 * Returns `null` when the clipboard now holds an external image/text (the stale
 * in-memory buffer is invalidated) and only falls back to the memory buffer when
 * the system clipboard is empty/unavailable.
 */
export async function getClipboardEntities(): Promise<CanvasEntity[] | null> {
  const systemClipboard = await readSystemClipboard();
  const systemText = systemClipboard.text ?? '';

  const payload = parseClipboardPayload(systemText);
  if (payload && payload.entities && payload.entities.length > 0) {
    return cloneEntities(payload.entities);
  }

  if (systemClipboard.imageDataUrl || systemClipboard.imageBlob) {
    // External image supersedes any copied pen strokes.
    clearInMemoryClipboardBuffer();
    return null;
  }

  if (isFreshExternalText(systemText)) {
    clearInMemoryClipboardBuffer();
    return null;
  }

  if (inMemoryClipboardBuffer && inMemoryClipboardBuffer.length > 0) {
    return cloneEntities(inMemoryClipboardBuffer);
  }

  return null;
}

/**
 * Deserializes and clones entities with spatial offset, generates fresh IDs,
 * commits to sceneStore with atomic undo/redo, and selects newly pasted items.
 */
export function pasteEntities(
  entities: CanvasEntity[],
  customOffset?: { dx: number; dy: number }
): string[] {
  if (!entities || entities.length === 0) return [];

  const offset = customOffset ?? {
    dx: 24 * consecutivePasteStep,
    dy: 24 * consecutivePasteStep,
  };
  consecutivePasteStep++;

  const newIds: string[] = [];
  const clonedEntities: CanvasEntity[] = [];

  for (const entity of entities) {
    const newId = `${entity.type}_copy_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    newIds.push(newId);

    if (entity.type === 'stroke') {
      const stroke = entity as InkStrokeEntity;
      const points = stroke.points.map((p) => ({
        ...p,
        x: p.x + offset.dx,
        y: p.y + offset.dy,
      }));
      const bounds = computeStrokeBounds(
        points,
        stroke.width,
        Boolean(stroke.arrowStart || stroke.arrowEnd)
      );
      const clonedStroke: InkStrokeEntity = {
        ...stroke,
        id: newId,
        points,
        bounds,
        createdAt: Date.now(),
        updatedAt: Date.now(),
      };
      clonedEntities.push(clonedStroke);
    } else if (entity.type === 'noteGrid') {
      const grid = entity as NoteGridEntity;
      const newX = grid.x + offset.dx;
      const newY = grid.y + offset.dy;
      const clonedGrid: NoteGridEntity = {
        ...grid,
        id: newId,
        x: newX,
        y: newY,
        notes: grid.notes.map((n) => ({
          ...n,
          id: `note_copy_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        })),
        createdAt: Date.now(),
        updatedAt: Date.now(),
      };
      clonedGrid.bounds = computeEntityBounds(clonedGrid);
      clonedEntities.push(clonedGrid);
    } else {
      const box = entity as
        | NoteEntity
        | TextEntity
        | ShapeEntity
        | ImageEntity
        | ReactionEntity
        | PDFDocumentEntity;
      const newX = box.x + offset.dx;
      const newY = box.y + offset.dy;
      const clonedBox: CanvasEntity = {
        ...box,
        id: newId,
        x: newX,
        y: newY,
        createdAt: Date.now(),
        updatedAt: Date.now(),
      };
      clonedBox.bounds = computeEntityBounds(clonedBox);
      clonedEntities.push(clonedBox);
    }
  }

  historyManager.inUndoGroup('Paste Objects', () => {
    for (const ent of clonedEntities) {
      sceneStore.addEntity(ent, true);
    }
  });

  selectionStore.selectMultiple(newIds);
  return newIds;
}

function loadClipboardImage(dataUrl: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    if (!dataUrl) {
      resolve(null);
      return;
    }
    const img = new Image();
    let settled = false;
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      img.onload = null;
      img.onerror = null;
      resolve(null);
    }, 5000);

    img.onload = () => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(img);
    };
    img.onerror = () => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(null);
    };
    img.src = dataUrl;
  });
}

function getViewportCenter(worldPos?: { x: number; y: number }): { x: number; y: number } {
  if (worldPos) return worldPos;
  const camera = canvasStore.getState().camera;
  const viewportEl =
    typeof document !== 'undefined' ? document.querySelector('.whiteboard-canvas-viewport') : null;
  const rect = viewportEl?.getBoundingClientRect();
  const screenCenter = {
    x: rect
      ? rect.left + rect.width / 2
      : typeof window !== 'undefined'
        ? window.innerWidth / 2
        : 500,
    y: rect
      ? rect.top + rect.height / 2
      : typeof window !== 'undefined'
        ? window.innerHeight / 2
        : 400,
  };
  return screenToWorld(screenCenter, camera, rect);
}

/**
 * Inserts an image data URL as a centered ImageEntity (shared by blob and
 * Electron/native clipboard image paste paths).
 */
export async function pasteImageDataUrl(
  dataUrl: string,
  fileName?: string,
  worldPos?: { x: number; y: number }
): Promise<string | null> {
  const img = await loadClipboardImage(dataUrl);
  if (!img) return null;

  let w = img.naturalWidth || 360;
  let h = img.naturalHeight || 270;
  const maxDim = 480;
  if (w > maxDim || h > maxDim) {
    if (w > h) {
      h = Math.round((h * maxDim) / w);
      w = maxDim;
    } else {
      w = Math.round((w * maxDim) / h);
      h = maxDim;
    }
  }

  const center = getViewportCenter(worldPos);
  const timestamp = Date.now();
  const id = `image_paste_${timestamp}_${Math.random().toString(36).slice(2, 6)}`;
  const x = Math.round(center.x - w / 2);
  const y = Math.round(center.y - h / 2);

  const imageEntity: ImageEntity = {
    id,
    type: 'image',
    x,
    y,
    width: w,
    height: h,
    src: dataUrl,
    isLockedToBackground: false,
    isLocked: false,
    fileName: fileName || 'Pasted Image',
    zIndex: 100,
    bounds: {
      minX: x,
      minY: y,
      maxX: x + w,
      maxY: y + h,
    },
    createdAt: timestamp,
    updatedAt: timestamp,
  };

  historyManager.inUndoGroup('Paste Image', () => {
    sceneStore.addEntity(imageEntity, true);
  });
  selectionStore.select(id);
  return id;
}

/**
 * Pastes an image Blob into the scene, centering it in the active camera viewport,
 * records in Undo/Redo history, and selects the new Image entity.
 */
export async function pasteImageBlob(
  blob: Blob,
  worldPos?: { x: number; y: number }
): Promise<string | null> {
  const dataUrl = await new Promise<string | null>((resolve) => {
    try {
      const reader = new FileReader();
      reader.onload = (event) => resolve((event.target?.result as string) || null);
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(blob);
    } catch {
      resolve(null);
    }
  });

  if (!dataUrl) return null;
  const fileName = typeof File !== 'undefined' && blob instanceof File ? blob.name : undefined;
  return pasteImageDataUrl(dataUrl, fileName, worldPos);
}

/**
 * Pastes external plain text as a new TextEntity centered in the active viewport.
 */
export function pastePlainText(
  text: string,
  worldPos?: { x: number; y: number }
): string {
  const center = getViewportCenter(worldPos);

  const timestamp = Date.now();
  const id = `text_paste_${timestamp}_${Math.random().toString(36).slice(2, 6)}`;
  const width = Math.min(400, Math.max(200, text.length * 9));
  const height = 60;
  const x = Math.round(center.x - width / 2);
  const y = Math.round(center.y - height / 2);

  const textEntity: TextEntity = {
    id,
    type: 'text',
    x,
    y,
    width,
    height,
    text,
    fontSize: 18,
    color: '#1F1F1F',
    zIndex: 200,
    bounds: {
      minX: x,
      minY: y,
      maxX: x + width,
      maxY: y + height,
    },
    createdAt: timestamp,
    updatedAt: timestamp,
  };

  historyManager.inUndoGroup('Paste Text', () => {
    sceneStore.addEntity(textEntity, true);
  });
  selectionStore.select(id);
  return id;
}

/**
 * Universal paste orchestrator (system clipboard first):
 * 1. Whiteboard entity JSON  -> pasteEntities
 * 2. Image (`image/*`)       -> invalidate memory buffer, paste image (image wins over text)
 * 3. Fresh external text     -> invalidate memory buffer, pastePlainText
 * 4. In-memory fallback      -> only when no JSON, image, or fresh external text exists
 */
export async function executeUniversalPaste(): Promise<boolean> {
  const systemClipboard = await readSystemClipboard();
  const systemText = systemClipboard.text ?? '';

  // 1. Serialized whiteboard entities
  const payload = parseClipboardPayload(systemText);
  if (payload && payload.entities && payload.entities.length > 0) {
    pasteEntities(payload.entities);
    return true;
  }

  // 2. Images take priority over any accompanying plain text (e.g. image URL).
  if (systemClipboard.imageDataUrl) {
    clearInMemoryClipboardBuffer();
    const id = await pasteImageDataUrl(
      systemClipboard.imageDataUrl,
      systemClipboard.fileName || systemClipboard.imageMime || 'Pasted Image'
    );
    if (id) return true;
  }

  if (systemClipboard.imageBlob) {
    clearInMemoryClipboardBuffer();
    const id = await pasteImageBlob(systemClipboard.imageBlob);
    if (id) return true;
  }

  // 3. External plain text
  if (isFreshExternalText(systemText)) {
    clearInMemoryClipboardBuffer();
    pastePlainText(systemText.trim());
    return true;
  }

  // 4. In-memory fallback (system clipboard unavailable/denied or still holds our copy)
  if (inMemoryClipboardBuffer && inMemoryClipboardBuffer.length > 0) {
    pasteEntities(cloneEntities(inMemoryClipboardBuffer));
    return true;
  }

  return false;
}

export function getInMemoryClipboardBuffer(): CanvasEntity[] | null {
  return inMemoryClipboardBuffer ? cloneEntities(inMemoryClipboardBuffer) : null;
}
