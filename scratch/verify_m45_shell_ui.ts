/**
 * Open Whiteboard — Milestone 45 Verification Suite
 *
 * Verifies:
 * 1. getShortcutCatalog() exposes Tools / Selection & Editing / Canvas, Zoom & Ruler groups
 *    covering every implemented keyboard shortcut and pointer/wheel gesture
 * 2. getRegisteredShortcuts() remains backwards-compatible (11 whitelisted shortcuts)
 * 3. inkingStore.selectTool() auto-deselects for pen/highlighter/laser/eraser/lasso tools
 * 4. Select, Hand, and the Ruler toggle preserve the active selection
 * 5. ShortcutEngine Escape leaves selection intact while the shortcuts guide is open
 * 6. BoardGalleryHeader renders the GitHub repo link (target, rel, no-drag) and TopBar
 *    ships the shortcuts button/popover ids with outside-click & Escape dismissal
 */

import assert from 'node:assert';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { inkingStore } from '../src/store/inkingStore';
import type { InkingTool } from '../src/store/inkingStore';
import { selectionStore } from '../src/store/selectionStore';
import { sceneStore } from '../src/store/sceneStore';
import { boardStore } from '../src/store/boardStore';
import { shortcutEngine } from '../src/tools/ShortcutEngine';
import type { NoteEntity } from '../src/canvas/sceneGraph';

// --- Minimal browser polyfills ------------------------------------------------
const listeners = new Map<string, Array<{ handler: (e: any) => void }>>();

(globalThis as any).HTMLElement = class HTMLElement {};
(globalThis as any).CustomEvent = class CustomEvent {
  type: string;
  constructor(type: string) {
    this.type = type;
  }
};

(globalThis as any).window = {
  addEventListener(event: string, handler: any) {
    if (!listeners.has(event)) listeners.set(event, []);
    listeners.get(event)!.push({ handler });
  },
  removeEventListener(event: string, handler: any) {
    if (listeners.has(event)) {
      listeners.set(event, listeners.get(event)!.filter((l) => l.handler !== handler));
    }
  },
  innerWidth: 1920,
  innerHeight: 1080,
  getSelection: () => ({ toString: () => '' }),
};

// The shortcuts guide presence is modelled through document.getElementById.
let shortcutsPopoverOpen = false;
(globalThis as any).document = {
  activeElement: null,
  querySelector: () => null,
  querySelectorAll: () => [],
  getElementById: (id: string) => (shortcutsPopoverOpen && id === 'wb-shortcuts-popover' ? { id } : null),
};

const mockStorage = new Map<string, string>();
(globalThis as any).localStorage = {
  getItem: (key: string) => mockStorage.get(key) || null,
  setItem: (key: string, val: any) => mockStorage.set(key, String(val)),
  removeItem: (key: string) => mockStorage.delete(key),
  clear: () => mockStorage.clear(),
};
(globalThis as any).window.localStorage = (globalThis as any).localStorage;

Object.defineProperty(globalThis, 'navigator', {
  value: { clipboard: { writeText: async () => true, readText: async () => '' } },
  configurable: true,
  writable: true,
});

function dispatchKey(eventData: any, eventType: 'keydown' | 'keyup' = 'keydown') {
  let defaultPrevented = false;
  let propagationStopped = false;

  const event = {
    key: eventData.key || '',
    code: eventData.code || '',
    keyCode: eventData.keyCode || 0,
    which: eventData.keyCode || 0,
    altKey: Boolean(eventData.altKey),
    ctrlKey: Boolean(eventData.ctrlKey),
    metaKey: Boolean(eventData.metaKey),
    shiftKey: Boolean(eventData.shiftKey),
    target: eventData.target || {
      tagName: 'DIV',
      isContentEditable: false,
      classList: { contains: () => false },
      getAttribute: () => null,
    },
    getModifierState: () => false,
    preventDefault() {
      defaultPrevented = true;
    },
    stopPropagation() {
      propagationStopped = true;
    },
    stopImmediatePropagation() {
      propagationStopped = true;
    },
  };

  for (const item of listeners.get(eventType) || []) {
    item.handler(event);
    if (propagationStopped) break;
  }

  return { defaultPrevented };
}

function makeNote(id: string): NoteEntity {
  return {
    id,
    type: 'note',
    x: 100,
    y: 100,
    width: 200,
    height: 200,
    text: `Note ${id}`,
    color: '#FFF2AB',
    zIndex: 10,
    bounds: { minX: 100, minY: 100, maxX: 300, maxY: 300 },
    createdAt: Date.now(),
    updatedAt: Date.now(),
  };
}

function selectEntity(id: string) {
  sceneStore.clearEntities(false);
  selectionStore.clearSelection();
  sceneStore.addEntity(makeNote(id));
  selectionStore.select(id);
  assert.strictEqual(selectionStore.getSelectedCount(), 1, `Fixture must select ${id}`);
}

