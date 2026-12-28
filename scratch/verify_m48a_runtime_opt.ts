import assert from 'node:assert/strict';
import fs from 'node:fs';
import { cloneEntitySnapshot, cloneEntitySnapshots } from '../src/canvas/entitySnapshot';
import type {
  ImageEntity,
  InkStrokeEntity,
  NoteEntity,
  NoteGridEntity,
  PDFDocumentEntity,
} from '../src/canvas/sceneGraph';
import { selectionStore } from '../src/store/selectionStore';
import { sceneStore } from '../src/store/sceneStore';

function readText(relPath: string): string {
  return fs.readFileSync(relPath, 'utf8');
}

function test_pdf_and_image_snapshot_shares_heavy_payload_and_clones_bounds() {
  const pdfPayload = 'data:application/pdf;base64,' + 'A'.repeat(2048);
  const pdf: PDFDocumentEntity = {
    id: 'pdf-1',
    type: 'pdf_document',
    x: 10,
    y: 20,
    width: 600,
    height: 800,
    title: 'Spec',
    pdfData: pdfPayload,
    currentPage: 1,
    totalPages: 2,
    zIndex: 70,
    bounds: { minX: 10, minY: 20, maxX: 610, maxY: 820 },
    createdAt: 1,
    updatedAt: 1,
  };
  const pdfClone = cloneEntitySnapshot(pdf);
  assert.notEqual(pdfClone, pdf);
  assert.notEqual(pdfClone.bounds, pdf.bounds);
  assert.equal(pdfClone.pdfData, pdf.pdfData, 'pdfData should be shared by reference');
  pdfClone.bounds.maxX = 999;
  assert.equal(pdf.bounds.maxX, 610, 'mutating cloned bounds must not affect original');

  const image: ImageEntity = {
    id: 'img-1',
    type: 'image',
    x: 0,
    y: 0,
    width: 300,
    height: 200,
    src: 'data:image/png;base64,' + 'B'.repeat(2048),
    isLockedToBackground: false,
    zIndex: 100,
    bounds: { minX: 0, minY: 0, maxX: 300, maxY: 200 },
    createdAt: 1,
    updatedAt: 1,
  };
  const imgClone = cloneEntitySnapshot(image);
  assert.notEqual(imgClone.bounds, image.bounds);
  assert.equal(imgClone.src, image.src, 'image src should be shared by reference');
}

function test_stroke_and_note_snapshots_clone_nested_mutable_arrays() {
  const stroke: InkStrokeEntity = {
    id: 's-1',
    type: 'stroke',
    tool: 'pen',
    color: '#000000',
    width: 4,
    points: [
      { x: 0, y: 0, pressure: 0.5 },
      { x: 10, y: 20, pressure: 0.7 },
    ],
    zIndex: 200,
    bounds: { minX: -2, minY: -2, maxX: 12, maxY: 22 },
    createdAt: 1,
    updatedAt: 1,
  };
  const note: NoteEntity = {
    id: 'n-1',
    type: 'note',
    x: 5,
    y: 5,
    width: 200,
    height: 200,
    text: 'hello',
    color: '#FFF1A8',
    reactions: ['like'],
    zIndex: 100,
    bounds: { minX: 5, minY: 5, maxX: 205, maxY: 205 },
    createdAt: 1,
    updatedAt: 1,
  };
  const grid: NoteGridEntity = {
    id: 'g-1',
    type: 'noteGrid',
    x: 50,
    y: 50,
    width: 600,
    height: 400,
    title: 'Grid',
    notes: [{ id: 'item-1', text: 'A', color: '#FFF1A8', reactions: ['heart'] }],
    zIndex: 100,
    bounds: { minX: 50, minY: 50, maxX: 650, maxY: 450 },
    createdAt: 1,
    updatedAt: 1,
  };

  const [strokeClone, noteClone, gridClone] = cloneEntitySnapshots([stroke, note, grid]) as [
    InkStrokeEntity,
    NoteEntity,
    NoteGridEntity,
  ];

  strokeClone.points[0].x = 99;
  assert.equal(stroke.points[0].x, 0, 'mutating cloned stroke point must not leak');

  noteClone.reactions!.push('fire');
  assert.deepEqual(note.reactions, ['like']);

  gridClone.notes[0].text = 'Changed';
  gridClone.notes[0].reactions!.push('star');
  assert.equal(grid.notes[0].text, 'A');
  assert.deepEqual(grid.notes[0].reactions, ['heart']);
}

function test_selection_store_entity_queries_track_exact_ids() {
  const noteA: NoteEntity = {
    id: 'sel-a',
    type: 'note',
    x: 0,
    y: 0,
    width: 100,
    height: 100,
    text: 'A',
    color: '#FFF1A8',
    zIndex: 100,
    bounds: { minX: 0, minY: 0, maxX: 100, maxY: 100 },
    createdAt: 1,
    updatedAt: 1,
  };
  const noteB: NoteEntity = { ...noteA, id: 'sel-b', text: 'B' };

  sceneStore.loadEntities([noteA, noteB]);
  selectionStore.select('sel-a');
  assert.equal(selectionStore.isSelected('sel-a'), true);
  assert.equal(selectionStore.isSelected('sel-b'), false);
  assert.equal(selectionStore.isEditingEntity('sel-a'), false);

  selectionStore.setEditingEntityId('sel-a');
  assert.equal(selectionStore.isEditingEntity('sel-a'), true);
  assert.equal(selectionStore.isEditingEntity('sel-b'), false);

  selectionStore.clearSelection();
  assert.equal(selectionStore.isSelected('sel-a'), false);
  assert.equal(selectionStore.isEditingEntity('sel-a'), false);
  sceneStore.loadEntities([]);
}

