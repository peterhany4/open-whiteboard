/**
 * Open Whiteboard — Milestone 47 Verification Suite
 *
 * Verifies:
 * 1. Fine-grained zoom: ZOOM_STEP 1.10, clamped setZoom([0.1, 10.0])
 * 2. Wheel normalization (deltaMode 1/2) and ~7% / ~2% zoom rates
 * 3. ZoomHUD popover wiring: slider, % input, presets, Reset to 100%
 * 4. ExportEngine PDF page-1 thumbnail framing, fallback card, min stroke width
 * 5. boardStore beforeunload thumbnail preservation and missing-thumbnail backfill
 */

import assert from 'node:assert';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { canvasStore } from '../src/store/canvasStore';
import {
  MIN_SCALE,
  MAX_SCALE,
  normalizeWheelDeltaY,
  calculateWheelZoomFactor,
} from '../src/canvas/camera';
import {
  ExportEngine,
  getThumbnailFrameBounds,
  getThumbnailStrokeWidth,
} from '../src/tools/ExportEngine';
import {
  boardStore,
  CURRENT_THUMBNAIL_VERSION,
  resolveUnloadThumbnail,
  needsThumbnailBackfill,
} from '../src/store/boardStore';
import type {
  AABB,
  CanvasEntity,
  InkStrokeEntity,
  PDFDocumentEntity,
} from '../src/canvas/sceneGraph';

// ================= Browser mocks =================

const createdCanvases: Array<{ ctx: any }> = [];

