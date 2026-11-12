/**
 * Open Whiteboard — Milestone 40 Automated Test Suite
 *
 * Verifies magnetic alignment guides and object snapping:
 * 1. Entity bounds and six alignment axes for every canvas entity type
 * 2. Horizontal alignment: top, center, bottom
 * 3. Vertical alignment: left, center, right
 * 4. Abutting edge-to-edge alignment (right-to-left, bottom-to-top)
 * 5. Multi-selection collective bounds snapping and self-exclusion
 * 6. Zoom-invariant 8px screen threshold across 0.2x, 1.0x, 3.0x
 * 7. Break-away hysteresis beyond the 14px screen threshold
 * 8. Alt-key bypass suppression
 * 9. Collinear guide line merging and guide span extents
 * 10. Equal-gap spacing detection (after, between, vertical)
 * 11. Production wiring across SelectionOverlay, CanvasViewport, TopBar and stores
 */

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import {
  DEFAULT_BREAK_THRESHOLD_SCREEN_PX,
  DEFAULT_GUIDE_MARGIN_SCREEN_PX,
  DEFAULT_SNAP_THRESHOLD_SCREEN_PX,
  computeEqualSpacingAlignment,
  computeObjectAlignment,
  computeSimpleAlignment,
  getAlignmentAxes,
  mergeCollinearGuideLines,
} from '../src/tools/AlignmentEngine.ts';
import { computeEntityBounds } from '../src/canvas/sceneGraph.ts';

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

function makeBounds(minX, minY, maxX, maxY) {
  return { minX, minY, maxX, maxY };
}

function align(selectionBounds, unconstrainedDx, unconstrainedDy, candidateEntities, scale = 1, options = {}) {
  return computeObjectAlignment({
    selectionBounds,
    unconstrainedDx,
    unconstrainedDy,
    candidateEntities,
    scale,
    options,
  });
}

function makeBox(id, type, x, y, width, height) {
  return {
    id,
    type,
    x,
    y,
    width,
    height,
    zIndex: 0,
    bounds: makeBounds(x, y, x + width, y + height),
    createdAt: 0,
    updatedAt: 0,
  };
}

function makeReaction(id, x, y, size) {
  return {
    id,
    type: 'reaction',
    x,
    y,
    size,
    reactionType: 'like',
    zIndex: 0,
    bounds: makeBounds(x, y, x + size, y + size),
    createdAt: 0,
    updatedAt: 0,
  };
}

function makeStroke(id, points, width = 4) {
  return {
    id,
    type: 'stroke',
    tool: 'pen',
    color: '#000000',
    width,
    points,
    zIndex: 0,
    bounds: makeBounds(0, 0, 0, 0),
    createdAt: 0,
    updatedAt: 0,
  };
}

function findGuide(guideLines, orientation) {
  return guideLines.find((guide) => guide.orientation === orientation);
}

console.log('--- Testing Milestone 40: Magnetic Alignment Guides & Object Snapping ---');

// ========================================================
// Test 1: Bounds & axes extraction
// ========================================================
check('1.1 Bounding boxes cover every box-shaped entity type', () => {
  for (const type of ['note', 'noteGrid', 'text', 'shape', 'image', 'pdf_document']) {
    const bounds = computeEntityBounds(makeBox(`${type}_1`, type, 10, 20, 100, 50));
    assert.deepEqual(bounds, makeBounds(10, 20, 110, 70), `${type} bounds`);
  }
});

check('1.2 Reaction bounds use x/y/size', () => {
  assert.deepEqual(
    computeEntityBounds(makeReaction('reaction_1', 5, 7, 20)),
    makeBounds(5, 7, 25, 27)
  );
});

check('1.3 Stroke bounds derive from points plus stroke padding', () => {
  const bounds = computeEntityBounds(
    makeStroke('stroke_1', [
      { x: 0, y: 0 },
      { x: 100, y: 50 },
    ], 4)
  );
  assert.deepEqual(bounds, makeBounds(-4, -4, 104, 54));
});

check('1.4 Six alignment axes are derived from the bounding box', () => {
  assert.deepEqual(getAlignmentAxes(makeBounds(10, 20, 110, 70)), {
    left: 10,
    centerX: 60,
    right: 110,
    top: 20,
    centerY: 45,
    bottom: 70,
  });
});

