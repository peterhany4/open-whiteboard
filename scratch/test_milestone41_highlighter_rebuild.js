/**
 * Open Whiteboard — Milestone 41 Automated Test Suite
 *
 * Verifies the rebuilt Highlighter engine and complete removal of the legacy
 * PDF text-selection QuickBar:
 * 1. Type 1 QuickBar / in-page highlight annotation removal
 * 2. PdfCraft nearest-glyph search with 3.0x vertical penalty
 * 3. Continuous merged line rectangles
 * 4. Crisp horizontal InkStrokeEntity generation with zIndex 90
 * 5. Multi-line drags committed inside one atomic undo group
 * 6. Freehand chisel-tip strokes outside text
 * 7. EraserTool standard stroke deletion and split behaviour
 * 8. Spatial document anchoring of overlapping highlighters
 * 9. Zoom scale invariance from 0.1x to 10.0x
 * 10. Canvas layering, blend modes and export parity
 * 11. PDF text registry page glyph caching
 */

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

import {
  computeMergedLineRects,
  findNearestGlyph,
} from '../src/components/canvas/pdfTextLayout.ts';
import { PDFTextRegistry } from '../src/canvas/pdfTextRegistry.ts';
import { computeStrokeBounds } from '../src/canvas/sceneGraph.ts';
import {
  HIGHLIGHTER_MIN_WIDTH,
  HIGHLIGHTER_TEXT_FALLBACK_PX,
  HIGHLIGHTER_TEXT_PROXIMITY_PX,
  HIGHLIGHTER_Z_INDEX,
  buildFreehandHighlightStroke,
  buildPDFTextHighlightPreviewPath,
  buildPDFTextHighlightStrokes,
  distanceFromPointToGlyphRect,
  getPDFTextHighlightLiveWidth,
  getTextFallbackWorldThreshold,
  getTextProximityWorldThreshold,
  isPointNearTextLine,
} from '../src/tools/highlighterGeometry.ts';

const here = dirname(fileURLToPath(import.meta.url));
const projectRoot = join(here, '..');

let assertions = 0;
let passed = 0;

function check(name, assertion) {
  assertions += 1;
  assertion();
  passed += 1;
  console.log(`✓ ${name}`);
}

function assertClose(actual, expected, tolerance, message) {
  assert.ok(
    Math.abs(actual - expected) <= tolerance,
    `${message}: expected ${expected}, received ${actual}`
  );
}

function readSource(relativePath) {
  return readFileSync(join(projectRoot, relativePath), 'utf8');
}

function makeGlyph(options) {
  const width = options.width ?? 20;
  const height = options.height ?? 12;
  const lineIndex = options.lineIndex ?? 0;
  return {
    index: options.index,
    char: options.char ?? 'A',
    relX: options.x,
    relY: options.y,
    width,
    height,
    lineIndex,
    wordIndex: 0,
    hasSpaceBefore: false,
    quad: [
      [options.x, options.y],
      [options.x + width, options.y],
      [options.x + width, options.y + height],
      [options.x, options.y + height],
    ],
  };
}

// ---------------------------------------------------------------------------
// Test 1 — Type 1 QuickBar & legacy annotation removal
// ---------------------------------------------------------------------------

const widgetSource = readSource('src/components/canvas/PDFDocumentWidget.tsx');
const sceneGraphSource = readSource('src/canvas/sceneGraph.ts');
const legacyCommandsSource = readSource('src/canvas/pdfHighlightCommands.ts');
const eraserSource = readSource('src/tools/EraserTool.ts');

check('1.1 #wb-pdf-text-toolbar QuickBar is completely removed', () => {
  assert.ok(!widgetSource.includes('wb-pdf-text-toolbar'));
});

check('1.2 in-page wb-pdf-page-highlights SVG is completely removed', () => {
  assert.ok(!widgetSource.includes('wb-pdf-page-highlights'));
  assert.ok(!widgetSource.includes('wb-pdf-highlight-item'));
});

