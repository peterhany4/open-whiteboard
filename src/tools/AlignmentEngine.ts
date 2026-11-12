/**
 * Open Whiteboard — Magnetic Alignment & Object Snapping Engine
 *
 * Reverse-Engineered from REA Evidence:
 * - Module 852bcd1f (`BoardEditorComponent-852bcd1f.*.js`, lines 200–213)
 *   -> Simple alignment (function T), position/gap alignment (function L),
 *      alignment reconciliation (function B), collinear guide merging (function O)
 * - Module 3257753e (`BoardEditorComponent-3257753e.*.js`, lines 6 & 16)
 *   -> `onMoveAlignmentSnap(candidates, dx, dy)` returning dxAdjusted/dyAdjusted
 * - Module 44315 (`chunks/44315.*.js`)
 *   -> `EnableAlignmentSnapping` / `EnablePositionAlignmentSnapping` ECS flags
 *
 * This module is intentionally pure: it performs no DOM or store access so the
 * snapping behaviour can be verified deterministically by the Node test suite.
 */

import type { AABB, CanvasEntity } from '../canvas/sceneGraph';

/** Axis-aligned bounding box in world coordinates. */
export type BoundingBox = AABB;

/** The six alignment axes derived from a bounding box. */
export interface AlignmentAxes {
  left: number;
  centerX: number;
  right: number;
  top: number;
  centerY: number;
  bottom: number;
}

export type AlignmentOrientation = 'horizontal' | 'vertical';

/** A rendered alignment guide in world coordinates. */
export interface AlignmentGuideLine {
  id: string;
  orientation: AlignmentOrientation;
  axisValue: number;
  start: number;
  end: number;
}

/**
 * A spacing / equal-gap indicator. `orientation` describes the axis the gap is
 * measured along: `horizontal` means a left-to-right gap, `vertical` means a
 * top-to-bottom gap.
 */
export interface AlignmentSpacingGuide {
  id: string;
  orientation: AlignmentOrientation;
  gap: number;
  start: number;
  end: number;
  crossValue: number;
}

export type AlignmentType = 'simple' | 'spacing';

export interface AlignmentResult {
  dxAdjusted: number;
  dyAdjusted: number;
  isSnappedX: boolean;
  isSnappedY: boolean;
  snappedXAxisValue: number | null;
  snappedYAxisValue: number | null;
  alignmentTypeX: AlignmentType | null;
  alignmentTypeY: AlignmentType | null;
  guideLines: AlignmentGuideLine[];
  spacingGuides: AlignmentSpacingGuide[];
  isBypassed: boolean;
}

export interface AlignmentOptions {
  /** Screen-space magnetic snap radius. Defaults to 8px. */
  snapThresholdScreenPx?: number;
  /** Screen-space distance at which an active snap releases. Defaults to 14px. */
  breakThresholdScreenPx?: number;
  /** Screen-space overshoot applied to guide line ends. Defaults to 16px. */
  guideMarginScreenPx?: number;
  /** `Alt` key bypass — returns unadjusted deltas and no guides. */
  bypassSnapping?: boolean;
  /** Entities that are part of the active drag and must never be snap targets. */
  selectedIds?: ReadonlySet<string>;
  /** Previous frame result, used for snap hysteresis / break-away. */
  previousResult?: AlignmentResult | null;
  /** Set to false to disable equal-gap snapping for this calculation. */
  enableEqualSpacing?: boolean;
}

export interface SimpleAlignmentOptions {
  snapThresholdScreenPx?: number;
}

export interface SimpleAlignmentResult {
  dxAdjusted: number;
  dyAdjusted: number;
  isSnappedX: boolean;
  isSnappedY: boolean;
  axisX: number | null;
  axisY: number | null;
}

export interface EqualSpacingResult {
  dxAdjusted: number;
  dyAdjusted: number;
  isSnappedX: boolean;
  isSnappedY: boolean;
  spacingGuides: AlignmentSpacingGuide[];
}

export const DEFAULT_SNAP_THRESHOLD_SCREEN_PX = 8;
export const DEFAULT_BREAK_THRESHOLD_SCREEN_PX = 14;
export const DEFAULT_GUIDE_MARGIN_SCREEN_PX = 16;
export const COLLINEAR_AXIS_EPSILON = 0.01;