function createMockCanvas(): any {
  const ctx: any = new Proxy(
    {
      _scale: 1,
      lineWidth: 0,
      getTransform() {
        return { a: this._scale };
      },
      scale(x: number) {
        this._scale *= Math.abs(x);
      },
    },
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

  const canvas: any = {
    width: 0,
    height: 0,
    ctx,
    getContext: () => ctx,
    toDataURL: () => 'data:image/jpeg;base64,M47THUMBNAIL',
  };
  createdCanvases.push(canvas);
  return canvas;
}

const storageMap = new Map<string, string>();
const localStorageMock = {
  get length() {
    return storageMap.size;
  },
  key(index: number): string | null {
    return [...storageMap.keys()][index] ?? null;
  },
  getItem: (key: string) => (storageMap.has(key) ? (storageMap.get(key) as string) : null),
  setItem: (key: string, value: string) => {
    storageMap.set(key, String(value));
  },
  removeItem: (key: string) => {
    storageMap.delete(key);
  },
  clear: () => {
    storageMap.clear();
  },
};

(globalThis as any).window = {
  innerWidth: 1920,
  innerHeight: 1080,
  addEventListener: () => {},
  removeEventListener: () => {},
  dispatchEvent: () => true,
  localStorage: localStorageMock,
};
(globalThis as any).localStorage = localStorageMock;
(globalThis as any).document = {
  activeElement: null,
  getElementById: () => null,
  querySelector: () => null,
  querySelectorAll: () => [],
  createElement: (tag: string) => (tag === 'canvas' ? createMockCanvas() : { style: {}, click: () => {} }),
  body: { appendChild: () => {}, removeChild: () => {} },
};
(globalThis as any).Path2D = class Path2D {
  constructor(public readonly path: string) {}
};

// Seed a persisted non-empty board with a missing preview for the backfill test.
const SEED_BOARD_ID = 'board_seed';
const seedNote: CanvasEntity = {
  id: 'note_seed',
  type: 'note',
  x: 0,
  y: 0,
  width: 120,
  height: 90,
  text: 'Seeded note',
  color: '#FFF2AB',
  zIndex: 100,
  bounds: { minX: 0, minY: 0, maxX: 120, maxY: 90 },
  createdAt: 1,
  updatedAt: 1,
};
storageMap.set(
  `whiteboard:board:${SEED_BOARD_ID}`,
  JSON.stringify({
    id: SEED_BOARD_ID,
    title: 'Seeded board',
    thumbnailDataUrl: '',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    canvasData: { entities: [seedNote], gridPattern: 'Dot' },
  })
);
const STALE_BOARD_ID = 'board_stale_pre_m47';
storageMap.set(
  `whiteboard:board:${STALE_BOARD_ID}`,
  JSON.stringify({
    id: STALE_BOARD_ID,
    title: 'Legacy white-frame board',
    thumbnailDataUrl: 'data:image/jpeg;base64,OLDEMPTYFRAME',
    createdAt: '2026-01-02T00:00:00.000Z',
    updatedAt: '2026-01-02T00:00:00.000Z',
    canvasData: { entities: [seedNote], gridPattern: 'Dot' },
  })
);
storageMap.set('whiteboard:board_ids', JSON.stringify([SEED_BOARD_ID, STALE_BOARD_ID]));

// ================= Helpers =================

let checks = 0;

function check(name: string, assertion: () => void) {
  assertion();
  checks += 1;
  console.log(`✓ ${name}`);
}

async function checkAsync(name: string, assertion: () => Promise<void>) {
  await assertion();
  checks += 1;
  console.log(`✓ ${name}`);
}

function readSource(relativePath: string): string {
  return readFileSync(path.resolve(process.cwd(), relativePath), 'utf8');
}

function makePdf(id: string, bounds: AABB, overrides: Partial<PDFDocumentEntity> = {}): PDFDocumentEntity {
  return {
    id,
    type: 'pdf_document',
    x: bounds.minX,
    y: bounds.minY,
    width: bounds.maxX - bounds.minX,
    height: bounds.maxY - bounds.minY,
    title: 'Test PDF',
    pdfData: '',
    currentPage: 1,
    totalPages: 20,
    zIndex: 70,
    bounds,
    createdAt: 1,
    updatedAt: 1,
    ...overrides,
  };
}

function makeStroke(id: string, width: number): InkStrokeEntity {
  return {
    id,
    type: 'stroke',
    tool: 'pen',
    color: '#000000',
    width,
    points: [
      { x: 0, y: 0 },
      { x: 100, y: 0 },
    ],
    zIndex: 200,
    bounds: { minX: 0, minY: -5, maxX: 100, maxY: 5 },
    createdAt: 1,
    updatedAt: 1,
  };
}

export async function runAllTests() {
  console.log('=== Starting Milestone 47 Zoom & Thumbnail Suite ===\n');

  // 1. Fine-grained zoom steps and clamping
  console.log('1. Testing ZOOM_STEP and setZoom clamping:');
  canvasStore.setZoom(1);

  check('1.1 Zoom In applies a fine 10% step (1.00 → 1.10)', () => {
    canvasStore.zoomIn();
    assert.equal(canvasStore.getState().camera.scale, 1.1);
  });

  check('1.2 Zoom Out reverses the 10% step (1.10 → 1.00)', () => {
    canvasStore.zoomOut();
    assert.ok(Math.abs(canvasStore.getState().camera.scale - 1) < 0.001);
  });

  check('1.3 setZoom clamps above MAX_SCALE (10.0)', () => {
    canvasStore.setZoom(50);
    assert.equal(canvasStore.getState().camera.scale, MAX_SCALE);
  });

  check('1.4 setZoom clamps below MIN_SCALE (0.1)', () => {
    canvasStore.setZoom(0.001);
    assert.equal(canvasStore.getState().camera.scale, MIN_SCALE);
  });

  check('1.5 setZoom accepts in-range absolute scales', () => {
    canvasStore.setZoom(2.5);
    assert.equal(canvasStore.getState().camera.scale, 2.5);
    canvasStore.setZoom(1);
  });

  // 2. Wheel normalization and zoom rates
  console.log('\n2. Testing wheel delta normalization and rates:');

  check('2.1 deltaMode line/page deltas convert to pixels', () => {
    assert.equal(normalizeWheelDeltaY(3, 1), 48);
    assert.equal(normalizeWheelDeltaY(1, 2), 120);
    assert.equal(normalizeWheelDeltaY(100, 0), 100);
  });

  check('2.2 per-event delta spikes clamp to ±240px', () => {
    assert.equal(normalizeWheelDeltaY(5000, 0), 240);
    assert.equal(normalizeWheelDeltaY(-5000, 0), -240);
  });

  check('2.3 one standard notch zooms ~7% and Shift micro-zoom ~2%', () => {
    const normal = calculateWheelZoomFactor(-100, 0, false);
    const micro = calculateWheelZoomFactor(-100, 0, true);
    assert.ok(normal > 1.07 && normal < 1.075, `expected ~7%, got ${normal}`);
    assert.ok(micro > 1.019 && micro < 1.021, `expected ~2%, got ${micro}`);
  });

  check('2.4 scrolling down zooms out and scrolling up zooms in', () => {
    assert.ok(calculateWheelZoomFactor(100, 0, false) < 1);
    assert.ok(calculateWheelZoomFactor(-100, 0, false) > 1);
  });

  // 3. ZoomHUD popover source contract
  console.log('\n3. Auditing ZoomHUD popover wiring:');
  const zoomHudSource = readSource('src/components/hud/ZoomHUD.tsx');

  check('3.1 the % pill toggles #wb-zoom-popover instead of resetting zoom', () => {
    assert.ok(zoomHudSource.includes('id="wb-zoom-popover"'));
    assert.ok(zoomHudSource.includes('setIsZoomPopoverOpen((open) => !open)'));
    assert.ok(zoomHudSource.includes('aria-controls="wb-zoom-popover"'));
  });

  check('3.2 popover ships slider, editable % input, presets and Reset to 100%', () => {
    assert.ok(zoomHudSource.includes('type="range"'));
    assert.ok(zoomHudSource.includes('type="number"'));
    assert.ok(zoomHudSource.includes('ZOOM_PRESETS = [0.5, 0.75, 1, 1.25, 1.5, 2]'));
    assert.ok(zoomHudSource.includes('Reset to 100%'));
    assert.ok(zoomHudSource.includes('canvasStore.setZoom(scale)'));
  });

  check('3.3 popover dismisses on outside pointerdown and Escape', () => {
    assert.ok(zoomHudSource.includes("window.addEventListener('pointerdown'"));
    assert.ok(zoomHudSource.includes("e.key === 'Escape'"));
  });

  // 4. ExportEngine PDF thumbnails
  console.log('\n4. Testing ExportEngine PDF thumbnail support:');

  check('4.1 minimum thumbnail stroke width scales with the board scale', () => {
    assert.equal(getThumbnailStrokeWidth(0.5, 0.2), 6.25);
    assert.equal(getThumbnailStrokeWidth(4, 1), 4);
    assert.equal(getThumbnailStrokeWidth(2, 0.00001), 12500);
  });

  check('4.2 tall multi-page PDFs frame around page 1 + header', () => {
    const doc = makePdf('pdf_tall', { minX: 0, minY: 0, maxX: 800, maxY: 12000 });
    const bounds = getThumbnailFrameBounds([doc]);
    assert.ok(bounds);
    assert.equal(bounds!.maxY, 46 + Math.round(800 * 1.414));
  });

  check('4.3 rasterized page aspect ratio overrides the A4 framing estimate', () => {
    const doc = makePdf('pdf_letter', { minX: 0, minY: 0, maxX: 800, maxY: 12000 });
    const bounds = getThumbnailFrameBounds([doc], new Map([['pdf_letter', 1.3]]));
    assert.ok(bounds);
    assert.equal(bounds!.maxY, 46 + 1040);
  });

  check('4.4 non-PDF entities keep their real bounds and empty boards return null', () => {
    const note: CanvasEntity = {
      id: 'note_a',
      type: 'note',
      x: 10,
      y: 20,
      width: 100,
      height: 80,
      text: 'Note',
      color: '#FFF2AB',
      zIndex: 100,
      bounds: { minX: 10, minY: 20, maxX: 110, maxY: 100 },
      createdAt: 1,
      updatedAt: 1,
    };
    const bounds = getThumbnailFrameBounds([note]);
    assert.ok(bounds);
    assert.deepEqual(bounds, note.bounds);
    assert.equal(getThumbnailFrameBounds([]), null);
  });

  await checkAsync('4.5 PDF thumbnails fall back to a card when page 1 is unavailable', async () => {
    createdCanvases.length = 0;
    const doc = makePdf('pdf_no_data', { minX: 0, minY: 0, maxX: 800, maxY: 12000 });
    const dataUrl = await ExportEngine.generateThumbnail([doc]);
    assert.equal(dataUrl, 'data:image/jpeg;base64,M47THUMBNAIL');
    assert.equal(createdCanvases.length, 1);
  });

  await checkAsync('4.6 thin strokes are widened to stay visible at thumbnail scale', async () => {
    createdCanvases.length = 0;
    const stroke = makeStroke('stroke_thin', 0.5);
    await ExportEngine.generateThumbnail([stroke], 320, 180);
    const ctx = createdCanvases[0].ctx;
    const expected = getThumbnailStrokeWidth(0.5, ctx.getTransform().a);
    assert.ok(ctx.lineWidth >= expected - 0.0001, `lineWidth ${ctx.lineWidth} < ${expected}`);
    assert.ok(ctx.lineWidth > 0.5);
  });

  check('4.7 ExportEngine wires PDF case, bounded cache and page-1 framing', () => {
    const exportSource = readSource('src/tools/ExportEngine.ts');
    assert.ok(exportSource.includes("case 'pdf_document':"));
    assert.ok(exportSource.includes('PDF_PREVIEW_TIMEOUT_MS = 2500'));
    assert.ok(exportSource.includes("await import('pdfjs-dist')"));
    assert.ok(exportSource.includes('getThumbnailFrameBounds(sorted, pdfAspectRatios)'));
    assert.ok(exportSource.includes('pdfPreviewCache.set(doc.id, preview)'));
  });

  // 5. boardStore thumbnail persistence
  console.log('\n5. Testing boardStore thumbnail preservation and backfill:');

  check('5.1 beforeunload prefers the in-memory summary thumbnail', () => {
    assert.equal(resolveUnloadThumbnail('summary-thumb', 'stored-thumb'), 'summary-thumb');
  });

  check('5.2 beforeunload falls back to the stored mirror, never wiping it', () => {
    assert.equal(resolveUnloadThumbnail('', 'stored-thumb'), 'stored-thumb');
    assert.equal(resolveUnloadThumbnail(undefined, undefined), '');
  });

  check('5.3 non-empty boards with missing or pre-M47 stale thumbnails need backfill', () => {
    assert.equal(needsThumbnailBackfill('', 2), true);
    assert.equal(needsThumbnailBackfill(undefined, 1), true);
    assert.equal(needsThumbnailBackfill('legacy-white-thumb', 2), true);
    assert.equal(needsThumbnailBackfill('legacy-white-thumb', 2, 1), true);
    assert.equal(needsThumbnailBackfill('thumb', 2, CURRENT_THUMBNAIL_VERSION), false);
    assert.equal(needsThumbnailBackfill('', 0), false);
  });

  check('5.4 initialize/openBoard/flushSave trigger thumbnail backfill', () => {
    const storeSource = readSource('src/store/boardStore.ts');
    assert.ok(storeSource.includes('resolveUnloadThumbnail(summaryThumbnail, base.thumbnailDataUrl)'));
    assert.ok(storeSource.includes('await this.backfillMissingThumbnails(storedSummaries)'));
    assert.ok(storeSource.includes('await this.regenerateMissingThumbnail(record)'));
    assert.ok(storeSource.includes('thumbnail || existing?.thumbnailDataUrl'));
  });

  await checkAsync('5.5 initialize backfills missing and pre-M47 stale previews for non-empty boards', async () => {
    await boardStore.initialize();
    const summary = boardStore.getState().boards.find((board) => board.id === SEED_BOARD_ID);
    assert.equal(summary?.thumbnailDataUrl, 'data:image/jpeg;base64,M47THUMBNAIL');
    assert.equal(summary?.thumbnailVersion, CURRENT_THUMBNAIL_VERSION);
    const mirrored = JSON.parse(storageMap.get(`whiteboard:board:${SEED_BOARD_ID}`) || '{}');
    assert.equal(mirrored.thumbnailDataUrl, 'data:image/jpeg;base64,M47THUMBNAIL');
    assert.equal(mirrored.thumbnailVersion, CURRENT_THUMBNAIL_VERSION);

    const staleSummary = boardStore.getState().boards.find((board) => board.id === STALE_BOARD_ID);
    assert.equal(staleSummary?.thumbnailDataUrl, 'data:image/jpeg;base64,M47THUMBNAIL');
    assert.equal(staleSummary?.thumbnailVersion, CURRENT_THUMBNAIL_VERSION);
  });

  // 6. CanvasViewport wheel source contract
  console.log('\n6. Auditing CanvasViewport wheel wiring:');

  check('6.1 Ctrl+Wheel uses the normalized wheel rate helper', () => {
    const viewportSource = readSource('src/canvas/CanvasViewport.tsx');
    assert.ok(viewportSource.includes('calculateWheelZoomFactor(e.deltaY, e.deltaMode, e.shiftKey)'));
    assert.ok(!viewportSource.includes('Math.pow(1.002'));
  });

  console.log(`\n✅ Milestone 47: ${checks}/${checks} checks passed (100%).`);
}