check('1.3 legacy handleApplyHighlight and color presets are removed', () => {
  assert.ok(!widgetSource.includes('handleApplyHighlight'));
  assert.ok(!widgetSource.includes('HIGHLIGHT_PRESETS'));
  assert.ok(!widgetSource.includes('handleCopyText'));
  assert.ok(!widgetSource.includes('createPortal'));
});

check('1.4 PDFDocumentEntity no longer stores highlights', () => {
  assert.ok(!sceneGraphSource.includes('PDFHighlightAnnotation'));
  assert.ok(!sceneGraphSource.includes('PDFHighlightRect'));
  assert.ok(!sceneGraphSource.includes('highlights?:'));
  assert.ok(!widgetSource.includes('docEntity.highlights'));
});

check('1.5 legacy pdfHighlightCommands module is retired', () => {
  assert.ok(legacyCommandsSource.includes('RETIRED'));
  assert.ok(!legacyCommandsSource.includes('export function addPDFHighlight'));
  assert.ok(!legacyCommandsSource.includes('export function removePDFHighlight'));
  assert.ok(!legacyCommandsSource.includes('export function replacePDFHighlight'));
});

check('1.6 text selection remains purely for reading and Ctrl+C copying', () => {
  assert.ok(widgetSource.includes('extractCleanText'));
  assert.ok(widgetSource.includes('navigator.clipboard.writeText(activeSelection.text)'));
  assert.ok(widgetSource.includes("e.key === 'Escape'"));
  assert.ok(widgetSource.includes('wb-pdf-page-selection-overlay'));
});

// ---------------------------------------------------------------------------
// Test 2 — PdfCraft nearest-glyph search with 3.0x vertical penalty
// ---------------------------------------------------------------------------

const lineOneGlyph = makeGlyph({ index: 0, x: 100, y: 100, width: 20, height: 12, lineIndex: 0 });
const lineTwoGlyph = makeGlyph({ index: 1, x: 60, y: 130, width: 20, height: 12, lineIndex: 1 });
const penaltyGlyphs = [lineOneGlyph, lineTwoGlyph];

check('2.1 nearest glyph applies 3.0x vertical penalty (magnetic line lock)', () => {
  // Point (80, 112) is 20px left of line 1's glyph but 18px above line 2's glyph.
  // Raw Euclidean distance favours line 2 (18 < 20); the 3.0x vertical penalty
  // (20 vs 54) correctly locks the result to line 1.
  const nearest = findNearestGlyph(80, 112, penaltyGlyphs);
  assert.equal(nearest, 0);
});

check('2.2 direct hit inside a glyph quad wins over proximity', () => {
  const nearest = findNearestGlyph(70, 135, penaltyGlyphs);
  assert.equal(nearest, 1);
});

check('2.3 empty glyph collections return null', () => {
  assert.equal(findNearestGlyph(10, 10, []), null);
});

check('2.4 point-to-glyph rect distance is exact', () => {
  assertClose(distanceFromPointToGlyphRect(100, 112, lineOneGlyph), 0, 1e-9, 'inside rect');
  assertClose(distanceFromPointToGlyphRect(80, 112, lineOneGlyph), 20, 1e-9, 'left of rect');
  assertClose(distanceFromPointToGlyphRect(110, 130, lineOneGlyph), 18, 1e-9, 'below rect');
});

check('2.5 24px proximity threshold engages text mode inclusively', () => {
  assert.equal(isPointNearTextLine(110, 76, lineOneGlyph, 24), true);
  assert.equal(isPointNearTextLine(110, 75, lineOneGlyph, 24), false);
});

// ---------------------------------------------------------------------------
// Test 3 — Continuous merged line rectangles
// ---------------------------------------------------------------------------

