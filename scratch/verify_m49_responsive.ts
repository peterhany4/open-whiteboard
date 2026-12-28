import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  classifyViewport,
  clampPopoverBox,
} from '../src/hooks/useViewport';
import { getInitialRulerLength } from '../src/tools/RulerEngine';
import {
  GRID_DIMENSIONS,
  calculateGridDimensions,
  calculateGridTransform,
} from '../src/canvas/grid';
import type { GridPatternType } from '../src/canvas/grid';
import { canvasStore } from '../src/store/canvasStore';

function readText(relPath: string): string {
  return fs.readFileSync(relPath, 'utf8');
}

function test_classify_viewport_boundaries_and_device_matrix() {
  const cases: Array<{
    w: number;
    h: number;
    coarse: boolean;
    tier: 'phone' | 'tablet' | 'desktop';
    compactHud: boolean;
    short: boolean;
  }> = [
    { w: 320, h: 568, coarse: true, tier: 'phone', compactHud: true, short: false },
    { w: 390, h: 844, coarse: true, tier: 'phone', compactHud: true, short: false },
    { w: 639, h: 800, coarse: true, tier: 'phone', compactHud: true, short: false },
    { w: 640, h: 800, coarse: true, tier: 'tablet', compactHud: true, short: false },
    { w: 768, h: 1024, coarse: true, tier: 'tablet', compactHud: true, short: false },
    { w: 844, h: 390, coarse: true, tier: 'tablet', compactHud: true, short: true },
    { w: 1023, h: 500, coarse: false, tier: 'tablet', compactHud: true, short: true },
    { w: 1024, h: 501, coarse: false, tier: 'desktop', compactHud: true, short: false },
    { w: 1079, h: 720, coarse: false, tier: 'desktop', compactHud: true, short: false },
    { w: 1080, h: 720, coarse: false, tier: 'desktop', compactHud: false, short: false },
    { w: 1920, h: 1080, coarse: false, tier: 'desktop', compactHud: false, short: false },
    { w: 2560, h: 1440, coarse: false, tier: 'desktop', compactHud: false, short: false },
  ];

  for (const row of cases) {
    const info = classifyViewport(row.w, row.h, row.coarse);
    assert.equal(info.tier, row.tier, `tier mismatch at ${row.w}x${row.h}`);
    assert.equal(info.isPhone, row.tier === 'phone');
    assert.equal(info.isTablet, row.tier === 'tablet');
    assert.equal(info.isDesktop, row.tier === 'desktop');
    assert.equal(info.isCompactHud, row.compactHud, `isCompactHud mismatch at ${row.w}x${row.h}`);
    assert.equal(info.isShortViewport, row.short, `isShortViewport mismatch at ${row.w}x${row.h}`);
    assert.equal(info.isCoarsePointer, row.coarse);
  }
}

function test_clamp_popover_box_keeps_popovers_within_viewport_margins() {
  // Centered popover needs zero shift
  assert.equal(clampPopoverBox(500, 286, 1000, 12), 0);

  // Near left edge shifts right
  const leftShift = clampPopoverBox(40, 286, 390, 12);
  const shiftedLeft = 40 - 286 / 2 + leftShift;
  assert.equal(shiftedLeft, 12);

  // Near right edge shifts left
  const rightShift = clampPopoverBox(360, 286, 390, 12);
  const shiftedRight = 360 + 286 / 2 + rightShift;
  assert.equal(shiftedRight, 390 - 12);

  // Popover wider than narrow viewport clamps to available width cleanly
  assert.equal(clampPopoverBox(160, 340, 320, 12), 0);
}

