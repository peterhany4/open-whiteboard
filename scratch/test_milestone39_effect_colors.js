/**
 * Open Whiteboard — Milestone 39 Automated Test Suite
 *
 * Verifies dynamic per-stroke Rainbow & Galaxy gradient anchoring:
 * 1. Anchor geometry follows points[0] (location independence)
 * 2. Zoom-invariant world-space color cycling
 * 3. Deterministic, varied phase offsets across consecutive strokes
 * 4. Non-zero gradient vectors for vertical strokes, dots, and empty points
 * 5. Translation invariance and live/committed pen-up continuity
 * 6. Seamless palette wrapping and standalone SVG export parity
 * 7. Production wiring across CanvasEntities, CanvasViewport and ExportEngine
 */

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import {
  EFFECT_FALLBACK_COLORS,
  EFFECT_GRADIENT_DIAGONAL,
  EFFECT_GRADIENT_PERIOD,
  EFFECT_GRADIENT_STOPS,
  buildEffectGradientSvgDefs,
  calculateStrokeGradientCoords,
  getEffectGradientId,
  getEffectGradientPaint,
  getStrokeEffectPhase,
  hashStrokeId,
  isStrokeEffect,
} from '../src/canvas/effectGradients.ts';
import {
  calculateZoomAtPoint,
  screenToWorld,
  worldToScreen,
} from '../src/canvas/camera.ts';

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

function parseHexColor(hex) {
  return [
    Number.parseInt(hex.slice(1, 3), 16),
    Number.parseInt(hex.slice(3, 5), 16),
    Number.parseInt(hex.slice(5, 7), 16),
  ];
}

function mixChannel(start, end, ratio) {
  return Math.round(start + (end - start) * ratio);
}

function sampleGradientColor(effect, gradientOffset) {
  const stops = EFFECT_GRADIENT_STOPS[effect];
  const wrappedOffset = ((gradientOffset % 1) + 1) % 1;
  let lowerStop = stops[0];
  let upperStop = stops[stops.length - 1];

  for (let index = 0; index < stops.length - 1; index += 1) {
    if (wrappedOffset >= stops[index].offset && wrappedOffset <= stops[index + 1].offset) {
      lowerStop = stops[index];
      upperStop = stops[index + 1];
      break;
    }
  }

  const span = upperStop.offset - lowerStop.offset;
  const ratio = span === 0 ? 0 : (wrappedOffset - lowerStop.offset) / span;
  const start = parseHexColor(lowerStop.color);
  const end = parseHexColor(upperStop.color);

  return [
    mixChannel(start[0], end[0], ratio),
    mixChannel(start[1], end[1], ratio),
    mixChannel(start[2], end[2], ratio),
  ];
}

function sampleStrokeColor(effect, coords, point) {
  const vectorX = coords.x2 - coords.x1;
  const vectorY = coords.y2 - coords.y1;
  const gradientOffset =
    ((point.x - coords.x1) * vectorX + (point.y - coords.y1) * vectorY) /
    (vectorX * vectorX + vectorY * vectorY);
  return sampleGradientColor(effect, gradientOffset);
}

function quantizeColor(color) {
  return color.map((channel) => Math.round(channel / 8)).join(',');
}

function countDistinctColors(effect, coords, points) {
  const buckets = new Set(points.map((point) => quantizeColor(sampleStrokeColor(effect, coords, point))));
  return buckets.size;
}

function pointsAlongDiagonal(startX, startY, distance, sampleCount) {
  const step = distance / Math.SQRT2 / Math.max(1, sampleCount - 1);
  return Array.from({ length: sampleCount }, (_, index) => ({
    x: startX + step * index,
    y: startY + step * index,
  }));
}

const RAINBOW_ID = 'stroke_1760000000000_a0';
const GALAXY_ID = 'stroke_1760000000001_a1';
const SOLID_ID = 'stroke_1760000000002_a2';

console.log('--- Testing Milestone 39: Dynamic Per-Stroke Rainbow & Galaxy Inking ---');