const mergedGlyphs = [
  makeGlyph({ index: 0, x: 0, y: 100, width: 10, height: 12, lineIndex: 0, char: 'H' }),
  makeGlyph({ index: 1, x: 10, y: 100, width: 10, height: 12, lineIndex: 0, char: 'i' }),
  makeGlyph({ index: 2, x: 20, y: 100, width: 10, height: 12, lineIndex: 0, char: '!' }),
  makeGlyph({ index: 3, x: 0, y: 120, width: 10, height: 12, lineIndex: 1, char: 'O' }),
  makeGlyph({ index: 4, x: 10, y: 120, width: 10, height: 12, lineIndex: 1, char: 'K' }),
];

check('3.1 consecutive glyphs on one line merge into a single continuous rect', () => {
  const rects = computeMergedLineRects(mergedGlyphs, 0, 2);
  assert.equal(rects.length, 1);
  assert.equal(rects[0].lineIndex, 0);
  assertClose(rects[0].x, 0, 1e-9, 'merged x');
  assertClose(rects[0].y, 100, 1e-9, 'merged y');
  assertClose(rects[0].width, 30, 1e-9, 'merged width');
  assertClose(rects[0].height, 12, 1e-9, 'merged height');
});

check('3.2 multi-line ranges produce one discrete rect per traversed line', () => {
  const rects = computeMergedLineRects(mergedGlyphs, 0, 4);
  assert.equal(rects.length, 2);
  assert.equal(rects[0].lineIndex, 0);
  assert.equal(rects[1].lineIndex, 1);
  assertClose(rects[0].width, 30, 1e-9, 'line 0 width');
  assertClose(rects[1].width, 20, 1e-9, 'line 1 width');
});

check('3.3 reversed drag ranges normalize to reading order', () => {
  const rects = computeMergedLineRects(mergedGlyphs, 2, 1);
  assert.equal(rects.length, 1);
  assertClose(rects[0].x, 10, 1e-9, 'reversed start');
  assertClose(rects[0].width, 20, 1e-9, 'reversed width');
});

check('3.4 empty glyph ranges produce no rectangles', () => {
  assert.deepEqual(computeMergedLineRects([], 0, 0), []);
});

// ---------------------------------------------------------------------------
// Test 4 — PDF text highlight InkStrokeEntity generation
// ---------------------------------------------------------------------------

const highlightDoc = { x: 100, y: 50 };
const highlightPage = { pageOffsetY: 46 };
const lineRect = { x: 20, y: 100, width: 200, height: 20, lineIndex: 0 };
const textStrokes = buildPDFTextHighlightStrokes({
  document: highlightDoc,
  page: highlightPage,
  rects: [lineRect],
  color: '#FCFC00',
  idSeed: 'test_hl',
  timestamp: 123456789,
});

check('4.1 text highlight creates one InkStrokeEntity with highlighter identity', () => {
  assert.equal(textStrokes.length, 1);
  const stroke = textStrokes[0];
  assert.equal(stroke.type, 'stroke');
  assert.equal(stroke.tool, 'highlighter');
  assert.equal(stroke.isHighlighter, true);
  assert.equal(stroke.zIndex, 90);
  assert.equal(stroke.color, '#FCFC00');
});

check('4.2 text highlight geometry is a crisp horizontal 2-point line', () => {
  const stroke = textStrokes[0];
  assert.equal(stroke.points.length, 2);
  assertClose(stroke.points[0].y, 206, 1e-9, 'start y');
  assertClose(stroke.points[1].y, 206, 1e-9, 'end y');
  assertClose(stroke.points[0].x, 130, 1e-9, 'start x');
  assertClose(stroke.points[1].x, 310, 1e-9, 'end x');
  assert.equal(stroke.width, 20);
});

check('4.3 highlight bounds account for square-cap stroke width', () => {
  const stroke = textStrokes[0];
  assertClose(stroke.bounds.minX, 118, 1e-9, 'bounds minX');
  assertClose(stroke.bounds.maxX, 322, 1e-9, 'bounds maxX');
  assertClose(stroke.bounds.minY, 194, 1e-9, 'bounds minY');
  assertClose(stroke.bounds.maxY, 218, 1e-9, 'bounds maxY');
});

