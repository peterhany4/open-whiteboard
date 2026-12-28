import React, { memo, useMemo } from 'react';
import type {
  CanvasEntity,
  InkStrokeEntity,
} from './sceneGraph';

interface CanvasEntitiesProps {
  entities: CanvasEntity[];
}

import { penTool } from '../tools/PenTool';
import { useTheme } from '../theme/ThemeProvider';
import {
  EFFECT_GRADIENT_STOPS,
  calculateStrokeGradientCoords,
  getEffectGradientId,
  getEffectGradientPaint,
  isStrokeEffect,
} from './effectGradients';
import type { StrokeEffect } from './effectGradients';

const RenderStroke: React.FC<{
  stroke: InkStrokeEntity;
  isDark?: boolean;
  effectGradientIds: ReadonlySet<string>;
}> = memo(({ stroke, isDark = false, effectGradientIds }) => {
  const isHighlighter = stroke.tool === 'highlighter' || stroke.isHighlighter;
  // Milestone 29.2: Render variable-width outline ribbon for graphic tablets
  const { outlineD, pathD, startArrow, endArrow } = useMemo(() => {
    const computedOutlineD = !isHighlighter
      ? penTool.generateStrokeOutline(stroke.points, stroke.width)
      : '';
    return {
      outlineD: computedOutlineD,
      pathD: computedOutlineD ? '' : penTool.generateSmoothPath(stroke.points),
      startArrow: stroke.arrowStart
        ? penTool.getArrowHeadForStart(stroke.points, stroke.width)
        : null,
      endArrow: stroke.arrowEnd
        ? penTool.getArrowHeadForEnd(stroke.points, stroke.width)
        : null,
    };
  }, [stroke.points, stroke.width, isHighlighter, stroke.arrowStart, stroke.arrowEnd]);

  // Milestone 39: each effect stroke paints with its own anchored gradient.
  const strokeColor = getEffectGradientPaint(stroke, effectGradientIds);

  return (
    <g id={`stroke-${stroke.id}`}>
      {outlineD ? (
        <path
          d={outlineD}
          fill={strokeColor}
          stroke="none"
          opacity={1.0}
        />
      ) : (
        <path
          d={pathD}
          fill="none"
          stroke={strokeColor}
          strokeWidth={stroke.width}
          strokeLinecap={isHighlighter ? 'square' : 'round'}
          strokeLinejoin={isHighlighter ? 'bevel' : 'round'}
          opacity={isHighlighter ? (isDark ? 0.55 : 0.38) : 1.0}
          style={{
            mixBlendMode: isHighlighter ? (isDark ? 'screen' : 'multiply') : 'normal',
          }}
        />
      )}
      {startArrow && (
        <polyline
          points={`${startArrow.wing1.x},${startArrow.wing1.y} ${startArrow.tip.x},${startArrow.tip.y} ${startArrow.wing2.x},${startArrow.wing2.y}`}
          fill="none"
          stroke={strokeColor}
          strokeWidth={stroke.width}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      )}
      {endArrow && (
        <polyline
          points={`${endArrow.wing1.x},${endArrow.wing1.y} ${endArrow.tip.x},${endArrow.tip.y} ${endArrow.wing2.x},${endArrow.wing2.y}`}
          fill="none"
          stroke={strokeColor}
          strokeWidth={stroke.width}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      )}
    </g>
  );
});
RenderStroke.displayName = 'RenderStroke';

import { StickyNoteWidget } from '../components/canvas/StickyNoteWidget';
import { NoteGridWidget } from '../components/canvas/NoteGridWidget';
import { TextBoxWidget } from '../components/canvas/TextBoxWidget';
import { ShapeWidget } from '../components/canvas/ShapeWidget';
import { ReactionWidget } from '../components/canvas/ReactionWidget';
import { ImageWidget } from '../components/canvas/ImageWidget';
import { PDFDocumentWidget } from '../components/canvas/PDFDocumentWidget';