function test_ink_toolbar_and_zoom_hud_never_collide_horizontally() {
  // InkToolbar has 12 buttons (42px) + 11 gaps (4px) + 2 dividers (9px) + 16px padding = 582px
  const ribbonWidth = 12 * 42 + 11 * 4 + 2 * 9 + 16;
  const zoomHudWidth = 204;

  for (let w = 320; w <= 2560; w += 40) {
    const vp = classifyViewport(w, 800, w < 1024);
    if (vp.isCompactHud) {
      // ZoomHUD is elevated vertically above InkToolbar whenever width < 1080
      continue;
    }
    const ribbonRight = w / 2 + ribbonWidth / 2;
    const zoomHudLeft = w - 20 - zoomHudWidth;
    assert.ok(
      zoomHudLeft - ribbonRight >= 25,
      `collision or tight gap at ${w}px: ribbonRight=${ribbonRight}, zoomHudLeft=${zoomHudLeft}`
    );
  }
}

function test_fit_to_screen_respects_safe_insets_and_backwards_compatibility() {
  const bounds = { minX: 0, minY: 0, maxX: 400, maxY: 200 };

  // Default (no safeInsets): centers at viewport midpoint
  canvasStore.fitToScreen(bounds, { width: 1000, height: 800 });
  const defaultCam = canvasStore.getState().camera;
  assert.equal(defaultCam.scale, 1);
  assert.equal(defaultCam.positionX, 300); // 500 - 200 * 1
  assert.equal(defaultCam.positionY, 300); // 400 - 100 * 1

  // With safeInsets (header 56px top, ribbon+HUD 132px bottom)
  canvasStore.fitToScreen(bounds, { width: 1000, height: 800 }, {
    top: 56,
    right: 16,
    bottom: 132,
    left: 16,
  });
  const insetCam = canvasStore.getState().camera;
  const expectedCenterY = 56 + (800 - 56 - 132) / 2; // 362
  assert.equal(insetCam.positionY, expectedCenterY - 100 * insetCam.scale);

  // Small phone viewport scales down to fit unobstructed height/width
  canvasStore.fitToScreen({ minX: 0, minY: 0, maxX: 1000, maxY: 600 }, { width: 390, height: 844 }, {
    top: 56,
    right: 16,
    bottom: 132,
    left: 16,
  });
  const phoneCam = canvasStore.getState().camera;
  assert.ok(phoneCam.scale < 0.35, `expected scaled down fit on phone, got ${phoneCam.scale}`);
}

function test_ruler_initial_length_adapts_for_narrow_viewports() {
  assert.equal(getInitialRulerLength(1920), 960);
  assert.equal(getInitialRulerLength(1024), 960);
  assert.equal(getInitialRulerLength(768), 720);
  assert.equal(getInitialRulerLength(390), 342);
  assert.equal(getInitialRulerLength(300), 280);
}

function test_grid_covers_full_viewport_across_monitors_and_zooms() {
  const patterns: GridPatternType[] = ['WideRule', 'Dot', 'Graph', 'SlantedCubic'];
  const monitors = [
    { width: 1920, height: 1080 },
    { width: 2560, height: 1440 },
    { width: 3840, height: 2160 },
  ];
  const cameras = [
    { scale: 0.2, positionX: 0, positionY: 0 },
    { scale: 0.75, positionX: 123.45, positionY: -67.89 },
    { scale: 0.8, positionX: -500, positionY: -300 },
    { scale: 1.0, positionX: 200, positionY: 150 },
    { scale: 2.5, positionX: -1200, positionY: 600 },
  ];

  for (const pattern of patterns) {
    const dims = GRID_DIMENSIONS[pattern];
    for (const vp of monitors) {
      for (const cam of cameras) {
        const transform = calculateGridTransform(cam, dims, true);
        const match = transform.match(/translate3d\((-?[\d.]+)px,\s*(-?[\d.]+)px,\s*0\)/);
        assert.ok(match, `unexpected transform format: ${transform}`);
        const offsetX = Number.parseFloat(match[1]);
        const offsetY = Number.parseFloat(match[2]);
        const size = calculateGridDimensions(vp.width, vp.height, cam.scale, dims);

        const worldLeft = -cam.positionX / cam.scale;
        const worldTop = -cam.positionY / cam.scale;
        const worldRight = (vp.width - cam.positionX) / cam.scale;
        const worldBottom = (vp.height - cam.positionY) / cam.scale;

        assert.ok(offsetX <= worldLeft + 0.05, `${pattern} left gap at ${vp.width}x${vp.height} scale=${cam.scale}`);
        assert.ok(offsetY <= worldTop + 0.05, `${pattern} top gap at ${vp.width}x${vp.height} scale=${cam.scale}`);
        assert.ok(offsetX + size.width >= worldRight - 0.05, `${pattern} right gap at ${vp.width}x${vp.height} scale=${cam.scale}`);
        assert.ok(offsetY + size.height >= worldBottom - 0.05, `${pattern} bottom gap at ${vp.width}x${vp.height} scale=${cam.scale}`);
      }
    }
  }
}