// ========================================================
// Test 1: Gradient anchor geometry
// ========================================================
check('1.1 Period vector is exactly 100 world px at 45 degrees', () => {
  assert.equal(EFFECT_GRADIENT_PERIOD, 100);
  assertClose(EFFECT_GRADIENT_DIAGONAL, 70.71067811865476, 1e-9, 'diagonal component');

  const coords = calculateStrokeGradientCoords({
    id: RAINBOW_ID,
    points: [{ x: 12, y: 34 }],
  });
  const vectorX = coords.x2 - coords.x1;
  const vectorY = coords.y2 - coords.y1;

  assertClose(Math.hypot(vectorX, vectorY), 100, 1e-9, 'gradient vector length');
  assertClose(vectorX, vectorY, 1e-9, '45-degree symmetry');
});

check('1.2 Anchor and phase follow the plan formula exactly', () => {
  const start = { x: 2500, y: -1800 };
  const coords = calculateStrokeGradientCoords({ id: RAINBOW_ID, points: [start] });
  const phase = getStrokeEffectPhase(RAINBOW_ID);

  assertClose(coords.x1, start.x + phase * EFFECT_GRADIENT_DIAGONAL, 1e-9, 'x1 phase');
  assertClose(coords.y1, start.y + phase * EFFECT_GRADIENT_DIAGONAL, 1e-9, 'y1 phase');
  assertClose(coords.x2, coords.x1 + EFFECT_GRADIENT_DIAGONAL, 1e-9, 'x2 period');
  assertClose(coords.y2, coords.y1 + EFFECT_GRADIENT_DIAGONAL, 1e-9, 'y2 period');
  assert.equal(coords.id, getEffectGradientId(RAINBOW_ID));
  assert.equal(coords.phase, phase);
});

check('1.3 Empty points fall back to the world origin', () => {
  const coords = calculateStrokeGradientCoords({ id: SOLID_ID, points: [] });
  const phase = getStrokeEffectPhase(SOLID_ID);

  assertClose(coords.x1, phase * EFFECT_GRADIENT_DIAGONAL, 1e-9, 'fallback x1');
  assertClose(coords.y1, phase * EFFECT_GRADIENT_DIAGONAL, 1e-9, 'fallback y1');
});

// ========================================================
// Test 2: Location independence
// ========================================================
check('2.1 Same stroke at (0,0) and (2500,2500) shares identical relative geometry', () => {
  const localCoords = calculateStrokeGradientCoords({
    id: RAINBOW_ID,
    points: [{ x: 0, y: 0 }],
  });
  const remoteCoords = calculateStrokeGradientCoords({
    id: RAINBOW_ID,
    points: [{ x: 2500, y: 2500 }],
  });

  assertClose(remoteCoords.x1 - 2500, localCoords.x1, 1e-9, 'relative x1');
  assertClose(remoteCoords.y1 - 2500, localCoords.y1, 1e-9, 'relative y1');
  assert.equal(remoteCoords.phase, localCoords.phase);
});

check('2.2 Local spectrum is identical at (0,0) and (2500,2500)', () => {
  const localStart = { x: 0, y: 0 };
  const remoteStart = { x: 2500, y: 2500 };
  const localCoords = calculateStrokeGradientCoords({ id: GALAXY_ID, points: [localStart] });
  const remoteCoords = calculateStrokeGradientCoords({ id: GALAXY_ID, points: [remoteStart] });
  const localOffsets = pointsAlongDiagonal(0, 0, 230, 30).map((point) => ({
    x: point.x - localStart.x,
    y: point.y - localStart.y,
  }));

  const localSpectrum = localOffsets.map((offset) =>
    quantizeColor(sampleStrokeColor('galaxy', localCoords, { x: localStart.x + offset.x, y: localStart.y + offset.y }))
  );
  const remoteSpectrum = localOffsets.map((offset) =>
    quantizeColor(sampleStrokeColor('galaxy', remoteCoords, { x: remoteStart.x + offset.x, y: remoteStart.y + offset.y }))
  );

  assert.deepEqual(remoteSpectrum, localSpectrum);
});

