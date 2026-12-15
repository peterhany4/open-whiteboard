# Implementation Plan: Multi-Object Lasso Over PDFs, Pure Black/White Swatches & Reaction Stamp Fixes

**Branch**: `main` | **Date**: 2026-12-15 | **Spec**: [.specify/specs/044-lasso-pdf-palette-reactions-fixes/spec.md](file:///D:/Programming/whiteboard-REA/.specify/specs/044-lasso-pdf-palette-reactions-fixes/spec.md)

---

## Summary

Retroactive technical documentation of three maintenance commits (`69642c6`, `5020ae4`, `2915009`) landed directly on `main` after Milestone 43.

---

## Technical Changes by Module

### 1. Lasso & Selection Layering (`src/tools/LassoTool.ts`, `src/components/canvas/SelectionOverlay.tsx`)
- **`LassoToolEngine` (`src/tools/LassoTool.ts`)**:
  - Added `private maxClientDragDistance = 0` reset in `onPointerDown` and `cleanup()`, and updated in `onPointerMove` using `Math.hypot(e.clientX - this.startClientPt.x, e.clientY - this.startClientPt.y)`.
  - Updated `onPointerUp` single-click check to `maxDragDistance < 6 || this.rawPoints.length < 3`, where `maxDragDistance = Math.max(this.maxClientDragDistance, endDragDistance)`.
  - Updated `hitTestPolygon(polygon)` stroke testing to iterate all `stroke.points` (`i = 0 .. stroke.points.length - 1`).
  - Added explicit branch in `hitTestPolygon(polygon)` for `entity.type === 'pdf_document' || (entity.type === 'image' && entity.id.startsWith('pdf_'))` requiring `pdfCorners.every((pt) => isPointInPolygon(pt, polygon))`.
- **`SelectionOverlay` (`src/components/canvas/SelectionOverlay.tsx`)**:
  - In `handleBodyPointerDown`, computed `allOrdered = sceneStore.getAllEntities()`, `maxSelectedOrder`, and `topOrder`.
  - Guarded selection transfer to `topEntity` behind `topEntity.type !== 'pdf_document' && !isTopLocked && topOrder > maxSelectedOrder` so dragging foreground selections over PDFs or lower-ordered layers never transfers selection downward.

### 2. Pure Black & White Swatches (`src/store/inkingStore.ts`, `src/components/toolbar/PenPopover.tsx`)
- **`PEN_COLOR_SWATCHES` (`src/store/inkingStore.ts`)**:
  - Replaced `{ name: 'Black', color: '#1F1F1F', highContrastColor: '#FFFFFF' }` with `{ name: 'Black', color: '#000000', highContrastColor: '#FFFFFF' }`.
  - Replaced `{ name: 'Light Gray', color: '#EBEBEB' }` with `{ name: 'White', color: '#FFFFFF' }`.
- **`PenPopover` (`src/components/toolbar/PenPopover.tsx`)**:
  - Updated inner selection dot `backgroundColor` check to `swatch.color === '#000000' || swatch.color === '#1F1F1F' || isRainbow ? '#FFFFFF' : '#1F1F1F'`.

### 3. Reaction Stamp Types, Rendering & Export (`src/canvas/sceneGraph.ts`, `src/components/canvas/ReactionWidget.tsx`, `src/tools/ExportEngine.ts`)
- **`ReactionKind` (`src/canvas/sceneGraph.ts`)**:
  - Expanded union to `'like' | 'heart' | 'check' | 'smile' | 'star' | 'fire' | 'question' | 'celebrate'`.
- **`ReactionWidget` (`src/components/canvas/ReactionWidget.tsx`)**:
  - Changed `iconSize` from `Math.max(20, size * 0.65)` to `Math.max(20, size * 0.78)`.
  - Added `'smile'`, `'star'`, `'fire'` branches in `renderIcon`.
  - Removed `borderRadius: '50%'`, `backgroundColor: '#FFFFFF'`, and `boxShadow` from the root `<div>`, setting `backgroundColor: 'transparent'`.
- **`ExportEngine` (`src/tools/ExportEngine.ts`)**:
  - Added `smile: '😊'`, `star: '⭐'`, `fire: '🔥'` entries to `emojiMap` in `case 'reaction':`.
