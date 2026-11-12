/**
 * Open Whiteboard — Highlighter Geometry & PdfCraft Text-Alignment Primitives
 *
 * Pure, dependency-light geometry helpers shared by HighlighterToolEngine and the
 * Milestone 41 automated test suite.
 *
 * PdfCraft parity reference (crates/render/src/text.rs):
 * - nearest glyph search with a 3.0x vertical penalty (magnetic line lock)
 * - merged line rectangles that span consecutive glyphs on the same line
 * - text highlights rendered as crisp horizontal line strokes with square caps
 */

import { computeStrokeBounds, type InkStrokeEntity, type InkStrokePoint } from '../canvas/sceneGraph.ts';
import type { MergedLineRect, PDFGlyphItem } from '../components/canvas/pdfTextLayout.ts';

/** Highlighters live below foreground pen ink and above document backgrounds. */
export const HIGHLIGHTER_Z_INDEX = 90;

/** Minimum chisel-tip width for tiny text lines (PdfCraft / Whiteboard parity). */
export const HIGHLIGHTER_MIN_WIDTH = 12;

/** Screen-space proximity required to engage PDF text-snap mode. */
export const HIGHLIGHTER_TEXT_PROXIMITY_PX = 24;

/** Screen-space distance after which a text drag falls back to freehand ink. */
export const HIGHLIGHTER_TEXT_FALLBACK_PX = 48;

export interface HighlightDocumentOrigin {
  x: number;
  y: number;
}

export interface HighlightPageOrigin {
  pageOffsetY: number;
}

export interface PDFTextHighlightBuildOptions {
  document: HighlightDocumentOrigin;
  page: HighlightPageOrigin;
  rects: MergedLineRect[];
  color: string;
  idSeed?: string;
  timestamp?: number;
}

/**
 * Converts a 24px on-screen proximity threshold into document/world units.
 * Camera zoom therefore stays visually invariant from 0.1x to 10.0x.
 */
export function getTextProximityWorldThreshold(cameraScale: number): number {
  return HIGHLIGHTER_TEXT_PROXIMITY_PX / Math.max(0.01, Math.abs(cameraScale));
}

/**
 * Converts the 48px freehand fallback threshold into document/world units.
 */
export function getTextFallbackWorldThreshold(cameraScale: number): number {
  return HIGHLIGHTER_TEXT_FALLBACK_PX / Math.max(0.01, Math.abs(cameraScale));
}

/**
 * Shortest Euclidean distance from a point to a glyph's page-relative rect.
 */
export function distanceFromPointToGlyphRect(x: number, y: number, glyph: PDFGlyphItem): number {
  const rectX0 = glyph.relX;
  const rectX1 = glyph.relX + glyph.width;
  const rectY0 = glyph.relY;
  const rectY1 = glyph.relY + glyph.height;

  let dx = 0;
  if (x < rectX0) dx = rectX0 - x;
  else if (x > rectX1) dx = x - rectX1;

  let dy = 0;
  if (y < rectY0) dy = rectY0 - y;
  else if (y > rectY1) dy = y - rectY1;

  return Math.hypot(dx, dy);
}

/**
 * True when a page-relative point is within the supplied tolerance of the glyph rect.
 */
export function isPointNearTextLine(
  x: number,
  y: number,
  glyph: PDFGlyphItem,
  tolerance: number
): boolean {
  return distanceFromPointToGlyphRect(x, y, glyph) <= tolerance;
}

/**
 * Maximum live-preview width for a set of merged line rects.
 */
export function getPDFTextHighlightLiveWidth(rects: MergedLineRect[]): number {
  if (rects.length === 0) return HIGHLIGHTER_MIN_WIDTH;
  let maxHeight = 0;
  for (const rect of rects) {
    if (rect.height > maxHeight) maxHeight = rect.height;
  }
  return Math.max(HIGHLIGHTER_MIN_WIDTH, Math.round(maxHeight));
}

/**
 * Builds the rectangular multi-line live-preview path used by #liveHighlighterOverlay.
 */
export function buildPDFTextHighlightPreviewPath(
  document: HighlightDocumentOrigin,
  page: HighlightPageOrigin,
  rects: MergedLineRect[]
): string {
  return rects
    .map((rect) => {
      const centerY = document.y + page.pageOffsetY + rect.y + rect.height / 2;
      const x0 = document.x + rect.x;
      const x1 = document.x + rect.x + rect.width;
      return `M ${x0} ${centerY} L ${x1} ${centerY}`;
    })
    .join(' ');
}

/**
 * Converts merged PDF text line rects into committed InkStrokeEntity objects.
 *
 * Each line becomes an independent 2-point horizontal stroke. With square caps,
 * extending the endpoints inward by half the stroke width reproduces the exact
 * text-line rectangle without overshooting into neighbouring columns.
 */
export function buildPDFTextHighlightStrokes(
  options: PDFTextHighlightBuildOptions
): InkStrokeEntity[] {
  const { document, page, rects, color } = options;
  if (rects.length === 0) return [];

  const timestamp = options.timestamp ?? Date.now();
  const idSeed =
    options.idSeed ??
    `highlighter_${timestamp}_${Math.random().toString(36).slice(2, 7)}`;

  return rects.map((rect, index) => {
    const strokeWidth = Math.max(HIGHLIGHTER_MIN_WIDTH, Math.round(rect.height));
    const centerY = document.y + page.pageOffsetY + rect.y + rect.height / 2;
    const x0 = document.x + rect.x;
    const x1 = document.x + rect.x + rect.width;

    let startX: number;
    let endX: number;
    if (x1 - x0 <= strokeWidth) {
      startX = (x0 + x1) / 2;
      endX = startX;
    } else {
      startX = x0 + strokeWidth / 2;
      endX = x1 - strokeWidth / 2;
    }

    const points: InkStrokePoint[] = [
      { x: startX, y: centerY },
      { x: endX, y: centerY },
    ];

    const entity: InkStrokeEntity = {
      id: `${idSeed}_${index}`,
      type: 'stroke',
      tool: 'highlighter',
      color,
      width: strokeWidth,
      points,
      isHighlighter: true,
      zIndex: HIGHLIGHTER_Z_INDEX,
      bounds: computeStrokeBounds(points, strokeWidth, false),
      createdAt: timestamp,
      updatedAt: timestamp,
    };

    return entity;
  });
}

/**
 * Builds a committed freehand chisel-tip highlighter stroke.
 */
export function buildFreehandHighlightStroke(
  points: InkStrokePoint[],
  color: string,
  width: number,
  idSeed?: string,
  timestamp?: number
): InkStrokeEntity | null {
  if (points.length === 0) return null;

  const createdAt = timestamp ?? Date.now();
  const strokeWidth = Math.max(1, width);
  const entity: InkStrokeEntity = {
    id:
      idSeed ??
      `highlighter_${createdAt}_${Math.random().toString(36).slice(2, 7)}`,
    type: 'stroke',
    tool: 'highlighter',
    color,
    width: strokeWidth,
    points: points.map((point) => ({ ...point })),
    isHighlighter: true,
    zIndex: HIGHLIGHTER_Z_INDEX,
    bounds: computeStrokeBounds(points, strokeWidth, false),
    createdAt,
    updatedAt: createdAt,
  };

  return entity;
}