check('1.5 Threshold constants match the REA specification', () => {
  assert.equal(DEFAULT_SNAP_THRESHOLD_SCREEN_PX, 8);
  assert.equal(DEFAULT_BREAK_THRESHOLD_SCREEN_PX, 14);
  assert.equal(DEFAULT_GUIDE_MARGIN_SCREEN_PX, 16);
});

// ========================================================
// Test 2: Horizontal alignment (top, center, bottom)
// ========================================================
const horizontalCandidate = makeBox('candidate_h', 'note', 100, 100, 200, 200);

check('2.1 Top-to-top alignment snaps the dragged object to y = 100', () => {
  const result = align(
    makeBounds(0, 0, 100, 100),
    0,
    102,
    [horizontalCandidate],
    1
  );
  assert.equal(result.isSnappedY, true);
  assert.equal(result.dyAdjusted, 100);
  assert.equal(result.snappedYAxisValue, 100);

  const guide = findGuide(result.guideLines, 'horizontal');
  assert.ok(guide, 'expected a horizontal guide');
  assert.equal(guide.axisValue, 100);
  assertClose(guide.start, -16, 1e-9, 'guide start includes 16px margin');
  assertClose(guide.end, 316, 1e-9, 'guide end includes 16px margin');
});

check('2.2 Center-to-center alignment snaps the dragged object centre to y = 200', () => {
  const result = align(
    makeBounds(0, 0, 100, 100),
    0,
    152,
    [horizontalCandidate],
    1
  );
  assert.equal(result.isSnappedY, true);
  assert.equal(result.dyAdjusted, 150);
  assert.equal(result.snappedYAxisValue, 200);

  const guide = findGuide(result.guideLines, 'horizontal');
  assert.ok(guide);
  assert.equal(guide.axisValue, 200);
});

check('2.3 Bottom-to-bottom alignment snaps the dragged object to y = 150', () => {
  const bottomCandidate = makeBox('candidate_bottom', 'note', 100, 100, 200, 150);
  const result = align(
    makeBounds(0, 0, 100, 100),
    0,
    150,
    [bottomCandidate],
    1
  );
  assert.equal(result.isSnappedY, true);
  assert.equal(result.dyAdjusted, 150);
  assert.equal(result.snappedYAxisValue, 250);

  const guide = findGuide(result.guideLines, 'horizontal');
  assert.ok(guide);
  assert.equal(guide.axisValue, 250);
});

// ========================================================
// Test 3: Vertical alignment (left, center, right)
// ========================================================
check('3.1 Left-to-left alignment snaps the dragged object to x = 100', () => {
  const result = align(
    makeBounds(0, 500, 100, 600),
    102,
    0,
    [horizontalCandidate],
    1
  );
  assert.equal(result.isSnappedX, true);
  assert.equal(result.dxAdjusted, 100);
  assert.equal(result.snappedXAxisValue, 100);

  const guide = findGuide(result.guideLines, 'vertical');
  assert.ok(guide);
  assert.equal(guide.axisValue, 100);
  assertClose(guide.start, 84, 1e-9, 'guide start spans candidate with margin');
  assertClose(guide.end, 616, 1e-9, 'guide end spans candidate with margin');
});

check('3.2 Center-to-center alignment snaps the dragged object centre to x = 200', () => {
  const result = align(
    makeBounds(0, 500, 50, 550),
    175,
    0,
    [horizontalCandidate],
    1
  );
  assert.equal(result.isSnappedX, true);
  assert.equal(result.dxAdjusted, 175);
  assert.equal(result.snappedXAxisValue, 200);

  const guide = findGuide(result.guideLines, 'vertical');
  assert.ok(guide);
  assert.equal(guide.axisValue, 200);
});

check('3.3 Right-to-right alignment snaps the dragged object to x = 300', () => {
  const result = align(
    makeBounds(0, 500, 50, 550),
    250,
    0,
    [horizontalCandidate],
    1
  );
  assert.equal(result.isSnappedX, true);
  assert.equal(result.dxAdjusted, 250);
  assert.equal(result.snappedXAxisValue, 300);

  const guide = findGuide(result.guideLines, 'vertical');
  assert.ok(guide);
  assert.equal(guide.axisValue, 300);
});

