/**
 * Open Whiteboard — Milestone 43 Verification Suite
 *
 * Covers:
 * 1. Fresh Pen 1–5 defaults (colors, level-3 thickness, arrow mode, eraser mode)
 * 2. Immediate localStorage persistence for every preference mutation
 * 3. Cross-board lifecycle preservation with ephemeral session reset
 * 4. App-restart hydration via reloadPersistedPreferences()
 * 5. Corrupt/partial payload per-field fallback
 * 6. Factory reset via resetToDefaults() clearing persisted overrides
 * 7. Slot-based InkToolbar tooltips
 */

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import {
  INKING_PREFS_STORAGE_KEY,
  PEN_THICKNESSES,
  createDefaultInkingState,
  inkingStore,
  loadPersistedPreferences,
} from '../src/store/inkingStore';
import type { PenSlot, PenSlotState } from '../src/store/inkingStore';
import { boardStore } from '../src/store/boardStore';

// ================= Browser / Electron mocks =================

const storageMap = new Map<string, string>();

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
    storageMap.set(key, String(value));
  },
  removeItem(key: string): void {
    storageMap.delete(key);
  },
  clear(): void {
    storageMap.clear();
  },
};

interface StoredBoard {
  id: string;
  title: string;
  thumbnailDataUrl: string;
  createdAt: string;
  updatedAt: string;
  canvasData: {
    entities: unknown[];
    gridPattern?: string;
    camera?: { scale: number; positionX: number; positionY: number };
    ruler?: { x: number; y: number; angle: number; isVisible: boolean };
  };
}

const electronBoards = new Map<string, StoredBoard>();

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

const electronAPI = {
  isElectron: true,
  listBoards: async () => ({
    summaries: [...electronBoards.values()].map((record) => ({
      id: record.id,
      title: record.title,
      thumbnailDataUrl: record.thumbnailDataUrl,
      createdAt: record.createdAt,
      updatedAt: record.updatedAt,
    })),
    deletedIds: [],
  }),
  getBoard: async (id: string) =>
    electronBoards.has(id) ? clone(electronBoards.get(id) as StoredBoard) : null,
  saveBoard: async (record: StoredBoard) => {
    electronBoards.set(record.id, clone(record));
    return true;
  },
  saveBoardSync: (record: StoredBoard) => {
    electronBoards.set(record.id, clone(record));
    return true;
  },
  deleteBoard: async (id: string) => {
    electronBoards.delete(id);
    return true;
  },
};

const windowMock: Record<string, unknown> = {
  innerWidth: 1920,
  innerHeight: 1080,
  addEventListener: () => {},
  removeEventListener: () => {},
  dispatchEvent: () => true,
  localStorage: localStorageMock,
  electronAPI,
};

(globalThis as unknown as { window: unknown }).window = windowMock;
(globalThis as unknown as { localStorage: unknown }).localStorage = localStorageMock;

const canvasContext = new Proxy(
  {},
  {
    get(target: Record<string, unknown>, property: string) {
      if (property in target) return target[property];
      return () => {};
    },
    set(target: Record<string, unknown>, property: string, value: unknown) {
      target[property] = value;
      return true;
    },
  }
);

const canvasMock = {
  width: 0,
  height: 0,
  getContext: () => canvasContext,
  toDataURL: () => 'data:image/jpeg;base64,TESTTHUMBNAIL',
};

(globalThis as unknown as { document: unknown }).document = {
  activeElement: null,
  querySelector: () => null,
  querySelectorAll: () => [],
  createElement: (tag: string) =>
    tag === 'canvas' ? { ...canvasMock } : { style: {}, click: () => {} },
  body: { appendChild: () => {}, removeChild: () => {} },
};

class FakeImage {
  naturalWidth = 320;
  naturalHeight = 180;
  crossOrigin = '';
  onload: (() => void) | null = null;
  onerror: ((err: unknown) => void) | null = null;

  set src(value: string) {
    if (!value) return;
    setTimeout(() => this.onload?.(), 0);
  }
}

