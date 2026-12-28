import React from 'react';
import { useCanvasSelector, canvasStore } from '../../store/canvasStore';
import { sceneStore } from '../../store/sceneStore';
import { useTheme } from '../../theme';
import {
  ZoomOutIcon,
  ZoomInIcon,
  FitToScreenIcon,
  SunIcon,
  MoonIcon,
} from '../../assets/icons';
import {
  useIsCompactHud,
  useIsPhone,
  useIsShortViewport,
} from '../../hooks/useViewport';

const ZOOM_PRESETS = [0.5, 0.75, 1, 1.25, 1.5, 2];
const MIN_ZOOM_PERCENT = 10;
const MAX_ZOOM_PERCENT = 1000;
const SLIDER_MAX_PERCENT = 400;

interface ZoomPopoverProps {
  zoomPercent: number;
  openDownward: boolean;
  onApplyZoom: (scale: number) => void;
}

const ZoomPopover: React.FC<ZoomPopoverProps> = ({ zoomPercent, openDownward, onApplyZoom }) => {
  const [zoomDraft, setZoomDraft] = React.useState(String(zoomPercent));

  React.useEffect(() => {
    setZoomDraft(String(zoomPercent));
  }, [zoomPercent]);

  const commitDraft = () => {
    const parsed = Number.parseFloat(zoomDraft);
    if (!Number.isFinite(parsed)) {
      setZoomDraft(String(zoomPercent));
      return;
    }
    const clamped = Math.max(MIN_ZOOM_PERCENT, Math.min(MAX_ZOOM_PERCENT, parsed));
    onApplyZoom(clamped / 100);
    setZoomDraft(String(Math.round(clamped)));
  };

  const presetButtonStyle: React.CSSProperties = {
    height: '26px',
    borderRadius: '6px',
    border: '1px solid var(--colorNeutralStroke2)',
    backgroundColor: 'transparent',
    color: 'var(--colorNeutralForeground1)',
    cursor: 'pointer',
    fontSize: '11px',
    fontWeight: 600,
    padding: 0,
  };

  return (
    <div
      id="wb-zoom-popover"
      role="dialog"
      aria-label="Zoom controls"
      style={{
        position: 'absolute',
        ...(openDownward
          ? { top: 'calc(100% + 10px)', bottom: 'auto' }
          : { bottom: 'calc(100% + 10px)', top: 'auto' }),
        right: 0,
        width: '232px',
        maxWidth: 'calc(100vw - 24px)',
        maxHeight: 'calc(100dvh - 150px - var(--wb-safe-top, 0px) - var(--wb-safe-bottom, 0px))',
        overflowY: 'auto',
        padding: '12px',
        borderRadius: 'var(--wb-card-border-radius, 8px)',
        backgroundColor: 'var(--wb-acrylic-background)',
        backdropFilter: 'var(--wb-acrylic-backdrop-filter)',
        WebkitBackdropFilter: 'var(--wb-acrylic-backdrop-filter)',
        border: 'var(--wb-acrylic-border)',
        boxShadow: 'var(--shadow16)',
        color: 'var(--colorNeutralForeground1)',
        zIndex: 1100,
        display: 'flex',
        flexDirection: 'column',
        gap: '10px',
        animation: 'wbMenuFadeIn 0.15s cubic-bezier(0.1, 0.9, 0.2, 1)',
      }}
    >
      <span
        style={{
          fontSize: '12px',
          fontWeight: 600,
          textTransform: 'uppercase',
          letterSpacing: '0.5px',
          color: 'var(--colorNeutralForeground3)',
        }}
      >
        Zoom
      </span>

      <input
        type="range"
        min={MIN_ZOOM_PERCENT}
        max={SLIDER_MAX_PERCENT}
        step={1}
        value={Math.min(SLIDER_MAX_PERCENT, zoomPercent)}
        aria-label="Zoom level"
        onChange={(e) => onApplyZoom(Number(e.target.value) / 100)}
        style={{ width: '100%', accentColor: 'var(--themePrimary, #0078D4)', cursor: 'pointer' }}
      />

      <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
        <input
          type="number"
          min={MIN_ZOOM_PERCENT}
          max={MAX_ZOOM_PERCENT}
          value={zoomDraft}
          aria-label="Custom zoom percentage"
          onChange={(e) => setZoomDraft(e.target.value)}
          onBlur={commitDraft}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              commitDraft();
            }
          }}
          style={{
            flex: 1,
            height: '28px',
            padding: '0 8px',
            borderRadius: '6px',
            border: '1px solid var(--colorNeutralStroke2)',
            backgroundColor: 'var(--colorNeutralBackground1)',
            color: 'var(--colorNeutralForeground1)',
            fontSize: '12px',
            fontWeight: 600,
          }}
        />
        <span style={{ fontSize: '12px', color: 'var(--colorNeutralForeground2)' }}>%</span>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '6px' }}>
        {ZOOM_PRESETS.map((preset) => (
          <button
            key={preset}
            onClick={() => onApplyZoom(preset)}
            title={`Zoom to ${Math.round(preset * 100)}%`}
            style={presetButtonStyle}
            onMouseEnter={(e) =>
              (e.currentTarget.style.backgroundColor = 'var(--colorNeutralBackground1Hover)')
            }
            onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = 'transparent')}
          >
            {Math.round(preset * 100)}%
          </button>
        ))}
      </div>

      <button
        onClick={() => onApplyZoom(1)}
        style={{
          ...presetButtonStyle,
          height: '28px',
          backgroundColor: 'var(--colorNeutralBackground1)',
        }}
        onMouseEnter={(e) =>
          (e.currentTarget.style.backgroundColor = 'var(--colorNeutralBackground1Hover)')
        }
        onMouseLeave={(e) =>
          (e.currentTarget.style.backgroundColor = 'var(--colorNeutralBackground1)')
        }
      >
        Reset to 100%
      </button>
    </div>
  );
};