const NUMERIC_EPSILON = 1e-6;

function normalizeScale(scale: number): number {
  return Number.isFinite(scale) && scale > 0 ? scale : 1;
}

function nearlyEqual(a: number, b: number, tolerance: number = NUMERIC_EPSILON): boolean {
  return Math.abs(a - b) <= tolerance;
}

function shiftBounds(bounds: BoundingBox, dx: number, dy: number): BoundingBox {
  return {
    minX: bounds.minX + dx,
    minY: bounds.minY + dy,
    maxX: bounds.maxX + dx,
    maxY: bounds.maxY + dy,
  };
}

/**
 * Derives the six horizontal / vertical alignment axes of a bounding box.
 */
export function getAlignmentAxes(bounds: BoundingBox): AlignmentAxes {
  return {
    left: bounds.minX,
    centerX: (bounds.minX + bounds.maxX) / 2,
    right: bounds.maxX,
    top: bounds.minY,
    centerY: (bounds.minY + bounds.maxY) / 2,
    bottom: bounds.maxY,
  };
}

function verticalOverlap(a: BoundingBox, b: BoundingBox): number {
  return Math.min(a.maxY, b.maxY) - Math.max(a.minY, b.minY);
}

function horizontalOverlap(a: BoundingBox, b: BoundingBox): number {
  return Math.min(a.maxX, b.maxX) - Math.max(a.minX, b.minX);
}

interface AxisSnap {
  delta: number;
  axisValue: number;
}

interface AxisPair {
  draggedAxis: number;
  candidateAxis: number;
}

function buildHorizontalAxisPairs(dragged: AlignmentAxes, candidate: AlignmentAxes): AxisPair[] {
  return [
    { draggedAxis: dragged.left, candidateAxis: candidate.left },
    { draggedAxis: dragged.centerX, candidateAxis: candidate.centerX },
    { draggedAxis: dragged.right, candidateAxis: candidate.right },
    { draggedAxis: dragged.left, candidateAxis: candidate.right },
    { draggedAxis: dragged.right, candidateAxis: candidate.left },
  ];
}

function buildVerticalAxisPairs(dragged: AlignmentAxes, candidate: AlignmentAxes): AxisPair[] {
  return [
    { draggedAxis: dragged.top, candidateAxis: candidate.top },
    { draggedAxis: dragged.centerY, candidateAxis: candidate.centerY },
    { draggedAxis: dragged.bottom, candidateAxis: candidate.bottom },
    { draggedAxis: dragged.top, candidateAxis: candidate.bottom },
    { draggedAxis: dragged.bottom, candidateAxis: candidate.top },
  ];
}

function findClosestAxisSnap(pairs: readonly AxisPair[], threshold: number): AxisSnap | null {
  let best: AxisSnap | null = null;

  for (const pair of pairs) {
    const delta = pair.candidateAxis - pair.draggedAxis;
    const distance = Math.abs(delta);
    if (distance > threshold) continue;
    if (best === null || distance < Math.abs(best.delta)) {
      best = { delta, axisValue: pair.candidateAxis };
    }
  }

  return best;
}

/**
 * Simple edge-and-centre alignment (Module 852bcd1f function T).
 *
 * Each axis compares the five supported pairings: same-edge, centre-to-centre,
 * and the two abutting edge-to-edge variants.
 */
export function computeSimpleAlignment(
  proposedBounds: BoundingBox,
  candidateBounds: readonly BoundingBox[],
  scale: number = 1,
  options: SimpleAlignmentOptions = {}
): SimpleAlignmentResult {
  const safeScale = normalizeScale(scale);
  const threshold =
    (options.snapThresholdScreenPx ?? DEFAULT_SNAP_THRESHOLD_SCREEN_PX) / safeScale;

  const draggedAxes = getAlignmentAxes(proposedBounds);
  const candidateAxes = candidateBounds.map(getAlignmentAxes);
  const xSnap = findClosestAxisSnap(
    candidateAxes.flatMap((axes) => buildHorizontalAxisPairs(draggedAxes, axes)),
    threshold
  );
  const ySnap = findClosestAxisSnap(
    candidateAxes.flatMap((axes) => buildVerticalAxisPairs(draggedAxes, axes)),
    threshold
  );

  return {
    dxAdjusted: xSnap?.delta ?? 0,
    dyAdjusted: ySnap?.delta ?? 0,
    isSnappedX: xSnap !== null,
    isSnappedY: ySnap !== null,
    axisX: xSnap?.axisValue ?? null,
    axisY: ySnap?.axisValue ?? null,
  };
}