(globalThis as unknown as { Image: unknown }).Image = FakeImage;

// ================= Test helpers =================

let assertions = 0;

function check(name: string, fn: () => void) {
  fn();
  assertions += 1;
  console.log(`✓ ${name}`);
}

function getStoredPreferences(): Record<string, any> | null {
  const raw = localStorageMock.getItem(INKING_PREFS_STORAGE_KEY);
  return raw ? JSON.parse(raw) : null;
}

const EXPECTED_DEFAULT_COLORS: Record<PenSlot, string> = {
  Pen1: '#EC008C',
  Pen2: '#914BB8',
  Pen3: '#7EC400',
  Pen4: '#3ECCFD',
  Pen5: '#000000',
  PenEffect: '#AE198D',
};

function assertDefaultPens(state: ReturnType<typeof createDefaultInkingState>) {
  for (const slot of ['Pen1', 'Pen2', 'Pen3', 'Pen4', 'Pen5'] as PenSlot[]) {
    assert.equal(state.pens[slot].color, EXPECTED_DEFAULT_COLORS[slot], `${slot} color`);
    assert.equal(state.pens[slot].thickness, 4, `${slot} thickness`);
    assert.equal(state.pens[slot].arrowMode, 'NoArrow', `${slot} arrow mode`);
  }
  assert.equal(state.eraser.mode, 'PointEraser');
}

function assertCustomizedPens(state: { pens: Record<PenSlot, PenSlotState>; eraser: { mode: string } }) {
  assert.equal(state.pens.Pen1.color, '#123456');
  assert.equal(state.pens.Pen2.thickness, 8);
  assert.equal(state.pens.Pen3.arrowMode, 'InkSingleArrow');
  assert.equal(state.pens.Pen4.color, '#FF8800');
  assert.equal(state.pens.Pen4.effect, 'rainbow');
  assert.equal(state.eraser.mode, 'StrokeEraser');
}

// ================= Suite =================

