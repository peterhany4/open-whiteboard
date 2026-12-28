/**
 * Open Whiteboard — High-Resolution Board Export Engine
 *
 * Reverse-Engineered from REA Evidence:
 * - Module 8854 & 770023 -> Union bounding box calculation Su(), zX()
 * - Export formats:
 *   1. High-Resolution PNG (2x supersampled) & Super-Resolution PNG (3x)
 *   2. Vector SVG (preserving infinite vector fidelity, pen curve smoothing, arrowheads, and fonts)
 *   3. Annotated PDF Document (crisp vector/high-DPI embed)
 */

import { sceneStore } from '../store/sceneStore';
import { getUnionBounds } from '../canvas/sceneGraph';
import type {
  AABB,
  CanvasEntity,
  InkStrokeEntity,
  ImageEntity,
  NoteEntity,
  NoteGridEntity,
  TextEntity,
  ShapeEntity,
  ReactionEntity,
  PDFDocumentEntity,
} from '../canvas/sceneGraph';
import { dataUrlToUint8Array } from '../canvas/pdfBytes';
import { loadPdfJs, PDF_CMAP_URL } from '../canvas/pdfLoader';
import { penTool } from './PenTool';
import {
  buildEffectGradientSvgDefs,
  getEffectGradientId,
  getEffectGradientPaint,
  isStrokeEffect,
} from '../canvas/effectGradients';
import type { StrokeEffect } from '../canvas/effectGradients';

export interface ExportOptions {
  scale?: number; // 2 for High-Res, 3 for Super-Res
  background?: 'white' | 'dark' | 'transparent';
  boardTitle?: string;
}

const PDF_HEADER_HEIGHT = 46;
/** A4 height/width ratio, used to frame PDF page 1 before it is rasterized. */
const PDF_PAGE_ASPECT_RATIO = 1.414;
const MIN_VISIBLE_STROKE_PX = 1.25;
const PDF_PREVIEW_TIMEOUT_MS = 2500;

export const MAX_PDF_PREVIEW_CACHE = 24;

/** Bounded LRU page-1 previews keyed by document id, shared across thumbnail generations. */
const pdfPreviewCache = new Map<string, HTMLCanvasElement>();

/** Evicts a cached PDF page-1 preview (e.g. when the document is deleted from the scene). */
export function evictPdfPreview(docId: string): void {
  pdfPreviewCache.delete(docId);
}

/** Inserts or promotes a PDF preview in the LRU cache, evicting oldest entries beyond the cap. */
export function cachePdfPreview(docId: string, preview: HTMLCanvasElement): void {
  if (pdfPreviewCache.has(docId)) {
    pdfPreviewCache.delete(docId);
  }
  pdfPreviewCache.set(docId, preview);
  while (pdfPreviewCache.size > MAX_PDF_PREVIEW_CACHE) {
    const oldestKey = pdfPreviewCache.keys().next().value;
    if (oldestKey === undefined) break;
    pdfPreviewCache.delete(oldestKey);
  }
}

export function getPdfPreviewCacheKeys(): string[] {
  return Array.from(pdfPreviewCache.keys());
}

/**
 * Enforces a minimum on-screen stroke width so thin ink stays visible after a
 * board is scaled down into a 320×180 thumbnail.
 */
export function getThumbnailStrokeWidth(strokeWidth: number, scale: number): number {
  const safeScale = Math.max(scale, 0.0001);
  return Math.max(strokeWidth, MIN_VISIBLE_STROKE_PX / safeScale);
}

/**
 * Computes the thumbnail framing bounds. Multi-page PDFs contribute only page 1
 * (plus their header) so a 20-page document cannot shrink the preview to a sliver.
 */
export function getThumbnailFrameBounds(
  entities: CanvasEntity[],
  pageAspectRatios?: Map<string, number>
): AABB | null {
  if (entities.length === 0) return null;

  const framingBounds = entities.map((entity) => {
    if (entity.type !== 'pdf_document') return entity.bounds;
    const doc = entity as PDFDocumentEntity;
    const aspectRatio = pageAspectRatios?.get(doc.id) ?? PDF_PAGE_ASPECT_RATIO;
    const pageOneBottom = doc.y + PDF_HEADER_HEIGHT + Math.round(doc.width * aspectRatio);
    return {
      minX: doc.x,
      minY: doc.y,
      maxX: doc.x + doc.width,
      maxY: Math.min(doc.bounds.maxY, pageOneBottom),
    };
  });

  return getUnionBounds(framingBounds);
}

/** Reads the current canvas transform scale for minimum-stroke-width math. */
function resolveCanvasWorldScale(ctx: CanvasRenderingContext2D): number {
  const transform = typeof ctx.getTransform === 'function' ? ctx.getTransform() : null;
  const scale = transform ? Math.abs(transform.a) : 1;
  return scale > 0.0001 ? scale : 1;
}