type GapKind = 'before' | 'after' | 'between';

interface GapPair {
  a: BoundingBox;
  b: BoundingBox;
  gap: number;
}

interface GapOption {
  delta: number;
  pair: GapPair;
  kind: GapKind;
  pairIndex: number;
  distance: number;
}

function collectHorizontalGapPairs(
  proposedBounds: BoundingBox,
  candidateBounds: readonly BoundingBox[]
): GapPair[] {
  const row = candidateBounds
    .filter((candidate) => verticalOverlap(candidate, proposedBounds) > 0)
    .sort((a, b) => a.minX - b.minX);
  const pairs: GapPair[] = [];

  for (let index = 0; index < row.length - 1; index += 1) {
    const a = row[index];
    const b = row[index + 1];
    if (a.maxX <= b.minX + NUMERIC_EPSILON) {
      pairs.push({ a, b, gap: b.minX - a.maxX });
    }
  }

  return pairs;
}

function collectVerticalGapPairs(
  proposedBounds: BoundingBox,
  candidateBounds: readonly BoundingBox[]
): GapPair[] {
  const column = candidateBounds
    .filter((candidate) => horizontalOverlap(candidate, proposedBounds) > 0)
    .sort((a, b) => a.minY - b.minY);
  const pairs: GapPair[] = [];

  for (let index = 0; index < column.length - 1; index += 1) {
    const a = column[index];
    const b = column[index + 1];
    if (a.maxY <= b.minY + NUMERIC_EPSILON) {
      pairs.push({ a, b, gap: b.minY - a.maxY });
    }
  }

  return pairs;
}

function chooseGapOption(best: GapOption | null, option: GapOption, threshold: number): GapOption | null {
  if (option.distance > threshold) return best;
  if (best === null || option.distance < best.distance) return option;
  return best;
}

function buildHorizontalSpacingGuides(
  option: GapOption,
  proposedBounds: BoundingBox
): AlignmentSpacingGuide[] {
  const dragged = shiftBounds(proposedBounds, option.delta, 0);
  const crossValue = (dragged.minY + dragged.maxY) / 2;
  const draggedWidth = Math.max(0, dragged.maxX - dragged.minX);
  const equalGap =
    option.kind === 'between'
      ? Math.max(0, (option.pair.gap - draggedWidth) / 2)
      : option.pair.gap;
  const intervals: Array<{ start: number; end: number }> = [];

  if (option.kind === 'after') {
    intervals.push({ start: option.pair.a.maxX, end: option.pair.b.minX });
    intervals.push({ start: option.pair.b.maxX, end: dragged.minX });
  } else if (option.kind === 'before') {
    intervals.push({ start: dragged.maxX, end: option.pair.a.minX });
    intervals.push({ start: option.pair.a.maxX, end: option.pair.b.minX });
  } else {
    intervals.push({ start: option.pair.a.maxX, end: dragged.minX });
    intervals.push({ start: dragged.maxX, end: option.pair.b.minX });
  }

  return intervals.map((interval, index) => ({
    id: `spacing-h-${option.pairIndex}-${option.kind}-${index}`,
    orientation: 'horizontal',
    gap: equalGap,
    start: interval.start,
    end: interval.end,
    crossValue,
  }));
}

function buildVerticalSpacingGuides(
  option: GapOption,
  proposedBounds: BoundingBox
): AlignmentSpacingGuide[] {
  const dragged = shiftBounds(proposedBounds, 0, option.delta);
  const crossValue = (dragged.minX + dragged.maxX) / 2;
  const draggedHeight = Math.max(0, dragged.maxY - dragged.minY);
  const equalGap =
    option.kind === 'between'
      ? Math.max(0, (option.pair.gap - draggedHeight) / 2)
      : option.pair.gap;
  const intervals: Array<{ start: number; end: number }> = [];

  if (option.kind === 'after') {
    intervals.push({ start: option.pair.a.maxY, end: option.pair.b.minY });
    intervals.push({ start: option.pair.b.maxY, end: dragged.minY });
  } else if (option.kind === 'before') {
    intervals.push({ start: dragged.maxY, end: option.pair.a.minY });
    intervals.push({ start: option.pair.a.maxY, end: option.pair.b.minY });
  } else {
    intervals.push({ start: option.pair.a.maxY, end: dragged.minY });
    intervals.push({ start: dragged.maxY, end: option.pair.b.minY });
  }

  return intervals.map((interval, index) => ({
    id: `spacing-v-${option.pairIndex}-${option.kind}-${index}`,
    orientation: 'vertical',
    gap: equalGap,
    start: interval.start,
    end: interval.end,
    crossValue,
  }));
}

