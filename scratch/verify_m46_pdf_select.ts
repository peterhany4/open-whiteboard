/**
 * Open Whiteboard — Milestone 46 Verification Suite
 *
 * Verifies:
 * 1. isPdfBackgroundEntity identifies PDF documents and pdf_* raster layers
 * 2. findTopEntityAtPoint puts foreground ink/objects ahead of PDF backgrounds
 *    and never selects a PDF from a page-body click
 * 3. hitTestMarquee selects foreground objects over a PDF, ignores partially
 *    covered PDFs, and captures PDFs only when fully enclosed (LassoTool parity)
 * 4. CanvasViewport imports PDFs at CSS-DPI natural width and zIndex 70
 * 5. PDFDocumentWidget no longer exposes Fit Width / Lock / Delete header
 *    controls and gates page text selection to Alt+Drag or multi-click
 */

import assert from 'node:assert';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { findTopEntityAtPoint, isPdfBackgroundEntity, selectTool } from '../src/tools/SelectTool';
import { findDirectTextGlyph, type PDFGlyphItem } from '../src/components/canvas/pdfTextLayout';
import { sceneStore } from '../src/store/sceneStore';
import { selectionStore } from '../src/store/selectionStore';
import type {
  AABB,
  CanvasEntity,
  ImageEntity,
  InkStrokeEntity,
  NoteEntity,
  PDFDocumentEntity,
} from '../src/canvas/sceneGraph';

let checks = 0;

function check(name: string, assertion: () => void) {
  assertion();
  checks += 1;
  console.log(`✓ ${name}`);
}

function readSource(relativePath: string): string {
  return readFileSync(path.resolve(process.cwd(), relativePath), 'utf8');
}

function makePdf(
  id: string,
  bounds: AABB,
  overrides: Partial<PDFDocumentEntity> = {}
): PDFDocumentEntity {
  return {
    id,
    type: 'pdf_document',
    x: bounds.minX,
    y: bounds.minY,
    width: bounds.maxX - bounds.minX,
    height: bounds.maxY - bounds.minY,
    title: 'Test PDF',
    pdfData: 'data:application/pdf;base64,AA==',
    currentPage: 1,
    totalPages: 1,
    zIndex: 70,
    bounds,
    createdAt: 1,
    updatedAt: 1,
    ...overrides,
  };
}

function makePdfImageLayer(id: string, bounds: AABB): ImageEntity {
  return {
    id,
    type: 'image',
    x: bounds.minX,
    y: bounds.minY,
    width: bounds.maxX - bounds.minX,
    height: bounds.maxY - bounds.minY,
    src: 'page-layer.png',
    isLockedToBackground: false,
    zIndex: 70,
    bounds,
    createdAt: 1,
    updatedAt: 1,
  };
}

function makeNote(id: string, bounds: AABB, overrides: Partial<NoteEntity> = {}): NoteEntity {
  return {
    id,
    type: 'note',
    x: bounds.minX,
    y: bounds.minY,
    width: bounds.maxX - bounds.minX,
    height: bounds.maxY - bounds.minY,
    text: 'Note',
    color: '#FFF2AB',
    zIndex: 100,
    bounds,
    createdAt: 1,
    updatedAt: 1,
    ...overrides,
  };
}

function makeStroke(
  id: string,
  points: InkStrokeEntity['points'],
  bounds: AABB,
  zIndex = 200
): InkStrokeEntity {
  return {
    id,
    type: 'stroke',
    tool: 'pen',
    color: '#000000',
    width: 4,
    points,
    zIndex,
    bounds,
    createdAt: 1,
    updatedAt: 1,
  };
}

function resetScene(entities: CanvasEntity[]) {
  sceneStore.clearEntities(false);
  selectionStore.clearSelection();
  for (const entity of entities) {
    sceneStore.addEntity(entity, false);
  }
}

/** Reads the production import-width expression so the test cannot drift from it. */
function loadTargetWidthFormula(source: string): (firstVp: { width: number }) => number {
  const match = /const targetWidth = (.+);/.exec(source);
  assert.ok(match, 'insertPdfDocument must define a targetWidth clamp');
  return new Function('firstVp', `return ${match[1]};`) as (firstVp: { width: number }) => number;
}