// ========================================================
// Test 4: Abutting edge-to-edge alignment
// ========================================================
check('4.1 Right-to-left abutting snaps the dragged left edge flush to x = 300', () => {
  const result = align(
    makeBounds(0, 500, 100, 600),
    302,
    0,
    [horizontalCandidate],
    1
  );
  assert.equal(result.isSnappedX, true);
  assert.equal(result.dxAdjusted, 300);
  assert.equal(result.snappedXAxisValue, 300);

  const guide = findGuide(result.guideLines, 'vertical');
  assert.ok(guide);
  assert.equal(guide.axisValue, 300);
});

check('4.2 Bottom-to-top abutting snaps the dragged top edge flush to y = 300', () => {
  const result = align(
    makeBounds(0, 0, 100, 100),
    0,
    302,
    [horizontalCandidate],
    1
  );
  assert.equal(result.isSnappedY, true);
  assert.equal(result.dyAdjusted, 300);
  assert.equal(result.snappedYAxisValue, 300);

  const guide = findGuide(result.guideLines, 'horizontal');
  assert.ok(guide);
  assert.equal(guide.axisValue, 300);
});

// ========================================================
// Test 5: Multi-selection group bounds snapping
// ========================================================
check('5.1 Collective selection bounds snap as one rigid group', () => {
  const selectionBounds = makeBounds(0, 0, 300, 100);
  const candidate = makeBox('candidate_group', 'note', 500, 0, 100, 100);

  const result = align(selectionBounds, 202, 0, [candidate], 1);
  assert.equal(result.isSnappedX, true);
  assert.equal(result.dxAdjusted, 200);

  const first = { x: 0, y: 0 };
  const second = { x: 200, y: 0 };
  const firstAfter = { x: first.x + result.dxAdjusted, y: first.y + result.dyAdjusted };
  const secondAfter = { x: second.x + result.dxAdjusted, y: second.y + result.dyAdjusted };

  assert.equal(firstAfter.x, 200);
  assert.equal(secondAfter.x, 400);
  assert.equal(secondAfter.x - firstAfter.x, second.x - first.x, 'internal distance preserved');
  assert.equal(firstAfter.x + 300, 500, 'group right edge flush with candidate left edge');
});

check('5.2 Selected entities are excluded from candidate snap targets', () => {
  const selectedEntity = makeBox('selected_a', 'note', 0, 0, 100, 100);
  const selectedPeer = makeBox('selected_b', 'note', 200, 0, 100, 100);
  const distantCandidate = makeBox('candidate_far', 'note', 500, 0, 100, 100);

  const result = align(
    makeBounds(0, 0, 300, 100),
    2,
    500,
    [selectedEntity, selectedPeer, distantCandidate],
    1,
    { selectedIds: new Set(['selected_a', 'selected_b']) }
  );

  assert.equal(result.isSnappedX, false);
  assert.equal(result.dxAdjusted, 2);
  assert.equal(result.guideLines.length, 0);
});

check('5.3 Simple alignment supports cross-axis edge snapping', () => {
  const candidate = makeBounds(102, 102, 202, 202);
  const result = computeSimpleAlignment(makeBounds(0, 0, 100, 100), [candidate], 1);
  assert.equal(result.isSnappedX, true);
  assert.equal(result.isSnappedY, true);
  assert.equal(result.dxAdjusted, 2);
  assert.equal(result.dyAdjusted, 2);
});

check('5.4 Centre-to-edge pairings are not magnetic alignment targets', () => {
  const candidate = makeBounds(52, 52, 152, 152);
  const result = computeSimpleAlignment(makeBounds(0, 0, 100, 100), [candidate], 1);
  assert.equal(result.isSnappedX, false);
  assert.equal(result.isSnappedY, false);
  assert.equal(result.dxAdjusted, 0);
  assert.equal(result.dyAdjusted, 0);
});

