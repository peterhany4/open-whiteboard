import React from 'react';
import { useBoardStore, boardStore } from '../../store/boardStore';
import { useTheme } from '../../theme';
import { SearchIcon, DismissIcon, SunIcon, MoonIcon, GitHubIcon } from '../../assets/icons';
import { WindowControls } from '../electron/WindowControls';
import { useIsPhone, useViewportSelector } from '../../hooks/useViewport';

export const BoardGalleryHeader: React.FC = () => {
  const { searchQuery, boards } = useBoardStore();
  const { mode, toggleTheme } = useTheme();
  const isPhone = useIsPhone();
  const showOpenFileLabel = useViewportSelector((v) => v.width >= 768);
  const showBoardCount = useViewportSelector((v) => v.width >= 900);

  const handleOpenFile = async () => {
    if (typeof window !== 'undefined' && window.electronAPI) {
      const res = await window.electronAPI.openWhiteboard();
      if (res.success && res.content) {
        try {
          const bundle = JSON.parse(res.content);
          const rawName = res.filePath ? res.filePath.split(/[\\/]/).pop()?.replace(/\.[^/.]+$/, '') : null;
          const title = bundle.title || rawName || 'Imported Whiteboard';
          await boardStore.importBoard(title, bundle.canvasData || bundle);
        } catch (err) {
          console.error('[BoardGallery] Failed to parse .whiteboard file:', err);
        }
      }
    } else {
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = '.whiteboard,.json';
      input.onchange = async (e) => {
        const file = (e.target as HTMLInputElement).files?.[0];
        if (file) {
          try {
            const text = await file.text();
            const bundle = JSON.parse(text);
            const title = file.name.replace(/\.[^/.]+$/, '');
            await boardStore.importBoard(title, bundle.canvasData || bundle);
          } catch (err) {
            console.error('[BoardGallery] Failed to parse .whiteboard file:', err);
          }
        }
      };
      input.click();
    }
  };

  const searchInputNode = (
    <div
      style={{
        flex: isPhone ? 'none' : '1',
        width: isPhone ? '100%' : 'auto',
        maxWidth: isPhone ? '100%' : '480px',
        minWidth: isPhone ? 0 : '140px',
        margin: isPhone ? 0 : '0 16px',
        position: 'relative',
        display: 'flex',
        alignItems: 'center',
        WebkitAppRegion: 'no-drag' as any,
      }}
    >
      <div
        style={{
          position: 'absolute',
          left: '12px',
          pointerEvents: 'none',
          display: 'flex',
          alignItems: 'center',
          color: 'var(--wb-text-secondary)',
        }}
      >
        <SearchIcon size={16} />
      </div>
      <input
        type="text"
        value={searchQuery}
        onChange={(e) => boardStore.setSearchQuery(e.target.value)}
        placeholder="Search whiteboards..."
        aria-label="Search whiteboards"
        style={{
          width: '100%',
          height: '36px',
          paddingLeft: '36px',
          paddingRight: searchQuery ? '36px' : '12px',
          backgroundColor: mode === 'Dark' ? 'rgba(255, 255, 255, 0.08)' : 'rgba(0, 0, 0, 0.04)',
          border: '1px solid var(--wb-acrylic-border)',
          borderRadius: '6px',
          color: 'var(--wb-text-primary)',
          fontSize: '13.5px',
          outline: 'none',
          transition: 'all 0.15s ease',
          boxSizing: 'border-box',
        }}
        onFocus={(e) => {
          e.currentTarget.style.borderColor = 'var(--wb-color-brand, #0078D4)';
          e.currentTarget.style.backgroundColor =
            mode === 'Dark' ? 'rgba(255, 255, 255, 0.12)' : '#FFFFFF';
          e.currentTarget.style.boxShadow = '0 0 0 1px var(--wb-color-brand, #0078D4)';
        }}
        onBlur={(e) => {
          e.currentTarget.style.borderColor = 'var(--wb-acrylic-border)';
          e.currentTarget.style.backgroundColor =
            mode === 'Dark' ? 'rgba(255, 255, 255, 0.08)' : 'rgba(0, 0, 0, 0.04)';
          e.currentTarget.style.boxShadow = 'none';
        }}
      />
      {searchQuery && (
        <button
          type="button"
          onClick={() => boardStore.setSearchQuery('')}
          title="Clear search"
          aria-label="Clear search"
          style={{
            position: 'absolute',
            right: '8px',
            background: 'none',
            border: 'none',
            padding: '4px',
            borderRadius: '4px',
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: 'var(--wb-text-secondary)',
          }}
        >
          <DismissIcon size={14} />
        </button>
      )}
    </div>
  );

  return (
    <header
      onDoubleClick={(e) => {
        if (e.target === e.currentTarget && window.electronAPI) {
          window.electronAPI.maximize();
        }
      }}
      style={{
        minHeight: isPhone ? 'auto' : '60px',
        padding: isPhone
          ? 'calc(10px + var(--wb-safe-top, 0px)) calc(12px + var(--wb-safe-right, 0px)) 10px calc(12px + var(--wb-safe-left, 0px))'
          : `var(--wb-safe-top, 0px) var(--wb-safe-right, 0px) 0 calc(${showBoardCount ? 32 : 16}px + var(--wb-safe-left, 0px))`,
        display: 'flex',
        flexDirection: isPhone ? 'column' : 'row',
        alignItems: isPhone ? 'stretch' : 'center',
        justifyContent: 'space-between',
        gap: isPhone ? '10px' : '8px',
        backgroundColor: 'var(--wb-acrylic-background)',
        backdropFilter: 'var(--wb-acrylic-backdrop-filter)',
        WebkitBackdropFilter: 'var(--wb-acrylic-backdrop-filter)',
        borderBottom: 'var(--wb-acrylic-border)',
        position: 'sticky',
        top: 0,
        zIndex: 100,
        boxShadow: 'var(--shadow2, 0 1px 3px rgba(0,0,0,0.06))',
        WebkitAppRegion: 'drag' as any,
      }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '8px',
          width: isPhone ? '100%' : 'auto',
          flex: isPhone ? 'none' : '1',
          minWidth: 0,
        }}
      >
        {/* Left: Signature App Icon & Name */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0, WebkitAppRegion: 'no-drag' as any }}>
          <div
            style={{
              width: '32px',
              height: '32px',
              borderRadius: '8px',
              background: 'linear-gradient(135deg, #185ABD 0%, #2E6AC5 100%)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              boxShadow: '0 2px 5px rgba(24, 90, 189, 0.35)',
              flexShrink: 0,
            }}
          >
            <svg width="20" height="20" viewBox="0 0 20 20" fill="none">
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
              fontSize: isPhone ? '15px' : '16px',
              fontWeight: 600,
              color: 'var(--wb-text-primary)',
              letterSpacing: '-0.2px',
              fontFamily: 'var(--wb-font-family, inherit)',
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
            }}
          >
            Open Whiteboard
          </span>
        </div>

        {/* Center: Fluent Search Box (desktop / tablet inline) */}
        {!isPhone && searchInputNode}

        {/* Right: Open file, Board counter, Theme toggle & Window Controls */}
        <div style={{ display: 'flex', alignItems: 'center', height: '100%', gap: isPhone ? '4px' : '10px', flexShrink: 0, WebkitAppRegion: 'no-drag' as any }}>
          {/* Open .whiteboard File Button */}
          <button
            type="button"
            onClick={handleOpenFile}
            title="Open whiteboard file from disk (*.whiteboard, *.json)"
            aria-label="Open whiteboard file"
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '6px',
              padding: showOpenFileLabel ? '4px 12px' : '0',
              width: showOpenFileLabel ? 'auto' : '34px',
              height: '32px',
              borderRadius: '6px',
              border: '1px solid var(--colorNeutralStroke1)',
              backgroundColor: 'var(--colorNeutralBackground1)',
              color: 'var(--colorNeutralForeground1)',
              cursor: 'pointer',
              fontSize: '12px',
              fontWeight: 600,
              whiteSpace: 'nowrap',
              transition: 'all 0.12s ease',
            }}
            onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = 'var(--colorNeutralBackground1Hover)')}
            onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = 'var(--colorNeutralBackground1)')}
          >
            <svg width="14" height="14" viewBox="0 0 20 20" fill="none">
              <path d="M2 5C2 3.89543 2.89543 3 4 3H8L10 5H16C17.1046 5 18 5.89543 18 7V15C18 16.1046 17.1046 17 16 17H4C2.89543 17 2 16.1046 2 15V5Z" stroke="currentColor" strokeWidth="1.5" />
            </svg>
            {showOpenFileLabel && <span>Open file</span>}
          </button>

          {showBoardCount && (
            <span
              style={{
                fontSize: '12px',
                color: 'var(--wb-text-secondary)',
                fontWeight: 500,
                padding: '4px 8px',
                borderRadius: '12px',
                backgroundColor: mode === 'Dark' ? 'rgba(255, 255, 255, 0.06)' : 'rgba(0, 0, 0, 0.04)',
                whiteSpace: 'nowrap',
              }}
            >
              {boards.length} {boards.length === 1 ? 'whiteboard' : 'whiteboards'}
            </span>
          )}

          {/* GitHub Repository External Link */}
          {!isPhone && (
            <a
              href="https://github.com/peterhany4/open-whiteboard"
              target="_blank"
              rel="noopener noreferrer"
              title="Open GitHub Repository"
              aria-label="GitHub Repository"
              style={{
                width: '36px',
                height: '36px',
                borderRadius: '6px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: 'var(--wb-text-primary)',
                textDecoration: 'none',
                transition: 'background-color 0.15s ease',
                WebkitAppRegion: 'no-drag' as any,
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.backgroundColor =
                  mode === 'Dark' ? 'rgba(255, 255, 255, 0.1)' : 'rgba(0, 0, 0, 0.06)';
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.backgroundColor = 'transparent';
              }}
            >
              <GitHubIcon size={18} />
            </a>
          )}

          {/* Theme Toggle Button */}
          <button
            type="button"
            onClick={toggleTheme}
            title={`Switch to ${mode === 'Light' ? 'Dark' : 'Light'} Mode`}
            aria-label={`Switch to ${mode === 'Light' ? 'Dark' : 'Light'} Mode`}
            style={{
              width: '34px',
              height: '34px',
              borderRadius: '6px',
              border: 'none',
              background: 'none',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: 'var(--wb-text-primary)',
              transition: 'background-color 0.15s ease',
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.backgroundColor =
                mode === 'Dark' ? 'rgba(255, 255, 255, 0.1)' : 'rgba(0, 0, 0, 0.06)';
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.backgroundColor = 'transparent';
            }}
          >
            {mode === 'Light' ? <MoonIcon size={18} /> : <SunIcon size={18} />}
          </button>

          {/* Custom Fluent Windows 11 Titlebar Controls */}
          <WindowControls />
        </div>
      </div>

      {/* Row 2 on Phones: Full-Width Search Input */}
      {isPhone && searchInputNode}
    </header>
  );
};