/**
 * Equal-gap / position alignment (Module 852bcd1f function L).
 *
 * Detects an existing spacing interval between two consecutive stationary
 * objects and snaps the dragged bounds so that it forms an equally spaced
 * neighbour before, after, or between the pair.
 */
export function computeEqualSpacingAlignment(
  proposedBounds: BoundingBox,
  candidateBounds: readonly BoundingBox[],
  scale: number = 1,
  options: SimpleAlignmentOptions = {}
): EqualSpacingResult {
  const safeScale = normalizeScale(scale);
  const threshold =
    (options.snapThresholdScreenPx ?? DEFAULT_SNAP_THRESHOLD_SCREEN_PX) / safeScale;

  const width = Math.max(0, proposedBounds.maxX - proposedBounds.minX);
  const height = Math.max(0, proposedBounds.maxY - proposedBounds.minY);
  const proposedCenterX = (proposedBounds.minX + proposedBounds.maxX) / 2;
  const proposedCenterY = (proposedBounds.minY + proposedBounds.maxY) / 2;

  let bestX: GapOption | null = null;
  const horizontalPairs = collectHorizontalGapPairs(proposedBounds, candidateBounds);
  for (let pairIndex = 0; pairIndex < horizontalPairs.length; pairIndex += 1) {
    const pair = horizontalPairs[pairIndex];
    if (pair.gap <= NUMERIC_EPSILON) continue;

    const afterDelta = pair.b.maxX + pair.gap - proposedBounds.minX;
    bestX = chooseGapOption(
      bestX,
      {
        delta: afterDelta,
        pair,
        kind: 'after',
        pairIndex,
        distance: Math.abs(afterDelta),
      },
      threshold
    );

    const beforeDelta = pair.a.minX - pair.gap - width - proposedBounds.minX;
    bestX = chooseGapOption(
      bestX,
      {
        delta: beforeDelta,
        pair,
        kind: 'before',
        pairIndex,
        distance: Math.abs(beforeDelta),
      },
      threshold
    );

    if (pair.gap >= width - NUMERIC_EPSILON) {
      const betweenDelta = pair.a.maxX + (pair.gap - width) / 2 - proposedBounds.minX;
      const isBetween =
        proposedCenterX > pair.a.maxX - threshold && proposedCenterX < pair.b.minX + threshold;
      if (isBetween) {
        bestX = chooseGapOption(
          bestX,
          {
            delta: betweenDelta,
            pair,
            kind: 'between',
            pairIndex,
            distance: Math.abs(betweenDelta),
          },
          threshold
        );
      }
    }
  }

  let bestY: GapOption | null = null;
  const verticalPairs = collectVerticalGapPairs(proposedBounds, candidateBounds);
  for (let pairIndex = 0; pairIndex < verticalPairs.length; pairIndex += 1) {
    const pair = verticalPairs[pairIndex];
    if (pair.gap <= NUMERIC_EPSILON) continue;

    const afterDelta = pair.b.maxY + pair.gap - proposedBounds.minY;
    bestY = chooseGapOption(
      bestY,
      {
        delta: afterDelta,
        pair,
        kind: 'after',
        pairIndex,
        distance: Math.abs(afterDelta),
      },
      threshold
    );

    const beforeDelta = pair.a.minY - pair.gap - height - proposedBounds.minY;
    bestY = chooseGapOption(
      bestY,
      {
        delta: beforeDelta,
        pair,
        kind: 'before',
        pairIndex,
        distance: Math.abs(beforeDelta),
      },
      threshold
    );

    if (pair.gap >= height - NUMERIC_EPSILON) {
      const betweenDelta = pair.a.maxY + (pair.gap - height) / 2 - proposedBounds.minY;
      const isBetween =
        proposedCenterY > pair.a.maxY - threshold && proposedCenterY < pair.b.minY + threshold;
      if (isBetween) {
        bestY = chooseGapOption(
          bestY,
          {
            delta: betweenDelta,
            pair,
            kind: 'between',
            pairIndex,
            distance: Math.abs(betweenDelta),
          },
          threshold
        );
      }
    }
  }

  const spacingGuides: AlignmentSpacingGuide[] = [];
  if (bestX !== null) {
    spacingGuides.push(...buildHorizontalSpacingGuides(bestX, proposedBounds));
  }
  if (bestY !== null) {
    spacingGuides.push(...buildVerticalSpacingGuides(bestY, proposedBounds));
  }

  return {
    dxAdjusted: bestX?.delta ?? 0,
    dyAdjusted: bestY?.delta ?? 0,
    isSnappedX: bestX !== null,
    isSnappedY: bestY !== null,
    spacingGuides,
  };
}

