# Implementation Plan: Rebuild Highlighter Engine (PdfCraft Parity & Text-Selection QuickBar Removal)

**Branch**: `041-highlighter-rebuild` | **Date**: 2026-11-12 | **Spec**: [.specify/specs/041-highlighter-rebuild/spec.md](file:///D:/Programming/whiteboard-REA/.specify/specs/041-highlighter-rebuild/spec.md)

---

## Summary

Milestone 41 rebuilds the Highlighter engine in Open Whiteboard to achieve strict parity with **PdfCraft** (`storytold/pdfcraft` / `C:\Program Files\PdfCraft`) and Microsoft Whiteboard (Module 65345 / 272120), while addressing user feedback regarding text selection:

1. **Type 1 Removal (PDF Text-Selection QuickBar & Annotations)**:
   - Selecting text in PDF documents with the Select tool is purely for reading and copying (`Ctrl+C` / native copy).
   - The floating 5-color highlight toolbar (`#wb-pdf-text-toolbar`), quick highlight action buttons, `docEntity.highlights`, and `<svg className="wb-pdf-page-highlights">` are completely eliminated.
2. **Type 2 Rebuild (Pen Highlighter Tool with Dual-Mode Parity)**:
   - **Mode A (Over PDF Text)**: When drawing with the Pen Highlighter tool over PDF text, the pointer trajectory maps to text glyphs using PdfCraft's nearest-glyph search (with 3.0x vertical penalty) and merges traversed glyphs into crisp, line-bounded rectangular highlights (`computeMergedLineRects`). Multi-line drags produce discrete horizontal line strokes wrapped in an atomic undo group.
   - **Mode B (Over Canvas / Diagrams / Margins)**: When drawing outside text, the tool operates as an authentic chisel-tip freehand highlighter with Catmull-Rom Bezier smoothing and rectangular nib geometry.
3. **Unified Entity Model & Multiply Blending**:
   - All highlighters (both text-aligned and freehand) are stored in `sceneStore` as first-class `InkStrokeEntity` objects (`tool: 'highlighter'`, `isHighlighter: true`, `zIndex: 90`).
   - Highlighters composite beneath pen ink and sticky notes using `mixBlendMode: isDark ? 'screen' : 'multiply'`.
   - The Eraser Tool (Stroke and Point eraser) natively erases all highlighters; moving an unlocked PDF translates overlapping highlighters via spatial document anchoring.

---

## REA Ground Truth & Evidence

### 1. PdfCraft Text Layout & Magnetic Line Lock (`crates/render/src/text.rs`)
Lines 184–222 & 271–284:
- **Nearest Glyph Search with 3.0x Vertical Penalty**:
  ```rust
  pub fn nearest(&self, x: f32, y: f32) -> Option<usize> {
      // 1. Direct hit inside glyph bounding quad
      let inside = self.glyphs.iter().enumerate().filter(|(_, g)| quad_contains(&g.quad, x, y))...;
      if inside.is_some() { return inside; }

      // 2. Proximity with 3.0x vertical penalty (magnetic line lock):
      self.glyphs.iter().enumerate().map(|(i, g)| {
          let dx = if x < g.rect[0] { g.rect[0] - x } else if x > g.rect[2] { x - g.rect[2] } else { 0.0 };
          let dy = if y < g.rect[1] { g.rect[1] - y } else if y > g.rect[3] { y - g.rect[3] } else { 0.0 };
          (i, dx + dy * 3.0, centre_distance(g))
      }).min_by(|a, b| a.1.total_cmp(&b.1).then(a.2.total_cmp(&b.2))).map(|(i, _, _)| i)
  }
  ```
- **Merged Line Rectangles (`merged_rects`)**:
  ```rust
  fn merged_rects(&self, glyphs: impl IntoIterator<Item = usize>) -> Vec<[f32; 4]> {
      let mut out: Vec<(u32, usize, [f32; 4])> = Vec::new();
      for i in glyphs {
          let (Some(g), Some(&line)) = (self.glyphs.get(i), self.line_of.get(i)) else { break };
          match out.last_mut() {
              Some((l, last, r)) if *l == line && last.checked_add(1) == Some(i) => {
                  *last = i;
                  union(r, &g.rect);
              }
              _ => out.push((line, i, g.rect)),
          }
      }
      out.into_iter().map(|(_, _, r)| r).collect()
  }
  ```

### 2. PdfCraft Raster Blend Mode (`crates/render/src/raster.rs`)
Lines 3269–3277:
- Issue #1968: Highlights in PdfCraft composite directly with `/BM /Multiply`:
  - When composited against a white page backdrop, black text underneath ($0.0 \times \text{color} = 0.0$) remains pure black, while the white paper ($1.0 \times \text{color} = \text{color}$) takes the fluorescent highlight tint.
  - In dark mode, screen/overlay composite ensures crisp, glowing visibility.

### 3. Microsoft Whiteboard REA Evidence
- **Module 65345 (lines 59–60)**: `rectangle` chisel nib tip geometry; thicknesses `[8, 12, 16, 24, 28, 32]`.
- **Module 272120 & 605051**: `mixBlendMode: 'multiply'` in Light Mode, overlay/screen in Dark Mode.
- **Module 807952**: Highlighters rendered in background layer (`zIndex: 90`), below foreground pen ink (`zIndex: 200`).

---

## Technical Architecture & Dual-Mode Pipeline

```
                                  HighlighterTool.onPointerDown
                                                │
                                                ▼
                                    Check Ruler Snap (edge 1|2)
                                                │
                                ┌───────────────┴───────────────┐
                                │                               │
                     Over PDF Document?                 Over Blank Canvas?
                                │                               │
                                ▼                               ▼
                   Query PDFPageInfo & Glyphs            Mode: Freehand
                                │
                  findNearestGlyph(x, y)
                                │
                    Within text tolerance?
                   (dy <= 24px from line)
                     ┌──────────┴──────────┐
                     │                     │
                    YES                   NO
                     │                     │
                     ▼                     ▼
             Mode: PDF Text Snap     Mode: Freehand
                     │                     │
                     ▼                     ▼
             onPointerMove:                onPointerMove:
       Track currGlyph via nearest()  Catmull-Rom smoothing + Tremor Filter
       computeMergedLineRects()       Live Chisel Nib Cursor
       Live Rectangular Overlay       Live Freehand Path Overlay
                     │                     │
                     ▼                     ▼
             onPointerUp:                  onPointerUp:
       For each line in mergedRects:  Commit 1 InkStrokeEntity
       Create InkStrokeEntity         tool: 'highlighter'
       points: [lineLeft, lineRight]  width: config.thickness
       width: line.height             points: smoothedPoints
       Wrapped in atomic undo group   sceneStore.addEntity(...)
                     │                     │
                     └──────────┬──────────┘
                                │
                                ▼
                       Rendered in Canvas:
                     #highlighterLayerSvg
                 zIndex: 90 | mixBlendMode: multiply
```

### 1. Type 1 Deletion Details (`PDFDocumentWidget.tsx`, `EraserTool.ts`)
- **In `src/components/canvas/PDFDocumentWidget.tsx`**:
  - Remove `activeSelection` QuickBar portal container (`#wb-pdf-text-toolbar`).
  - Remove 5 highlight color buttons and `handleApplyHighlight`.
  - Remove `<svg className="wb-pdf-page-highlights">` and references to `docEntity.highlights`.
  - Retain translucent blue text selection highlights (`rects.map`) purely while text is selected.
  - Native `Ctrl+C` copies clean reading-order text from `extractCleanText(glyphs, anchorIdx, headIdx)`.
- **In `src/tools/EraserTool.ts`**:
  - Remove lines checking `if (pdf.highlights && pdf.highlights.length > 0) ... removePDFHighlight(...)`.
- **In `src/canvas/pdfHighlightCommands.ts`**:
  - Deprecate or remove `addPDFHighlight`, `removePDFHighlight`, `replacePDFHighlight`.

### 2. PDF Text Spatial Registry Enhancement (`src/canvas/pdfTextRegistry.ts`)
- Add page glyph caching:
  ```typescript
  private glyphsByDocPage = new Map<string, PDFGlyphItem[]>();

  public registerDocPageGlyphs(docId: string, pageNumber: number, glyphs: PDFGlyphItem[]): void {
    this.glyphsByDocPage.set(`${docId}_${pageNumber}`, glyphs);
  }

  public getDocPageGlyphs(docId: string, pageNumber: number): PDFGlyphItem[] | undefined {
    return this.glyphsByDocPage.get(`${docId}_${pageNumber}`);
  }
  ```
- In `PDFDocumentWidget.tsx`: on page text extraction, call `pdfTextRegistry.registerDocPageGlyphs(docId, pageNumber, glyphs)`.

### 3. Rebuilt Pen Highlighter Tool (`src/tools/HighlighterTool.ts`)
- **State Properties**:
  - `isDrawing: boolean`
  - `mode: 'idle' | 'pdf_text' | 'freehand'`
  - `strokeId: string`
  - `rawPoints: Point[]`, `filteredPoints: InkStrokePoint[]`
  - `targetDoc: PDFDocumentEntity | null`
  - `targetPage: PDFPageInfo | null`
  - `targetGlyphs: PDFGlyphItem[] | null`
  - `startGlyphIdx: number | null`
  - `currentGlyphIdx: number | null`
  - `activeMergedRects: MergedLineRect[]`
- **Pointer Down**:
  - Convert `(clientX, clientY)` to `worldPt`.
  - Check ruler snap.
  - Check if `worldPt` falls inside any `pdf_document` entity via `pdfTextRegistry.findPageAtWorldPoint(pdf, worldPt)`.
  - If inside a PDF page:
    - Retrieve glyphs via `pdfTextRegistry.getDocPageGlyphs(pdf.id, page.pageNumber)`.
    - If glyphs exist:
      - Compute `relX = worldPt.x - pdf.x`, `relY = worldPt.y - (pdf.y + page.pageOffsetY)`.
      - Find nearest glyph `nearest = findNearestGlyph(relX, relY, glyphs)`.
      - Check proximity: if distance to nearest glyph quad/line is $\le 24\text{px}$, engage `mode = 'pdf_text'`, set `startGlyphIdx = nearest`.
  - If not near text: engage `mode = 'freehand'`.
- **Pointer Move**:
  - Coalesce pointer events.
  - If `mode === 'pdf_text'`:
    - Find `curr = findNearestGlyph(relX, relY, glyphs)`.
    - If found:
      - Compute `activeMergedRects = computeMergedLineRects(glyphs, startGlyphIdx!, curr)`.
      - Construct preview path `pathD` spanning all rect lines in world space:
        ```typescript
        const pathD = activeMergedRects.map(r => {
          const cy = pdf.y + page.pageOffsetY + r.y + r.height / 2;
          const x0 = pdf.x + r.x;
          const x1 = pdf.x + r.x + r.width;
          return `M ${x0} ${cy} L ${x1} ${cy}`;
        }).join(' ');
        ```
      - Emit `liveStroke` with `pathD` and line height thickness.
  - If `mode === 'freehand'`:
    - Filter jitter, append to `filteredPoints`.
    - Generate smooth Bezier path `penTool.generateSmoothPath(filteredPoints)`.
    - Emit `liveStroke`.
- **Pointer Up**:
  - If `mode === 'pdf_text'` and `activeMergedRects.length > 0`:
    - Open atomic undo group if multi-line: `historyManager.beginUndoGroup('Add PDF Highlight Strokes')`.
    - For each line rectangle `r` in `activeMergedRects`:
      - Calculate center line $Y$: $cy = \text{pdf.y} + \text{page.pageOffsetY} + r.y + r.height / 2$.
      - Calculate horizontal extents: $x_0 = \text{pdf.x} + r.x$, $x_1 = \text{pdf.x} + r.x + r.width$.
      - With `strokeLinecap: 'square'`, line points are:
        - $p_0 = (x_0 + r.height / 2, cy)$
        - $p_1 = (x_1 - r.height / 2, cy)$
        - If $x_1 - x_0 < r.height$, $p_0 = p_1 = ((x_0 + x_1) / 2, cy)$.
      - Create `InkStrokeEntity`:
        - `id: highlighter_${Date.now()}_${random}`
        - `type: 'stroke'`
        - `tool: 'highlighter'`
        - `color: config.color`
        - `width: Math.max(12, Math.round(r.height))`
        - `points: [p0, p1]`
        - `isHighlighter: true`
        - `zIndex: 90`
        - `bounds: computeStrokeBounds([p0, p1], width, false)`
      - Add entity to `sceneStore`.
    - Close atomic undo group: `historyManager.endUndoGroup()`.
  - If `mode === 'freehand'` and `filteredPoints.length > 0`:
    - Create standard `InkStrokeEntity`:
      - `tool: 'highlighter'`
      - `color: config.color`
      - `width: config.thickness`
      - `points: filteredPoints`
      - `isHighlighter: true`
      - `zIndex: 90`
    - Add entity to `sceneStore`.
  - Reset state, emit `null` live stroke.

### 4. Canvas Viewport & Live Inking Preview Synchronization (`CanvasViewport.tsx`)
- Ensure `#liveHighlighterOverlay` renders with:
  - `mixBlendMode: isDark ? 'screen' : 'multiply'`
  - `strokeLinecap="square"`
  - `strokeLinejoin="bevel"`
  - `opacity: isDark ? 0.55 : 0.38`
- Handles both multi-segment line paths (PDF text mode) and single continuous Bezier paths (freehand mode).

---

## Verification & Quality Gates

1. **Unit & Integration Test Suite (`scratch/test_milestone41_highlighter_rebuild.js`)**:
   - Assert Type 1 QuickBar elements and `docEntity.highlights` are completely gone.
   - Assert `findNearestGlyph` with 3.0x vertical penalty resolves line centers accurately.
   - Assert `computeMergedLineRects` outputs continuous rectangles across consecutive words.
   - Assert Pen Highlighter creates pure `InkStrokeEntity` objects with `zIndex: 90` and `mixBlendMode: multiply`.
   - Assert multi-line drag creates discrete strokes in an atomic undo group.
   - Assert freehand drawing on blank canvas creates valid chisel-tip strokes.
   - Assert EraserTool removes highlighters via standard `stroke` deletion.
   - Assert spatial document anchoring translates highlighters when PDF moves.
2. **Clean Production Build**:
   - `npm run build` must compile with 0 TypeScript and lint errors.