check('4.4 tiny glyph rects collapse to a dot and enforce 12px minimum width', () => {
  const tiny = buildPDFTextHighlightStrokes({
    document: highlightDoc,
    page: highlightPage,
    rects: [{ x: 20, y: 100, width: 8, height: 8, lineIndex: 0 }],
    color: '#FCFC00',
    idSeed: 'tiny',
  })[0];
  assert.equal(tiny.width, HIGHLIGHTER_MIN_WIDTH);
  assertClose(tiny.points[0].x, 124, 1e-9, 'dot x');
  assertClose(tiny.points[1].x, 124, 1e-9, 'dot x2');
});

check('4.5 multi-line preview path renders one rectangular line per rect', () => {
  const rects = [
    { x: 20, y: 100, width: 200, height: 20, lineIndex: 0 },
    { x: 20, y: 140, width: 160, height: 20, lineIndex: 1 },
  ];
  const pathD = buildPDFTextHighlightPreviewPath(highlightDoc, highlightPage, rects);
  assert.equal((pathD.match(/M /g) || []).length, 2);
  assert.equal((pathD.match(/L /g) || []).length, 2);
  assert.ok(pathD.includes('206'));
  assert.ok(pathD.includes('246'));
  assert.equal(getPDFTextHighlightLiveWidth(rects), 20);
});

// ---------------------------------------------------------------------------
// Test 5 — Multi-line atomic undo group
// ---------------------------------------------------------------------------

const multiLineStrokes = buildPDFTextHighlightStrokes({
  document: highlightDoc,
  page: highlightPage,
  rects: [
    { x: 20, y: 100, width: 200, height: 20, lineIndex: 0 },
    { x: 20, y: 140, width: 160, height: 20, lineIndex: 1 },
  ],
  color: '#FCFC00',
  idSeed: 'multi',
});

const highlighterSource = readSource('src/tools/HighlighterTool.ts');

check('5.1 multi-line drag generates discrete strokes with unique ids', () => {
  assert.equal(multiLineStrokes.length, 2);
  assert.notEqual(multiLineStrokes[0].id, multiLineStrokes[1].id);
  assert.equal(multiLineStrokes[0].points[1].y, 206);
  assert.equal(multiLineStrokes[1].points[1].y, 246);
});

check('5.2 multi-line commits are wrapped in one atomic undo group', () => {
  const beginIndex = highlighterSource.indexOf(
    "historyManager.beginUndoGroup('Add PDF Highlight Strokes')"
  );
  const addIndex = highlighterSource.indexOf('sceneStore.addEntity(stroke, true)');
  const endIndex = highlighterSource.indexOf('historyManager.endUndoGroup()');
  assert.ok(beginIndex >= 0, 'beginUndoGroup missing');
  assert.ok(addIndex > beginIndex, 'entity add must follow beginUndoGroup');
  assert.ok(endIndex > addIndex, 'endUndoGroup must follow entity add');
  assert.ok(
    highlighterSource.includes('const isMultiLine = strokes.length > 1;'),
    'undo group must only wrap multi-line drags'
  );
});

// ---------------------------------------------------------------------------
// Test 6 — Freehand chisel-tip strokes outside text
// ---------------------------------------------------------------------------

const freehandPoints = [
  { x: 10, y: 10, pressure: 0.5, time: 1 },
  { x: 20, y: 14, pressure: 0.5, time: 2 },
  { x: 30, y: 18, pressure: 0.5, time: 3 },
];
const freehandStroke = buildFreehandHighlightStroke(
  freehandPoints,
  '#FCFC00',
  16,
  'freehand_test',
  1000
);

check('6.1 freehand highlighter is a valid chisel-tip InkStrokeEntity', () => {
  assert.ok(freehandStroke);
  assert.equal(freehandStroke.type, 'stroke');
  assert.equal(freehandStroke.tool, 'highlighter');
  assert.equal(freehandStroke.isHighlighter, true);
  assert.equal(freehandStroke.zIndex, 90);
  assert.equal(freehandStroke.width, 16);
  assert.equal(freehandStroke.points.length, 3);
});