/**
 * Merges collinear guide lines into unified segments (Module 852bcd1f function O).
 * All lines sharing an orientation and axis value are combined into one span
 * from the smallest start to the largest end.
 */
export function mergeCollinearGuideLines(
  guideLines: readonly AlignmentGuideLine[]
): AlignmentGuideLine[] {
  const merged: AlignmentGuideLine[] = [];
  const byAxis = new Map<string, AlignmentGuideLine>();

  for (const line of guideLines) {
    const axisKey = `${line.orientation}:${Math.round(line.axisValue / COLLINEAR_AXIS_EPSILON)}`;
    const existing = byAxis.get(axisKey);

    if (existing) {
      existing.start = Math.min(existing.start, line.start);
      existing.end = Math.max(existing.end, line.end);
    } else {
      const segment: AlignmentGuideLine = {
        id: `guide-${line.orientation}-${byAxis.size}`,
        orientation: line.orientation,
        axisValue: line.axisValue,
        start: line.start,
        end: line.end,
      };
      byAxis.set(axisKey, segment);
      merged.push(segment);
    }
  }

  return merged;
}

function buildSimpleGuideLines(
  adjustedBounds: BoundingBox,
  candidateBounds: readonly BoundingBox[],
  axisX: number | null,
  axisY: number | null,
  margin: number
): AlignmentGuideLine[] {
  const lines: AlignmentGuideLine[] = [];

  if (axisX !== null) {
    const aligned = candidateBounds.filter((candidate) => {
      const axes = getAlignmentAxes(candidate);
      return (
        nearlyEqual(axes.left, axisX, COLLINEAR_AXIS_EPSILON) ||
        nearlyEqual(axes.centerX, axisX, COLLINEAR_AXIS_EPSILON) ||
        nearlyEqual(axes.right, axisX, COLLINEAR_AXIS_EPSILON)
      );
    });

    let start = adjustedBounds.minY;
    let end = adjustedBounds.maxY;
    for (const candidate of aligned) {
      start = Math.min(start, candidate.minY);
      end = Math.max(end, candidate.maxY);
    }

    lines.push({
      id: 'guide-alignment-x',
      orientation: 'vertical',
      axisValue: axisX,
      start: start - margin,
      end: end + margin,
    });
  }

  if (axisY !== null) {
    const aligned = candidateBounds.filter((candidate) => {
      const axes = getAlignmentAxes(candidate);
      return (
        nearlyEqual(axes.top, axisY, COLLINEAR_AXIS_EPSILON) ||
        nearlyEqual(axes.centerY, axisY, COLLINEAR_AXIS_EPSILON) ||
        nearlyEqual(axes.bottom, axisY, COLLINEAR_AXIS_EPSILON)
      );
    });

    let start = adjustedBounds.minX;
    let end = adjustedBounds.maxX;
    for (const candidate of aligned) {
      start = Math.min(start, candidate.minX);
      end = Math.max(end, candidate.maxX);
    }

    lines.push({
      id: 'guide-alignment-y',
      orientation: 'horizontal',
      axisValue: axisY,
      start: start - margin,
      end: end + margin,
    });
  }

  return lines;
}

