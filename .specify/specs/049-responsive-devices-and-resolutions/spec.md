# Feature Specification: Responsive Design Across Phones, Tablets & Device Resolutions

**Feature Branch**: `049-responsive-devices-and-resolutions`  
**Created**: 2026-12-28  
**Status**: Planned (Sequenced after Milestones 48A & 48B)  
**Skills Gate**: `docs-guard`, `clean-code-guard`, `react-ui-guard`, `test-guard`, `vercel-react-best-practices`

---

## Goal & Sequencing

Make Open Whiteboard collision-free and usable across phones (`320px–639px`), landscape phones (`height <= 500px`), tablets (`640px–1023px`), narrow/split desktop windows, and large/HiDPI monitors (`1024px–3840px`), without degrading runtime rendering performance or breaking existing desktop workflows.

**Execution Order (Option A — Approved):**
1. Milestone 48A (Runtime Re-Renders, Drag Snapshots & Memoization)
2. Milestone 48B (Bundle Splitting, Lazy PDF.js, Preview Cache & Vercel Headers)
3. **Milestone 49 (This Spec)** — builds directly on 48A's granular selectors and memoized `useVisibleEntities`, and 48B's lazy `loadPdfJs()`.
4. Post-Milestone Optimization Audit — run a fresh performance & bundle review after all three milestones land.

---

## Verified Current Responsive Gaps

1. **Missing viewport & safe-area foundations (`index.html`, `src/index.css`)**:
   - `index.html` viewport meta lacks `viewport-fit=cover` and `theme-color`.
   - `html, body, #root` uses `height: 100%` without `100dvh` or `env(safe-area-inset-*)` tokens.
   - `wbPopoverFadeIn` applies `transform: translate(-50%, ...)` even on `right: 0` popovers (`TopBar.tsx`, `ZoomHUD.tsx`) and the full-width mobile bottom sheet (`CreateFlyout.tsx`), causing a `-50%` horizontal shift during entrance.
2. **Header overflows (`src/components/header/TopBar.tsx`, `src/components/home/BoardGalleryHeader.tsx`)**:
   - `TopBar.tsx` keeps the `"My whiteboards"` label visible on `<640px`, fixes title edit `<input>` to `width: 180px`, and anchors Export (`280px`), Settings (`260px`), and Shortcuts (`340px`) popovers to `right: 0` without viewport clamping.
   - `BoardGalleryHeader.tsx` has no responsive breakpoints: fixed `minWidth: '220px'` logo block, `paddingLeft: '32px'`, and `margin: '0 24px'` search bar force all controls onto one row.
3. **Toolbar clipping & HUD collision (`src/components/toolbar/InkToolbar.tsx`, `PenPopover.tsx`, `EraserPopover.tsx`, `src/components/hud/ZoomHUD.tsx`)**:
   - `InkToolbar.tsx` (`height: 52px`, `overflowY: 'hidden'`) clips the top of lifted active buttons (`transform: translateY(-8px)`), and `bottom: 20px` ignores `env(safe-area-inset-bottom)`.
   - `InkToolbar.tsx` holds 12 buttons (`42px` each), 11 gaps (`4px`), 2 dividers (`1px + 8px margin`), and `16px` horizontal padding (`582px` total). Centered at `768px`, it spans `[93px, 675px]`, colliding with `ZoomHUD` (`~200px` at `right: 20px`, spanning `[548px, 748px]`). At `1024px`, `InkToolbar` spans `[221px, 803px]` vs `ZoomHUD` `[804px, 1004px]` (~1px gap).
   - `PenPopover.tsx` and `EraserPopover.tsx` lack `maxHeight` / `overflowY: 'auto'` on short landscape viewports, and `wbPopoverFadeIn` overrides inline `translateX(calc(-50% + shiftX))` during entrance.
4. **Flyouts, toasts, gallery & modal (`CreateFlyout.tsx`, `Toast.tsx`, `BoardGallery.tsx`, `BoardCard.tsx`, `PdfPagePickerModal.tsx`)**:
   - `CreateFlyout.tsx` bottom sheet ignores safe-area bottom inset, uses `70vh` instead of `dvh`, and inherits `wbPopoverFadeIn`.
   - `Toast.tsx` lacks `maxWidth: calc(100vw - 24px)` and wrapping.
   - `BoardGallery.tsx` uses fixed `padding: '36px 40px 60px 40px'` and `minmax(280px, 1fr)`; `BoardCard.tsx` closes its context menu on `onMouseLeave`.
   - `PdfPagePickerModal.tsx` uses non-wrapping toolbar/footer rows, `padding: 24px` backdrop, and hardcoded `maxHeight: '480px'` scroll container.
