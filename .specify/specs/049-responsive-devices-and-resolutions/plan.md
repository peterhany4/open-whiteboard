# Implementation Plan: Responsive Design Across Phones, Tablets & Device Resolutions

**Branch**: `049-responsive-devices-and-resolutions` | **Date**: 2026-12-28 | **Spec**: [.specify/specs/049-responsive-devices-and-resolutions/spec.md](file:///D:/Programming/whiteboard-REA/.specify/specs/049-responsive-devices-and-resolutions/spec.md)

---

## Breakpoint & Collision Architecture

```mermaid
flowchart LR
    VP["src/hooks/useViewport.ts<br/>(singleton + rAF + useViewportSelector)"]
    CSS["index.html + src/index.css<br/>(viewport-fit=cover, 100dvh, safe-area vars, keyframes)"]
    RO["ResizeObserver + visualViewport"]

    VP --> TB["TopBar (phone More menu, clamped popovers)"]
    VP --> IT["InkToolbar + PenPopover/EraserPopover"]
    VP --> ZH["ZoomHUD (elevated when width < 1080)"]
    VP --> CF["CreateFlyout (sheet on phone/short, drawer on tablet+)"]
    VP --> BG["BoardGalleryHeader + BoardGallery + BoardCard"]
    VP --> PM["PdfPagePickerModal (sheet on phone, wrapping bars)"]
    RO --> CV["CanvasViewport + GridBackground + fitToScreen insets"]
    CV -->|"--wb-inv-scale CSS var (ref)"| SO["SelectionOverlay (counter-scaled handles + clamped bar)"]
    CSS --> TB
    CSS --> IT
    CSS --> CF
```

### Thresholds (`classifyViewport` in `src/hooks/useViewport.ts`)

| Property | Rule | Purpose |
| :--- | :--- | :--- |
| `tier` | `width < 640 ? 'phone' : width < 1024 ? 'tablet' : 'desktop'` | Primary responsive layout tier |
| `isPhone` | `width < 640` | Compact icon-only header + overflow menu, bottom sheets |
| `isTablet` | `width >= 640 && width < 1024` | Side drawer, adaptive 2–3 column gallery |
| `isDesktop` | `width >= 1024` | Full labels and spacing |
| `isCompactHud` | `width < 1080` | Elevates `ZoomHUD` above `InkToolbar` (`582px` wide ribbon + `~204px` HUD + `20px` right margin leaves `>= 25px` clearance only at `>= 1080px`) |
| `isShortViewport` | `height <= 500` | Landscape phone compact spacing + popover `maxHeight` scroll |
| `isCoarsePointer` | `matchMedia('(pointer: coarse)')` | Enlarged touch hit areas; disables hover-only menu auto-close |

---

## Phase 1: Viewport Foundations, Safe-Area Tokens & Shared Hook

### 1. `index.html` & `src/index.css` & `src/theme/tokens.ts`
- Add `viewport-fit=cover` to `<meta name="viewport">` and add light/dark `<meta name="theme-color">` tags in `index.html`.
- In `src/index.css`:
  - Add `:root` tokens `--wb-safe-top`, `--wb-safe-right`, `--wb-safe-bottom`, `--wb-safe-left` using `env(safe-area-inset-*, 0px)`.
  - Update `html, body, #root` to `height: 100%; height: 100dvh; overscroll-behavior: none;`.
  - Add non-shifting keyframes: `wbMenuFadeIn` (`opacity` + `translateY(6px -> 0)`), `wbSheetSlideUp` (`opacity` + `translateY(24px -> 0)`), and `wbPortalPopoverFadeIn` (`opacity` only, preserving inline `translateX(calc(-50% + shiftX))`).
  - Add `.wb-hide-scrollbar` utility class for horizontally scrollable toolbars.
- In `src/theme/tokens.ts`: expose `--wb-header-height` and `--wb-ribbon-height` from `layoutTokens` inside `getThemeCssVariables`.

### 2. `src/hooks/useViewport.ts` (NEW)
- Export types `ViewportTier`, `ViewportInfo`.
- Export pure helpers (directly testable in Node without a DOM):
  - `classifyViewport(width: number, height: number, isCoarsePointer: boolean): ViewportInfo`
  - `clampPopoverBox(anchorLeft: number, popoverWidth: number, viewportWidth: number, margin?: number): number` (returns `shiftX` adjustment keeping popover within `[margin, viewportWidth - margin]`).
- Module-level singleton subscribing once to `window` `resize`, `window.visualViewport` (`resize` / `scroll`), and `matchMedia('(pointer: coarse)')`, throttled with `requestAnimationFrame`.
- Export `useViewportSelector<T>(selector: (info: ViewportInfo) => T): T` (via `useSyncExternalStore` + `Object.is` equality) plus convenience selectors `useIsPhone()`, `useIsCompactHud()`, `useIsShortViewport()`, `useIsCoarsePointer()`.

---

## Phase 2: Collision-Free Whiteboard Shell

### 1. `src/components/header/TopBar.tsx`
- Replace local `isMobile` state/listener with granular `useViewportSelector` hooks.
- Apply safe-area padding (`--wb-safe-top`, `--wb-safe-left`, `--wb-safe-right`) and total height `calc(var(--wb-header-height, 48px) + var(--wb-safe-top))`.
- On `isPhone` (`< 640px`):
  - Hide `"My whiteboards"` text label and `"Saved"`/`"Saving..."` badge.
  - Constrain title `<input>` to `width: 'min(180px, 40vw)'` and title container to `flex: 1; minWidth: 0`.
  - Collapse Shortcuts, Export, and Settings into a `MoreIcon` overflow button (`#wb-mobile-header-menu`) opening a viewport-clamped dropdown with Export actions, Shortcuts trigger, Theme toggle, and Settings controls.
- On all tiers: clamp Export (`280px`), Settings (`260px`), and Shortcuts (`340px`) popovers with `maxWidth: calc(100vw - 24px)`, `maxHeight: calc(100dvh - var(--wb-header-height, 48px) - 24px)`, `overflowY: 'auto'`, and switch animation to `wbMenuFadeIn`.

### 2. `src/components/toolbar/InkToolbar.tsx`, `PenPopover.tsx`, `EraserPopover.tsx`
- In `InkToolbar.tsx`:
  - Offset `bottom` with `var(--wb-safe-bottom)` (`8px` on `isShortViewport`, `16px` otherwise).
  - Preserve full `-8px` active button lift without top clipping by using a scroll wrapper with top headroom (`paddingTop` / negative top margin) and an inner acrylic pill surface (or verified non-clipping layout).
  - Clamp `maxWidth` to `calc(100vw - 24px - var(--wb-safe-left) - var(--wb-safe-right))`.
- In `PenPopover.tsx` & `EraserPopover.tsx`:
  - Reuse `clampPopoverBox()`.
  - Add `maxWidth: 'calc(100vw - 24px)'`, `maxHeight: 'calc(100dvh - 96px - var(--wb-safe-top) - var(--wb-safe-bottom))'`, `overflowY: 'auto'`.
  - Switch animation to `wbPortalPopoverFadeIn` and subscribe to `visualViewport` resize.

### 3. `src/components/hud/ZoomHUD.tsx`, `CreateFlyout.tsx`, `Toast.tsx`
- `ZoomHUD.tsx`: replace local `isMobile` with `useViewportSelector`; elevate above `InkToolbar` whenever `isCompactHud` (`width < 1080`); on `isPhone && isShortViewport` dock below header at top-right so the center drawing area stays open; clamp `#wb-zoom-popover` with `maxWidth`, `maxHeight`, `overflowY: 'auto'`, and `wbMenuFadeIn`.
- `CreateFlyout.tsx`: replace local `isMobile`; render bottom sheet on `isPhone || isShortViewport` using `wbSheetSlideUp`, `maxHeight: '72dvh'`, and safe-area bottom padding; apply safe-area offsets to `#wb-create-toggle-button` and clamp side drawer height with `dvh` so it clears `InkToolbar`.
- `Toast.tsx`: offset top with `var(--wb-safe-top)`, add `maxWidth: 'calc(100vw - 24px)'` and wrapping.

---

## Phase 3: Responsive Gallery & PDF Page Picker Modal

### 1. `src/components/home/BoardGalleryHeader.tsx`
- Consume `useViewportSelector`.
- `isPhone`: stacked 2-row sticky header (Row 1: icon + title + Open File icon + Theme toggle + optional `WindowControls`; Row 2: full-width search bar). Remove fixed `minWidth: '220px'` and `paddingLeft: '32px'`.
- `isTablet`: compact single row (`paddingLeft: '16px'`), icon-only Open File below `768px`, hide board-count badge below `900px`.
- `isDesktop`: preserve existing desktop layout. Add safe-area top/left/right insets.

### 2. `src/components/home/BoardGallery.tsx`, `BoardCard.tsx`, `NewBoardCard.tsx`
- Responsive container padding (`16px` phone, `24px` tablet, `36px 40px 60px` desktop) + safe-area insets.
- Grid `repeat(auto-fill, minmax(min(260px, 100%), 1fr))` with responsive gap (`14px` / `20px` / `24px`).
- Card height `210px` on `isPhone`, `240px` otherwise.
- In `BoardCard.tsx`: guard `onMouseLeave` menu close with `!isCoarsePointer`; clamp dropdown `maxWidth: 'calc(100vw - 24px)'`.

### 3. `src/components/pdf/PdfPagePickerModal.tsx`
- Consume `useViewportSelector`.
- On `isPhone`: edge-to-edge bottom sheet (`padding: 0`, `borderRadius: '16px 16px 0 0'`, `maxHeight: '94dvh'`, safe-area bottom padding) using `wbSheetSlideUp`.
- Make toolbar and footer `flexWrap: 'wrap'` with responsive gap; replace hardcoded `maxHeight: '480px'` grid wrapper with `flex: 1; minHeight: 0`.
- Keep 48B's lazy `loadPdfJs()` intact (do not revert to static `pdfjs-dist` imports).

---

## Phase 4: Canvas Sizing, `fitToScreen` Insets, Selection & Ruler

### 1. `src/canvas/CanvasViewport.tsx` & `src/canvas/GridBackground.tsx`
- Replace `window` `resize` listeners with `ResizeObserver` on the canvas element (with `window` `resize` fallback) + `visualViewport` resize listener so orientation changes, mobile keyboards, DevTools, and Electron tiling stay synchronized.
- On camera updates inside `CanvasViewport.tsx`, write `--wb-inv-scale` (`1 / Math.min(2, Math.max(0.4, camera.scale))`) to the canvas transform container via DOM ref (zero extra React re-renders during pan/zoom).

### 2. `src/store/canvasStore.ts`
- Extend `fitToScreen(targetBounds?, viewportSize?, safeInsets?)` with optional `safeInsets?: { top: number; right: number; bottom: number; left: number }` (defaults to zeros for backwards compatibility).
- Compute usable width/height after subtracting `safeInsets`, then center the target bounds inside that unobstructed region.
- Update `ZoomHUD.tsx` Fit-to-Screen button to pass current chrome insets derived from viewport state.

### 3. `src/components/canvas/SelectionOverlay.tsx`
- Counter-scale the 8 resize handles and `#wb-selection-context-menu` via `var(--wb-inv-scale, 1)` (preserving comfortable hit zones on `isCoarsePointer`).
- Clamp `#wb-selection-context-menu` horizontally/vertically inside the visible viewport so edge-selected entities keep Delete/Lock/Copy reachable on phones.

### 4. `src/tools/RulerEngine.ts`
- Update `toggle(camera, windowWidth, windowHeight)` (and `reset` caller defaults where appropriate) to size initial ruler `length` to `Math.min(960, Math.max(280, Math.round(windowWidth - 48)))` when `windowWidth < 1024`, keeping `960px` on desktop (`>= 1024px`).

---

## Phase 5: Verification & Quality Gates

- Author `scratch/test_milestone49_responsive.js` verifying:
  1. `classifyViewport` across all 12 resolutions in the Device Resolution Matrix.
  2. `clampPopoverBox` edge clamping (left, right, center, oversized popover).
  3. Zero `InkToolbar` vs `ZoomHUD` horizontal collision math across `320px–2560px` using actual toolbar width (`582px`).
  4. `fitToScreen` inset framing math & backwards compatibility when `safeInsets` is omitted.
  5. Ruler dynamic initial length formula (`< 1024px` vs `>= 1024px`).
  6. Source checks (`viewport-fit=cover`, `100dvh`, safe-area vars, no `wbPopoverFadeIn` on non-centered popovers/sheets, `ResizeObserver` present, no duplicate `window.innerWidth < 640` checks outside `useViewport.ts`).
- Run Gates 1–4 (`docs-guard`, `clean-code-guard`, `react-ui-guard`, `test-guard`, `npm run build`).
- Perform manual DevTools/device verification across phone portrait, landscape phone, tablet portrait/split, and desktop/Electron windows.