function pickAxisSnap(
  simpleDelta: number,
  simpleSnapped: boolean,
  spacingDelta: number,
  spacingSnapped: boolean
): { delta: number; type: AlignmentType | null } {
  if (!simpleSnapped && !spacingSnapped) return { delta: 0, type: null };
  if (simpleSnapped && !spacingSnapped) return { delta: simpleDelta, type: 'simple' };
  if (!simpleSnapped && spacingSnapped) return { delta: spacingDelta, type: 'spacing' };

  // Simple alignment wins ties; position alignment wins only when closer.
  return Math.abs(spacingDelta) < Math.abs(simpleDelta) - NUMERIC_EPSILON
    ? { delta: spacingDelta, type: 'spacing' }
    : { delta: simpleDelta, type: 'simple' };
}

function createEmptyResult(dx: number, dy: number, isBypassed: boolean): AlignmentResult {
  return {
    dxAdjusted: dx,
    dyAdjusted: dy,
    isSnappedX: false,
    isSnappedY: false,
    snappedXAxisValue: null,
    snappedYAxisValue: null,
    alignmentTypeX: null,
    alignmentTypeY: null,
    guideLines: [],
    spacingGuides: [],
    isBypassed,
  };
}

interface AxisOutcome {
  delta: number;
  isSnapped: boolean;
  axisValue: number | null;
  type: AlignmentType | null;
  inheritedSpacingGuides: AlignmentSpacingGuide[];
}

export interface ObjectAlignmentRequest {
  /** Unshifted selection bounds at drag start. */
  selectionBounds: BoundingBox;
  unconstrainedDx: number;
  unconstrainedDy: number;
  candidateEntities: readonly CanvasEntity[];
  scale: number;
  options?: AlignmentOptions;
}

/**
 * Magnetic object alignment entry point (Module 3257753e onMoveAlignmentSnap).
 *
 * Accepts the unconstrained selection bounds and raw drag deltas, evaluates
 * nearby stationary candidates, and returns adjusted deltas plus active guide
 * lines. The previous frame's result enables the 14px break-away hysteresis.
 */