function test_responsive_source_contracts() {
  const html = readText('index.html');
  assert.ok(html.includes('viewport-fit=cover'), 'index.html must include viewport-fit=cover');

  const css = readText('src/index.css');
  assert.ok(css.includes('100dvh'), 'src/index.css must use 100dvh');
  assert.ok(css.includes('--wb-safe-bottom: env(safe-area-inset-bottom'), 'src/index.css must define safe-area tokens');
  assert.ok(css.includes('@keyframes wbMenuFadeIn'));
  assert.ok(css.includes('@keyframes wbSheetSlideUp'));
  assert.ok(css.includes('@keyframes wbPortalPopoverFadeIn'));

  const nonCenteredConsumers = [
    'src/components/header/TopBar.tsx',
    'src/components/toolbar/PenPopover.tsx',
    'src/components/toolbar/EraserPopover.tsx',
    'src/components/hud/ZoomHUD.tsx',
    'src/components/create/CreateFlyout.tsx',
    'src/components/pdf/PdfPagePickerModal.tsx',
  ];
  for (const file of nonCenteredConsumers) {
    const src = readText(file);
    assert.ok(!src.includes('wbPopoverFadeIn'), `${file} must not use centered wbPopoverFadeIn animation`);
    assert.ok(!src.includes('window.innerWidth < 640'), `${file} must use shared useViewport hooks`);
  }

  assert.ok(readText('src/canvas/CanvasViewport.tsx').includes('ResizeObserver'));
  assert.ok(
    readText('src/canvas/CanvasViewport.tsx').includes('<GridBackground viewportSize={viewportSize} />'),
    'CanvasViewport must pass untransformed viewportSize into GridBackground'
  );
  assert.ok(
    !readText('src/canvas/GridBackground.tsx').includes('getBoundingClientRect'),
    'GridBackground must never measure the CSS-scaled #transformWrapper'
  );
  assert.ok(readText('src/canvas/CanvasViewport.tsx').includes('--wb-inv-scale'));
  assert.ok(readText('src/components/canvas/SelectionOverlay.tsx').includes('--wb-inv-scale'));
  assert.ok(readText('src/components/header/TopBar.tsx').includes('wb-mobile-header-menu'));
}

export async function runAllTests() {
  const cases: [string, () => void][] = [
    ['test_classify_viewport_boundaries_and_device_matrix', test_classify_viewport_boundaries_and_device_matrix],
    ['test_clamp_popover_box_keeps_popovers_within_viewport_margins', test_clamp_popover_box_keeps_popovers_within_viewport_margins],
    ['test_ink_toolbar_and_zoom_hud_never_collide_horizontally', test_ink_toolbar_and_zoom_hud_never_collide_horizontally],
    ['test_fit_to_screen_respects_safe_insets_and_backwards_compatibility', test_fit_to_screen_respects_safe_insets_and_backwards_compatibility],
    ['test_ruler_initial_length_adapts_for_narrow_viewports', test_ruler_initial_length_adapts_for_narrow_viewports],
    ['test_grid_covers_full_viewport_across_monitors_and_zooms', test_grid_covers_full_viewport_across_monitors_and_zooms],
    ['test_responsive_source_contracts', test_responsive_source_contracts],
  ];

  for (const [name, fn] of cases) {
    fn();
    console.log(`PASS: ${name}`);
  }
  console.log(`\nMilestone 49 suite passed (${cases.length}/${cases.length}).`);
}
