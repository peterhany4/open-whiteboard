import React, { useState, useRef, useEffect } from 'react';
import { useCanvasSelector, canvasStore } from '../../store/canvasStore';
import { useTheme } from '../../theme';
import {
  UndoIcon,
  RedoIcon,
  SettingsIcon,
  ShapesIcon,
  SunIcon,
  MoonIcon,
  ExportIcon,
  ChevronDownIcon,
  ChevronLeftIcon,
  DocumentPDFIcon,
  ImageIcon,
  HandIcon,
} from '../../assets/icons';
import type { GridPatternType } from '../../canvas/grid';
import { ExportEngine } from '../../tools/ExportEngine';
import { useBoardSelector, boardStore } from '../../store/boardStore';
import { sceneStore } from '../../store/sceneStore';
import { inkingStore, useInkingSelector } from '../../store/inkingStore';
import { shortcutEngine } from '../../tools/ShortcutEngine';
import { WindowControls } from '../electron/WindowControls';

// Static reference data: the catalog never changes at runtime.
const SHORTCUT_CATALOG = shortcutEngine.getShortcutCatalog();

export const TopBar: React.FC = () => {
  const boardTitle = useCanvasSelector((s) => s.boardTitle);
  const canUndo = useCanvasSelector((s) => s.canUndo);
  const canRedo = useCanvasSelector((s) => s.canRedo);
  const isSettingsOpen = useCanvasSelector((s) => s.isSettingsOpen);
  const gridPattern = useCanvasSelector((s) => s.gridPattern);
  const isEnhanceInkedShapesEnabled = useCanvasSelector((s) => s.isEnhanceInkedShapesEnabled);
  const isObjectSnappingEnabled = useCanvasSelector((s) => s.isObjectSnappingEnabled);
  const isSaving = useBoardSelector((s) => s.isSaving);
  const inkWithTouch = useInkingSelector((s) => s.inkWithTouch);
  const { mode, toggleTheme } = useTheme();

  const [isEditingTitle, setIsEditingTitle] = useState(false);
  const [titleInput, setTitleInput] = useState(boardTitle);
  const [isExportOpen, setIsExportOpen] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [isShortcutsOpen, setIsShortcutsOpen] = useState(false);

  // Milestone 29.4: Mobile responsive breakpoint (<640px)
  const [isMobile, setIsMobile] = useState(
    typeof window !== 'undefined' ? window.innerWidth < 640 : false
  );

  useEffect(() => {
    function handleResize() {
      setIsMobile(window.innerWidth < 640);
    }
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);
  const titleInputRef = useRef<HTMLInputElement>(null);
  const settingsRef = useRef<HTMLDivElement>(null);
  const exportRef = useRef<HTMLDivElement>(null);
  const shortcutsRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setTitleInput(boardTitle);
  }, [boardTitle]);

  useEffect(() => {
    if (isEditingTitle && titleInputRef.current) {
      titleInputRef.current.focus();
      titleInputRef.current.select();
    }
  }, [isEditingTitle]);

  // Outside click to close settings
  useEffect(() => {
    function handlePointerDown(e: MouseEvent) {
      if (settingsRef.current && !settingsRef.current.contains(e.target as Node)) {
        canvasStore.closeSettings();
      }
    }
    if (isSettingsOpen) {
      window.addEventListener('pointerdown', handlePointerDown);
    }
    return () => window.removeEventListener('pointerdown', handlePointerDown);
  }, [isSettingsOpen]);

  // Outside click to close export dropdown
  useEffect(() => {
    function handlePointerDown(e: MouseEvent) {
      if (exportRef.current && !exportRef.current.contains(e.target as Node)) {
        setIsExportOpen(false);
      }
    }
    if (isExportOpen) {
      window.addEventListener('pointerdown', handlePointerDown);
    }
    return () => window.removeEventListener('pointerdown', handlePointerDown);
  }, [isExportOpen]);

  // Outside click & Escape dismissal for the Keyboard Shortcuts guide
  useEffect(() => {
    if (!isShortcutsOpen) return;

    function handlePointerDown(e: MouseEvent) {
      if (shortcutsRef.current && !shortcutsRef.current.contains(e.target as Node)) {
        setIsShortcutsOpen(false);
      }
    }

    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        setIsShortcutsOpen(false);
      }
    }

    window.addEventListener('pointerdown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isShortcutsOpen]);

  const handleExportPng = async (scale: number) => {
    setIsExporting(true);
    setIsExportOpen(false);
    try {
      await ExportEngine.exportToPng({ scale, boardTitle });
    } catch (err) {
      console.error('[TopBar] Export PNG error:', err);
    } finally {
      setIsExporting(false);
    }
  };

  const handleExportSvg = () => {
    setIsExportOpen(false);
    try {
      ExportEngine.exportToSvg({ boardTitle });
    } catch (err) {
      console.error('[TopBar] Export SVG error:', err);
    }
  };

  const handleExportPdf = async () => {
    setIsExporting(true);
    setIsExportOpen(false);
    try {
      await ExportEngine.exportToPdf({ boardTitle });
    } catch (err) {
      console.error('[TopBar] Export PDF error:', err);
    } finally {
      setIsExporting(false);
    }
  };

  const handleSaveWhiteboardFile = async () => {
    setIsExportOpen(false);
    const canvasData = {
      entities: sceneStore.serializeEntities(),
      gridPattern,
    };
    const bundle = {
      version: 1,
      format: 'Open Whiteboard Bundle',
      title: boardTitle || 'Untitled Whiteboard',
      createdAt: new Date().toISOString(),
      canvasData,
    };
    const content = JSON.stringify(bundle, null, 2);

    if (typeof window !== 'undefined' && window.electronAPI) {
      await window.electronAPI.saveWhiteboard(boardTitle || 'Whiteboard', content);
    } else {
      const blob = new Blob([content], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${boardTitle || 'Whiteboard'}.whiteboard`;
      a.click();
      URL.revokeObjectURL(url);
    }
  };

  const handleTitleSubmit = () => {
    const trimmed = titleInput.trim();
    if (trimmed) {
      canvasStore.setBoardTitle(trimmed);
    } else {
      setTitleInput(boardTitle);
    }
    setIsEditingTitle(false);
  };

  const handleTitleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      handleTitleSubmit();
    } else if (e.key === 'Escape') {
      setTitleInput(boardTitle);
      setIsEditingTitle(false);
    }
  };

  const gridOptions: { key: GridPatternType; label: string }[] = [
    { key: 'Dot', label: 'Dot Grid' },
    { key: 'Cubic', label: 'Square' },
    { key: 'Graph', label: 'Graph' },
    { key: 'CubicDot', label: 'Cubic Dot' },
    { key: 'CompactRule', label: 'Narrow Rule' },
    { key: 'WideRule', label: 'Wide Rule' },
    { key: 'SlantedCubic', label: 'Isometric' },
    { key: 'Triangular', label: 'Triangular' },
    { key: 'Neutral', label: 'Blank' },
  ];

  return (
    <header
      id="shellHeader"
      aria-label="Whiteboard Header"
      onDoubleClick={(e) => {
        if (e.target === e.currentTarget && window.electronAPI) {
          window.electronAPI.maximize();
        }
      }}
      style={{
        position: 'fixed',
        top: 0,
        left: 0,
        right: 0,
        height: 'var(--wb-header-height, 48px)',
        padding: '0 0 0 14px',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        backgroundColor: 'var(--wb-acrylic-background)',
        backdropFilter: 'var(--wb-acrylic-backdrop-filter)',
        WebkitBackdropFilter: 'var(--wb-acrylic-backdrop-filter)',
        borderBottom: 'var(--wb-acrylic-border)',
        boxShadow: 'var(--shadow2, 0 1px 2px rgba(0,0,0,0.06))',
        zIndex: 1000,
        userSelect: 'none',
        WebkitAppRegion: 'drag' as any,
      }}
    >
      {/* Left: App Logo, Board Title & History */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', WebkitAppRegion: 'no-drag' as any }}>
        {/* Navigation button back to Whiteboard Gallery */}
        <button
          onClick={() => boardStore.navigateTo('gallery')}
          title="Back to My Whiteboards"
          aria-label="Back to My Whiteboards"
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '6px',
            background: 'none',
            border: 'none',
            padding: '4px 8px 4px 4px',
            borderRadius: '6px',
            cursor: 'pointer',
            color: 'var(--wb-text-primary)',
            transition: 'background-color 0.15s ease',
          }}
          onMouseEnter={(e) => {
            e.currentTarget.style.backgroundColor =
              mode === 'Dark' ? 'rgba(255, 255, 255, 0.08)' : 'rgba(0, 0, 0, 0.05)';
          }}
          onMouseLeave={(e) => {
            e.currentTarget.style.backgroundColor = 'transparent';
          }}
        >
          <ChevronLeftIcon size={18} color="var(--wb-text-secondary)" />
          {/* Open Whiteboard signature tile icon */}
          <div
            style={{
              width: '26px',
              height: '26px',
              borderRadius: '6px',
              background: 'linear-gradient(135deg, #185ABD 0%, #2E6AC5 100%)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              boxShadow: '0 2px 4px rgba(24, 90, 189, 0.3)',
              flexShrink: 0,
            }}
          >
            <svg width="16" height="16" viewBox="0 0 20 20" fill="none">
              <rect x="2" y="3" width="16" height="14" rx="2" stroke="#FFFFFF" strokeWidth="1.5" />
              <path
                d="M5 12L8 8L12 12L15 9"
                stroke="#FFFFFF"
                strokeWidth="1.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </div>
          <span
            style={{
              fontSize: '12px',
              fontWeight: 500,
              color: 'var(--wb-text-secondary)',
            }}
          >
            My whiteboards
          </span>
        </button>

        {/* Small vertical divider */}
        <div style={{ width: '1px', height: '18px', backgroundColor: 'var(--wb-acrylic-border)' }} />

        {/* Board Title (Clickable & Editable) */}
        {isEditingTitle ? (
          <input
            ref={titleInputRef}
            type="text"
            value={titleInput}
            onChange={(e) => setTitleInput(e.target.value)}
            onBlur={handleTitleSubmit}
            onKeyDown={handleTitleKeyDown}
            style={{
              fontSize: '14px',
              fontWeight: 600,
              padding: '2px 8px',
              borderRadius: '4px',
              border: '1px solid var(--themePrimary)',
              backgroundColor: 'var(--colorNeutralBackground1)',
              color: 'var(--colorNeutralForeground1)',
              outline: 'none',
              width: '180px',
            }}
          />
        ) : (
          <button
            onClick={() => setIsEditingTitle(true)}
            title="Click to rename board"
            style={{
              background: 'transparent',
              border: '1px solid transparent',
              borderRadius: '4px',
              padding: '2px 8px',
              fontSize: '14px',
              fontWeight: 600,
              color: 'var(--colorNeutralForeground1)',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              transition: 'background-color 0.12s ease',
            }}
            onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = 'var(--colorNeutralBackground1Hover)')}
            onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = 'transparent')}
          >
            <span
              style={{
                maxWidth: isMobile ? '95px' : '220px',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
              }}
            >
              {boardTitle}
            </span>
            {!isMobile && (
              <span
                style={{
                  fontSize: '11px',
                  color: isSaving ? 'var(--wb-color-brand, #0078D4)' : 'var(--colorNeutralForeground3)',
                  fontWeight: 400,
                }}
              >
                {isSaving ? 'Saving...' : 'Saved'}
              </span>
            )}
          </button>
        )}

        {/* Divider */}
        <div style={{ width: '1px', height: '20px', backgroundColor: 'var(--colorNeutralStroke1)', margin: '0 4px' }} />

        {/* Undo Button */}
        <button
          onClick={() => canvasStore.triggerUndo()}
          disabled={!canUndo}
          title="Undo (Ctrl+Z)"
          aria-label="Undo"
          style={{
            width: '32px',
            height: '32px',
            borderRadius: '6px',
            border: 'none',
            backgroundColor: 'transparent',
            color: canUndo ? 'var(--colorNeutralForeground1)' : 'var(--colorNeutralForegroundDisabled)',
            cursor: canUndo ? 'pointer' : 'default',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 0,
            transition: 'all 0.12s ease',
          }}
          onMouseEnter={(e) => {
            if (canUndo) e.currentTarget.style.backgroundColor = 'var(--colorNeutralBackground1Hover)';
          }}
          onMouseLeave={(e) => {
            if (canUndo) e.currentTarget.style.backgroundColor = 'transparent';
          }}
        >
          <UndoIcon size={18} />
        </button>

        {/* Redo Button */}
        <button
          onClick={() => canvasStore.triggerRedo()}
          disabled={!canRedo}
          title="Redo (Ctrl+Y)"
          aria-label="Redo"
          style={{
            width: '32px',
            height: '32px',
            borderRadius: '6px',
            border: 'none',
            backgroundColor: 'transparent',
            color: canRedo ? 'var(--colorNeutralForeground1)' : 'var(--colorNeutralForegroundDisabled)',
            cursor: canRedo ? 'pointer' : 'default',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 0,
            transition: 'all 0.12s ease',
          }}
          onMouseEnter={(e) => {
            if (canRedo) e.currentTarget.style.backgroundColor = 'var(--colorNeutralBackground1Hover)';
          }}
          onMouseLeave={(e) => {
            if (canRedo) e.currentTarget.style.backgroundColor = 'transparent';
          }}
        >
          <RedoIcon size={18} />
        </button>
      </div>

      {/* Right: Export Menu, Settings, Window Controls */}
      <div style={{ display: 'flex', alignItems: 'center', height: '100%', gap: '8px', WebkitAppRegion: 'no-drag' as any }}>
        {/* Keyboard Shortcuts & Gestures Guide */}
        <div ref={shortcutsRef} style={{ position: 'relative' }}>
          <button
            id="wb-shortcuts-btn"
            onClick={() => setIsShortcutsOpen((open) => !open)}
            title="Keyboard Shortcuts & Gestures"
            aria-label="Keyboard shortcuts and gestures"
            aria-haspopup="dialog"
            aria-controls="wb-shortcuts-popover"
            aria-expanded={isShortcutsOpen}
            style={{
              width: '32px',
              height: '32px',
              borderRadius: '6px',
              border: 'none',
              backgroundColor: isShortcutsOpen ? 'var(--colorNeutralBackground1Hover)' : 'transparent',
              color: 'var(--colorNeutralForeground1)',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              padding: 0,
              transition: 'background-color 0.12s ease',
            }}
            onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = 'var(--colorNeutralBackground1Hover)')}
            onMouseLeave={(e) => {
              if (!isShortcutsOpen) e.currentTarget.style.backgroundColor = 'transparent';
            }}
          >
            <svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden="true">
              <rect x="2" y="5" width="16" height="10" rx="2" stroke="currentColor" strokeWidth="1.5" />
              <path
                d="M5 8h1M8 8h1M11 8h1M14 8h1M5 11h1M8 11h1M11 11h1M14 11h1M7.5 13.5h5"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinecap="round"
              />
            </svg>
          </button>

          {isShortcutsOpen && (
            <div
              id="wb-shortcuts-popover"
              role="dialog"
              aria-label="Keyboard shortcuts and gestures"
              style={{
                position: 'absolute',
                top: 'calc(100% + 8px)',
                right: 0,
                width: '340px',
                maxHeight: 'min(70vh, 540px)',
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
                gap: '12px',
                animation: 'wbPopoverFadeIn 0.15s cubic-bezier(0.1, 0.9, 0.2, 1)',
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
                Keyboard Shortcuts & Gestures
              </span>

              {SHORTCUT_CATALOG.map((group) => (
                <section key={group.category} style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                  <span
                    style={{
                      fontSize: '12px',
                      fontWeight: 600,
                      color: 'var(--colorNeutralForeground1)',
                      borderBottom: '1px solid var(--colorNeutralStroke1)',
                      paddingBottom: '4px',
                    }}
                  >
                    {group.category}
                  </span>
                  {group.shortcuts.map((shortcut) => (
                    <div
                      key={shortcut.badge}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: '10px',
                      }}
                    >
                      <span style={{ fontSize: '12px', color: 'var(--colorNeutralForeground2)', lineHeight: 1.35 }}>
                        {shortcut.description}
                      </span>
                      <kbd
                        style={{
                          flexShrink: 0,
                          fontFamily: 'var(--wb-font-mono, ui-monospace, Consolas, monospace)',
                          fontSize: '11px',
                          fontWeight: 600,
                          padding: '2px 6px',
                          borderRadius: '4px',
                          border: '1px solid var(--colorNeutralStroke1)',
                          backgroundColor: 'var(--colorNeutralBackground1)',
                          color: 'var(--colorNeutralForeground1)',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {shortcut.badge}
                      </kbd>
                    </div>
                  ))}
                </section>
              ))}
            </div>
          )}
        </div>

        {/* Export Menu Dropdown */}
        <div ref={exportRef} style={{ position: 'relative' }}>
          <button
            onClick={() => setIsExportOpen(!isExportOpen)}
            title="Export Whiteboard (PNG, SVG, PDF)"
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              padding: '4px 12px',
              height: '32px',
              borderRadius: '6px',
              border: '1px solid var(--colorNeutralStroke1)',
              backgroundColor: isExportOpen
                ? 'var(--colorNeutralBackground1Selected)'
                : 'var(--colorNeutralBackground1)',
              color: 'var(--colorNeutralForeground1)',
              cursor: isExporting ? 'wait' : 'pointer',
              fontSize: '12px',
              fontWeight: 600,
              transition: 'all 0.15s ease',
              boxShadow: 'var(--shadow2)',
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.borderColor = 'var(--themePrimary)';
            }}
            onMouseLeave={(e) => {
              if (!isExportOpen) e.currentTarget.style.borderColor = 'var(--colorNeutralStroke1)';
            }}
          >
            <ExportIcon size={16} color="var(--themePrimary)" />
            {!isMobile && <span>{isExporting ? 'Exporting...' : 'Export'}</span>}
            {!isMobile && <ChevronDownIcon size={12} />}
          </button>

          {/* Export Menu Dropdown Popover */}
          {isExportOpen && (
            <div
              style={{
                position: 'absolute',
                top: 'calc(100% + 8px)',
                right: 0,
                width: '280px',
                padding: '8px',
                borderRadius: '8px',
                backgroundColor: 'var(--wb-acrylic-background)',
                backdropFilter: 'var(--wb-acrylic-backdrop-filter)',
                WebkitBackdropFilter: 'var(--wb-acrylic-backdrop-filter)',
                border: 'var(--wb-acrylic-border)',
                boxShadow: 'var(--shadow16)',
                color: 'var(--colorNeutralForeground1)',
                zIndex: 1100,
                display: 'flex',
                flexDirection: 'column',
                gap: '4px',
                animation: 'wbPopoverFadeIn 0.15s cubic-bezier(0.1, 0.9, 0.2, 1)',
              }}
            >
              <div
                style={{
                  padding: '6px 8px',
                  fontSize: '11px',
                  fontWeight: 600,
                  color: 'var(--colorNeutralForeground3)',
                  textTransform: 'uppercase',
                  letterSpacing: '0.5px',
                }}
              >
                Export Whiteboard
              </div>

              <button
                onClick={() => handleExportPng(2)}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '10px',
                  padding: '8px 10px',
                  borderRadius: '6px',
                  border: 'none',
                  backgroundColor: 'transparent',
                  color: 'var(--colorNeutralForeground1)',
                  cursor: 'pointer',
                  transition: 'background-color 0.12s ease',
                }}
                onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = 'var(--colorNeutralBackground1Hover)')}
                onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = 'transparent')}
              >
                <ImageIcon size={20} color="#0078D4" />
                <div style={{ textAlign: 'left' }}>
                  <div style={{ fontWeight: 600, fontSize: '13px' }}>High-Resolution PNG (2x)</div>
                  <div style={{ fontSize: '11px', color: 'var(--colorNeutralForeground3)' }}>Crisp raster image for presentations</div>
                </div>
              </button>

              <button
                onClick={() => handleExportPng(3)}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '10px',
                  padding: '8px 10px',
                  borderRadius: '6px',
                  border: 'none',
                  backgroundColor: 'transparent',
                  color: 'var(--colorNeutralForeground1)',
                  cursor: 'pointer',
                  transition: 'background-color 0.12s ease',
                }}
                onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = 'var(--colorNeutralBackground1Hover)')}
                onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = 'transparent')}
              >
                <ImageIcon size={20} color="#8F349E" />
                <div style={{ textAlign: 'left' }}>
                  <div style={{ fontWeight: 600, fontSize: '13px' }}>Super-Resolution PNG (3x)</div>
                  <div style={{ fontSize: '11px', color: 'var(--colorNeutralForeground3)' }}>Ultra crisp high-DPI export</div>
                </div>
              </button>

              <button
                onClick={handleExportSvg}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '10px',
                  padding: '8px 10px',
                  borderRadius: '6px',
                  border: 'none',
                  backgroundColor: 'transparent',
                  color: 'var(--colorNeutralForeground1)',
                  cursor: 'pointer',
                  transition: 'background-color 0.12s ease',
                }}
                onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = 'var(--colorNeutralBackground1Hover)')}
                onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = 'transparent')}
              >
                <svg width="20" height="20" viewBox="0 0 20 20" fill="none">
                  <path d="M4 16L9 4L11 8L16 4L14 16H4Z" stroke="#00B44B" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
                <div style={{ textAlign: 'left' }}>
                  <div style={{ fontWeight: 600, fontSize: '13px' }}>Vector SVG</div>
                  <div style={{ fontSize: '11px', color: 'var(--colorNeutralForeground3)' }}>Infinite resolution vector graphics</div>
                </div>
              </button>

              <button
                onClick={handleExportPdf}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '10px',
                  padding: '8px 10px',
                  borderRadius: '6px',
                  border: 'none',
                  backgroundColor: 'transparent',
                  color: 'var(--colorNeutralForeground1)',
                  cursor: 'pointer',
                  transition: 'background-color 0.12s ease',
                }}
                onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = 'var(--colorNeutralBackground1Hover)')}
                onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = 'transparent')}
              >
                <DocumentPDFIcon size={20} color="#E71224" />
                <div style={{ textAlign: 'left' }}>
                  <div style={{ fontWeight: 600, fontSize: '13px' }}>Annotated PDF Document</div>
                  <div style={{ fontSize: '11px', color: 'var(--colorNeutralForeground3)' }}>Standard PDF document for sharing</div>
                </div>
              </button>

              {/* Native .whiteboard Bundle */}
              <button
                onClick={handleSaveWhiteboardFile}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '10px',
                  padding: '8px 10px',
                  borderRadius: '6px',
                  border: 'none',
                  backgroundColor: 'transparent',
                  color: 'var(--colorNeutralForeground1)',
                  cursor: 'pointer',
                  transition: 'background-color 0.12s ease',
                }}
                onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = 'var(--colorNeutralBackground1Hover)')}
                onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = 'transparent')}
              >
                <div
                  style={{
                    width: '20px',
                    height: '20px',
                    borderRadius: '4px',
                    background: 'linear-gradient(135deg, #185ABD 0%, #2E6AC5 100%)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0,
                  }}
                >
                  <svg width="12" height="12" viewBox="0 0 20 20" fill="none">
                    <rect x="2" y="3" width="16" height="14" rx="2" stroke="#FFFFFF" strokeWidth="2" />
                    <path d="M5 12L8 8L12 12L15 9" stroke="#FFFFFF" strokeWidth="2" strokeLinecap="round" />
                  </svg>
                </div>
                <div style={{ textAlign: 'left' }}>
                  <div style={{ fontWeight: 600, fontSize: '13px' }}>Whiteboard File (.whiteboard)</div>
                  <div style={{ fontSize: '11px', color: 'var(--colorNeutralForeground3)' }}>Full editable board bundle for desktop</div>
                </div>
              </button>
            </div>
          )}
        </div>


        {/* Settings Menu Button & Popover */}
        <div ref={settingsRef} style={{ position: 'relative' }}>
          <button
            onClick={() => canvasStore.toggleSettings()}
            title="Settings & Canvas Preferences"
            aria-label="Settings"
            aria-expanded={isSettingsOpen}
            style={{
              width: '32px',
              height: '32px',
              borderRadius: '6px',
              border: 'none',
              backgroundColor: isSettingsOpen ? 'var(--colorNeutralBackground1Hover)' : 'transparent',
              color: 'var(--colorNeutralForeground1)',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              padding: 0,
              transition: 'background-color 0.12s ease',
            }}
            onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = 'var(--colorNeutralBackground1Hover)')}
            onMouseLeave={(e) => {
              if (!isSettingsOpen) e.currentTarget.style.backgroundColor = 'transparent';
            }}
          >
            <SettingsIcon size={20} />
          </button>

          {/* Settings Menu Dropdown */}
          {isSettingsOpen && (
            <div
              style={{
                position: 'absolute',
                top: 'calc(100% + 8px)',
                right: 0,
                width: '260px',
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
                animation: 'wbPopoverFadeIn 0.15s cubic-bezier(0.1, 0.9, 0.2, 1)',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <span style={{ fontSize: '12px', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.5px', color: 'var(--colorNeutralForeground3)' }}>
                  Theme Mode
                </span>
                <button
                  onClick={toggleTheme}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '6px',
                    padding: '3px 8px',
                    borderRadius: '4px',
                    border: '1px solid var(--colorNeutralStroke1)',
                    backgroundColor: 'var(--colorNeutralBackground1)',
                    color: 'var(--colorNeutralForeground1)',
                    cursor: 'pointer',
                    fontSize: '12px',
                    fontWeight: 500,
                  }}
                >
                  {mode === 'Light' ? <MoonIcon size={14} /> : <SunIcon size={14} />}
                  <span>{mode}</span>
                </button>
              </div>

              <div style={{ height: '1px', backgroundColor: 'var(--colorNeutralStroke1)' }} />

              {/* Enhance Inked Shapes Toggle */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <ShapesIcon size={14} color="var(--themePrimary)" />
                    <span style={{ fontSize: '12px', fontWeight: 600, color: 'var(--colorNeutralForeground1)' }}>
                      Enhance inked shapes
                    </span>
                  </div>
                  {/* Fluent Toggle Switch */}
                  <button
                    role="switch"
                    title="Toggle Enhance Inked Shapes"
                    aria-label="Enhance inked shapes"
                    aria-checked={isEnhanceInkedShapesEnabled}
                    onClick={() => canvasStore.toggleEnhanceInkedShapes()}
                    style={{
                      width: '38px',
                      height: '20px',
                      borderRadius: '10px',
                      backgroundColor: isEnhanceInkedShapesEnabled
                        ? 'var(--themePrimary)'
                        : 'var(--colorNeutralStroke1)',
                      border: 'none',
                      position: 'relative',
                      cursor: 'pointer',
                      padding: 0,
                      transition: 'background-color 0.2s cubic-bezier(0.1, 0.9, 0.2, 1)',
                      outline: 'none',
                      flexShrink: 0,
                    }}
                  >
                    <div
                      style={{
                        width: '14px',
                        height: '14px',
                        borderRadius: '50%',
                        backgroundColor: '#FFFFFF',
                        position: 'absolute',
                        top: '3px',
                        left: isEnhanceInkedShapesEnabled ? '21px' : '3px',
                        transition: 'left 0.2s cubic-bezier(0.1, 0.9, 0.2, 1)',
                        boxShadow: '0 1px 2px rgba(0,0,0,0.2)',
                      }}
                    />
                  </button>
                </div>
                <span style={{ fontSize: '11px', color: 'var(--colorNeutralForeground3)', lineHeight: '1.3' }}>
                  Automatically convert hand-drawn circles, squares, and lines into clean shapes
                </span>
              </div>

              <div style={{ height: '1px', backgroundColor: 'var(--colorNeutralStroke1)' }} />

              {/* Snap and Align Objects Toggle (Milestone 40) */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <svg width="14" height="14" viewBox="0 0 20 20" fill="none" aria-hidden="true">
                      <path
                        d="M4 3v14M16 3v14M7 6h6M7 10h6M7 14h6"
                        stroke="var(--themePrimary)"
                        strokeWidth="1.5"
                        strokeLinecap="round"
                      />
                    </svg>
                    <span style={{ fontSize: '12px', fontWeight: 600, color: 'var(--colorNeutralForeground1)' }}>
                      Snap and align objects
                    </span>
                  </div>
                  {/* Fluent Toggle Switch */}
                  <button
                    role="switch"
                    title="Toggle Snap and Align Objects"
                    aria-label="Snap and align objects"
                    aria-checked={isObjectSnappingEnabled}
                    onClick={() => canvasStore.toggleObjectSnapping()}
                    style={{
                      width: '38px',
                      height: '20px',
                      borderRadius: '10px',
                      backgroundColor: isObjectSnappingEnabled
                        ? 'var(--themePrimary)'
                        : 'var(--colorNeutralStroke1)',
                      border: 'none',
                      position: 'relative',
                      cursor: 'pointer',
                      padding: 0,
                      transition: 'background-color 0.2s cubic-bezier(0.1, 0.9, 0.2, 1)',
                      outline: 'none',
                      flexShrink: 0,
                    }}
                  >
                    <div
                      style={{
                        width: '14px',
                        height: '14px',
                        borderRadius: '50%',
                        backgroundColor: '#FFFFFF',
                        position: 'absolute',
                        top: '3px',
                        left: isObjectSnappingEnabled ? '21px' : '3px',
                        transition: 'left 0.2s cubic-bezier(0.1, 0.9, 0.2, 1)',
                        boxShadow: '0 1px 2px rgba(0,0,0,0.2)',
                      }}
                    />
                  </button>
                </div>
                <span style={{ fontSize: '11px', color: 'var(--colorNeutralForeground3)', lineHeight: '1.3' }}>
                  Magnet objects to edges and centers with guides. Hold Alt while dragging to bypass snapping.
                </span>
              </div>

              <div style={{ height: '1px', backgroundColor: 'var(--colorNeutralStroke1)' }} />

              {/* Ink with Touch Toggle (Milestone 29.1) */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <HandIcon size={14} color="var(--themePrimary)" />
                    <span style={{ fontSize: '12px', fontWeight: 600, color: 'var(--colorNeutralForeground1)' }}>
                      Ink with touch
                    </span>
                  </div>
                  {/* Fluent Toggle Switch */}
                  <button
                    role="switch"
                    title="Toggle Ink with Touch"
                    aria-label="Ink with touch"
                    aria-checked={inkWithTouch}
                    onClick={() => inkingStore.setInkWithTouch(!inkWithTouch)}
                    style={{
                      width: '38px',
                      height: '20px',
                      borderRadius: '10px',
                      backgroundColor: inkWithTouch
                        ? 'var(--themePrimary)'
                        : 'var(--colorNeutralStroke1)',
                      border: 'none',
                      position: 'relative',
                      cursor: 'pointer',
                      padding: 0,
                      transition: 'background-color 0.2s cubic-bezier(0.1, 0.9, 0.2, 1)',
                      outline: 'none',
                      flexShrink: 0,
                    }}
                  >
                    <div
                      style={{
                        width: '14px',
                        height: '14px',
                        borderRadius: '50%',
                        backgroundColor: '#FFFFFF',
                        position: 'absolute',
                        top: '3px',
                        left: inkWithTouch ? '21px' : '3px',
                        transition: 'left 0.2s cubic-bezier(0.1, 0.9, 0.2, 1)',
                        boxShadow: '0 1px 2px rgba(0,0,0,0.2)',
                      }}
                    />
                  </button>
                </div>
                <span style={{ fontSize: '11px', color: 'var(--colorNeutralForeground3)', lineHeight: '1.3' }}>
                  Draw with a single finger. When off, fingers pan and zoom while stylus pens draw with palm rejection.
                </span>
              </div>

              <div style={{ height: '1px', backgroundColor: 'var(--colorNeutralStroke1)' }} />

              <span style={{ fontSize: '12px', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.5px', color: 'var(--colorNeutralForeground3)' }}>
                Grid Pattern
              </span>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '6px' }}>
                {gridOptions.map((opt) => {
                  const isSelected = gridPattern === opt.key;
                  return (
                    <button
                      key={opt.key}
                      onClick={() => canvasStore.setGridPattern(opt.key)}
                      style={{
                        padding: '6px 4px',
                        borderRadius: '6px',
                        border: isSelected ? '2px solid var(--themePrimary)' : '1px solid var(--colorNeutralStroke1)',
                        backgroundColor: isSelected ? 'var(--colorNeutralBackground1Selected)' : 'var(--colorNeutralBackground1)',
                        color: isSelected ? 'var(--themePrimary)' : 'var(--colorNeutralForeground1)',
                        fontSize: '11px',
                        fontWeight: isSelected ? 600 : 400,
                        cursor: 'pointer',
                        textAlign: 'center',
                        transition: 'all 0.1s ease',
                      }}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Custom Fluent Windows 11 Titlebar Controls */}
        <WindowControls />
      </div>
    </header>
  );
};
