/**
 * Open Whiteboard — Per-Stroke Rainbow & Galaxy Gradient Geometry
 *
 * Reverse-Engineered from REA Evidence:
 * - Module 917068 (`ensurePattern`): effect paint is anchored to the stroke's
 *   own `beginPoint` instead of a global world origin.
 * - Module 133066: canonical Rainbow / Galaxy fallback colors.
 *
 * Every effect stroke owns a deterministic phase and a compact diagonal period
 * (L = 100 world px at 45°). Because the gradient lives in user space, its
 * colors stay locked to the stroke while the camera pans or zooms, and the
 * anchor translates in lockstep with `points[0]`.
 */

import type { InkStrokeEntity } from './sceneGraph';

export type StrokeEffect = 'rainbow' | 'galaxy';

export interface EffectGradientStop {
  readonly offset: number;
  readonly color: string;
}

export interface StrokeGradientCoords {
  readonly id: string;
  readonly x1: number;
  readonly y1: number;
  readonly x2: number;
  readonly y2: number;
  readonly phase: number;
}

export interface StrokeGradientSource {
  readonly id: string;
  readonly points?: ReadonlyArray<{ readonly x: number; readonly y: number }>;
}

export interface EffectStrokeSource extends StrokeGradientSource {
  readonly effect?: StrokeEffect;
}

/** World-space length of one full color cycle along the 45° gradient axis. */
export const EFFECT_GRADIENT_PERIOD = 100;

/** Component length of the period vector: 100 / √2 ≈ 70.7107 world px. */
export const EFFECT_GRADIENT_DIAGONAL = EFFECT_GRADIENT_PERIOD / Math.SQRT2;

/**
 * Authentic Fluent effect palettes. The first and last stops intentionally
 * match so `spreadMethod="repeat"` wraps without a visible seam.
 */
export const EFFECT_GRADIENT_STOPS: Record<StrokeEffect, readonly EffectGradientStop[]> = {
  rainbow: [
    { offset: 0, color: '#E71224' },
    { offset: 0.17, color: '#F36323' },
    { offset: 0.34, color: '#FED430' },
    { offset: 0.51, color: '#02A556' },
    { offset: 0.68, color: '#0069BF' },
    { offset: 0.85, color: '#914BB8' },
    { offset: 1, color: '#E71224' },
  ],
  galaxy: [
    { offset: 0, color: '#230735' },
    { offset: 0.25, color: '#591782' },
    { offset: 0.5, color: '#AD217B' },
    { offset: 0.75, color: '#3AB0FF' },
    { offset: 0.9, color: '#FFD93D' },
    { offset: 1, color: '#230735' },
  ],
};

/** Module 133066 fallback colors used when a paint server is unavailable. */
export const EFFECT_FALLBACK_COLORS: Record<StrokeEffect, string> = {
  rainbow: '#FF4E00',
  galaxy: '#AE198D',
};

const PHASE_HASH_MODULUS = 1_000_003;
const PHASE_BUCKET_COUNT = 1_000;

export function isStrokeEffect(value: string | undefined): value is StrokeEffect {
  return value === 'rainbow' || value === 'galaxy';
}

/**
 * Deterministic string hash from Plan.md:
 * hash(id) = Σ charCodeAt(k) × 31^(len - 1 - k) mod 1000003
 */
export function hashStrokeId(id: string): number {
  let hash = 0;
  for (let index = 0; index < id.length; index += 1) {
    hash = (hash * 31 + id.charCodeAt(index)) % PHASE_HASH_MODULUS;
  }
  return hash;
}

/** Per-stroke phase φ ∈ [0, 1) used to vary the starting hue. */
export function getStrokeEffectPhase(id: string): number {
  return (hashStrokeId(id) % PHASE_BUCKET_COUNT) / PHASE_BUCKET_COUNT;
}

export function getEffectGradientId(strokeId: string): string {
  // Stroke IDs are internal, but boards can be reopened from disk. Strip any
  // character that could break an SVG id attribute or url(#…) reference.
  const safeStrokeId = strokeId.replace(/[^A-Za-z0-9_-]/g, '_');
  return `wb-effect-${safeStrokeId}`;
}

/**
 * Resolves the paint for an effect stroke. If the matching gradient definition
 * is not mounted, the authentic Module 133066 fallback color is used instead of
 * dropping the stroke entirely.
 */
export function getEffectGradientPaint(
  stroke: Pick<InkStrokeEntity, 'id' | 'effect' | 'color'>,
  availableGradientIds: ReadonlySet<string>
): string {
  if (!isStrokeEffect(stroke.effect)) return stroke.color;

  const gradientId = getEffectGradientId(stroke.id);
  return availableGradientIds.has(gradientId)
    ? `url(#${gradientId})`
    : EFFECT_FALLBACK_COLORS[stroke.effect];
}

/**
 * Anchors the gradient to `stroke.points[0]`, advances it by the deterministic
 * phase, and spans exactly one 100 px diagonal period. Works without ever
 * inspecting stroke extents, so vertical lines and single-point dots always
 * keep a non-zero gradient vector.
 */
export function calculateStrokeGradientCoords(stroke: StrokeGradientSource): StrokeGradientCoords {
  const start = stroke.points?.[0] ?? { x: 0, y: 0 };
  const phase = getStrokeEffectPhase(stroke.id);
  const phaseOffset = phase * EFFECT_GRADIENT_DIAGONAL;
  const x1 = start.x + phaseOffset;
  const y1 = start.y + phaseOffset;

  return {
    id: getEffectGradientId(stroke.id),
    x1,
    y1,
    x2: x1 + EFFECT_GRADIENT_DIAGONAL,
    y2: y1 + EFFECT_GRADIENT_DIAGONAL,
    phase,
  };
}

/**
 * Serializes standalone SVG `<defs>` for every effect stroke in a board.
 * Used by the vector export engine so exported files share the exact same
 * anchoring, phase, and seamless stop wrapping as the live canvas.
 */
export function buildEffectGradientSvgDefs(strokes: readonly EffectStrokeSource[]): string {
  const gradients = strokes
    .filter(
      (stroke): stroke is EffectStrokeSource & { effect: StrokeEffect } =>
        isStrokeEffect(stroke.effect)
    )
    .map(serializeEffectGradient);

  return gradients.length > 0 ? `<defs>${gradients.join('')}</defs>` : '';
}

function serializeEffectGradient(
  stroke: EffectStrokeSource & { effect: StrokeEffect }
): string {
  const coords = calculateStrokeGradientCoords(stroke);
  const stops = EFFECT_GRADIENT_STOPS[stroke.effect]
    .map((stop) => `<stop offset="${stop.offset * 100}%" stop-color="${stop.color}" />`)
    .join('');

  return (
    `<linearGradient id="${coords.id}" gradientUnits="userSpaceOnUse" ` +
    `x1="${coords.x1}" y1="${coords.y1}" x2="${coords.x2}" y2="${coords.y2}" ` +
    `spreadMethod="repeat">${stops}</linearGradient>`
  );
}
