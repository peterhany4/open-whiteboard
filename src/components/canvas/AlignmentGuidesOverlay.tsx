/**
 * Open Whiteboard — Magnetic Alignment Guides SVG Overlay
 *
 * Renders the ephemeral alignment guide lines produced by `AlignmentEngine`
 * in world coordinates. Mounted inside the canvas transform group so the SVG
 * automatically follows pan and zoom.
 *
 * Visual parity (REA Module 852bcd1f): Fluent Blue guide strokes with a
 * screen-invariant 1.5px width and 4px dash rhythm, plus subtle terminal ticks.
 */

import React from 'react';
import { useCanvasStore } from '../../store/canvasStore';
import { useAlignmentGuides } from '../../store/alignmentStore';
import { useTheme } from '../../theme/ThemeProvider';

export const AlignmentGuidesOverlay: React.FC = () => {
  const { guideLines, spacingGuides } = useAlignmentGuides();
  const { camera } = useCanvasStore();
  const { isDark } = useTheme();

  if (guideLines.length === 0 && spacingGuides.length === 0) {
    return null;
  }

  const scale = Math.max(0.0001, camera.scale);
  const strokeColor = isDark ? '#2899F5' : '#0078D4';
  const strokeWidth = 1.5 / scale;
  const dash = `${4 / scale} ${4 / scale}`;
  const tickLength = 5 / scale;
  const spacingTickLength = 3 / scale;

  return (
    <svg
      id="wb-alignment-guides-overlay"
      aria-hidden="true"
      style={{
        position: 'absolute',
        top: 0,
        left: 0,
        width: '100%',
        height: '100%',
        overflow: 'visible',
        pointerEvents: 'none',
        zIndex: 640,
      }}
    >
      {guideLines.map((line) => {
        const isVertical = line.orientation === 'vertical';
        const x1 = isVertical ? line.axisValue : line.start;
        const y1 = isVertical ? line.start : line.axisValue;
        const x2 = isVertical ? line.axisValue : line.end;
        const y2 = isVertical ? line.end : line.axisValue;

        return (
          <g key={line.id}>
            <line
              x1={x1}
              y1={y1}
              x2={x2}
              y2={y2}
              stroke={strokeColor}
              strokeWidth={strokeWidth}
              strokeDasharray={dash}
              strokeLinecap="round"
              opacity={0.85}
            />

            {/* Terminal tick marks at both ends of the guide */}
            {isVertical ? (
              <>
                <line
                  x1={line.axisValue - tickLength}
                  y1={line.start}
                  x2={line.axisValue + tickLength}
                  y2={line.start}
                  stroke={strokeColor}
                  strokeWidth={strokeWidth}
                  strokeLinecap="round"
                  opacity={0.9}
                />
                <line
                  x1={line.axisValue - tickLength}
                  y1={line.end}
                  x2={line.axisValue + tickLength}
                  y2={line.end}
                  stroke={strokeColor}
                  strokeWidth={strokeWidth}
                  strokeLinecap="round"
                  opacity={0.9}
                />
              </>
            ) : (
              <>
                <line
                  x1={line.start}
                  y1={line.axisValue - tickLength}
                  x2={line.start}
                  y2={line.axisValue + tickLength}
                  stroke={strokeColor}
                  strokeWidth={strokeWidth}
                  strokeLinecap="round"
                  opacity={0.9}
                />
                <line
                  x1={line.end}
                  y1={line.axisValue - tickLength}
                  x2={line.end}
                  y2={line.axisValue + tickLength}
                  stroke={strokeColor}
                  strokeWidth={strokeWidth}
                  strokeLinecap="round"
                  opacity={0.9}
                />
              </>
            )}
          </g>
        );
      })}

      {/* Equal-spacing distance markers */}
      {spacingGuides.map((guide) => {
        const isVertical = guide.orientation === 'vertical';
        const x1 = isVertical ? guide.crossValue : guide.start;
        const y1 = isVertical ? guide.start : guide.crossValue;
        const x2 = isVertical ? guide.crossValue : guide.end;
        const y2 = isVertical ? guide.end : guide.crossValue;

        return (
          <g key={guide.id}>
            <line
              x1={x1}
              y1={y1}
              x2={x2}
              y2={y2}
              stroke={strokeColor}
              strokeWidth={strokeWidth}
              strokeDasharray={`${2 / scale} ${3 / scale}`}
              strokeLinecap="round"
              opacity={0.7}
            />
            {isVertical ? (
              <>
                <line
                  x1={guide.crossValue - spacingTickLength}
                  y1={guide.start}
                  x2={guide.crossValue + spacingTickLength}
                  y2={guide.start}
                  stroke={strokeColor}
                  strokeWidth={strokeWidth}
                  opacity={0.8}
                />
                <line
                  x1={guide.crossValue - spacingTickLength}
                  y1={guide.end}
                  x2={guide.crossValue + spacingTickLength}
                  y2={guide.end}
                  stroke={strokeColor}
                  strokeWidth={strokeWidth}
                  opacity={0.8}
                />
              </>
            ) : (
              <>
                <line
                  x1={guide.start}
                  y1={guide.crossValue - spacingTickLength}
                  x2={guide.start}
                  y2={guide.crossValue + spacingTickLength}
                  stroke={strokeColor}
                  strokeWidth={strokeWidth}
                  opacity={0.8}
                />
                <line
                  x1={guide.end}
                  y1={guide.crossValue - spacingTickLength}
                  x2={guide.end}
                  y2={guide.crossValue + spacingTickLength}
                  stroke={strokeColor}
                  strokeWidth={strokeWidth}
                  opacity={0.8}
                />
              </>
            )}
          </g>
        );
      })}
    </svg>
  );
};