check('2.3 A normal-length stroke traverses the full spectrum anywhere on the canvas', () => {
  for (const [effect, startX, startY] of [
    ['rainbow', 0, 0],
    ['rainbow', 2500, -1800],
    ['galaxy', 2500, -1800],
  ]) {
    const start = { x: startX, y: startY };
    const coords = calculateStrokeGradientCoords({ id: RAINBOW_ID, points: [start] });
    const samples = pointsAlongDiagonal(startX, startY, 220, 80);
    const distinctColors = countDistinctColors(effect, coords, samples);

    assert.ok(
      distinctColors >= 6,
      `${effect} at (${startX}, ${startY}) must cross multiple bands, got ${distinctColors}`
    );
  }
});

// ========================================================
// Test 3: Zoom invariance
// ========================================================
check('3.1 A physical 120 px stroke at 3.0x crosses multiple color bands', () => {
  const screenStrokeLength = 120;
  const zoom = 3;
  const worldStrokeLength = screenStrokeLength / zoom;
  const cycleFraction = worldStrokeLength / EFFECT_GRADIENT_PERIOD;

  assertClose(cycleFraction, 0.4, 1e-9, '3x world cycle fraction');

  for (const effect of ['rainbow', 'galaxy']) {
    const start = { x: 800, y: -400 };
    const coords = calculateStrokeGradientCoords({ id: GALAXY_ID, points: [start] });
    const samples = pointsAlongDiagonal(start.x, start.y, worldStrokeLength, 24);
    const distinctColors = countDistinctColors(effect, coords, samples);

    assert.ok(
      distinctColors >= 2,
      `${effect} at 3.0x must not collapse to one hue, got ${distinctColors}`
    );
  }
});

check('3.2 Committed colors survive camera zoom round-trips', () => {
  const start = { x: 640, y: 480 };
  const stroke = {
    id: RAINBOW_ID,
    points: [start, { x: 700, y: 520 }],
  };
  const coords = calculateStrokeGradientCoords(stroke);
  const physicalPoints = pointsAlongDiagonal(start.x, start.y, 90, 12);
  const expectedColors = physicalPoints.map((point) =>
    quantizeColor(sampleStrokeColor('rainbow', coords, point))
  );
  const cameraAt1x = { scale: 1, positionX: 0, positionY: 0 };

  for (const zoom of [3, 5]) {
    const zoomedCamera = calculateZoomAtPoint(cameraAt1x, zoom, { x: 960, y: 540 });

    physicalPoints.forEach((worldPoint, index) => {
      const screenPoint = worldToScreen(worldPoint, zoomedCamera);
      const restoredWorldPoint = screenToWorld(screenPoint, zoomedCamera);
      assertClose(restoredWorldPoint.x, worldPoint.x, 1e-9, `${zoom}x world x round-trip`);
      assertClose(restoredWorldPoint.y, worldPoint.y, 1e-9, `${zoom}x world y round-trip`);

      const zoomedColor = quantizeColor(sampleStrokeColor('rainbow', coords, restoredWorldPoint));
      assert.equal(zoomedColor, expectedColors[index], `${zoom}x color drift`);
    });
  }
});

// ========================================================
// Test 4: Deterministic phase variation
// ========================================================
check('4.1 Phase hash matches the documented polynomial formula', () => {
  const id = 'stroke_1760000000123_phase';
  let expectedHash = 0;
  for (let index = 0; index < id.length; index += 1) {
    expectedHash = (expectedHash * 31 + id.charCodeAt(index)) % 1_000_003;
  }
  assert.equal(hashStrokeId(id), expectedHash);
});

check('4.2 Consecutive stroke IDs produce varied deterministic phases', () => {
  const ids = Array.from(
    { length: 8 },
    (_, index) => `stroke_${1760000000000 + index}_a${index % 3}`
  );
  const phases = ids.map((id) => getStrokeEffectPhase(id));
  const uniquePhases = new Set(phases);

  for (const phase of phases) {
    assert.ok(phase >= 0 && phase < 1, `phase ${phase} must be in [0, 1)`);
  }
  ids.forEach((id, index) => {
    assert.equal(getStrokeEffectPhase(id), phases[index], `${id} must be deterministic`);
  });

  assert.ok(uniquePhases.size >= 3, `expected phase variety, got ${uniquePhases.size}`);
});