async function runAllTests(): Promise<void> {
  console.log('=== Milestone 43: Pen Defaults & Tool Preferences Verification ===\n');

  // -------------------------------------------------------------------------
  console.log('1. Fresh Pen 1–5 defaults');
  // -------------------------------------------------------------------------
  const defaults = createDefaultInkingState();
  check('Pen 1–5 use the Milestone 43 palette at 4px', () => {
    assertDefaultPens(defaults);
  });
  check('level 3 of PEN_THICKNESSES is 4px', () => {
    assert.equal(PEN_THICKNESSES[2], 4);
  });
  check('initial store state hydrates the same fresh defaults', () => {
    assertDefaultPens(inkingStore.getState());
  });
  check('InkToolbar tooltips use slot labels instead of color names', () => {
    const toolbarSource = readFileSync('src/components/toolbar/InkToolbar.tsx', 'utf8');
    for (const label of ['Pen 1 (Alt+W)', 'Pen 2', 'Pen 3', 'Pen 4', 'Pen 5']) {
      assert.ok(toolbarSource.includes(label), `missing tooltip "${label}"`);
    }
    assert.ok(!toolbarSource.includes('Black Pen (Alt+W)'));
    assert.ok(!toolbarSource.includes('Forest Green Pen'));
  });

  // -------------------------------------------------------------------------
  console.log('\n2. Immediate persistence of preference mutations');
  // -------------------------------------------------------------------------
  check('every preference setter writes versioned localStorage state', () => {
    inkingStore.resetToDefaults();
    assert.equal(localStorageMock.getItem(INKING_PREFS_STORAGE_KEY), null);

    inkingStore.setPenColor('Pen1', '#123456');
    inkingStore.setPenThickness('Pen2', 8);
    inkingStore.setPenArrowMode('Pen3', 'InkSingleArrow');
    inkingStore.setPenColor('Pen4', '#FF8800', 'rainbow');
    inkingStore.setEraserMode('StrokeEraser');
    inkingStore.setHighlighterColor('#00FF00');
    inkingStore.setHighlighterThickness(24);
    inkingStore.setLaserColor('#00FFFF');
    inkingStore.setLaserThickness(8);

    const stored = getStoredPreferences();
    assert.ok(stored, 'preferences must be written to localStorage');
    assert.equal(stored!.version, 1);
    assert.equal(stored!.pens.Pen1.color, '#123456');
    assert.equal(stored!.pens.Pen2.thickness, 8);
    assert.equal(stored!.pens.Pen3.arrowMode, 'InkSingleArrow');
    assert.equal(stored!.pens.Pen4.effect, 'rainbow');
    assert.deepEqual(stored!.pens.Pen4.recentColors.slice(0, 1), ['#FF8800']);
    assert.equal(stored!.eraser.mode, 'StrokeEraser');
    assert.equal(stored!.highlighter.color, '#00FF00');
    assert.equal(stored!.highlighter.thickness, 24);
    assert.equal(stored!.laser.color, '#00FFFF');
    assert.equal(stored!.laser.thickness, 8);
  });

  // -------------------------------------------------------------------------
  console.log('\n3. Cross-board lifecycle preserves preferences, resets session UI');
  // -------------------------------------------------------------------------
  await boardStore.initialize();
  assert.equal(boardStore.getState().boards.length, 0);

  inkingStore.selectTool('Eraser');
  inkingStore.togglePopover('Pen1');
  inkingStore.setRulerActive(true);

  const boardA = await boardStore.createNewBoard('Board A');
  const boardB = await boardStore.createNewBoard('Board B');

  check('creating boards preserves pens and resets ephemeral UI', () => {
    assertCustomizedPens(inkingStore.getState());
    const state = inkingStore.getState();
    assert.equal(state.selectedTool, 'Select');
    assert.equal(state.activePopover, null);
    assert.equal(state.isRulerActive, false);
    assert.ok(boardStore.getState().boards.some((board) => board.id === boardA));
    assert.ok(boardStore.getState().boards.some((board) => board.id === boardB));
  });

  inkingStore.selectTool('Eraser');
  inkingStore.togglePopover('Pen2');
  inkingStore.setRulerActive(true);
  await boardStore.openBoard(boardA);

  check('opening another board preserves pens and resets ephemeral UI', () => {
    assertCustomizedPens(inkingStore.getState());
    const state = inkingStore.getState();
    assert.equal(state.selectedTool, 'Select');
    assert.equal(state.activePopover, null);
    assert.equal(state.isRulerActive, false);
    assert.equal(boardStore.getState().activeBoardId, boardA);
  });

  await boardStore.deleteBoard(boardA);
  await boardStore.deleteBoard(boardB);

  check('deleting every board preserves pens and resets ephemeral UI', () => {
    assertCustomizedPens(inkingStore.getState());
    const state = inkingStore.getState();
    assert.equal(state.selectedTool, 'Select');
    assert.equal(state.activePopover, null);
    assert.equal(state.isRulerActive, false);
    assert.equal(boardStore.getState().boards.length, 0);
    assert.equal(localStorageMock.getItem(INKING_PREFS_STORAGE_KEY) !== null, true);
  });

  // -------------------------------------------------------------------------
  console.log('\n4. App restart hydration');
  // -------------------------------------------------------------------------
  check('reloadPersistedPreferences restores customized pens and eraser', () => {
    inkingStore.reloadPersistedPreferences();
    assertCustomizedPens(inkingStore.getState());
    assert.equal(inkingStore.getState().highlighter.color, '#00FF00');
    assert.equal(inkingStore.getState().highlighter.thickness, 24);
    assert.equal(inkingStore.getState().laser.color, '#00FFFF');
    assert.equal(inkingStore.getState().laser.thickness, 8);
    assert.equal(inkingStore.getState().selectedTool, 'Select');
  });

  // -------------------------------------------------------------------------
  console.log('\n5. Corrupt / partial payload fallback');
  // -------------------------------------------------------------------------
  check('invalid fields fall back per-field while valid fields survive', () => {
    localStorageMock.setItem(
      INKING_PREFS_STORAGE_KEY,
      JSON.stringify({
        version: 1,
        pens: {
          Pen1: {
            color: 42,
            thickness: -3,
            arrowMode: 'Laser',
            effect: 'sparkle',
            recentColors: [1, '#abcdef', null],
          },
          Pen2: { color: '#ABCDEF', thickness: 'thick' },
          Pen3: { color: '', thickness: Number.POSITIVE_INFINITY },
          Pen4: 'not-an-object',
          Pen5: { color: '#010101', thickness: 6, arrowMode: 'InkDoubleArrow' },
        },
        highlighter: { color: null, thickness: -1, opacity: 5 },
        laser: { color: '', thickness: 0 },
        eraser: { mode: 'MagicEraser' },
      })
    );

    const hydrated = loadPersistedPreferences(createDefaultInkingState());

    assert.equal(hydrated.pens.Pen1.color, '#EC008C');
    assert.equal(hydrated.pens.Pen1.thickness, 4);
    assert.equal(hydrated.pens.Pen1.arrowMode, 'NoArrow');
    assert.equal(hydrated.pens.Pen1.effect, undefined);
    assert.deepEqual(hydrated.pens.Pen1.recentColors, ['#abcdef']);
    assert.equal(hydrated.pens.Pen2.color, '#ABCDEF');
    assert.equal(hydrated.pens.Pen2.thickness, 4);
    assert.equal(hydrated.pens.Pen3.color, '#7EC400');
    assert.equal(hydrated.pens.Pen3.thickness, 4);
    assert.deepEqual(hydrated.pens.Pen4, defaults.pens.Pen4);
    assert.equal(hydrated.pens.Pen5.color, '#010101');
    assert.equal(hydrated.pens.Pen5.thickness, 6);
    assert.equal(hydrated.pens.Pen5.arrowMode, 'InkDoubleArrow');
    assert.equal(hydrated.highlighter.color, '#FCFC00');
    assert.equal(hydrated.highlighter.thickness, 16);
    assert.equal(hydrated.highlighter.opacity, 0.5);
    assert.equal(hydrated.laser.color, '#E3182D');
    assert.equal(hydrated.laser.thickness, 4);
    assert.equal(hydrated.eraser.mode, 'PointEraser');
    for (const slot of ['Pen1', 'Pen2', 'Pen3', 'Pen4', 'Pen5', 'PenEffect'] as PenSlot[]) {
      assert.ok(hydrated.pens[slot], `${slot} must never be undefined`);
    }
  });

  check('corrupt JSON falls back entirely to defaults without throwing', () => {
    localStorageMock.setItem(INKING_PREFS_STORAGE_KEY, '{not valid json');
    const hydrated = loadPersistedPreferences(createDefaultInkingState());
    assertDefaultPens(hydrated);
  });

  // -------------------------------------------------------------------------
  console.log('\n6. Factory reset');
  // -------------------------------------------------------------------------
  check('resetToDefaults restores factory defaults and clears persisted data', () => {
    inkingStore.setPenColor('Pen1', '#AABBCC');
    inkingStore.setEraserMode('StrokeEraser');
    assert.ok(localStorageMock.getItem(INKING_PREFS_STORAGE_KEY));

    inkingStore.resetToDefaults();

    assert.equal(localStorageMock.getItem(INKING_PREFS_STORAGE_KEY), null);
    assertDefaultPens(inkingStore.getState());
    assert.equal(inkingStore.getState().selectedTool, 'Select');
    assert.equal(inkingStore.getState().activePopover, null);
    assert.equal(inkingStore.getState().isRulerActive, false);
  });

  console.log(`\n🎉 ALL ${assertions} MILESTONE 43 ASSERTIONS PASSED! 🎉\n`);
}

runAllTests().catch((err) => {
  console.error('\nMilestone 43 verification failed:', err);
  process.exit(1);
});