/**
 * Downloads a Blob as a file with the given filename
 */
function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * Loads an image from data URI or URL into an HTMLImageElement.
 *
 * A bounded timeout guarantees a stalled or corrupt image can never block
 * board saving (thumbnail generation) indefinitely.
 */
function loadImage(src: string, timeoutMs = 2000): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    let settled = false;
    let timer: ReturnType<typeof setTimeout> | null = null;

    const cleanup = () => {
      if (timer !== null) {
        clearTimeout(timer);
        timer = null;
      }
      img.onload = null;
      img.onerror = null;
    };

    const fail = (reason: unknown) => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(reason);
    };

    timer = setTimeout(() => {
      if (settled) return;
      fail(new Error(`Image load timed out after ${timeoutMs}ms`));
      try {
        img.src = '';
      } catch {
        // Best effort: abandon the pending image request
      }
    }, timeoutMs);

    img.crossOrigin = 'anonymous';
    img.onload = () => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve(img);
    };
    img.onerror = (err) => fail(err);
    img.src = src;
  });
}

export class ExportEngine {
  /**
   * Computes the bounding box of the entire whiteboard board with padding
   */
  public static getBoardExportBounds(padding: number = 60) {
    const all = sceneStore.getAllEntities();
    if (all.length === 0) {
      return { minX: -400, minY: -300, maxX: 400, maxY: 300, width: 800, height: 600 };
    }

    const bounds = getUnionBounds(all.map((e) => e.bounds));
    if (!bounds) {
      return { minX: -400, minY: -300, maxX: 400, maxY: 300, width: 800, height: 600 };
    }

    const minX = Math.round(bounds.minX - padding);
    const minY = Math.round(bounds.minY - padding);
    const maxX = Math.round(bounds.maxX + padding);
    const maxY = Math.round(bounds.maxY + padding);

    return {
      minX,
      minY,
      maxX,
      maxY,
      width: Math.max(200, maxX - minX),
      height: Math.max(200, maxY - minY),
    };
  }

  /**
   * Generates a timestamped filename
   */
  public static getExportFilename(title: string = 'Whiteboard', extension: string): string {
    const cleanTitle = title.replace(/[^a-zA-Z0-9_\- ]/g, '').trim() || 'Whiteboard';
    const date = new Date().toISOString().slice(0, 10);
    return `${cleanTitle}_${date}.${extension}`;
  }