function test_hot_path_and_selector_source_contracts() {
  const selectionOverlay = readText('src/components/canvas/SelectionOverlay.tsx');
  const pdfWidget = readText('src/components/canvas/PDFDocumentWidget.tsx');
  assert.ok(!selectionOverlay.includes('JSON.parse(JSON.stringify'), 'SelectionOverlay must use cloneEntitySnapshot');
  assert.ok(!pdfWidget.includes('JSON.parse(JSON.stringify'), 'PDFDocumentWidget must use cloneEntitySnapshot');

  const viewport = readText('src/canvas/CanvasViewport.tsx');
  assert.ok(!viewport.includes('setHoverPoint('), 'CanvasViewport must not store hoverPoint in React state');
  assert.ok(!viewport.includes('setIsHoveringCanvas('), 'CanvasViewport must not store isHoveringCanvas in React state');
  assert.ok(viewport.includes('hoverCursorGroupRef'), 'CanvasViewport should drive hover cursor via DOM ref');
  assert.ok(viewport.includes('cancelAnimationFrame(hoverRafRef.current)'), 'CanvasViewport should clean up hover rAF');

  const sceneStoreSrc = readText('src/store/sceneStore.ts');
  assert.ok(sceneStoreSrc.includes('useMemo('), 'useVisibleEntities must memoize culling results');

  const canvasEntitiesSrc = readText('src/canvas/CanvasEntities.tsx');
  const memoMatches = canvasEntitiesSrc.match(/useMemo\(/g) ?? [];
  assert.ok(memoMatches.length >= 2, 'CanvasEntities should memoize both RenderStroke paths and entity partitioning');

  const wholeStoreShellChecks = [
    ['src/App.tsx', 'useBoardStore('],
    ['src/components/home/BoardGallery.tsx', 'useBoardStore('],
    ['src/components/header/TopBar.tsx', 'useCanvasStore('],
    ['src/components/header/TopBar.tsx', 'useBoardStore('],
    ['src/components/header/TopBar.tsx', 'useInkingStore('],
    ['src/components/create/CreateFlyout.tsx', 'useCanvasStore('],
    ['src/components/hud/ZoomHUD.tsx', 'useCanvasStore('],
    ['src/components/pdf/PdfPagePickerModal.tsx', 'useCanvasStore('],
  ] as const;

  for (const [file, forbidden] of wholeStoreShellChecks) {
    assert.ok(!readText(file).includes(forbidden), `${file} should not call ${forbidden}`);
  }

  const widgets = [
    'src/components/canvas/StickyNoteWidget.tsx',
    'src/components/canvas/TextBoxWidget.tsx',
    'src/components/canvas/ShapeWidget.tsx',
    'src/components/canvas/NoteGridWidget.tsx',
    'src/components/canvas/ReactionWidget.tsx',
    'src/components/canvas/ImageWidget.tsx',
    'src/components/canvas/PDFDocumentWidget.tsx',
  ];
  for (const widget of widgets) {
    const src = readText(widget);
    assert.ok(!src.includes('useSelectionStore('), `${widget} should use per-entity selection selectors`);
    assert.ok(!src.includes('useInkingStore('), `${widget} should use granular inking selector`);
  }
}

function test_board_gallery_subscribes_to_boards_and_filters_memoized() {
  // Regression (M48A): BoardGallery previously skipped subscribing to s.boards,
  // leaving deleted/renamed/duplicated boards stale in the Whiteboard Picker.
  const gallery = readText('src/components/home/BoardGallery.tsx');
  assert.ok(
    gallery.includes('useBoardSelector((s) => s.boards)'),
    'BoardGallery must subscribe to s.boards so delete/rename/duplicate re-render immediately'
  );
  assert.ok(
    !gallery.includes('boardStore.getFilteredBoards()'),
    'BoardGallery must filter the subscribed boards array rather than calling an unsubscribed getter'
  );
  assert.ok(
    gallery.includes('useMemo(') && gallery.includes('[boards, searchQuery]'),
    'BoardGallery should memoize filteredBoards on [boards, searchQuery]'
  );
}

export async function runAllTests() {
  const cases: [string, () => void][] = [
    ['test_pdf_and_image_snapshot_shares_heavy_payload_and_clones_bounds', test_pdf_and_image_snapshot_shares_heavy_payload_and_clones_bounds],
    ['test_stroke_and_note_snapshots_clone_nested_mutable_arrays', test_stroke_and_note_snapshots_clone_nested_mutable_arrays],
    ['test_selection_store_entity_queries_track_exact_ids', test_selection_store_entity_queries_track_exact_ids],
    ['test_hot_path_and_selector_source_contracts', test_hot_path_and_selector_source_contracts],
    ['test_board_gallery_subscribes_to_boards_and_filters_memoized', test_board_gallery_subscribes_to_boards_and_filters_memoized],
  ];

  for (const [name, fn] of cases) {
    fn();
    console.log(`PASS: ${name}`);
  }
  console.log(`\nMilestone 48A suite passed (${cases.length}/${cases.length}).`);
}
