import React, { useEffect, useRef, useState, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { inkingStore, useInkingStore } from '../../store/inkingStore';
import type { EraserMode } from '../../store/inkingStore';
import { DeleteIcon, CheckmarkIcon } from '../../assets/icons';
import { selectionStore } from '../../store/selectionStore';
import { sceneStore } from '../../store/sceneStore';
import { boardStore } from '../../store/boardStore';
import { toastStore } from '../../store/toastStore';
import { canvasStore } from '../../store/canvasStore';
import { clampPopoverBox } from '../../hooks/useViewport';

interface EraserPopoverProps {
  onClose: () => void;
}

export const EraserPopover: React.FC<EraserPopoverProps> = ({ onClose }) => {
  const popoverRef = useRef<HTMLDivElement>(null);
  const { eraser } = useInkingStore();

  // Milestone 30.1: Dynamic anchor positioning & viewport bounds clamping
  const [anchorPos, setAnchorPos] = useState<{ left: number; bottom: number } | null>(null);
  const [shiftX, setShiftX] = useState(0);

  const updatePosition = useCallback(() => {
    const el = document.getElementById('wb-tool-eraser');
    if (!el) return;
    const rect = el.getBoundingClientRect();
    setAnchorPos({
      left: rect.left + rect.width / 2,
      bottom: window.innerHeight - rect.top + 14,
    });
  }, []);

  useEffect(() => {
    updatePosition();
    window.addEventListener('resize', updatePosition);
    window.visualViewport?.addEventListener('resize', updatePosition);
    const ribbonEl = document.getElementById('whiteboard-ink-toolbar');
    if (ribbonEl) {
      ribbonEl.addEventListener('scroll', updatePosition, { passive: true });
    }
    return () => {
      window.removeEventListener('resize', updatePosition);
      window.visualViewport?.removeEventListener('resize', updatePosition);
      if (ribbonEl) {
        ribbonEl.removeEventListener('scroll', updatePosition);
      }
    };
  }, [updatePosition]);

  useEffect(() => {
    if (!popoverRef.current || !anchorPos) return;
    const popoverWidth = popoverRef.current.offsetWidth || 210;
    setShiftX(clampPopoverBox(anchorPos.left, popoverWidth, window.innerWidth, 12));
  }, [anchorPos]);

  useEffect(() => {
    function handlePointerDown(e: MouseEvent) {
      if (popoverRef.current && !popoverRef.current.contains(e.target as Node)) {
        const eraserBtn = document.getElementById('wb-tool-eraser');
        if (eraserBtn && eraserBtn.contains(e.target as Node)) {
          return;
        }
        onClose();
      }
    }
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        onClose();
      }
    }
    window.addEventListener('pointerdown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [onClose]);

  const handleSelectMode = (mode: EraserMode) => {
    inkingStore.setEraserMode(mode);
  };

  const handleClearCanvas = () => {
    // 1. Clear any active lasso or item selection
    selectionStore.clearSelection();

    const entityCount = sceneStore.getEntityCount();

    // 2. Clear canvas entities with undoable history tracking if entities exist
    if (entityCount > 0) {
      sceneStore.clearEntities(true);

      // 3. Immediately persist cleared board state to storage
      boardStore.flushSave().catch((err) =>
        console.error('[EraserPopover] Failed to flush save after clearing canvas:', err)
      );

      // 4. Trigger Fluent feedback toast with interactive Undo button
      toastStore.show({
        message: 'Canvas Cleared — Press Ctrl+Z to undo',
        actionLabel: 'Undo',
        onAction: () => {
          canvasStore.triggerUndo();
        },
        durationMs: 4500,
      });
    }

    // 5. Close popover
    inkingStore.closePopover();
    onClose();
  };

  return createPortal(
    <div
      ref={popoverRef}
      className="wb-eraser-popover"
      style={{
        position: 'fixed',
        bottom: `${anchorPos?.bottom ?? 80}px`,
        left: `${anchorPos?.left ?? (typeof window !== 'undefined' ? window.innerWidth / 2 : 200)}px`,
        transform: `translateX(calc(-50% + ${shiftX}px))`,
        width: '210px',
        maxWidth: 'calc(100vw - 24px)',
        maxHeight: 'calc(100dvh - 96px - var(--wb-safe-top, 0px) - var(--wb-safe-bottom, 0px))',
        overflowY: 'auto',
        padding: '10px',
        borderRadius: 'var(--wb-card-border-radius, 8px)',
        backgroundColor: 'var(--wb-acrylic-background)',
        backdropFilter: 'var(--wb-acrylic-backdrop-filter)',
        WebkitBackdropFilter: 'var(--wb-acrylic-backdrop-filter)',
        border: 'var(--wb-acrylic-border)',
        boxShadow: 'var(--shadow16, 0 8px 16px rgba(0,0,0,0.14))',
        color: 'var(--colorNeutralForeground1)',
        zIndex: 1050,
        userSelect: 'none',
        display: 'flex',
        flexDirection: 'column',
        gap: '6px',
        animation: 'wbPortalPopoverFadeIn 0.15s cubic-bezier(0.1, 0.9, 0.2, 1)',
      }}
      role="dialog"
      aria-label="Eraser Options"
    >
      {/* Downward pointer notch */}
      <div
        style={{
          position: 'absolute',
          bottom: '-6px',
          left: '50%',
          transform: `translateX(calc(-50% - ${shiftX}px)) rotate(45deg)`,
          width: '12px',
          height: '12px',
          backgroundColor: 'var(--colorNeutralBackground1)',
          borderRight: 'var(--wb-acrylic-border)',
          borderBottom: 'var(--wb-acrylic-border)',
          pointerEvents: 'none',
        }}
      />

      <span
        style={{
          fontSize: '11px',
          fontWeight: 600,
          textTransform: 'uppercase',
          letterSpacing: '0.5px',
          color: 'var(--colorNeutralForeground3)',
          padding: '2px 4px',
        }}
      >
        Eraser Mode
      </span>

      {/* 1. Point Eraser Option */}
      <button
        onClick={() => handleSelectMode('PointEraser')}
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '8px 10px',
          borderRadius: '6px',
          border: 'none',
          backgroundColor:
            eraser.mode === 'PointEraser'
              ? 'var(--colorNeutralBackground1Hover)'
              : 'transparent',
          color: 'var(--colorNeutralForeground1)',
          cursor: 'pointer',
          textAlign: 'left',
          fontSize: '13px',
          fontWeight: eraser.mode === 'PointEraser' ? 600 : 400,
          transition: 'all 0.12s ease',
        }}
        onMouseEnter={(e) => {
          if (eraser.mode !== 'PointEraser') {
            e.currentTarget.style.backgroundColor = 'var(--colorNeutralBackground2)';
          }
        }}
        onMouseLeave={(e) => {
          if (eraser.mode !== 'PointEraser') {
            e.currentTarget.style.backgroundColor = 'transparent';
          }
        }}
      >
        <span>Partial / Point erase</span>
        {eraser.mode === 'PointEraser' && (
          <CheckmarkIcon size={16} color="var(--themePrimary)" />
        )}
      </button>

      {/* 2. Stroke Eraser Option */}
      <button
        onClick={() => handleSelectMode('StrokeEraser')}
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '8px 10px',
          borderRadius: '6px',
          border: 'none',
          backgroundColor:
            eraser.mode === 'StrokeEraser'
              ? 'var(--colorNeutralBackground1Hover)'
              : 'transparent',
          color: 'var(--colorNeutralForeground1)',
          cursor: 'pointer',
          textAlign: 'left',
          fontSize: '13px',
          fontWeight: eraser.mode === 'StrokeEraser' ? 600 : 400,
          transition: 'all 0.12s ease',
        }}
        onMouseEnter={(e) => {
          if (eraser.mode !== 'StrokeEraser') {
            e.currentTarget.style.backgroundColor = 'var(--colorNeutralBackground2)';
          }
        }}
        onMouseLeave={(e) => {
          if (eraser.mode !== 'StrokeEraser') {
            e.currentTarget.style.backgroundColor = 'transparent';
          }
        }}
      >
        <span>Erase entire stroke</span>
        {eraser.mode === 'StrokeEraser' && (
          <CheckmarkIcon size={16} color="var(--themePrimary)" />
        )}
      </button>

      {/* Divider */}
      <div
        style={{
          height: '1px',
          backgroundColor: 'var(--colorNeutralStroke1)',
          margin: '4px 0',
        }}
      />

      {/* 3. Clear Board / Canvas Button */}
      <button
        onClick={handleClearCanvas}
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '8px',
          padding: '8px 10px',
          borderRadius: '6px',
          border: 'none',
          backgroundColor: 'transparent',
          color: 'var(--colorNeutralForeground1)',
          cursor: 'pointer',
          textAlign: 'left',
          fontSize: '13px',
          fontWeight: 500,
          transition: 'all 0.15s ease',
        }}
        onMouseEnter={(e) => {
          e.currentTarget.style.backgroundColor = 'rgba(231, 18, 36, 0.12)';
          e.currentTarget.style.color = '#E71224';
        }}
        onMouseLeave={(e) => {
          e.currentTarget.style.backgroundColor = 'transparent';
          e.currentTarget.style.color = 'var(--colorNeutralForeground1)';
        }}
      >
        <DeleteIcon size={16} color="currentColor" />
        <span>Clear canvas</span>
      </button>
    </div>,
    document.body
  );
};