const PDF_BOUNDS: AABB = { minX: 100, minY: 100, maxX: 800, maxY: 1100 };
const NOTE_BOUNDS: AABB = { minX: 200, minY: 200, maxX: 300, maxY: 300 };

export function runAllTests() {
  console.log('=== Starting Milestone 46 PDF Select & Header Suite ===\n');

  // 1. PDF background classification
  console.log('1. Classifying PDF background entities:');
  check('1.1 pdf_document and pdf_* image layers are backgrounds; other entities are not', () => {
    assert.equal(isPdfBackgroundEntity(makePdf('pdf_doc', PDF_BOUNDS)), true);
    assert.equal(isPdfBackgroundEntity(makePdfImageLayer('pdf_page_1_layer', PDF_BOUNDS)), true);
    assert.equal(isPdfBackgroundEntity(makePdfImageLayer('img_photo', PDF_BOUNDS)), false);
    assert.equal(isPdfBackgroundEntity(makeNote('note_a', NOTE_BOUNDS)), false);
  });

  // 2. Single-click foreground priority over PDFs
  console.log('\n2. Testing findTopEntityAtPoint foreground priority:');

  const strokeOnPdf = makeStroke(
    'stroke_on_pdf',
    [
      { x: 150, y: 150 },
      { x: 260, y: 150 },
    ],
    { minX: 148, minY: 148, maxX: 262, maxY: 152 }
  );

  check('2.1 stroke on a high-z PDF is hit before the PDF', () => {
    resetScene([makePdf('pdf_doc', PDF_BOUNDS, { zIndex: 500 }), strokeOnPdf]);
    assert.equal(findTopEntityAtPoint({ x: 200, y: 150 }, 8)?.id, 'stroke_on_pdf');
  });

  check('2.2 note on a high-z PDF is hit before the PDF', () => {
    resetScene([
      makePdf('pdf_doc', PDF_BOUNDS, { zIndex: 500 }),
      makeNote('note_on_pdf', NOTE_BOUNDS),
    ]);
    assert.equal(findTopEntityAtPoint({ x: 250, y: 250 }, 8)?.id, 'note_on_pdf');
  });

  check('2.3 blank PDF page-body click selects nothing (header-only PDF selection)', () => {
    resetScene([makePdf('pdf_doc', PDF_BOUNDS)]);
    assert.equal(findTopEntityAtPoint({ x: 500, y: 500 }, 8), null);
  });

  check('2.4 locked foreground note still wins over the PDF in the locked pass', () => {
    resetScene([
      makePdf('pdf_doc', PDF_BOUNDS),
      makeNote('note_locked', NOTE_BOUNDS, { isLocked: true }),
    ]);
    assert.equal(findTopEntityAtPoint({ x: 250, y: 250 }, 8)?.id, 'note_locked');
  });

  check('2.5 locked PDF page body is never returned by single-click hit testing', () => {
    resetScene([makePdf('pdf_doc', PDF_BOUNDS, { isLocked: true })]);
    assert.equal(findTopEntityAtPoint({ x: 500, y: 500 }, 8), null);
  });

  // 3. Marquee selection parity with LassoTool
  console.log('\n3. Testing hitTestMarquee PDF enclosure rules:');

  check('3.1 marquee inside a PDF selects foreground note but not the PDF', () => {
    resetScene([makePdf('pdf_doc', PDF_BOUNDS), makeNote('note_in_pdf', NOTE_BOUNDS)]);
    selectTool.hitTestMarquee({ minX: 150, minY: 150, maxX: 350, maxY: 350 }, false);
    assert.equal(selectionStore.isSelected('note_in_pdf'), true);
    assert.equal(selectionStore.isSelected('pdf_doc'), false);
  });

  check('3.2 partial marquee over an empty PDF selects nothing', () => {
    resetScene([makePdf('pdf_doc', PDF_BOUNDS)]);
    selectTool.hitTestMarquee({ minX: 150, minY: 150, maxX: 350, maxY: 350 }, false);
    assert.equal(selectionStore.getSelectedCount(), 0);
  });

  check('3.3 marquee fully enclosing the PDF selects the PDF and foreground note', () => {
    resetScene([makePdf('pdf_doc', PDF_BOUNDS), makeNote('note_in_pdf', NOTE_BOUNDS)]);
    selectTool.hitTestMarquee({ minX: 50, minY: 50, maxX: 850, maxY: 1150 }, false);
    assert.equal(selectionStore.isSelected('pdf_doc'), true);
    assert.equal(selectionStore.isSelected('note_in_pdf'), true);
  });

  check('3.4 pdf_* image layers follow the same full-enclosure rule', () => {
    const pdfLayerBounds: AABB = { minX: 900, minY: 100, maxX: 1200, maxY: 500 };
    resetScene([makePdfImageLayer('pdf_page_layer', pdfLayerBounds)]);
    selectTool.hitTestMarquee({ minX: 950, minY: 150, maxX: 1100, maxY: 350 }, false);
    assert.equal(selectionStore.getSelectedCount(), 0);
    selectTool.hitTestMarquee({ minX: 850, minY: 50, maxX: 1250, maxY: 550 }, false);
    assert.equal(selectionStore.isSelected('pdf_page_layer'), true);
  });

  check('3.5 locked PDFs remain immune to marquee selection', () => {
    resetScene([makePdf('pdf_doc', PDF_BOUNDS, { isLocked: true })]);
    selectTool.hitTestMarquee({ minX: 50, minY: 50, maxX: 850, maxY: 1150 }, false);
    assert.equal(selectionStore.isSelected('pdf_doc'), false);
  });

  check('3.6 stroke intersecting the marquee over a PDF is selected without the PDF', () => {
    const crossingStroke = makeStroke(
      'stroke_crossing',
      [
        { x: 120, y: 400 },
        { x: 600, y: 400 },
      ],
      { minX: 118, minY: 398, maxX: 602, maxY: 402 }
    );
    resetScene([makePdf('pdf_doc', PDF_BOUNDS), crossingStroke]);
    selectTool.hitTestMarquee({ minX: 250, minY: 350, maxX: 350, maxY: 450 }, false);
    assert.equal(selectionStore.isSelected('stroke_crossing'), true);
    assert.equal(selectionStore.isSelected('pdf_doc'), false);
  });

  // 4. CSS-DPI natural width & PDF layering source contract
  console.log('\n4. Auditing natural PDF width and layering:');
  const viewportSource = readSource('src/canvas/CanvasViewport.tsx');

  check('4.1 insertPdfDocument uses the CSS-DPI clamp and zIndex 70', () => {
    assert.ok(
      viewportSource.includes(
        'const targetWidth = Math.min(1400, Math.max(420, Math.round(firstVp.width * (96 / 72))));'
      ),
      'insertPdfDocument must import at clamped CSS-DPI width'
    );
    assert.ok(
      viewportSource.includes('const firstVp = firstPage.getViewport({ scale: 1.0 });'),
      'Page 1 must be measured at scale 1.0'
    );
    assert.ok(viewportSource.includes('zIndex: 70,'), 'PDF documents must start at zIndex 70');
    assert.ok(
      !viewportSource.includes('const targetWidth = 600;'),
      'hardcoded 600px width must be gone'
    );
  });

  check('4.2 Letter/A4 widths map to 816/794px and clamp at 420/1400px', () => {
    const computeTargetWidth = loadTargetWidthFormula(viewportSource);
    assert.equal(computeTargetWidth({ width: 612 }), 816);
    assert.equal(computeTargetWidth({ width: 595.28 }), 794);
    assert.equal(computeTargetWidth({ width: 2384 }), 1400);
    assert.equal(computeTargetWidth({ width: 200 }), 420);
  });

  check('4.3 Select pointerdown passes over PDF pages while keeping the header interactive', () => {
    const selectModeSelector = viewportSource
      .split('\n')
      .filter(
        (line) =>
          line.includes('.wb-pdf-header') &&
          line.includes('.textLayer') &&
          line.includes('[id^="wb-image-"]')
      );
    assert.equal(selectModeSelector.length, 1, 'Select-mode interactive selector must be unique');
    const selector = selectModeSelector[0];
    assert.ok(
      !selector.includes('[id^="pdf-"]'),
      'PDF page ids must not block Select pointerdown'
    );
    assert.ok(
      !selector.includes('[id^="wb-pdf-"]'),
      'PDF widget ids must not block Select pointerdown'
    );
    assert.ok(selector.includes('.wb-pdf-header'), 'PDF header must stay interactive');
    assert.ok(selector.includes('[id^="wb-note-"]'), 'Notes must stay interactive');
  });

  // 5. PDF widget header streamlining
  console.log('\n5. Auditing PDFDocumentWidget header and text-selection gate:');
  const widgetSource = readSource('src/components/canvas/PDFDocumentWidget.tsx');

  check('5.1 Fit Width, Lock, and Delete controls are fully removed', () => {
    for (const removed of [
      'handleToggleFitWidth',
      'handleToggleLock',
      'handleDelete',
      'FitToScreenIcon',
      'LockIcon',
      'UnlockIcon',
      'DeleteIcon',
      'Fit Standard Width (600px)',
      'Expand Width (900px)',
      'Delete Document',
      'isTextClick',
    ]) {
      assert.ok(!widgetSource.includes(removed), `Legacy PDF header symbol must be removed: ${removed}`);
    }
  });

  check('5.2 PDF badge, title, and page-count badge remain in the header', () => {
    assert.ok(widgetSource.includes('<DocumentPDFIcon size={18} color="#E71224" />'));
    assert.ok(widgetSource.includes("{totalPages} {totalPages === 1 ? 'Page' : 'Pages'}"));
    assert.ok(widgetSource.includes('className="wb-pdf-header"'));
  });

  check('5.3 page-body text selection works directly on PDF text while yielding to ink/margins/Shift', () => {
    const sampleGlyphs: PDFGlyphItem[] = [
      {
        index: 0,
        char: 'H',
        relX: 100,
        relY: 120,
        width: 12,
        height: 16,
        lineIndex: 0,
        wordIndex: 0,
        hasSpaceBefore: false,
        quad: [
          [100, 120],
          [112, 120],
          [112, 136],
          [100, 136],
        ],
      },
    ];
    assert.equal(findDirectTextGlyph(106, 128, sampleGlyphs), 0, 'Direct click on glyph must match');
    assert.equal(findDirectTextGlyph(20, 128, sampleGlyphs), null, 'Blank margin must fall through to marquee');
    assert.equal(findDirectTextGlyph(106, 200, sampleGlyphs), null, 'Far vertical gap must fall through to marquee');

    const fgCheckIndex = widgetSource.indexOf('findTopEntityAtPoint(worldPt, 8)');
    const directTextIndex = widgetSource.indexOf('findDirectTextGlyph(relX, relY, glyphs)');
    const stopPropIndex = widgetSource.indexOf('e.stopPropagation();', directTextIndex);
    assert.ok(widgetSource.includes('if (e.shiftKey) return;'), 'Shift+Drag must force marquee');
    assert.ok(fgCheckIndex >= 0 && directTextIndex > fgCheckIndex, 'Foreground objects must win over PDF text');
    assert.ok(stopPropIndex > directTextIndex, 'Event propagation must stop only after direct text hit');
  });

  check('5.4 header clicks select locked PDFs and skip drag capture when locked', () => {
    const headerHandlerStart = widgetSource.indexOf('const handleHeaderPointerDown');
    const headerHandlerEnd = widgetSource.indexOf('const handleHeaderPointerMove', headerHandlerStart);
    assert.ok(
      headerHandlerStart >= 0 && headerHandlerEnd > headerHandlerStart,
      'Header handler must exist'
    );
    const headerHandler = widgetSource.slice(headerHandlerStart, headerHandlerEnd);
    const selectIndex = headerHandler.indexOf('selectionStore.select(docEntity.id, isMulti)');
    const lockedGuardIndex = headerHandler.indexOf('if (isLocked) return;');
    assert.ok(selectIndex >= 0, 'Header click must select the document');
    assert.ok(lockedGuardIndex > selectIndex, 'Locked PDFs must be selected before capture is skipped');
  });

  console.log(`\n✅ Milestone 46: ${checks}/${checks} checks passed (100%).`);
}
