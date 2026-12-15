# Feature Specification: Multi-Object Lasso Over PDFs, Pure Black/White Swatches & Reaction Stamp Fixes

**Feature Branch / Scope**: `main` (Post-Milestone 43 maintenance commits `69642c6`, `5020ae4`, `2915009`)  
**Created**: 2026-12-15  
**Status**: Implemented (Retroactively Documented)  
**Author of Implementation**: George Ashraf  
**Included Commits**:
- `69642c66cae4ab2fef2a5c09a6e5fb9d9b98e41f` — `fix: resolve multi-object lasso selection over PDF layers`
- `5020ae411a3d1c04e8d8f744de99dbd9b76aa4ec` — `style: update black and white palette swatches to pure RGB(0,0,0) and RGB(255,255,255)`
- `2915009be36913c21ad2d244e7901fd1ccd99588` — `fix: remove white circle background from reaction stamps and fix Smile/Star/Fire rendering`

---

## User Scenarios & Behavior

### 1. Multi-Object Lasso Selection & Dragging Over PDF Layers (`69642c6`)
As a user annotating on top of an unlocked or background PDF layer, I want lasso selections drawn over a PDF page to select all enclosed foreground strokes and objects cleanly without accidentally capturing or transferring selection downward to the PDF layer.

**Implemented Behavior**:
1. **Closed-Loop Lasso Classification (`LassoToolEngine`)**:
   - Tracks peak client-space pointer displacement (`maxClientDragDistance`) throughout `onPointerMove`.
   - `onPointerUp` compares `Math.max(this.maxClientDragDistance, endDragDistance) < 6` so closed lasso loops whose endpoint returns near `startClientPt` are still evaluated as polygonal lassos rather than single clicks.
2. **Full Stroke Point Sampling (`hitTestPolygon`)**:
   - Evaluates every point in `stroke.points` rather than sub-sampling with `step`, preventing short or sparse strokes from being skipped inside a lasso polygon.
3. **PDF Layer Containment Guard (`hitTestPolygon`)**:
   - Entities with `entity.type === 'pdf_document'` or `entity.type === 'image' && entity.id.startsWith('pdf_')` are only selected by a lasso if all four bounding-box corners (`pdfCorners`) lie inside the lasso polygon.
4. **Foreground Selection Drag Preservation (`SelectionOverlay.tsx`)**:
   - In `handleBodyPointerDown`, selection transfer to an overlapping unselected `topEntity` only occurs when `topEntity.type !== 'pdf_document' && !isTopLocked && topOrder > maxSelectedOrder` (using index order in `sceneStore.getAllEntities()`). Dragging a foreground selection over a PDF no longer drops the multi-selection onto the PDF underneath.

---

### 2. Pure Black & White Pen Palette Swatches (`5020ae4`)
As a user picking pen colors in the Pen popover, I want true pure black (`#000000`) and pure white (`#FFFFFF`) swatches with clear selection contrast.

**Implemented Behavior**:
1. **`PEN_COLOR_SWATCHES` (`src/store/inkingStore.ts`)**:
   - `Black` swatch updated from `#1F1F1F` to `#000000` (retaining `highContrastColor: '#FFFFFF'`).
   - `Light Gray` (`#EBEBEB`) swatch replaced with `White` (`#FFFFFF`).
2. **Active Swatch Dot Contrast (`src/components/toolbar/PenPopover.tsx`)**:
   - Inner selection indicator dot renders `#FFFFFF` when `swatch.color === '#000000' || swatch.color === '#1F1F1F' || isRainbow`, and `#1F1F1F` for light/other swatches including `#FFFFFF`.

---

### 3. Transparent Reaction Stamps & Smile/Star/Fire Rendering (`2915009`)
As a user inserting reaction stamps (`Smile`, `Star`, `Fire`, etc.) from the Create panel, I want them to render directly without an opaque white circle backdrop and export accurately.

**Implemented Behavior**:
1. **Type Coverage (`src/canvas/sceneGraph.ts`)**:
   - `ReactionKind` extended to include `'smile' | 'star' | 'fire'` alongside `'like' | 'heart' | 'check' | 'question' | 'celebrate'`.
2. **Canvas Rendering (`src/components/canvas/ReactionWidget.tsx`)**:
   - Removed the circular white container (`borderRadius: '50%'`, `backgroundColor: '#FFFFFF'`, and `boxShadow`), using `backgroundColor: 'transparent'`.
   - Scaled `iconSize` from `Math.max(20, size * 0.65)` to `Math.max(20, size * 0.78)`.
   - Added emoji rendering cases in `renderIcon` for `'smile'` (`😊`), `'star'` (`⭐`), and `'fire'` (`🔥`).
3. **Export Parity (`src/tools/ExportEngine.ts`)**:
   - Added `smile: '😊'`, `star: '⭐'`, and `fire: '🔥'` to `emojiMap` in the `'reaction'` raster export branch.