check('6.2 freehand bounds include the configured chisel thickness', () => {
  assert.ok(freehandStroke);
  const expected = computeStrokeBounds(freehandPoints, 16, false);
  assert.deepEqual(freehandStroke.bounds, expected);
});

check('6.3 empty freehand strokes are rejected', () => {
  assert.equal(buildFreehandHighlightStroke([], '#FCFC00', 16), null);
});

check('6.4 engine uses Catmull-Rom smoothing, tremor filtering and ruler snapping', () => {
  assert.ok(highlighterSource.includes('penTool.generateSmoothPath(points)'));
  assert.ok(highlighterSource.includes('this.applyJitterFilter(rawPt)'));
  assert.ok(highlighterSource.includes('rulerEngine.snapPoint(worldPt)'));
  assert.ok(highlighterSource.includes("this.mode = 'freehand'"));
});

// ---------------------------------------------------------------------------
// Test 7 — EraserTool standard stroke deletion & undo/redo
// ---------------------------------------------------------------------------

check('7.1 eraser contains no bespoke PDF highlight hit-testing', () => {
  assert.ok(!eraserSource.includes('removePDFHighlight'));
  assert.ok(!eraserSource.includes('pdf.highlights'));
  assert.ok(!eraserSource.includes('pdfTextRegistry'));
});

check('7.2 StrokeEraser deletes whole highlighter strokes via sceneStore', () => {
  assert.ok(eraserSource.includes("mode === 'StrokeEraser'"));
  assert.ok(eraserSource.includes('sceneStore.removeEntity(stroke.id, true)'));
});

check('7.3 PointEraser splits highlighter strokes atomically', () => {
  assert.ok(eraserSource.includes('this.splitAndReplaceStroke(stroke, center, effectiveRadius)'));
  assert.ok(eraserSource.includes('sceneStore.beginUndoGroup()'));
  assert.ok(eraserSource.includes('sceneStore.endUndoGroup()'));
  assert.ok(eraserSource.includes('validClusters.forEach'));
});

check('7.4 highlighters share the universal stroke entity path', () => {
  assert.ok(eraserSource.includes("if (ent.type === 'stroke')"));
  assert.ok(eraserSource.includes('const stroke = ent as InkStrokeEntity'));
  assert.ok(!eraserSource.includes('isHighlighter'));
});

// ---------------------------------------------------------------------------
// Test 8 — Spatial document anchoring
// ---------------------------------------------------------------------------

const selectionOverlaySource = readSource('src/components/canvas/SelectionOverlay.tsx');

check('8.1 SelectionOverlay anchors overlapping ink to unlocked PDFs', () => {
  assert.ok(selectionOverlaySource.includes('docsInSelection'));
  assert.ok(selectionOverlaySource.includes("ent.type === 'image' || ent.type === 'pdf_document'"));
  assert.ok(selectionOverlaySource.includes('entitiesToMove.push(sceneItem)'));
});

check('8.2 anchoring uses entity bounds centre containment', () => {
  assert.ok(selectionOverlaySource.includes('const centerX = (b.minX + b.maxX) / 2;'));
  assert.ok(selectionOverlaySource.includes('const centerY = (b.minY + b.maxY) / 2;'));
  assert.ok(selectionOverlaySource.includes('centerX >= doc.x'));
  assert.ok(selectionOverlaySource.includes('centerY >= doc.y'));
});

check('8.3 a text-aligned highlighter bounds centre falls inside the PDF', () => {
  const stroke = textStrokes[0];
  const centerX = (stroke.bounds.minX + stroke.bounds.maxX) / 2;
  const centerY = (stroke.bounds.minY + stroke.bounds.maxY) / 2;
  assert.ok(centerX >= highlightDoc.x && centerX <= highlightDoc.x + 600);
  assert.ok(centerY >= highlightDoc.y && centerY <= highlightDoc.y + 800);
});