check('4.3 Even one-millisecond-apart strokes start on different hues', () => {
  const first = getStrokeEffectPhase('stroke_1760000000000_a0');
  const second = getStrokeEffectPhase('stroke_1760000000001_a1');
  const third = getStrokeEffectPhase('stroke_1760000000002_a2');

  assert.notEqual(first, second);
  assert.notEqual(second, third);
  assert.notEqual(first, third);
});

// ========================================================
// Test 5: Non-zero gradient vector safety
// ========================================================
check('5.1 Vertical, horizontal, dot, and empty strokes keep a 100 px vector', () => {
  const cases = [
    { name: 'vertical', points: [{ x: 250, y: 100 }, { x: 250, y: 300 }] },
    { name: 'horizontal', points: [{ x: 100, y: 300 }, { x: 300, y: 300 }] },
    { name: 'dot', points: [{ x: 180, y: 180 }] },
    { name: 'empty', points: [] },
  ];

  for (const testCase of cases) {
    const coords = calculateStrokeGradientCoords({ id: RAINBOW_ID, points: testCase.points });
    const vectorLength = Math.hypot(coords.x2 - coords.x1, coords.y2 - coords.y1);

    assertClose(vectorLength, 100, 1e-9, `${testCase.name} vector length`);
    assert.ok(Number.isFinite(coords.x1) && Number.isFinite(coords.y1));
    assert.ok(coords.x2 > coords.x1 && coords.y2 > coords.y1);
  }
});

check('5.2 Dots and vertical strokes render vibrant, non-flat colors', () => {
  const dotCoords = calculateStrokeGradientCoords({
    id: SOLID_ID,
    points: [{ x: 180, y: 180 }],
  });
  const verticalCoords = calculateStrokeGradientCoords({
    id: RAINBOW_ID,
    points: [{ x: 250, y: 100 }],
  });
  const dotColor = sampleStrokeColor('rainbow', dotCoords, { x: 180, y: 180 });
  const verticalColor = sampleStrokeColor('galaxy', verticalCoords, { x: 250, y: 100 });

  assert.ok(dotColor.some((channel) => channel > 32), 'dot must not be black');
  assert.ok(verticalColor.some((channel) => channel > 32), 'vertical stroke must not be black');
});

// ========================================================
// Test 6: Translation invariance & live/committed continuity
// ========================================================
check('6.1 Translating points shifts the anchor in exact lockstep', () => {
  const deltaX = 300;
  const deltaY = -175;
  const original = {
    id: RAINBOW_ID,
    points: [
      { x: 100, y: 100 },
      { x: 180, y: 140 },
    ],
  };
  const translated = {
    ...original,
    points: original.points.map((point) => ({ x: point.x + deltaX, y: point.y + deltaY })),
  };
  const originalCoords = calculateStrokeGradientCoords(original);
  const translatedCoords = calculateStrokeGradientCoords(translated);

  assertClose(translatedCoords.x1 - originalCoords.x1, deltaX, 1e-9, 'anchor delta x');
  assertClose(translatedCoords.y1 - originalCoords.y1, deltaY, 1e-9, 'anchor delta y');
  assert.equal(translatedCoords.phase, originalCoords.phase);
});

check('6.2 Translated stroke keeps identical colors at matching local points', () => {
  const deltaX = -420;
  const deltaY = 610;
  const start = { x: 120, y: 90 };
  const originalCoords = calculateStrokeGradientCoords({ id: GALAXY_ID, points: [start] });
  const translatedStart = { x: start.x + deltaX, y: start.y + deltaY };
  const translatedCoords = calculateStrokeGradientCoords({ id: GALAXY_ID, points: [translatedStart] });
  const offsets = pointsAlongDiagonal(0, 0, 170, 20);

  for (const offset of offsets) {
    const originalColor = sampleStrokeColor('rainbow', originalCoords, {
      x: start.x + offset.x,
      y: start.y + offset.y,
    });
    const translatedColor = sampleStrokeColor('rainbow', translatedCoords, {
      x: translatedStart.x + offset.x,
      y: translatedStart.y + offset.y,
    });
    assert.deepEqual(translatedColor, originalColor);
  }
});

