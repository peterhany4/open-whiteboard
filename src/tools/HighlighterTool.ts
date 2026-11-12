/**
 * Open Whiteboard — Dual-Mode Chisel-Tip Highlighter Tool Engine
 *
 * Reverse-Engineered from REA Evidence:
 * - Evidence ID: ev_831acd44c31a321e3a17ab3924bd5869f9570d8df2628d65420e4a83373549de
 * - Source Modules:
 *   - Module 65345 (chunks/65345.*.js, line 59-60)
 *     -> Tip geometry: "rectangle" === tip -> chisel-tip rectangular stroke
 *   - Module 40049 & 786285 (chunks/40049.*.js)
 *     -> InkingTool.Highlighter, thickness presets [8, 12, 16, 24, 28, 32]
 *   - Module 434554 (chunks/8854.*.js)
 *     -> 15 Highlighter palette swatches
 *   - Module 272120 & 605051 (chunks/BoardEditorComponent-3257753e.*.js)
 *     -> mixBlendMode: Light Mode uses "multiply" / "darken", Dark Mode uses calibrated overlay
 *   - Module 807952 & 747567 (chunks/BoardEditorComponent-31743c5a.*.js)
 *     -> Ink anchoring & z-index layer separation (highlighters rendered below ink strokes)
 * - PdfCraft parity (storytold/pdfcraft):
 *   - crates/render/src/text.rs -> nearest(x, y) with 3.0x vertical penalty and merged_rects
 *   - crates/ui-egui/src/comments.rs -> CommentTool::Highlight text line rectangles
 *
 * Dual-mode behaviour:
 * - Mode A (pdf_text): dragging across extractable PDF text snaps to glyph bounds,
 *   merges consecutive glyphs into continuous line rectangles, and commits one
 *   crisp horizontal InkStrokeEntity per traversed line.
 * - Mode B (freehand): drawing over blank canvas, margins, diagrams or scanned
 *   pages produces smooth Catmull-Rom chisel-tip ink with tremor filtering and
 *   magnetic ruler edge snapping.
 */

import type { CameraMatrix, Point } from '../canvas/camera';
import { screenToWorld } from '../canvas/camera';
import type { InkStrokeEntity, InkStrokePoint, PDFDocumentEntity } from '../canvas/sceneGraph';
import { sceneStore } from '../store/sceneStore';
import { inkingStore } from '../store/inkingStore';
import { historyManager } from '../canvas/history';
import { penTool } from './PenTool';
import { rulerEngine } from './RulerEngine';
import { pdfTextRegistry, type PDFPageInfo } from '../canvas/pdfTextRegistry';
import {
  findNearestGlyph,
  computeMergedLineRects,
  type MergedLineRect,
  type PDFGlyphItem,
} from '../components/canvas/pdfTextLayout';
import {
  buildFreehandHighlightStroke,
  buildPDFTextHighlightPreviewPath,
  buildPDFTextHighlightStrokes,
  getPDFTextHighlightLiveWidth,
  getTextFallbackWorldThreshold,
  getTextProximityWorldThreshold,
  isPointNearTextLine,
} from './highlighterGeometry';

export interface LiveHighlighterState {
  id: string;
  color: string;
  width: number;
  points: InkStrokePoint[];
  pathD: string;
}

type HighlighterMode = 'idle' | 'pdf_text' | 'freehand';

export class HighlighterToolEngine {
  private isDrawing = false;
  private mode: HighlighterMode = 'idle';
  private strokeId = '';
  private activeRulerEdge: 0 | 1 | 2 = 0;

  private rawPoints: InkStrokePoint[] = [];
  private filteredPoints: InkStrokePoint[] = [];

  // PDF text-snap state (PdfCraft CommentTool::Highlight parity)
  private targetDoc: PDFDocumentEntity | null = null;
  private targetPage: PDFPageInfo | null = null;
  private targetGlyphs: PDFGlyphItem[] | null = null;
  private startGlyphIdx: number | null = null;
  private currentGlyphIdx: number | null = null;
  private activeMergedRects: MergedLineRect[] = [];