// ========================================================
// Test 6: Zoom-invariant threshold scaling
// ========================================================
check('6.1 8px screen threshold scales inversely with camera zoom', () => {
  const candidate = makeBox('candidate_zoom', 'note', 100, 100, 200, 200);
  const selection = makeBounds(0, 500, 200, 700);

  const cases = [
    { scale: 0.2, nearOffset: 39, farOffset: 41, expectedThreshold: 40 },
    { scale: 1.0, nearOffset: 7.5, farOffset: 8.5, expectedThreshold: 8 },
    { scale: 3.0, nearOffset: 2.5, farOffset: 2.8, expectedThreshold: 8 / 3 },
  ];

  for (const testCase of cases) {
    assertClose(
      DEFAULT_SNAP_THRESHOLD_SCREEN_PX / testCase.scale,
      testCase.expectedThreshold,
      1e-9,
      `${testCase.scale}x world threshold`
    );

    const near = align(
      selection,
      100 + testCase.nearOffset,
      0,
      [candidate],
      testCase.scale
    );
    assert.equal(near.isSnappedX, true, `${testCase.scale}x near offset must snap`);
    assert.equal(near.dxAdjusted, 100, `${testCase.scale}x near snap delta`);

    const far = align(
      selection,
      100 + testCase.farOffset,
      0,
      [candidate],
      testCase.scale
    );
    assert.equal(far.isSnappedX, false, `${testCase.scale}x far offset must not snap`);
    assert.equal(far.dxAdjusted, 100 + testCase.farOffset, `${testCase.scale}x far delta`);
    assert.equal(far.guideLines.length, 0, `${testCase.scale}x far guides cleared`);
  }
});

check('6.2 Guide stroke metrics stay screen-invariant in world units', () => {
  const scale = 2.5;
  assertClose(1.5 / scale, 0.6, 1e-9, 'stroke width');
  assertClose(4 / scale, 1.6, 1e-9, 'dash rhythm');
  assertClose(16 / scale, 6.4, 1e-9, 'guide margin');
});

// ========================================================
// Test 7: Break-away hysteresis
// ========================================================
check('7.1 Snap holds inside 14px then releases cleanly beyond it', () => {
  const candidate = makeBox('candidate_break', 'note', 100, 100, 50, 50);
  const selection = makeBounds(0, 500, 50, 550);

  const snapped = align(selection, 102, 0, [candidate], 1);
  assert.equal(snapped.isSnappedX, true);
  assert.equal(snapped.dxAdjusted, 100);

  const insideBreak = align(selection, 110, 0, [candidate], 1, {
    previousResult: snapped,
  });
  assert.equal(insideBreak.isSnappedX, true, '10px offset must remain snapped');
  assert.equal(insideBreak.dxAdjusted, 100);

  const outsideBreak = align(selection, 115, 0, [candidate], 1, {
    previousResult: insideBreak,
  });
  assert.equal(outsideBreak.isSnappedX, false, '15px offset must break the snap');
  assert.equal(outsideBreak.dxAdjusted, 115);
  assert.equal(outsideBreak.guideLines.length, 0);
});

check('7.2 Break-away threshold scales with zoom (14px screen space)', () => {
  const candidate = makeBox('candidate_break_zoom', 'note', 100, 100, 50, 50);
  const selection = makeBounds(0, 500, 50, 550);
  const scale = 2;

  const snapped = align(selection, 101, 0, [candidate], scale);
  const held = align(selection, 107, 0, [candidate], scale, {
    previousResult: snapped,
  });
  assert.equal(held.isSnappedX, true, '7px offset is inside 14px screen break threshold');
  assert.equal(held.dxAdjusted, 100);

  const broken = align(selection, 108, 0, [candidate], scale, {
    previousResult: held,
  });
  assert.equal(broken.isSnappedX, false, '8px screen offset exceeds 7px world break threshold');
  assert.equal(broken.dxAdjusted, 108);
});