check('8.4 anchoring is not restricted by stroke tool type', () => {
  assert.ok(!selectionOverlaySource.includes('tool ==='));
  assert.ok(!selectionOverlaySource.includes('isHighlighter'));
});

// ---------------------------------------------------------------------------
// Test 9 — Zoom scale invariance (0.1x to 10.0x)
// ---------------------------------------------------------------------------

const zoomScales = [0.1, 0.25, 0.5, 1, 2.5, 10];

check('9.1 proximity threshold remains 24 screen px at every zoom level', () => {
  for (const scale of zoomScales) {
    assertClose(
      getTextProximityWorldThreshold(scale) * scale,
      HIGHLIGHTER_TEXT_PROXIMITY_PX,
      1e-9,
      `proximity at ${scale}x`
    );
  }
});

check('9.2 freehand fallback threshold remains 48 screen px at every zoom level', () => {
  for (const scale of zoomScales) {
    assertClose(
      getTextFallbackWorldThreshold(scale) * scale,
      HIGHLIGHTER_TEXT_FALLBACK_PX,
      1e-9,
      `fallback at ${scale}x`
    );
  }
});

check('9.3 23 screen px above text engages and 25 screen px does not', () => {
  for (const scale of zoomScales) {
    const threshold = getTextProximityWorldThreshold(scale);
    const nearY = lineOneGlyph.relY - 23 / scale;
    const farY = lineOneGlyph.relY - 25 / scale;
    assert.equal(isPointNearTextLine(110, nearY, lineOneGlyph, threshold), true);
    assert.equal(isPointNearTextLine(110, farY, lineOneGlyph, threshold), false);
  }
});

check('9.4 engine converts camera scale into world-space thresholds', () => {
  assert.ok(highlighterSource.includes('getTextProximityWorldThreshold(camera.scale)'));
  assert.ok(highlighterSource.includes('getTextFallbackWorldThreshold(cameraScale)'));
});

// ---------------------------------------------------------------------------
// Test 10 — Canvas layering, blend modes and export parity
// ---------------------------------------------------------------------------

const viewportSource = readSource('src/canvas/CanvasViewport.tsx');
const entitiesSource = readSource('src/canvas/CanvasEntities.tsx');
const exportSource = readSource('src/tools/ExportEngine.ts');

check('10.1 live highlighter overlay renders at zIndex 90 with multiply/screen blend', () => {
  assert.ok(viewportSource.includes('id="liveHighlighterOverlay"'));
  assert.ok(viewportSource.includes('zIndex: 90'));
  assert.ok(viewportSource.includes("mixBlendMode: isDark ? 'screen' : 'multiply'"));
  assert.ok(viewportSource.includes('strokeLinecap="square"'));
  assert.ok(viewportSource.includes('strokeLinejoin="bevel"'));
  assert.ok(viewportSource.includes('opacity={isDark ? 0.55 : 0.38}'));
});

check('10.2 committed highlighters render in the background highlighter layer', () => {
  assert.ok(entitiesSource.includes('id="highlighterLayerSvg"'));
  assert.ok(entitiesSource.includes('zIndex: 90'));
  assert.ok(entitiesSource.includes("mixBlendMode: isDark ? 'screen' : 'multiply'"));
  assert.ok(entitiesSource.includes("strokeLinecap={isHighlighter ? 'square' : 'round'}"));
  assert.ok(entitiesSource.includes("opacity={isHighlighter ? (isDark ? 0.55 : 0.38) : 1.0}"));
});

check('10.3 foreground pen ink remains above highlighters', () => {
  assert.ok(entitiesSource.includes('zIndex: 200'));
  assert.ok(entitiesSource.includes('penStrokes.sort'));
});