  // Tremor jitter filter state (Module 726577)
  private jitterOut1: Point = { x: 0, y: 0 };
  private jitterOut2: Point = { x: 0, y: 0 };

  private liveListeners = new Set<(stroke: LiveHighlighterState | null) => void>();
  private currentLiveStroke: LiveHighlighterState | null = null;

  public subscribeLiveStroke(listener: (stroke: LiveHighlighterState | null) => void): () => void {
    this.liveListeners.add(listener);
    return () => this.liveListeners.delete(listener);
  }

  public getLiveStroke(): LiveHighlighterState | null {
    return this.currentLiveStroke;
  }

  public isCurrentlyDrawing(): boolean {
    return this.isDrawing;
  }

  public getMode(): HighlighterMode {
    return this.mode;
  }

  public getCurrentGlyphIndex(): number | null {
    return this.currentGlyphIdx;
  }

  private emitLiveStroke(stroke: LiveHighlighterState | null) {
    this.currentLiveStroke = stroke;
    for (const listener of this.liveListeners) {
      listener(stroke);
    }
  }

  public onPointerDown(
    e: React.PointerEvent<HTMLDivElement> | PointerEvent,
    camera: CameraMatrix,
    viewportRect?: DOMRect | null
  ) {
    if (e.button !== 0) return;

    this.resetState();
    this.isDrawing = true;
    this.strokeId = `highlighter_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

    const config = inkingStore.getState().highlighter;
    let worldPt = screenToWorld({ x: e.clientX, y: e.clientY }, camera, viewportRect);

    // Magnetic Ruler edge snapping (Module 46977 & 45330). Ruler snapping
    // takes precedence over PDF text snapping and keeps freehand parity.
    const snapResult = rulerEngine.snapPoint(worldPt);
    worldPt = snapResult.point;
    this.activeRulerEdge = snapResult.edge;

    if (this.activeRulerEdge === 0) {
      const pdfTarget = this.findPDFPageAt(worldPt);
      if (pdfTarget) {
        const { doc, page } = pdfTarget;
        const glyphs = pdfTextRegistry.getDocPageGlyphs(doc.id, page.pageNumber);
        if (glyphs && glyphs.length > 0) {
          const relX = worldPt.x - doc.x;
          const relY = worldPt.y - (doc.y + page.pageOffsetY);
          const nearestIdx = findNearestGlyph(relX, relY, glyphs);
          const proximity = getTextProximityWorldThreshold(camera.scale);

          if (
            nearestIdx !== null &&
            isPointNearTextLine(relX, relY, glyphs[nearestIdx], proximity)
          ) {
            this.mode = 'pdf_text';
            this.targetDoc = doc;
            this.targetPage = page;
            this.targetGlyphs = glyphs;
            this.startGlyphIdx = nearestIdx;
            this.currentGlyphIdx = nearestIdx;
            this.activeMergedRects = computeMergedLineRects(glyphs, nearestIdx, nearestIdx);

            this.seedFreehandPath(worldPt, e.timeStamp || Date.now());
            this.emitPDFTextPreview(config.color);
            return;
          }
        }
      }
    }

    // Mode B: freehand chisel-tip ink over canvas, margins, diagrams or scanned pages.
    this.mode = 'freehand';
    this.seedFreehandPath(worldPt, e.timeStamp || Date.now());
    this.emitFreehandPreview(config.color, config.thickness);
  }

  public onPointerMove(
    e: React.PointerEvent<HTMLDivElement> | PointerEvent,
    camera: CameraMatrix,
    viewportRect?: DOMRect | null
  ) {
    if (!this.isDrawing) return;

    const nativeEvent = 'nativeEvent' in e ? (e.nativeEvent as PointerEvent) : e;
    const events: PointerEvent[] =
      typeof nativeEvent.getCoalescedEvents === 'function' &&
      nativeEvent.getCoalescedEvents().length > 0
        ? nativeEvent.getCoalescedEvents()
        : [nativeEvent];

    const config = inkingStore.getState().highlighter;

    for (const ev of events) {
      let worldPt = screenToWorld({ x: ev.clientX, y: ev.clientY }, camera, viewportRect);

      // Magnetic Ruler edge snapping (Module 45330)
      if (this.activeRulerEdge !== 0) {
        worldPt = rulerEngine.snapPoint(worldPt).point;
      } else {
        const snapResult = rulerEngine.snapPoint(worldPt);
        if (snapResult.edge !== 0) {
          this.activeRulerEdge = snapResult.edge;
          worldPt = snapResult.point;
        }
      }

      // A ruler edge engaged mid-drag must not interfere with PDF text snapping.
      // Transition cleanly to freehand when the ruler becomes active.
      if (this.mode === 'pdf_text' && this.activeRulerEdge !== 0) {
        this.switchToFreehand();
      }

      const prevPt = this.rawPoints[this.rawPoints.length - 1];

      // 1. Deduplication filter (Module 518266: ignore micro-moves < 0.25px)
      if (
        prevPt &&
        Math.abs(worldPt.x - prevPt.x) < 0.25 &&
        Math.abs(worldPt.y - prevPt.y) < 0.25
      ) {
        continue;
      }

      const rawPt: InkStrokePoint = {
        x: worldPt.x,
        y: worldPt.y,
        pressure: 0.5,
        time: ev.timeStamp || Date.now(),
      };
      this.rawPoints.push(rawPt);

      // 2. Tremor jitter filter (Module 726577: 0.17 * pt + 1.33 * out1 - 0.5 * out2)
      this.filteredPoints.push(this.applyJitterFilter(rawPt));

      if (this.mode === 'pdf_text') {
        const updated = this.updatePDFTextTracking(worldPt, camera.scale);
        if (updated) {
          this.emitPDFTextPreview(config.color);
          continue;
        }

        // Cursor pulled > 48 screen px away from the text line: seamless freehand fallback.
        this.switchToFreehand();
        this.emitFreehandPreview(config.color, config.thickness);
        continue;
      }

      this.emitFreehandPreview(config.color, config.thickness);
    }
  }

  public onPointerUp(
    _e?: React.PointerEvent<HTMLDivElement> | PointerEvent
  ): InkStrokeEntity[] {
    if (!this.isDrawing) return [];

    const config = inkingStore.getState().highlighter;
    const doc = this.targetDoc;
    const page = this.targetPage;

    if (this.mode === 'pdf_text' && doc && page && this.activeMergedRects.length > 0) {
      const strokes = buildPDFTextHighlightStrokes({
        document: doc,
        page,
        rects: this.activeMergedRects,
        color: config.color,
      });

      const isMultiLine = strokes.length > 1;
      if (isMultiLine) {
        historyManager.beginUndoGroup('Add PDF Highlight Strokes');
      }

      try {
        for (const stroke of strokes) {
          sceneStore.addEntity(stroke, true);
        }
      } finally {
        if (isMultiLine) {
          historyManager.endUndoGroup();
        }
      }

      this.resetState();
      this.emitLiveStroke(null);
      return strokes;
    }

    if (this.mode === 'freehand' && this.filteredPoints.length > 0) {
      const stroke = buildFreehandHighlightStroke(
        this.filteredPoints,
        config.color,
        config.thickness,
        this.strokeId
      );

      if (stroke) {
        sceneStore.addEntity(stroke, true);
        this.resetState();
        this.emitLiveStroke(null);
        return [stroke];
      }
    }

    this.resetState();
    this.emitLiveStroke(null);
    return [];
  }

  public cancel() {
    this.resetState();
    this.emitLiveStroke(null);
  }

  private findPDFPageAt(worldPt: Point): { doc: PDFDocumentEntity; page: PDFPageInfo } | null {
    for (const entity of sceneStore.getAllEntities()) {
      if (entity.type !== 'pdf_document') continue;
      const page = pdfTextRegistry.findPageAtWorldPoint(entity, worldPt);
      if (page) {
        return { doc: entity, page };
      }
    }
    return null;
  }

  private seedFreehandPath(worldPt: Point, timestamp: number) {
    const startPoint: InkStrokePoint = {
      x: worldPt.x,
      y: worldPt.y,
      pressure: 0.5,
      time: timestamp,
    };
    this.rawPoints = [startPoint];
    this.filteredPoints = [startPoint];
    this.jitterOut1 = { x: worldPt.x, y: worldPt.y };
    this.jitterOut2 = { x: worldPt.x, y: worldPt.y };
  }

  private updatePDFTextTracking(worldPt: Point, cameraScale: number): boolean {
    const doc = this.targetDoc;
    const page = this.targetPage;
    const glyphs = this.targetGlyphs;

    if (!doc || !page || !glyphs || this.startGlyphIdx === null) {
      return false;
    }

    const relX = worldPt.x - doc.x;
    const relY = worldPt.y - (doc.y + page.pageOffsetY);
    const nearestIdx = findNearestGlyph(relX, relY, glyphs);
    if (nearestIdx === null) {
      return false;
    }

    const fallbackThreshold = getTextFallbackWorldThreshold(cameraScale);
    if (!isPointNearTextLine(relX, relY, glyphs[nearestIdx], fallbackThreshold)) {
      return false;
    }

    this.currentGlyphIdx = nearestIdx;
    this.activeMergedRects = computeMergedLineRects(glyphs, this.startGlyphIdx, nearestIdx);
    return this.activeMergedRects.length > 0;
  }

  private switchToFreehand() {
    this.mode = 'freehand';
    this.targetDoc = null;
    this.targetPage = null;
    this.targetGlyphs = null;
    this.startGlyphIdx = null;
    this.currentGlyphIdx = null;
    this.activeMergedRects = [];
  }

  private emitPDFTextPreview(color: string) {
    const doc = this.targetDoc;
    const page = this.targetPage;
    if (!doc || !page || this.activeMergedRects.length === 0) return;

    this.emitLiveStroke({
      id: this.strokeId,
      color,
      width: getPDFTextHighlightLiveWidth(this.activeMergedRects),
      points: [],
      pathD: buildPDFTextHighlightPreviewPath(doc, page, this.activeMergedRects),
    });
  }

  private emitFreehandPreview(color: string, thickness: number) {
    const points = this.filteredPoints;
    if (points.length === 0) return;

    this.emitLiveStroke({
      id: this.strokeId,
      color,
      width: thickness,
      points,
      pathD: penTool.generateSmoothPath(points),
    });
  }

  private resetState() {
    this.isDrawing = false;
    this.mode = 'idle';
    this.activeRulerEdge = 0;
    this.rawPoints = [];
    this.filteredPoints = [];
    this.targetDoc = null;
    this.targetPage = null;
    this.targetGlyphs = null;
    this.startGlyphIdx = null;
    this.currentGlyphIdx = null;
    this.activeMergedRects = [];
  }

  private applyJitterFilter(pt: InkStrokePoint): InkStrokePoint {
    const r = 1.33;
    const o = -0.5;
    const n = 1 - r - o;

    const filteredX = n * pt.x + r * this.jitterOut1.x + o * this.jitterOut2.x;
    const filteredY = n * pt.y + r * this.jitterOut1.y + o * this.jitterOut2.y;

    this.jitterOut2 = this.jitterOut1;
    this.jitterOut1 = { x: filteredX, y: filteredY };

    return {
      x: parseFloat(filteredX.toFixed(2)),
      y: parseFloat(filteredY.toFixed(2)),
      pressure: 0.5,
      time: pt.time,
    };
  }
}

export const highlighterTool = new HighlighterToolEngine();