export function computeObjectAlignment({
  selectionBounds,
  unconstrainedDx,
  unconstrainedDy,
  candidateEntities,
  scale,
  options = {},
}: ObjectAlignmentRequest): AlignmentResult {
  const safeScale = normalizeScale(scale);

  if (options.bypassSnapping) {
    return createEmptyResult(unconstrainedDx, unconstrainedDy, true);
  }

  const selectedIds = options.selectedIds ?? new Set<string>();
  const candidateBounds = candidateEntities
    .filter((entity) => !selectedIds.has(entity.id))
    .map((entity) => entity.bounds);

  if (candidateBounds.length === 0) {
    return createEmptyResult(unconstrainedDx, unconstrainedDy, false);
  }

  const proposedBounds = shiftBounds(selectionBounds, unconstrainedDx, unconstrainedDy);
  const snapThresholdPx = options.snapThresholdScreenPx ?? DEFAULT_SNAP_THRESHOLD_SCREEN_PX;
  const breakThreshold =
    (options.breakThresholdScreenPx ?? DEFAULT_BREAK_THRESHOLD_SCREEN_PX) / safeScale;
  const guideMargin =
    (options.guideMarginScreenPx ?? DEFAULT_GUIDE_MARGIN_SCREEN_PX) / safeScale;

  const simple = computeSimpleAlignment(proposedBounds, candidateBounds, safeScale, {
    snapThresholdScreenPx: snapThresholdPx,
  });
  const spacing =
    options.enableEqualSpacing === false
      ? { dxAdjusted: 0, dyAdjusted: 0, isSnappedX: false, isSnappedY: false, spacingGuides: [] }
      : computeEqualSpacingAlignment(proposedBounds, candidateBounds, safeScale, {
          snapThresholdScreenPx: snapThresholdPx,
        });

  const xChoice = pickAxisSnap(
    simple.dxAdjusted,
    simple.isSnappedX,
    spacing.dxAdjusted,
    spacing.isSnappedX
  );
  const yChoice = pickAxisSnap(
    simple.dyAdjusted,
    simple.isSnappedY,
    spacing.dyAdjusted,
    spacing.isSnappedY
  );

  const previous = options.previousResult ?? null;
  const inheritX =
    previous !== null &&
    previous.isSnappedX &&
    previous.alignmentTypeX !== null &&
    Math.abs(unconstrainedDx - previous.dxAdjusted) <= breakThreshold + NUMERIC_EPSILON;
  const inheritY =
    previous !== null &&
    previous.isSnappedY &&
    previous.alignmentTypeY !== null &&
    Math.abs(unconstrainedDy - previous.dyAdjusted) <= breakThreshold + NUMERIC_EPSILON;

  const xOutcome: AxisOutcome = inheritX
    ? {
        delta: previous.dxAdjusted,
        isSnapped: true,
        axisValue: previous.snappedXAxisValue,
        type: previous.alignmentTypeX,
        inheritedSpacingGuides: previous.spacingGuides
          .filter((guide) => guide.orientation === 'horizontal')
          .map((guide) => ({ ...guide })),
      }
    : {
        delta: unconstrainedDx + xChoice.delta,
        isSnapped: xChoice.type !== null,
        axisValue: xChoice.type === 'simple' ? simple.axisX : null,
        type: xChoice.type,
        inheritedSpacingGuides: [],
      };

  const yOutcome: AxisOutcome = inheritY
    ? {
        delta: previous.dyAdjusted,
        isSnapped: true,
        axisValue: previous.snappedYAxisValue,
        type: previous.alignmentTypeY,
        inheritedSpacingGuides: previous.spacingGuides
          .filter((guide) => guide.orientation === 'vertical')
          .map((guide) => ({ ...guide })),
      }
    : {
        delta: unconstrainedDy + yChoice.delta,
        isSnapped: yChoice.type !== null,
        axisValue: yChoice.type === 'simple' ? simple.axisY : null,
        type: yChoice.type,
        inheritedSpacingGuides: [],
      };

  // Keep inherited spacing markers attached to the current final position on
  // the perpendicular axis (the snapped axis itself has not moved).
  const inheritedSpacingGuides: AlignmentSpacingGuide[] = [];
  if (inheritX && previous !== null) {
    for (const guide of xOutcome.inheritedSpacingGuides) {
      inheritedSpacingGuides.push({
        ...guide,
        crossValue: guide.crossValue + (yOutcome.delta - previous.dyAdjusted),
      });
    }
  }
  if (inheritY && previous !== null) {
    for (const guide of yOutcome.inheritedSpacingGuides) {
      inheritedSpacingGuides.push({
        ...guide,
        crossValue: guide.crossValue + (xOutcome.delta - previous.dxAdjusted),
      });
    }
  }

  const adjustedBounds = shiftBounds(selectionBounds, xOutcome.delta, yOutcome.delta);
  const guideLines = buildSimpleGuideLines(
    adjustedBounds,
    candidateBounds,
    xOutcome.type === 'simple' ? xOutcome.axisValue : null,
    yOutcome.type === 'simple' ? yOutcome.axisValue : null,
    guideMargin
  );

  const spacingGuides: AlignmentSpacingGuide[] = inheritedSpacingGuides;

  if (xOutcome.type === 'spacing' && xOutcome.inheritedSpacingGuides.length === 0) {
    spacingGuides.push(
      ...spacing.spacingGuides
        .filter((guide) => guide.orientation === 'horizontal')
        .map((guide) => ({
          ...guide,
          crossValue: guide.crossValue + (yOutcome.delta - unconstrainedDy),
        }))
    );
  }
  if (yOutcome.type === 'spacing' && yOutcome.inheritedSpacingGuides.length === 0) {
    spacingGuides.push(
      ...spacing.spacingGuides
        .filter((guide) => guide.orientation === 'vertical')
        .map((guide) => ({
          ...guide,
          crossValue: guide.crossValue + (xOutcome.delta - unconstrainedDx),
        }))
    );
  }

  return {
    dxAdjusted: xOutcome.delta,
    dyAdjusted: yOutcome.delta,
    isSnappedX: xOutcome.isSnapped,
    isSnappedY: yOutcome.isSnapped,
    snappedXAxisValue: xOutcome.type === 'simple' ? xOutcome.axisValue : null,
    snappedYAxisValue: yOutcome.type === 'simple' ? yOutcome.axisValue : null,
    alignmentTypeX: xOutcome.type,
    alignmentTypeY: yOutcome.type,
    guideLines: mergeCollinearGuideLines(guideLines),
    spacingGuides,
    isBypassed: false,
  };
}