export const CanvasEntities: React.FC<CanvasEntitiesProps> = memo(({ entities }) => {
  const { isDark } = useTheme();
  // Partition and sort visible entities once per entities reference change.
  const {
    highlighterStrokes,
    penStrokes,
    otherEntities,
    effectStrokes,
    effectGradientIds,
  } = useMemo(() => {
    const highlighterStrokes: InkStrokeEntity[] = [];
    const penStrokes: InkStrokeEntity[] = [];
    const otherEntities: CanvasEntity[] = [];
    const effectStrokes: (InkStrokeEntity & { effect: StrokeEffect })[] = [];
    const effectGradientIds = new Set<string>();

    for (const entity of entities) {
      if (entity.type === 'stroke') {
        const stroke = entity as InkStrokeEntity;
        if (isStrokeEffect(stroke.effect)) {
          effectStrokes.push(stroke as InkStrokeEntity & { effect: StrokeEffect });
          effectGradientIds.add(getEffectGradientId(stroke.id));
        }
        if (stroke.isHighlighter || stroke.tool === 'highlighter') {
          highlighterStrokes.push(stroke);
        } else {
          penStrokes.push(stroke);
        }
      } else {
        otherEntities.push(entity);
      }
    }

    // Sort otherEntities by zIndex so locked images/documents (zIndex: 50) render first, then unlocked items
    otherEntities.sort((a, b) => (a.zIndex || 100) - (b.zIndex || 100));
    penStrokes.sort((a, b) => (a.zIndex || 200) - (b.zIndex || 200));

    return {
      highlighterStrokes,
      penStrokes,
      otherEntities,
      effectStrokes,
      effectGradientIds,
    };
  }, [entities]);

  return (
    <>
      {/* Per-Stroke Effect Gradient Defs (Milestone 39) */}
      {effectStrokes.length > 0 && (
        <svg
          id="wb-effect-defs"
          style={{
            position: 'absolute',
            top: 0,
            left: 0,
            width: 0,
            height: 0,
            overflow: 'hidden',
            pointerEvents: 'none',
          }}
          aria-hidden="true"
        >
          <defs>
            {effectStrokes.map((stroke) => {
              const coords = calculateStrokeGradientCoords(stroke);
              return (
                <linearGradient
                  key={coords.id}
                  id={coords.id}
                  gradientUnits="userSpaceOnUse"
                  x1={coords.x1}
                  y1={coords.y1}
                  x2={coords.x2}
                  y2={coords.y2}
                  spreadMethod="repeat"
                >
                  {EFFECT_GRADIENT_STOPS[stroke.effect].map((stop) => (
                    <stop
                      key={stop.offset}
                      offset={`${stop.offset * 100}%`}
                      stopColor={stop.color}
                    />
                  ))}
                </linearGradient>
              );
            })}
          </defs>
        </svg>
      )}

      {/* 1. Background Vector Highlighter Layer (Rendered beneath text widgets, zIndex: 90) */}
      {highlighterStrokes.length > 0 && (
        <svg
          id="highlighterLayerSvg"
          style={{
            position: 'absolute',
            top: 0,
            left: 0,
            width: '100%',
            height: '100%',
            overflow: 'visible',
            pointerEvents: 'none',
            zIndex: 90,
            mixBlendMode: isDark ? 'screen' : 'multiply',
          }}
        >
          {highlighterStrokes.map((stroke) => (
            <RenderStroke
              key={stroke.id}
              stroke={stroke}
              isDark={isDark}
              effectGradientIds={effectGradientIds}
            />
          ))}
        </svg>
      )}

      {/* 2. DOM Elements (Locked images, documents, shapes, sticky notes, note grids, text, reactions) */}
      {otherEntities.map((entity) => {
        switch (entity.type) {
          case 'note':
            return <StickyNoteWidget key={entity.id} note={entity} />;
          case 'noteGrid':
            return <NoteGridWidget key={entity.id} noteGrid={entity} />;
          case 'text':
            return <TextBoxWidget key={entity.id} textEntity={entity} />;
          case 'shape':
            return <ShapeWidget key={entity.id} shape={entity} />;
          case 'reaction':
            return <ReactionWidget key={entity.id} reaction={entity} />;
          case 'image':
            return <ImageWidget key={entity.id} image={entity} />;
          case 'pdf_document':
            return <PDFDocumentWidget key={entity.id} document={entity} />;
          default:
            return null;
        }
      })}

      {/* 3. Foreground Vector Pen Layer (Pen strokes, zIndex: 200 above widgets) */}
      {penStrokes.length > 0 && (
        <svg
          id="inkLayerSvg"
          style={{
            position: 'absolute',
            top: 0,
            left: 0,
            width: '100%',
            height: '100%',
            overflow: 'visible',
            pointerEvents: 'none',
            zIndex: 200,
          }}
        >
          {penStrokes.map((stroke) => (
            <RenderStroke
              key={stroke.id}
              stroke={stroke}
              isDark={isDark}
              effectGradientIds={effectGradientIds}
            />
          ))}
        </svg>
      )}
    </>
  );
});
CanvasEntities.displayName = 'CanvasEntities';