check('6.3 Live and committed versions of the same stroke share exact gradient coordinates', () => {
  const liveStroke = {
    id: RAINBOW_ID,
    points: [
      { x: 500, y: 500 },
      { x: 540, y: 530 },
      { x: 580, y: 560 },
    ],
  };
  const committedStroke = {
    id: RAINBOW_ID,
    points: [
      { x: 500, y: 500 },
      { x: 580, y: 560 },
    ],
  };

  assert.deepEqual(
    calculateStrokeGradientCoords(committedStroke),
    calculateStrokeGradientCoords(liveStroke)
  );
});

// ========================================================
// Test 7: Palette wrapping & paint resolution
// ========================================================
check('7.1 Rainbow and Galaxy palettes wrap seamlessly', () => {
  for (const effect of ['rainbow', 'galaxy']) {
    const stops = EFFECT_GRADIENT_STOPS[effect];
    assert.equal(stops[0].offset, 0);
    assert.equal(stops[stops.length - 1].offset, 1);
    assert.equal(
      stops[0].color,
      stops[stops.length - 1].color,
      `${effect} first and last stops must match`
    );
  }
});

check('7.2 Paint resolves to the per-stroke gradient when mounted', () => {
  const gradientIds = new Set([getEffectGradientId(RAINBOW_ID), getEffectGradientId(GALAXY_ID)]);
  assert.equal(
    getEffectGradientPaint({ id: RAINBOW_ID, effect: 'rainbow', color: '#FF4E00' }, gradientIds),
    `url(#${getEffectGradientId(RAINBOW_ID)})`
  );
  assert.equal(
    getEffectGradientPaint({ id: GALAXY_ID, effect: 'galaxy', color: '#AE198D' }, gradientIds),
    `url(#${getEffectGradientId(GALAXY_ID)})`
  );
  assert.equal(
    getEffectGradientPaint({ id: SOLID_ID, color: '#0069BF' }, gradientIds),
    '#0069BF'
  );
});

check('7.3 Missing definitions fall back to Module 133066 colors', () => {
  const noGradients = new Set();
  assert.equal(
    getEffectGradientPaint({ id: RAINBOW_ID, effect: 'rainbow', color: '#FF4E00' }, noGradients),
    EFFECT_FALLBACK_COLORS.rainbow
  );
  assert.equal(
    getEffectGradientPaint({ id: GALAXY_ID, effect: 'galaxy', color: '#AE198D' }, noGradients),
    EFFECT_FALLBACK_COLORS.galaxy
  );
});

check('7.4 Unsafe stroke IDs cannot break SVG id attributes', () => {
  const gradientId = getEffectGradientId('stroke"<script>alert(1)</script>');
  assert.match(gradientId, /^wb-effect-[A-Za-z0-9_-]+$/);
  assert.ok(!gradientId.includes('"'));
  assert.ok(!gradientId.includes('<'));
});

check('7.5 Effect detection only accepts rainbow and galaxy', () => {
  assert.equal(isStrokeEffect('rainbow'), true);
  assert.equal(isStrokeEffect('galaxy'), true);
  assert.equal(isStrokeEffect(undefined), false);
  assert.equal(isStrokeEffect('laser'), false);
});