  /**
   * Exports the entire board to a high-DPI rasterized PNG (2x / 3x supersampled)
   */
  public static async exportToPng(options: ExportOptions = {}): Promise<void> {
    const scale = options.scale || 2.0;
    const bgMode = options.background || 'white';
    const boardTitle = options.boardTitle || 'Whiteboard';

    const bounds = this.getBoardExportBounds(64);
    const canvas = document.createElement('canvas');

    const maxCanvasDim = 8192;
    let actualScale = scale;
    if (bounds.width * actualScale > maxCanvasDim || bounds.height * actualScale > maxCanvasDim) {
      actualScale = Math.min(maxCanvasDim / bounds.width, maxCanvasDim / bounds.height);
    }

    canvas.width = Math.round(bounds.width * actualScale);
    canvas.height = Math.round(bounds.height * actualScale);

    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Failed to create 2D canvas context for export');

    // Enable high quality image smoothing
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';

    // Scale canvas to world coordinate space
    ctx.scale(actualScale, actualScale);
    ctx.translate(-bounds.minX, -bounds.minY);

    // 1. Draw Background
    if (bgMode !== 'transparent') {
      ctx.fillStyle = bgMode === 'dark' ? '#202020' : '#FFFFFF';
      ctx.fillRect(bounds.minX, bounds.minY, bounds.width, bounds.height);

      // Subtle dot grid background
      ctx.fillStyle = bgMode === 'dark' ? 'rgba(255, 255, 255, 0.15)' : 'rgba(0, 0, 0, 0.12)';
      const gridSize = 32;
      const startX = Math.floor(bounds.minX / gridSize) * gridSize;
      const startY = Math.floor(bounds.minY / gridSize) * gridSize;
      for (let x = startX; x <= bounds.maxX; x += gridSize) {
        for (let y = startY; y <= bounds.maxY; y += gridSize) {
          ctx.beginPath();
          ctx.arc(x, y, 1.2, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    // 2. Sort entities by zIndex
    const allEntities = sceneStore.getAllEntities();
    const sorted = [...allEntities].sort((a, b) => (a.zIndex || 100) - (b.zIndex || 100));

    // Pre-load images for synchronous drawing
    const imageCache = new Map<string, HTMLImageElement>();
    for (const ent of sorted) {
      if (ent.type === 'image') {
        const imgEnt = ent as ImageEntity;
        try {
          const loadedImg = await loadImage(imgEnt.src);
          imageCache.set(imgEnt.id, loadedImg);
        } catch (e) {
          console.warn('[ExportEngine] Failed to load image for export:', imgEnt.id, e);
        }
      }
    }

    // 3. Render all entities
    for (const entity of sorted) {
      this.renderEntityToCanvas(ctx, entity, imageCache, bgMode);
    }

    // 4. Trigger download
    return new Promise((resolve) => {
      canvas.toBlob((blob) => {
        if (blob) {
          const filename = this.getExportFilename(boardTitle, 'png');
          downloadBlob(blob, filename);
        }
        resolve();
      }, 'image/png');
    });
  }

  /**
   * Helper rendering a single entity onto 2D canvas context in world units
   */
  private static renderEntityToCanvas(
    ctx: CanvasRenderingContext2D,
    entity: CanvasEntity,
    imageCache: Map<string, HTMLImageElement>,
    bgMode: string
  ) {
    ctx.save();

    switch (entity.type) {
      case 'image': {
        const img = entity as ImageEntity;
        const domImg = imageCache.get(img.id);
        if (domImg) {
          ctx.drawImage(domImg, img.x, img.y, img.width, img.height);
          if (!img.isLockedToBackground) {
            ctx.strokeStyle = 'rgba(0, 0, 0, 0.08)';
            ctx.lineWidth = 1;
            ctx.strokeRect(img.x, img.y, img.width, img.height);
          }
        }
        break;
      }

      case 'note': {
        const note = entity as NoteEntity;
        ctx.fillStyle = note.color || '#FFF1A8';
        ctx.shadowColor = 'rgba(0, 0, 0, 0.12)';
        ctx.shadowBlur = 8;
        ctx.shadowOffsetY = 3;
        ctx.fillRect(note.x, note.y, note.width, note.height);
        ctx.shadowColor = 'transparent';

        // Draw note text
        if (note.text) {
          ctx.fillStyle = '#1F1F1F';
          ctx.font = '14px "Segoe UI", system-ui, sans-serif';
          ctx.textBaseline = 'top';
          const lines = note.text.split('\n');
          let textY = note.y + 16;
          for (const line of lines) {
            ctx.fillText(line, note.x + 16, textY, note.width - 32);
            textY += 20;
          }
        }
        break;
      }

      case 'noteGrid': {
        const grid = entity as NoteGridEntity;
        ctx.fillStyle = bgMode === 'dark' ? '#292929' : '#F9F9F9';
        ctx.strokeStyle = bgMode === 'dark' ? '#3B3A39' : '#EDEBE9';
        ctx.lineWidth = 1.5;
        ctx.fillRect(grid.x, grid.y, grid.width, grid.height);
        ctx.strokeRect(grid.x, grid.y, grid.width, grid.height);

        // Header
        ctx.fillStyle = bgMode === 'dark' ? '#FFFFFF' : '#1F1F1F';
        ctx.font = 'bold 15px "Segoe UI", system-ui, sans-serif';
        ctx.fillText(grid.title || 'Note Grid', grid.x + 16, grid.y + 24);

        // Notes inside grid
        const cardW = 150;
        const cardH = 180;
        grid.notes.forEach((card, idx) => {
          const cardX = grid.x + 16 + idx * (cardW + 16);
          const cardY = grid.y + 48;
          ctx.fillStyle = card.color;
          ctx.fillRect(cardX, cardY, cardW, cardH);
          if (card.text) {
            ctx.fillStyle = '#1F1F1F';
            ctx.font = '13px "Segoe UI", system-ui, sans-serif';
            ctx.fillText(card.text, cardX + 10, cardY + 16, cardW - 20);
          }
        });
        break;
      }

      case 'text': {
        const textEnt = entity as TextEntity;
        ctx.fillStyle = textEnt.color || (bgMode === 'dark' ? '#FFFFFF' : '#1F1F1F');
        ctx.font = `${textEnt.fontSize || 18}px "Segoe UI", system-ui, sans-serif`;
        ctx.textBaseline = 'top';
        const lines = textEnt.text.split('\n');
        let textY = textEnt.y;
        for (const line of lines) {
          ctx.fillText(line, textEnt.x, textY, textEnt.width);
          textY += (textEnt.fontSize || 18) * 1.3;
        }
        break;
      }

      case 'shape': {
        const shape = entity as ShapeEntity;
        ctx.strokeStyle = shape.strokeColor;
        ctx.lineWidth = shape.strokeWidth;
        ctx.fillStyle = shape.fillColor !== 'transparent' ? shape.fillColor : 'transparent';

        const x = shape.x;
        const y = shape.y;
        const w = shape.width;
        const h = shape.height;

        ctx.beginPath();
        if (shape.shapeType === 'rectangle') {
          ctx.rect(x, y, w, h);
        } else if (shape.shapeType === 'circle') {
          ctx.ellipse(x + w / 2, y + h / 2, w / 2, h / 2, 0, 0, Math.PI * 2);
        } else if (shape.shapeType === 'diamond') {
          ctx.moveTo(x + w / 2, y);
          ctx.lineTo(x + w, y + h / 2);
          ctx.lineTo(x + w / 2, y + h);
          ctx.lineTo(x, y + h / 2);
          ctx.closePath();
        } else if (shape.shapeType === 'triangle') {
          ctx.moveTo(x + w / 2, y);
          ctx.lineTo(x + w, y + h);
          ctx.lineTo(x, y + h);
          ctx.closePath();
        } else if (shape.shapeType === 'arrow') {
          ctx.moveTo(x, y + h / 2);
          ctx.lineTo(x + w - 10, y + h / 2);
          ctx.stroke();
          ctx.beginPath();
          ctx.moveTo(x + w - 14, y + h / 2 - 8);
          ctx.lineTo(x + w, y + h / 2);
          ctx.lineTo(x + w - 14, y + h / 2 + 8);
        } else if (shape.shapeType === 'line') {
          ctx.moveTo(x, y + h / 2);
          ctx.lineTo(x + w, y + h / 2);
        }
        if (shape.fillColor !== 'transparent') ctx.fill();
        ctx.stroke();

        if (shape.text) {
          ctx.font = `${shape.fontSize || 15}px system-ui, -apple-system, sans-serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillStyle = shape.textColor || (bgMode === 'dark' ? '#FFFFFF' : '#1F1F1F');
          ctx.fillText(shape.text, x + w / 2, y + h / 2);
        }
        break;
      }

      case 'reaction': {
        const rx = entity as ReactionEntity;
        ctx.font = `${rx.size * 0.8}px system-ui, sans-serif`;
        ctx.textBaseline = 'middle';
        ctx.textAlign = 'center';
        const emojiMap: Record<string, string> = {
          like: '👍',
          heart: '❤️',
          check: '✔️',
          smile: '😊',
          star: '⭐',
          fire: '🔥',
          question: '❓',
          celebrate: '🎉',
        };
        const glyph = emojiMap[rx.reactionType] || '👍';
        ctx.fillText(glyph, rx.x + rx.size / 2, rx.y + rx.size / 2);
        break;
      }

      case 'pdf_document': {
        const doc = entity as PDFDocumentEntity;
        const preview = pdfPreviewCache.get(doc.id);
        const pageHeight = Math.round(doc.width * PDF_PAGE_ASPECT_RATIO);
        const pageTop = doc.y + PDF_HEADER_HEIGHT;

        if (preview) {
          const previewHeight = doc.width * (preview.height / Math.max(1, preview.width));
          ctx.drawImage(preview, doc.x, pageTop, doc.width, previewHeight);
          ctx.strokeStyle = 'rgba(0, 0, 0, 0.12)';
          ctx.lineWidth = 1.5;
          ctx.strokeRect(doc.x, pageTop, doc.width, previewHeight);
          break;
        }

        // Card fallback when PDF.js is unavailable, timed out, or the payload is corrupt.
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(doc.x, doc.y, doc.width, PDF_HEADER_HEIGHT + pageHeight);
        ctx.strokeStyle = '#E1DFDD';
        ctx.lineWidth = 2;
        ctx.strokeRect(doc.x, doc.y, doc.width, PDF_HEADER_HEIGHT + pageHeight);
        ctx.fillStyle = '#F3F2F1';
        ctx.fillRect(doc.x, doc.y, doc.width, PDF_HEADER_HEIGHT);
        ctx.fillStyle = '#E71224';
        ctx.font = 'bold 18px "Segoe UI", system-ui, sans-serif';
        ctx.textBaseline = 'middle';
        ctx.fillText('PDF', doc.x + 16, doc.y + PDF_HEADER_HEIGHT / 2);
        ctx.fillStyle = '#424242';
        ctx.font = '14px "Segoe UI", system-ui, sans-serif';
        ctx.fillText(
          doc.title || 'PDF document',
          doc.x + 64,
          doc.y + PDF_HEADER_HEIGHT / 2,
          doc.width - 80
        );
        break;
      }

      case 'stroke': {
        const stroke = entity as InkStrokeEntity;
        if (stroke.points.length === 0) break;

        const pathD = penTool.generateSmoothPath(stroke.points);
        const path2d = new Path2D(pathD);

        const isHighlighter = stroke.tool === 'highlighter' || stroke.isHighlighter;
        ctx.lineWidth = getThumbnailStrokeWidth(stroke.width, resolveCanvasWorldScale(ctx));
        ctx.lineCap = isHighlighter ? 'square' : 'round';
        ctx.lineJoin = isHighlighter ? 'bevel' : 'round';
        ctx.globalAlpha = 1;
        ctx.globalCompositeOperation = 'source-over';

        if (isHighlighter) {
          ctx.globalAlpha = bgMode === 'dark' ? 0.55 : 0.38;
          // PdfCraft /BM /Multiply parity: keep underlying text pitch black in Light Mode
          ctx.globalCompositeOperation = bgMode === 'dark' ? 'screen' : 'multiply';
          ctx.strokeStyle = stroke.color;
        } else if (stroke.effect === 'rainbow') {
          const dx = Math.max(30, stroke.bounds.maxX - stroke.bounds.minX);
          const dy = Math.max(30, stroke.bounds.maxY - stroke.bounds.minY);
          const grad = ctx.createLinearGradient(
            stroke.bounds.minX,
            stroke.bounds.minY,
            stroke.bounds.minX + dx,
            stroke.bounds.minY + dy
          );
          grad.addColorStop(0, '#E71224');
          grad.addColorStop(0.2, '#F36323');
          grad.addColorStop(0.4, '#FED430');
          grad.addColorStop(0.6, '#02A556');
          grad.addColorStop(0.8, '#0069BF');
          grad.addColorStop(1, '#914BB8');
          ctx.strokeStyle = grad;
        } else if (stroke.effect === 'galaxy') {
          const dx = Math.max(30, stroke.bounds.maxX - stroke.bounds.minX);
          const dy = Math.max(30, stroke.bounds.maxY - stroke.bounds.minY);
          const grad = ctx.createLinearGradient(
            stroke.bounds.minX,
            stroke.bounds.minY,
            stroke.bounds.minX + dx,
            stroke.bounds.minY + dy
          );
          grad.addColorStop(0, '#3C1053');
          grad.addColorStop(0.35, '#AD217B');
          grad.addColorStop(0.7, '#46CDCF');
          grad.addColorStop(1, '#E1B12C');
          ctx.strokeStyle = grad;
        } else {
          ctx.strokeStyle = stroke.color;
        }

        ctx.stroke(path2d);

        // Render arrow caps if enabled
        if (stroke.arrowStart) {
          const arrow = penTool.getArrowHeadForStart(stroke.points, stroke.width);
          if (arrow) {
            ctx.beginPath();
            ctx.moveTo(arrow.wing1.x, arrow.wing1.y);
            ctx.lineTo(arrow.tip.x, arrow.tip.y);
            ctx.lineTo(arrow.wing2.x, arrow.wing2.y);
            ctx.stroke();
          }
        }
        if (stroke.arrowEnd) {
          const arrow = penTool.getArrowHeadForEnd(stroke.points, stroke.width);
          if (arrow) {
            ctx.beginPath();
            ctx.moveTo(arrow.wing1.x, arrow.wing1.y);
            ctx.lineTo(arrow.tip.x, arrow.tip.y);
            ctx.lineTo(arrow.wing2.x, arrow.wing2.y);
            ctx.stroke();
          }
        }

        ctx.globalAlpha = 1;
        ctx.globalCompositeOperation = 'source-over';
        break;
      }
    }

    ctx.restore();
  }

  /**
   * Rasterizes page 1 of a PDF document for thumbnail previews. The render is
   * bounded so a corrupt payload or a stalled worker can never block saving.
   */
  private static async getPdfPageOnePreview(
    doc: PDFDocumentEntity
  ): Promise<HTMLCanvasElement | null> {
    const cached = pdfPreviewCache.get(doc.id);
    if (cached) {
      // Promote entry to most-recently-used position.
      pdfPreviewCache.delete(doc.id);
      pdfPreviewCache.set(doc.id, cached);
      return cached;
    }

    const preview = await this.withTimeout(
      this.rasterizePdfPageOne(doc),
      PDF_PREVIEW_TIMEOUT_MS
    );
    if (preview) cachePdfPreview(doc.id, preview);
    return preview;
  }

  /** Resolves with the task result, or null when the bounded timeout elapses. */
  private static withTimeout<T>(task: Promise<T>, timeoutMs: number): Promise<T | null> {
    return new Promise((resolve) => {
      const timer = setTimeout(() => resolve(null), timeoutMs);
      task.then(
        (value) => {
          clearTimeout(timer);
          resolve(value);
        },
        (err) => {
          clearTimeout(timer);
          console.warn('[ExportEngine] PDF preview task failed:', err);
          resolve(null);
        }
      );
    });
  }

  private static async rasterizePdfPageOne(
    doc: PDFDocumentEntity
  ): Promise<HTMLCanvasElement | null> {
    if (!doc.pdfData) return null;

    const pdfjsLib = await loadPdfJs();

    const loadingTask = pdfjsLib.getDocument({
      data: dataUrlToUint8Array(doc.pdfData),
      cMapUrl: PDF_CMAP_URL,
      cMapPacked: true,
    });
    const pdf = await loadingTask.promise;

    try {
      const page = await pdf.getPage(1);
      const unscaledViewport = page.getViewport({ scale: 1.0 });
      const renderScale = Math.min(2, Math.max(0.5, 720 / Math.max(1, unscaledViewport.width)));
      const viewport = page.getViewport({ scale: renderScale });

      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(viewport.width));
      canvas.height = Math.max(1, Math.round(viewport.height));
      const ctx = canvas.getContext('2d');
      if (!ctx) return null;

      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      await page.render({ canvas, canvasContext: ctx, viewport }).promise;
      return canvas;
    } finally {
      await loadingTask.destroy();
    }
  }

  /**
   * Exports the entire board as a standalone, razor-sharp Vector SVG
   */
  public static exportToSvg(options: ExportOptions = {}): void {
    const bgMode = options.background || 'white';
    const boardTitle = options.boardTitle || 'Whiteboard';
    const bounds = this.getBoardExportBounds(64);

    const allEntities = sceneStore.getAllEntities();
    const sorted = [...allEntities].sort((a, b) => (a.zIndex || 100) - (b.zIndex || 100));

    let svgElements = '';

    // Per-stroke anchored effect gradients (Milestone 39)
    const effectStrokes = sorted.filter(
      (entity): entity is InkStrokeEntity & { effect: StrokeEffect } =>
        entity.type === 'stroke' && isStrokeEffect(entity.effect)
    );
    const effectGradientIds = new Set(
      effectStrokes.map((stroke) => getEffectGradientId(stroke.id))
    );
    const defs = buildEffectGradientSvgDefs(effectStrokes);

    // Background rect
    if (bgMode !== 'transparent') {
      const bgColor = bgMode === 'dark' ? '#202020' : '#FFFFFF';
      svgElements += `<rect x="${bounds.minX}" y="${bounds.minY}" width="${bounds.width}" height="${bounds.height}" fill="${bgColor}" />\n`;
    }

    for (const ent of sorted) {
      if (ent.type === 'stroke') {
        const stroke = ent as InkStrokeEntity;
        const isHighlighter = stroke.tool === 'highlighter' || stroke.isHighlighter;
        const outlineD = !isHighlighter ? penTool.generateStrokeOutline(stroke.points, stroke.width) : '';
        const color = getEffectGradientPaint(stroke, effectGradientIds);
        const opacity = isHighlighter ? (bgMode === 'dark' ? '0.55' : '0.38') : '1.0';

        if (outlineD) {
          svgElements += `<path d="${outlineD}" fill="${color}" opacity="${opacity}" />\n`;
        } else {
          const pathD = penTool.generateSmoothPath(stroke.points);
          const blendStyle = isHighlighter
            ? ` style="mix-blend-mode: ${bgMode === 'dark' ? 'screen' : 'multiply'}"`
            : '';
          svgElements += `<path d="${pathD}" fill="none" stroke="${color}" stroke-width="${stroke.width}" stroke-linecap="${isHighlighter ? 'square' : 'round'}" stroke-linejoin="${isHighlighter ? 'bevel' : 'round'}" opacity="${opacity}"${blendStyle} />\n`;
        }

        if (stroke.arrowEnd) {
          const arrow = penTool.getArrowHeadForEnd(stroke.points, stroke.width);
          if (arrow) {
            svgElements += `<polyline points="${arrow.wing1.x},${arrow.wing1.y} ${arrow.tip.x},${arrow.tip.y} ${arrow.wing2.x},${arrow.wing2.y}" fill="none" stroke="${color}" stroke-width="${stroke.width}" stroke-linecap="round" stroke-linejoin="round" />\n`;
          }
        }
      } else if (ent.type === 'image') {
        const img = ent as ImageEntity;
        svgElements += `<image href="${img.src}" x="${img.x}" y="${img.y}" width="${img.width}" height="${img.height}" preserveAspectRatio="contain" />\n`;
      } else if (ent.type === 'note') {
        const note = ent as NoteEntity;
        svgElements += `<rect x="${note.x}" y="${note.y}" width="${note.width}" height="${note.height}" rx="4" fill="${note.color}" filter="drop-shadow(0px 3px 6px rgba(0,0,0,0.12))" />\n`;
        if (note.text) {
          const escaped = note.text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
          svgElements += `<text x="${note.x + 16}" y="${note.y + 28}" font-family="Segoe UI, sans-serif" font-size="14" fill="#1F1F1F">${escaped}</text>\n`;
        }
      } else if (ent.type === 'text') {
        const textEnt = ent as TextEntity;
        const escaped = textEnt.text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
        const fontColor = textEnt.color || (bgMode === 'dark' ? '#FFFFFF' : '#1F1F1F');
        svgElements += `<text x="${textEnt.x}" y="${textEnt.y + (textEnt.fontSize || 18)}" font-family="Segoe UI, sans-serif" font-size="${textEnt.fontSize || 18}" fill="${fontColor}">${escaped}</text>\n`;
      } else if (ent.type === 'shape') {
        const shape = ent as ShapeEntity;
        if (shape.shapeType === 'rectangle') {
          svgElements += `<rect x="${shape.x}" y="${shape.y}" width="${shape.width}" height="${shape.height}" fill="${shape.fillColor}" stroke="${shape.strokeColor}" stroke-width="${shape.strokeWidth}" />\n`;
        } else if (shape.shapeType === 'circle') {
          svgElements += `<ellipse cx="${shape.x + shape.width / 2}" cy="${shape.y + shape.height / 2}" rx="${shape.width / 2}" ry="${shape.height / 2}" fill="${shape.fillColor}" stroke="${shape.strokeColor}" stroke-width="${shape.strokeWidth}" />\n`;
        }
        if (shape.text) {
          const escaped = shape.text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
          const fontColor = shape.textColor || (bgMode === 'dark' ? '#FFFFFF' : '#1F1F1F');
          svgElements += `<text x="${shape.x + shape.width / 2}" y="${shape.y + shape.height / 2 + 5}" text-anchor="middle" font-family="Segoe UI, sans-serif" font-size="${shape.fontSize || 15}" fill="${fontColor}">${escaped}</text>\n`;
        }
      }
    }

    const fullSvg = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="${bounds.minX} ${bounds.minY} ${bounds.width} ${bounds.height}" width="${bounds.width}" height="${bounds.height}">
  ${defs}
  ${svgElements}
</svg>`;

    const blob = new Blob([fullSvg], { type: 'image/svg+xml;charset=utf-8' });
    const filename = this.getExportFilename(boardTitle, 'svg');
    downloadBlob(blob, filename);
  }

  /**
   * Exports the entire board as an Annotated PDF document
   */
  public static async exportToPdf(options: ExportOptions = {}): Promise<void> {
    const scale = 2.0; // High-DPI rasterization for crisp PDF page rendering
    const bgMode = options.background || 'white';
    const boardTitle = options.boardTitle || 'Whiteboard';

    const bounds = this.getBoardExportBounds(64);
    const canvas = document.createElement('canvas');

    const maxCanvasDim = 4096;
    let actualScale = scale;
    if (bounds.width * actualScale > maxCanvasDim || bounds.height * actualScale > maxCanvasDim) {
      actualScale = Math.min(maxCanvasDim / bounds.width, maxCanvasDim / bounds.height);
    }

    canvas.width = Math.round(bounds.width * actualScale);
    canvas.height = Math.round(bounds.height * actualScale);

    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Failed to create 2D canvas context for PDF export');

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.scale(actualScale, actualScale);
    ctx.translate(-bounds.minX, -bounds.minY);

    // Fill white paper background
    ctx.fillStyle = bgMode === 'dark' ? '#202020' : '#FFFFFF';
    ctx.fillRect(bounds.minX, bounds.minY, bounds.width, bounds.height);

    const allEntities = sceneStore.getAllEntities();
    const sorted = [...allEntities].sort((a, b) => (a.zIndex || 100) - (b.zIndex || 100));

    const imageCache = new Map<string, HTMLImageElement>();
    for (const ent of sorted) {
      if (ent.type === 'image') {
        const imgEnt = ent as ImageEntity;
        try {
          const loadedImg = await loadImage(imgEnt.src);
          imageCache.set(imgEnt.id, loadedImg);
        } catch {
          // ignore
        }
      }
    }

    for (const entity of sorted) {
      this.renderEntityToCanvas(ctx, entity, imageCache, bgMode);
    }

    // Convert to JPEG data URI for embedding in PDF stream
    const jpegDataUrl = canvas.toDataURL('image/jpeg', 0.92);
    const base64Data = jpegDataUrl.replace(/^data:image\/jpeg;base64,/, '');
    const binaryImg = atob(base64Data);
    const imgLength = binaryImg.length;

    // Standard PDF-1.4 header and cross-reference table construction
    // Dimensions in standard PostScript points (72 points per inch)
    const pdfWidth = Math.round((bounds.width * 72) / 96);
    const pdfHeight = Math.round((bounds.height * 72) / 96);

    let pdf = `%PDF-1.4
%âãÏÓ
1 0 obj
<<
  /Type /Catalog
  /Pages 2 0 R
>>
endobj
2 0 obj
<<
  /Type /Pages
  /Kids [3 0 R]
  /Count 1
>>
endobj
3 0 obj
<<
  /Type /Page
  /Parent 2 0 R
  /MediaBox [0 0 ${pdfWidth} ${pdfHeight}]
  /Contents 4 0 R
  /Resources <<
    /XObject <<
      /Im1 5 0 R
    >>
  >>
>>
endobj
4 0 obj
<<
  /Length 55
>>
stream
q
${pdfWidth} 0 0 ${pdfHeight} 0 0 cm
/Im1 Do
Q
endstream
endobj
5 0 obj
<<
  /Type /XObject
  /Subtype /Image
  /Width ${canvas.width}
  /Height ${canvas.height}
  /ColorSpace /DeviceRGB
  /BitsPerComponent 8
  /Filter /DCTDecode
  /Length ${imgLength}
>>
stream
`;

    // Combine binary image stream with PDF string trailer
    const encoder = new TextEncoder();
    const part1 = encoder.encode(pdf);

    const imgBytes = new Uint8Array(imgLength);
    for (let i = 0; i < imgLength; i++) {
      imgBytes[i] = binaryImg.charCodeAt(i);
    }

    const part3 = encoder.encode(`
endstream
endobj
xref
0 6
0000000000 65535 f 
0000000015 00000 n 
0000000068 00000 n 
0000000125 00000 n 
0000000280 00000 n 
0000000385 00000 n 
trailer
<<
  /Size 6
  /Root 1 0 R
>>
startxref
${400 + imgLength}
%%EOF`);

    const fullBlob = new Blob([part1, imgBytes, part3], { type: 'application/pdf' });
    const filename = this.getExportFilename(boardTitle, 'pdf');
    downloadBlob(fullBlob, filename);
  }

  /**
   * Generates a lightweight 16:9 thumbnail data URL (JPEG) from entities
   */
  public static async generateThumbnail(
    entities?: CanvasEntity[],
    targetWidth = 320,
    targetHeight = 180
  ): Promise<string> {
    const ents = entities || sceneStore.getAllEntities();
    const canvas = document.createElement('canvas');
    canvas.width = targetWidth;
    canvas.height = targetHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) return '';

    // Draw clean background
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, targetWidth, targetHeight);

    // Draw faint grid dots
    ctx.fillStyle = 'rgba(0, 0, 0, 0.08)';
    const dotGap = 16;
    for (let x = 8; x < targetWidth; x += dotGap) {
      for (let y = 8; y < targetHeight; y += dotGap) {
        ctx.beginPath();
        ctx.arc(x, y, 1, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    if (ents.length === 0) {
      return canvas.toDataURL('image/jpeg', 0.85);
    }

    const sorted = [...ents].sort((a, b) => (a.zIndex || 100) - (b.zIndex || 100));

    // Rasterize PDF page 1 before framing so page 1's real aspect ratio is used.
    const pdfAspectRatios = new Map<string, number>();
    for (const ent of sorted) {
      if (ent.type !== 'pdf_document') continue;
      const preview = await this.getPdfPageOnePreview(ent as PDFDocumentEntity);
      if (preview && preview.width > 0) {
        pdfAspectRatios.set(ent.id, preview.height / preview.width);
      }
    }

    // Frame around page 1 of PDFs so multi-page documents keep a legible preview.
    const bounds = getThumbnailFrameBounds(sorted, pdfAspectRatios);
    if (!bounds) {
      return canvas.toDataURL('image/jpeg', 0.85);
    }

    const boundsW = bounds.maxX - bounds.minX;
    const boundsH = bounds.maxY - bounds.minY;
    if (boundsW <= 0 || boundsH <= 0) {
      return canvas.toDataURL('image/jpeg', 0.85);
    }

    const padding = 20;
    const worldW = boundsW + padding * 2;
    const worldH = boundsH + padding * 2;
    const scale = Math.min(targetWidth / worldW, targetHeight / worldH);

    ctx.save();
    // Center in thumbnail canvas
    const renderedW = boundsW * scale;
    const renderedH = boundsH * scale;
    const offsetX = (targetWidth - renderedW) / 2 - bounds.minX * scale;
    const offsetY = (targetHeight - renderedH) / 2 - bounds.minY * scale;

    ctx.translate(offsetX, offsetY);
    ctx.scale(scale, scale);

    // Pre-load images
    const imageCache = new Map<string, HTMLImageElement>();
    for (const ent of sorted) {
      if (ent.type === 'image') {
        const imgEnt = ent as ImageEntity;
        try {
          const loadedImg = await loadImage(imgEnt.src);
          imageCache.set(imgEnt.id, loadedImg);
        } catch {
          // Ignore thumbnail image load failure
        }
      }
    }

    for (const entity of sorted) {
      this.renderEntityToCanvas(ctx, entity, imageCache, 'white');
    }

    ctx.restore();
    return canvas.toDataURL('image/jpeg', 0.85);
  }
}