check('10.4 PNG export composites highlighters with multiply/screen', () => {
  assert.ok(
    exportSource.includes("ctx.globalCompositeOperation = bgMode === 'dark' ? 'screen' : 'multiply'")
  );
  assert.ok(exportSource.includes("ctx.lineCap = isHighlighter ? 'square' : 'round'"));
  assert.ok(exportSource.includes("ctx.globalCompositeOperation = 'source-over'"));
});

check('10.5 SVG export preserves square caps and mix-blend-mode', () => {
  assert.ok(exportSource.includes('mix-blend-mode:'));
  assert.ok(exportSource.includes("stroke-linecap=\"${isHighlighter ? 'square' : 'round'}\""));
  assert.ok(exportSource.includes("bgMode === 'dark' ? 'screen' : 'multiply'"));
});

// ---------------------------------------------------------------------------
// Test 11 — PDF text registry page glyph caching
// ---------------------------------------------------------------------------

check('11.1 registry stores and retrieves page glyphs', () => {
  const registry = new PDFTextRegistry();
  registry.registerDocPageGlyphs('doc_a', 1, mergedGlyphs);
  const retrieved = registry.getDocPageGlyphs('doc_a', 1);
  assert.ok(retrieved);
  assert.equal(retrieved.length, mergedGlyphs.length);
  assert.equal(retrieved[0].char, 'H');
  assert.equal(registry.getDocPageGlyphs('doc_a', 2), undefined);
});

check('11.2 registry keeps pages independent and clears glyphs on unregister', () => {
  const registry = new PDFTextRegistry();
  registry.registerDocPageGlyphs('doc_b', 1, [lineOneGlyph]);
  registry.registerDocPageGlyphs('doc_b', 2, [lineTwoGlyph]);
  assert.equal(registry.getDocPageGlyphs('doc_b', 1).length, 1);
  assert.equal(registry.getDocPageGlyphs('doc_b', 2).length, 1);
  registry.unregisterDoc('doc_b');
  assert.equal(registry.getDocPageGlyphs('doc_b', 1), undefined);
  assert.equal(registry.getDocPageGlyphs('doc_b', 2), undefined);
});

check('11.3 PDFDocumentWidget registers extracted glyphs with the registry', () => {
  assert.ok(widgetSource.includes('pdfTextRegistry.registerDocPageGlyphs(docId, pageNumber, glyphs)'));
});

// ---------------------------------------------------------------------------
// Test 12 — Engine dual-mode wiring
// ---------------------------------------------------------------------------

check('12.1 engine engages pdf_text mode using nearest glyph proximity', () => {
  assert.ok(highlighterSource.includes('getDocPageGlyphs(doc.id, page.pageNumber)'));
  assert.ok(highlighterSource.includes('findNearestGlyph(relX, relY, glyphs)'));
  assert.ok(highlighterSource.includes("this.mode = 'pdf_text'"));
  assert.ok(
    highlighterSource.includes('isPointNearTextLine(relX, relY, glyphs[nearestIdx], proximity)')
  );
});

check('12.2 engine tracks and merges traversed glyphs during pointer move', () => {
  assert.ok(
    highlighterSource.includes('computeMergedLineRects(glyphs, this.startGlyphIdx, nearestIdx)')
  );
  assert.ok(
    highlighterSource.includes('buildPDFTextHighlightPreviewPath(doc, page, this.activeMergedRects)')
  );
});

check('12.3 engine falls back seamlessly beyond 48 screen px', () => {
  assert.ok(highlighterSource.includes('switchToFreehand()'));
  assert.ok(highlighterSource.includes('this.activeMergedRects = []'));
});

check('12.4 all committed highlighters use zIndex 90 constants', () => {
  assert.equal(HIGHLIGHTER_Z_INDEX, 90);
  assert.equal(textStrokes[0].zIndex, HIGHLIGHTER_Z_INDEX);
  assert.equal(freehandStroke.zIndex, HIGHLIGHTER_Z_INDEX);
});

console.log(`\n✅ Milestone 41: ${passed}/${assertions} checks passed (100%).`);