// ========================================================
// Test 8: Standalone vector SVG export parity
// ========================================================
check('8.1 Export emits one anchored gradient per effect stroke', () => {
  const rainbowCoords = calculateStrokeGradientCoords({
    id: RAINBOW_ID,
    points: [{ x: 2500, y: -1800 }],
  });
  const galaxyCoords = calculateStrokeGradientCoords({
    id: GALAXY_ID,
    points: [{ x: -320, y: 480 }],
  });
  const defs = buildEffectGradientSvgDefs([
    { id: RAINBOW_ID, effect: 'rainbow', points: [{ x: 2500, y: -1800 }] },
    { id: GALAXY_ID, effect: 'galaxy', points: [{ x: -320, y: 480 }] },
    { id: SOLID_ID, points: [{ x: 0, y: 0 }] },
  ]);

  assert.equal((defs.match(/<linearGradient/g) ?? []).length, 2);
  assert.ok(defs.includes(`id="${rainbowCoords.id}"`));
  assert.ok(defs.includes(`id="${galaxyCoords.id}"`));
  assert.ok(defs.includes(`x1="${rainbowCoords.x1}"`));
  assert.ok(defs.includes(`x2="${rainbowCoords.x2}"`));
  assert.ok(defs.includes(`y1="${galaxyCoords.y1}"`));
  assert.ok(defs.includes(`y2="${galaxyCoords.y2}"`));
  assert.ok(defs.includes('gradientUnits="userSpaceOnUse"'));
  assert.ok(defs.includes('spreadMethod="repeat"'));
  assert.ok(defs.startsWith('<defs>') && defs.endsWith('</defs>'));
});

check('8.2 Export defines seamless stops for both palettes', () => {
  const defs = buildEffectGradientSvgDefs([
    { id: RAINBOW_ID, effect: 'rainbow', points: [{ x: 0, y: 0 }] },
    { id: GALAXY_ID, effect: 'galaxy', points: [{ x: 0, y: 0 }] },
  ]);

  for (const effect of ['rainbow', 'galaxy']) {
    const stops = EFFECT_GRADIENT_STOPS[effect];
    assert.ok(defs.includes(`offset="0%" stop-color="${stops[0].color}"`));
    assert.ok(
      defs.includes(`offset="100%" stop-color="${stops[stops.length - 1].color}"`)
    );
  }
});

check('8.3 Non-effect boards emit no empty defs block', () => {
  const defs = buildEffectGradientSvgDefs([
    { id: SOLID_ID, points: [{ x: 0, y: 0 }] },
  ]);
  assert.equal(defs, '');
});

// ========================================================
// Test 9: Production wiring regression guards
// ========================================================
check('9.1 CanvasEntities mounts per-stroke defs and binds the anchored paint', () => {
  const source = readSource('src/canvas/CanvasEntities.tsx');
  assert.ok(source.includes('calculateStrokeGradientCoords(stroke)'));
  assert.ok(source.includes('getEffectGradientPaint(stroke, effectGradientIds)'));
  assert.ok(source.includes('spreadMethod="repeat"'));
  assert.ok(source.includes('gradientUnits="userSpaceOnUse"'));
  assert.ok(!source.includes('wbRainbowGradient'));
  assert.ok(!source.includes('wbGalaxyGradient'));
});

check('9.2 CanvasViewport anchors the live overlay to liveStroke.points[0]', () => {
  const source = readSource('src/canvas/CanvasViewport.tsx');
  assert.ok(source.includes('calculateStrokeGradientCoords(liveStroke)'));
  assert.ok(source.includes('x1={liveGradientCoords.x1}'));
  assert.ok(source.includes('y1={liveGradientCoords.y1}'));
  assert.ok(source.includes('x2={liveGradientCoords.x2}'));
  assert.ok(source.includes('y2={liveGradientCoords.y2}'));
  assert.ok(!source.includes('x2="300"'));
  assert.ok(!source.includes('wbRainbowGradient'));
});

check('9.3 ExportEngine delegates to the shared per-stroke def builder', () => {
  const source = readSource('src/tools/ExportEngine.ts');
  assert.ok(source.includes('buildEffectGradientSvgDefs(effectStrokes)'));
  assert.ok(source.includes('getEffectGradientPaint(stroke, effectGradientIds)'));
  assert.ok(!source.includes('wbRainbowGradient'));
  assert.ok(!source.includes('wbGalaxyGradient'));
});

check('9.4 PenTool keeps the same stroke ID for live and committed strokes', () => {
  const source = readSource('src/tools/PenTool.ts');
  const strokeIdUses = source.match(/id: this\.strokeId/g) ?? [];
  assert.ok(strokeIdUses.length >= 2, 'live and committed states must share strokeId');
  assert.ok(source.includes('this.strokeId = `stroke_${Date.now()}_'));
});

console.log(`\n>>> ${passed}/${assertions} Milestone 39 assertions passed successfully! <<<`);