5. **Canvas sizing, framing & world-space controls (`CanvasViewport.tsx`, `GridBackground.tsx`, `canvasStore.ts`, `SelectionOverlay.tsx`, `RulerEngine.ts`)**:
   - `CanvasViewport.tsx` and `GridBackground.tsx` listen only to `window` `resize` rather than `ResizeObserver` + `visualViewport`.
   - `canvasStore.fitToScreen()` uses raw `0.85` of full viewport size without accounting for fixed header, ribbon, ZoomHUD, or safe-area insets.
   - `SelectionOverlay.tsx` renders `#wb-selection-context-menu` and `10px` resize handles in world space without counter-scaling or viewport clamping.
   - `RulerEngine.ts` uses a fixed `960px` world length regardless of viewport width.

---

## Confirmed Design Decisions

- **Compact phone `TopBar` (`< 640px`):** Collapse Export, Shortcuts, and Settings into a single `More (...)` overflow menu (`#wb-mobile-header-menu`), keeping `[←] [Board Title] [Undo] [Redo] [...]` visible down to `320px`.
- **`SelectionOverlay` scaling & clamping:** Counter-scale resize handles and `#wb-selection-context-menu` using a ref-driven `--wb-inv-scale` CSS custom property (zero pan/zoom React re-renders) and clamp the context bar inside the visible viewport.
- **Ruler length on narrow viewports:** Dynamically size initial ruler length on `< 1024px` (`Math.min(960, Math.max(280, Math.round(windowWidth - 48)))`) while keeping `960px` desktop default.
- **Performance parity:** Implement `useViewport` as a module-level singleton with granular `useViewportSelector` hooks (`Object.is` equality) so window/URL-bar resizing does not cause pixel-by-pixel React re-render storms.

---

## Device Resolution Matrix

- **Phones:** `320×568`, `360×800`, `390×844`, `430×932`
- **Landscape Phone:** `844×390` (`isShortViewport: height <= 500`)
- **Tablets / Split Windows:** `768×1024`, `820×900`, `1024×768`
- **Desktop / HiDPI:** `1280×720`, `1440×900`, `1920×1080`, `2560×1440`

---

## Acceptance Scenarios

1. **Zero horizontal overflow & zero HUD collision** at every width in the Device Resolution Matrix (`InkToolbar` and `ZoomHUD` never overlap; `TopBar`, `BoardGalleryHeader`, and `PdfPagePickerModal` never clip controls off-screen).
2. **Active tool lift intact**: lifting an active tool in `InkToolbar` (`translateY(-8px)`) is never clipped at the top edge.
3. **Entrance animations stay anchored**: `TopBar` dropdowns, `ZoomPopover`, `PenPopover`, `EraserPopover`, and `CreateFlyout` bottom sheet open in place without shifting `-50%` horizontally.
4. **Landscape phone usability**: at `844×390`, `PenPopover`, `EraserPopover`, `ZoomPopover`, and `CreateFlyout` stay within `100dvh` with internal scrolling when needed, and `ZoomHUD` avoids covering the center drawing area.
5. **Safe-area awareness**: `viewport-fit=cover`, `100dvh`, and `--wb-safe-{top,right,bottom,left}` pad all fixed chrome away from notches and home indicators.
6. **Dynamic canvas sync & framing**: `CanvasViewport` and `GridBackground` react to container resizes via `ResizeObserver` + `visualViewport`; `fitToScreen` frames content inside the unobstructed canvas region when `safeInsets` are provided (remaining backwards-compatible when omitted).
7. **Screen-usable selection & ruler**: `#wb-selection-context-menu` stays inside viewport bounds, handles remain usable at extreme zooms without causing pan/zoom React re-renders, and the ruler fits initial narrow viewports (`< 1024px`).
8. **Zero duplicate resize logic**: `TopBar`, `ZoomHUD`, and `CreateFlyout` all consume `src/hooks/useViewport.ts` with no local `window.innerWidth < 640` listeners remaining.
9. **Regression & build green**: Milestone 49 suite plus existing Milestone 38–48B suites pass 100%, and `npm run build` succeeds with 0 errors.
