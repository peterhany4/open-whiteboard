import { lazy, Suspense, useEffect } from 'react';
import { ThemeProvider } from './theme';
import { useBoardSelector, boardStore } from './store/boardStore';
import { shortcutEngine } from './tools/ShortcutEngine';

const BoardGallery = lazy(() =>
  import('./components/home/BoardGallery').then((module) => ({
    default: module.BoardGallery,
  }))
);

const WhiteboardCanvas = lazy(() =>
  import('./components/WhiteboardCanvas').then((module) => ({
    default: module.WhiteboardCanvas,
  }))
);

function ShellFallback() {
  return (
    <div
      style={{
        width: '100%',
        height: '100%',
        backgroundColor: 'var(--wb-canvas-background, #FFFFFF)',
      }}
    />
  );
}

function MainShell() {
  const currentView = useBoardSelector((s) => s.currentView);

  useEffect(() => {
    boardStore.initialize();
    shortcutEngine.start();
    return () => {
      shortcutEngine.stop();
    };
  }, []);

  return (
    <Suspense fallback={<ShellFallback />}>
      {currentView === 'gallery' ? <BoardGallery /> : <WhiteboardCanvas />}
    </Suspense>
  );
}

export function App() {
  return (
    <ThemeProvider>
      <MainShell />
    </ThemeProvider>
  );
}