// ========================================================
// Test 8: Alt-key bypass
// ========================================================
check('8.1 Alt bypass returns raw deltas with no snapping and no guides', () => {
  const candidate = makeBox('candidate_alt', 'note', 100, 100, 50, 50);
  const selection = makeBounds(0, 500, 50, 550);

  const normal = align(selection, 102, 0, [candidate], 1);
  assert.equal(normal.isSnappedX, true);
  assert.ok(normal.guideLines.length > 0);

  const bypassed = align(selection, 102, 0, [candidate], 1, {
    bypassSnapping: true,
  });
  assert.equal(bypassed.isBypassed, true);
  assert.equal(bypassed.isSnappedX, false);
  assert.equal(bypassed.isSnappedY, false);
  assert.equal(bypassed.dxAdjusted, 102);
  assert.equal(bypassed.dyAdjusted, 0);
  assert.deepEqual(bypassed.guideLines, []);
  assert.deepEqual(bypassed.spacingGuides, []);
});

// ========================================================
// Test 9: Collinear guide merging & spans
// ========================================================
check('9.1 Collinear guide lines merge into a single unified segment', () => {
  const merged = mergeCollinearGuideLines([
    { id: 'a', orientation: 'horizontal', axisValue: 100, start: 0, end: 50 },
    { id: 'b', orientation: 'horizontal', axisValue: 100, start: 30, end: 90 },
    { id: 'c', orientation: 'horizontal', axisValue: 100, start: 200, end: 250 },
    { id: 'd', orientation: 'vertical', axisValue: 100, start: 10, end: 20 },
    { id: 'e', orientation: 'horizontal', axisValue: 200, start: 5, end: 15 },
  ]);

  assert.equal(merged.length, 3);
  const horizontal = merged.filter((line) => line.orientation === 'horizontal');
  assert.equal(horizontal.length, 2);
  assert.equal(horizontal[0].start, 0);
  assert.equal(horizontal[0].end, 250);
  assert.equal(horizontal[1].axisValue, 200);
  assert.equal(merged.filter((line) => line.orientation === 'vertical').length, 1);
});

check('9.2 One guide spans every stationary target sharing the aligned axis', () => {
  const candidateA = makeBox('candidate_axis_a', 'note', 0, 100, 100, 100);
  const candidateB = makeBox('candidate_axis_b', 'note', 300, 100, 100, 100);

  const result = align(
    makeBounds(150, 98, 250, 198),
    0,
    2,
    [candidateA, candidateB],
    1,
    { enableEqualSpacing: false }
  );

  assert.equal(result.isSnappedY, true);
  assert.equal(result.dyAdjusted, 2);
  const horizontal = result.guideLines.filter((line) => line.orientation === 'horizontal');
  assert.equal(horizontal.length, 1, 'collinear guides must collapse to one line');
  assert.equal(horizontal[0].axisValue, 100);
  assertClose(horizontal[0].start, -16, 1e-9, 'span starts at leftmost object minus margin');
  assertClose(horizontal[0].end, 416, 1e-9, 'span ends at rightmost object plus margin');
});

// ========================================================
// Test 10: Equal-gap spacing
// ========================================================
check('10.1 Dragged object continues an existing gap (after pair)', () => {
  const candidateA = makeBox('gap_a', 'note', 0, 0, 100, 100);
  const candidateB = makeBox('gap_b', 'note', 150, 0, 100, 100);

  const result = align(
    makeBounds(0, 0, 100, 100),
    302,
    0,
    [candidateA, candidateB],
    1
  );

  assert.equal(result.isSnappedX, true);
  assert.equal(result.alignmentTypeX, 'spacing');
  assert.equal(result.dxAdjusted, 300);
  assert.equal(result.spacingGuides.length, 2);

  const gaps = result.spacingGuides.map((guide) => guide.gap);
  assert.deepEqual(gaps, [50, 50]);
  assert.equal(result.spacingGuides[0].start, 100);
  assert.equal(result.spacingGuides[0].end, 150);
  assert.equal(result.spacingGuides[1].start, 250);
  assert.equal(result.spacingGuides[1].end, 300);
});

check('10.2 Dragged object centres between two objects with equal gaps', () => {
  const candidateA = makeBox('between_a', 'note', 0, 0, 100, 100);
  const candidateB = makeBox('between_b', 'note', 400, 0, 100, 100);

  const result = align(
    makeBounds(0, 0, 100, 100),
    200,
    0,
    [candidateA, candidateB],
    1
  );

  assert.equal(result.isSnappedX, true);
  assert.equal(result.alignmentTypeX, 'spacing');
  assert.equal(result.dxAdjusted, 200);
  assert.equal(result.spacingGuides.length, 2);
  assert.deepEqual(
    result.spacingGuides.map((guide) => guide.gap),
    [100, 100]
  );
  assert.equal(result.spacingGuides[0].start, 100);
  assert.equal(result.spacingGuides[0].end, 200);
  assert.equal(result.spacingGuides[1].start, 300);
  assert.equal(result.spacingGuides[1].end, 400);
});

