import type { CanvasEntity } from './sceneGraph';

/**
 * Structurally clones a canvas entity's mutable geometry and nested arrays
 * while keeping heavy immutable payloads (`pdfData`, `src`) shared by reference.
 * Avoids synchronous base64 serialization on drag/transform pointerdown.
 */
export function cloneEntitySnapshot<T extends CanvasEntity>(entity: T): T {
  const bounds = { ...entity.bounds };

  switch (entity.type) {
    case 'stroke':
      return {
        ...entity,
        bounds,
        points: entity.points.map((point) => ({ ...point })),
      };
    case 'note':
      return {
        ...entity,
        bounds,
        ...(entity.reactions ? { reactions: [...entity.reactions] } : {}),
      };
    case 'noteGrid':
      return {
        ...entity,
        bounds,
        notes: entity.notes.map((item) => ({
          ...item,
          ...(item.reactions ? { reactions: [...item.reactions] } : {}),
        })),
      };
    case 'text':
    case 'shape':
    case 'reaction':
    case 'image':
    case 'pdf_document':
    default:
      return {
        ...entity,
        bounds,
      };
  }
}

export function cloneEntitySnapshots(entities: CanvasEntity[]): CanvasEntity[] {
  return entities.map((entity) => cloneEntitySnapshot(entity));
}