function readSource(relativePath: string): string {
  return readFileSync(path.resolve(process.cwd(), relativePath), 'utf8');
}

export async function runAllTests() {
  console.log('=== Starting Milestone 45 Shell UX Suite ===\n');

  await boardStore.initialize();
  await boardStore.navigateTo('board');

  // 1. Catalog structure & completeness
  console.log('1. Inspecting getShortcutCatalog structure:');
  const catalog = shortcutEngine.getShortcutCatalog();
  assert.ok(Array.isArray(catalog), 'Catalog must be an array');
  assert.deepStrictEqual(
    catalog.map((group) => group.category),
    ['Tools', 'Selection & Editing', 'Canvas, Zoom & Ruler'],
    'Catalog must expose the three expected categories in order'
  );
  for (const group of catalog) {
    assert.ok(group.shortcuts.length >= 3, `Category "${group.category}" must list its gestures`);
    for (const entry of group.shortcuts) {
      assert.ok(entry.badge.trim().length > 0, `Badge in "${group.category}" must not be empty`);
      assert.ok(entry.description.trim().length > 0, `Description for "${entry.badge}" must not be empty`);
    }
    const badges = group.shortcuts.map((entry) => entry.badge);
    assert.strictEqual(new Set(badges).size, badges.length, `Category "${group.category}" must not repeat badges`);
  }
  console.log('   ✓ Three deduplicated categories with labels and badges');

  // 2. Every required shortcut / gesture is documented
  console.log('\n2. Verifying catalog coverage of implemented shortcuts and gestures:');
  const allBadges = new Set(catalog.flatMap((group) => group.shortcuts.map((entry) => entry.badge)));
  const requiredBadges = [
    'Alt+W',
    'Alt+X',
    'Middle-Click+Drag',
    'Shift/Ctrl+Click',
    'Alt+Drag',
    'Ctrl+Z',
    'Ctrl+Y / Ctrl+Shift+Z',
    'Ctrl+A',
    'Ctrl+C',
    'Ctrl+V',
    'Ctrl+D',
    'Delete / Backspace',
    'Escape',
    'Space+Drag',
    'Right-Click+Drag',
    'Mouse Wheel',
    'Ctrl+Wheel / Pinch',
    'Ctrl++',
    'Ctrl+-',
    'Ruler Wheel',
    'Ruler Shift+Wheel',
  ];
  for (const badge of requiredBadges) {
    assert.ok(allBadges.has(badge), `Catalog must document "${badge}"`);
  }
  console.log(`   ✓ ${requiredBadges.length} required shortcuts/gestures documented`);

  // 3. Backwards compatibility of getRegisteredShortcuts()
  console.log('\n3. Checking getRegisteredShortcuts backwards compatibility:');
  const registered = shortcutEngine.getRegisteredShortcuts();
  assert.strictEqual(registered.length, 11, 'Must keep exactly 11 whitelisted keyboard shortcuts');
  const registeredKeys = registered.map((entry) => entry.key);
  assert.ok(registeredKeys.includes('Alt+W'), 'Must include Alt+W');
  assert.ok(registeredKeys.includes('Alt+X'), 'Must include Alt+X');
  assert.ok(registeredKeys.includes('Ctrl+C'), 'Must include Ctrl+C');
  assert.ok(registeredKeys.includes('Ctrl+V'), 'Must include Ctrl+V');
  assert.ok(!registeredKeys.includes('Ctrl+X'), 'Must NOT include Ctrl+X (Cut)');
  console.log('   ✓ 11 whitelisted shortcuts preserved');

  // 4. Auto-deselection for drawing, erasing, and lasso tools
  console.log('\n4. Testing selectTool auto-deselection on drawing tools:');
  const clearingTools: InkingTool[] = [
    'Pen1',
    'Pen2',
    'Pen3',
    'Pen4',
    'Pen5',
    'Highlighter',
    'Laser',
    'Eraser',
    'FreeformLasso',
  ];
  for (const tool of clearingTools) {
    selectEntity(`note_clear_${tool}`);
    inkingStore.selectTool(tool);
    assert.strictEqual(selectionStore.getSelectedCount(), 0, `Switching to ${tool} must clear the selection`);
    assert.strictEqual(inkingStore.getState().selectedTool, tool, `Tool must become ${tool}`);
  }
  console.log('   ✓ Pen1–Pen5, Highlighter, Laser, Eraser, and FreeformLasso all deselect');

  // 5. Selection preservation for Select, Hand, and Ruler
  console.log('\n5. Testing selection preservation for Select, Hand, and Ruler:');
  selectEntity('note_keep_select');
  inkingStore.selectTool('Select');
  assert.strictEqual(selectionStore.getSelectedCount(), 1, 'Select must preserve the selection');
  assert.strictEqual(inkingStore.getState().selectedTool, 'Select');

  selectEntity('note_keep_hand');
  inkingStore.selectTool('Hand');
  assert.strictEqual(selectionStore.getSelectedCount(), 1, 'Hand must preserve the selection');
  assert.strictEqual(inkingStore.getState().selectedTool, 'Hand');

  selectEntity('note_keep_ruler');
  const rulerWasActive = inkingStore.getState().isRulerActive;
  inkingStore.selectTool('Ruler');
  assert.strictEqual(selectionStore.getSelectedCount(), 1, 'Ruler toggle must preserve the selection');
  assert.strictEqual(inkingStore.getState().isRulerActive, !rulerWasActive, 'Ruler must still toggle');
  assert.strictEqual(inkingStore.getState().selectedTool, 'Hand', 'Ruler must not change the active tool');
  inkingStore.selectTool('Ruler');
  assert.strictEqual(inkingStore.getState().isRulerActive, rulerWasActive, 'Ruler must toggle back off');
  assert.strictEqual(selectionStore.getSelectedCount(), 1, 'Ruler toggle off must preserve the selection');
  console.log('   ✓ Select, Hand, and Ruler leave selection and tool state intact');

  // 6. ShortcutEngine integration: Alt+W clears; Escape respects the open guide
  console.log('\n6. Testing keyboard path deselect and shortcuts-guide Escape guard:');
  shortcutEngine.start();

  selectEntity('note_alt_w');
  const resAltW = dispatchKey({ key: 'w', code: 'KeyW', keyCode: 87, altKey: true });
  assert.strictEqual(resAltW.defaultPrevented, true, 'Alt+W must be handled');
  assert.strictEqual(inkingStore.getState().selectedTool, 'Pen1', 'Alt+W must select Pen1');
  assert.strictEqual(selectionStore.getSelectedCount(), 0, 'Alt+W must clear the selection');

  selectEntity('note_guide_escape');
  shortcutsPopoverOpen = true;
  const resGuideEscape = dispatchKey({ key: 'Escape', code: 'Escape', keyCode: 27 });
  assert.strictEqual(selectionStore.getSelectedCount(), 1, 'Escape with the shortcuts guide open must not clear selection');
  assert.strictEqual(resGuideEscape.defaultPrevented, false, 'ShortcutEngine must defer Escape to the guide');

  shortcutsPopoverOpen = false;
  const resEscape = dispatchKey({ key: 'Escape', code: 'Escape', keyCode: 27 });
  assert.strictEqual(resEscape.defaultPrevented, true, 'Escape must be handled when the guide is closed');
  assert.strictEqual(selectionStore.getSelectedCount(), 0, 'Escape must clear the selection when the guide is closed');
  console.log('   ✓ Alt+W deselects; Escape defers to the open guide, otherwise clears selection');

  // 7. Shell sources: GitHub link and shortcuts popover wiring
  console.log('\n7. Auditing shell sources for GitHub link and shortcuts popover:');
  const iconSource = readSource('src/assets/icons/GitHubIcon.tsx');
  assert.ok(iconSource.includes('export const GitHubIcon'), 'GitHubIcon must be exported');

  const iconIndexSource = readSource('src/assets/icons/index.ts');
  assert.ok(iconIndexSource.includes("export { GitHubIcon } from './GitHubIcon';"), 'GitHubIcon must be re-exported');

  const headerSource = readSource('src/components/home/BoardGalleryHeader.tsx');
  assert.ok(
    headerSource.includes('https://github.com/peterhany4/open-whiteboard'),
    'Board picker must link to the GitHub repository'
  );
  assert.ok(headerSource.includes('target="_blank"'), 'GitHub link must open in a new tab');
  assert.ok(headerSource.includes('rel="noopener noreferrer"'), 'GitHub link must be noopener noreferrer');
  assert.ok(headerSource.includes('<GitHubIcon'), 'GitHub icon must be rendered in the header');
  assert.ok(
    headerSource.includes("WebkitAppRegion: 'no-drag'"),
    'GitHub link must opt out of the Electron drag region'
  );

  const topBarSource = readSource('src/components/header/TopBar.tsx');
  assert.ok(topBarSource.includes('id="wb-shortcuts-btn"'), 'TopBar must expose #wb-shortcuts-btn');
  assert.ok(topBarSource.includes('id="wb-shortcuts-popover"'), 'TopBar must expose #wb-shortcuts-popover');
  assert.ok(topBarSource.includes('getShortcutCatalog'), 'TopBar must render the categorized catalog');
  assert.ok(topBarSource.includes("addEventListener('pointerdown'"), 'Popover must dismiss on outside click');
  assert.ok(topBarSource.includes("addEventListener('keydown'"), 'Popover must dismiss on keydown');
  assert.ok(topBarSource.includes("e.key === 'Escape'"), 'Popover must dismiss on Escape');
  console.log('   ✓ GitHub link, icon export, and popover ids/dismissal wiring verified');

  shortcutEngine.stop();
  console.log('\n🎉 ALL MILESTONE 45 VERIFICATION SUITES PASSED! 🎉\n');
}