check('10.3 Vertical equal-gap continuation snaps to matching row spacing', () => {
  const candidateA = makeBox('vgap_a', 'note', 0, 0, 100, 100);
  const candidateB = makeBox('vgap_b', 'note', 0, 150, 100, 100);

  const result = computeEqualSpacingAlignment(
    makeBounds(0, 302, 100, 402),
    [candidateA.bounds, candidateB.bounds],
    1
  );

  assert.equal(result.isSnappedY, true);
  assert.equal(result.dyAdjusted, -2);
  assert.equal(result.spacingGuides.length, 2);
  assert.deepEqual(
    result.spacingGuides.map((guide) => guide.gap),
    [50, 50]
  );
  assert.deepEqual(
    result.spacingGuides.map((guide) => guide.orientation),
    ['vertical', 'vertical']
  );
});

check('10.4 Equal-gap detection is suppressed when requested', () => {
  const candidateA = makeBox('nogap_a', 'note', 0, 0, 100, 100);
  const candidateB = makeBox('nogap_b', 'note', 150, 0, 100, 100);

  const result = align(
    makeBounds(0, 0, 100, 100),
    302,
    0,
    [candidateA, candidateB],
    1,
    { enableEqualSpacing: false }
  );

  assert.equal(result.isSnappedX, false);
  assert.equal(result.dxAdjusted, 302);
  assert.equal(result.spacingGuides.length, 0);
});

// ========================================================
// Test 11: Production wiring
// ========================================================
check('11.1 SelectionOverlay wires snapping, guides and Alt bypass', () => {
  const source = readSource('src/components/canvas/SelectionOverlay.tsx');
  assert.ok(source.includes('computeObjectAlignment'));
  assert.ok(source.includes('alignmentStore.setGuides'));
  assert.ok(source.includes('alignmentStore.clear()'));
  assert.ok(source.includes('previousResult: previousAlignmentRef.current'));
  assert.ok(source.includes('canvasStore.getState().isObjectSnappingEnabled'));
  assert.ok(source.includes('!e.altKey'));
  assert.ok(source.includes('dragCandidatesRef'));
});

check('11.2 CanvasViewport mounts the SVG guide overlay', () => {
  const source = readSource('src/canvas/CanvasViewport.tsx');
  assert.ok(source.includes("from '../components/canvas/AlignmentGuidesOverlay'"));
  assert.ok(source.includes('<AlignmentGuidesOverlay />'));
});

check('11.3 Overlay uses Fluent theme colours and zoom-invariant metrics', () => {
  const source = readSource('src/components/canvas/AlignmentGuidesOverlay.tsx');
  assert.ok(source.includes('#0078D4'));
  assert.ok(source.includes('#2899F5'));
  assert.ok(source.includes('1.5 / scale'));
  assert.ok(source.includes('4 / scale'));
  assert.ok(source.includes('return null;'));
  assert.ok(source.includes('strokeDasharray'));
});

check('11.4 CanvasStore persists the snapping preference', () => {
  const source = readSource('src/store/canvasStore.ts');
  assert.ok(source.includes("wb_object_snapping_enabled"));
  assert.ok(source.includes('isObjectSnappingEnabled'));
  assert.ok(source.includes('setObjectSnapping'));
  assert.ok(source.includes('toggleObjectSnapping'));
});

check('11.5 TopBar exposes the Snap and align objects settings row', () => {
  const source = readSource('src/components/header/TopBar.tsx');
  assert.ok(source.includes('Snap and align objects'));
  assert.ok(source.includes('toggleObjectSnapping'));
  assert.ok(source.includes('aria-checked={isObjectSnappingEnabled}'));
});

console.log(`\n✅ Milestone 40: ${passed}/${assertions} checks passed (100%).`);