export const ZoomHUD: React.FC = () => {
  const zoom = useCanvasSelector((s) => s.zoom);
  const { mode, toggleTheme } = useTheme();
  const [isZoomPopoverOpen, setIsZoomPopoverOpen] = React.useState(false);

  const isCompactHud = useIsCompactHud();
  const isPhone = useIsPhone();
  const isShortViewport = useIsShortViewport();
  const dockTopRight = isPhone && isShortViewport;

  // Outside click & Escape dismissal for the Zoom popover
  React.useEffect(() => {
    if (!isZoomPopoverOpen) return;

    function handlePointerDown(e: MouseEvent) {
      const target = e.target as Node;
      const hud = document.getElementById('wb-zoom-hud');
      const popover = document.getElementById('wb-zoom-popover');
      if (popover?.contains(target) || hud?.contains(target)) return;
      setIsZoomPopoverOpen(false);
    }

    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        setIsZoomPopoverOpen(false);
      }
    }

    window.addEventListener('pointerdown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isZoomPopoverOpen]);

  const zoomPercent = Math.round(zoom * 100);

  return (
    <nav
      id="wb-zoom-hud"
      aria-label="Zoom and Theme HUD"
      style={{
        position: 'fixed',
        ...(dockTopRight
          ? {
              top: 'calc(var(--wb-header-height, 48px) + var(--wb-safe-top, 0px) + 8px)',
              bottom: 'auto',
            }
          : {
              bottom: isCompactHud
                ? 'calc(80px + var(--wb-safe-bottom, 0px))'
                : 'calc(20px + var(--wb-safe-bottom, 0px))',
            }),
        right: isCompactHud
          ? 'calc(12px + var(--wb-safe-right, 0px))'
          : 'calc(20px + var(--wb-safe-right, 0px))',
        height: '42px',
        padding: '0 8px',
        display: 'flex',
        alignItems: 'center',
        gap: '4px',
        borderRadius: 'var(--wb-hud-pill-radius, 20px)',
        backgroundColor: 'var(--wb-acrylic-background)',
        backdropFilter: 'var(--wb-acrylic-backdrop-filter)',
        WebkitBackdropFilter: 'var(--wb-acrylic-backdrop-filter)',
        border: 'var(--wb-acrylic-border)',
        boxShadow: 'var(--wb-acrylic-shadow)',
        zIndex: 1000,
        userSelect: 'none',
      }}
    >
      {/* 1. Zoom Out */}
      <button
        onClick={() => canvasStore.zoomOut()}
        title="Zoom Out (Ctrl+-)"
        aria-label="Zoom Out"
        style={{
          width: '32px',
          height: '32px',
          borderRadius: '50%',
          border: 'none',
          backgroundColor: 'transparent',
          color: 'var(--colorNeutralForeground1)',
          cursor: 'pointer',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: 0,
          transition: 'background-color 0.12s ease',
        }}
        onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = 'var(--colorNeutralBackground1Hover)')}
        onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = 'transparent')}
      >
        <ZoomOutIcon size={18} />
      </button>

      {/* 2. Zoom Percentage Button */}
      <button
        onClick={() => setIsZoomPopoverOpen((open) => !open)}
        title="Zoom level — click to adjust"
        aria-label={`Current Zoom: ${zoomPercent}%. Open zoom controls`}
        aria-haspopup="dialog"
        aria-expanded={isZoomPopoverOpen}
        aria-controls="wb-zoom-popover"
        style={{
          minWidth: '50px',
          height: '28px',
          padding: '0 6px',
          borderRadius: '14px',
          border: 'none',
          backgroundColor: isZoomPopoverOpen
            ? 'var(--colorNeutralBackground1Hover)'
            : 'transparent',
          color: 'var(--colorNeutralForeground1)',
          cursor: 'pointer',
          fontSize: '12px',
          fontWeight: 600,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          transition: 'background-color 0.12s ease',
        }}
        onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = 'var(--colorNeutralBackground1Hover)')}
        onMouseLeave={(e) => {
          if (!isZoomPopoverOpen) e.currentTarget.style.backgroundColor = 'transparent';
        }}
      >
        <span>{zoomPercent}%</span>
      </button>

      {/* 3. Zoom In */}
      <button
        onClick={() => canvasStore.zoomIn()}
        title="Zoom In (Ctrl++)"
        aria-label="Zoom In"
        style={{
          width: '32px',
          height: '32px',
          borderRadius: '50%',
          border: 'none',
          backgroundColor: 'transparent',
          color: 'var(--colorNeutralForeground1)',
          cursor: 'pointer',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: 0,
          transition: 'background-color 0.12s ease',
        }}
        onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = 'var(--colorNeutralBackground1Hover)')}
        onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = 'transparent')}
      >
        <ZoomInIcon size={18} />
      </button>

      {/* 4. Fit to Screen */}
      <button
        onClick={() =>
          canvasStore.fitToScreen(sceneStore.getCanvasBounds(), undefined, {
            top: dockTopRight ? 104 : 56,
            right: 16,
            bottom: dockTopRight ? 72 : isCompactHud ? 132 : 84,
            left: 16,
          })
        }
        title="Fit to Screen"
        aria-label="Fit to Screen"
        style={{
          width: '32px',
          height: '32px',
          borderRadius: '50%',
          border: 'none',
          backgroundColor: 'transparent',
          color: 'var(--colorNeutralForeground1)',
          cursor: 'pointer',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: 0,
          transition: 'background-color 0.12s ease',
        }}
        onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = 'var(--colorNeutralBackground1Hover)')}
        onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = 'transparent')}
      >
        <FitToScreenIcon size={18} />
      </button>

      {/* Vertical Divider */}
      <div
        style={{
          width: '1px',
          height: '20px',
          backgroundColor: 'var(--colorNeutralStroke1)',
          margin: '0 2px',
        }}
      />

      {/* 5. Instant Light/Dark Mode Toggle */}
      <button
        onClick={toggleTheme}
        title={mode === 'Light' ? 'Switch to Dark Mode' : 'Switch to Light Mode'}
        aria-label="Toggle Light and Dark Mode"
        style={{
          width: '32px',
          height: '32px',
          borderRadius: '50%',
          border: 'none',
          backgroundColor: 'transparent',
          color: mode === 'Light' ? '#616161' : '#FBAE17',
          cursor: 'pointer',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: 0,
          transition: 'all 0.15s ease',
        }}
        onMouseEnter={(e) => {
          e.currentTarget.style.backgroundColor = 'var(--colorNeutralBackground1Hover)';
          e.currentTarget.style.transform = 'scale(1.08)';
        }}
        onMouseLeave={(e) => {
          e.currentTarget.style.backgroundColor = 'transparent';
          e.currentTarget.style.transform = 'scale(1)';
        }}
      >
        {mode === 'Light' ? <MoonIcon size={18} /> : <SunIcon size={18} />}
      </button>

      {isZoomPopoverOpen && (
        <ZoomPopover
          zoomPercent={zoomPercent}
          openDownward={dockTopRight}
          onApplyZoom={(scale) => canvasStore.setZoom(scale)}
        />
      )}
    </nav>
  );
};
