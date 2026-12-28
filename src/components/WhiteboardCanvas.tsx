import React from 'react';
import { CanvasViewport } from '../canvas';
import { TopBar } from './header';
import { CreateFlyout } from './create';
import { InkToolbar } from './toolbar';
import { ZoomHUD } from './hud';
import { Toast } from './common/Toast';

export const WhiteboardCanvas: React.FC = () => {
  return (
    <div
      className="whiteboard-app-container"
      style={{
        width: '100%',
        height: '100%',
        position: 'relative',
        overflow: 'hidden',
        touchAction: 'none',
        userSelect: 'none',
        WebkitUserSelect: 'none',
      }}
    >
      {/* 1. Top Board Header (Milestone 1.4 & 7.3) */}
      <TopBar />

      {/* 2. Left "Create" Flyout Panel (Milestone 1.4) */}
      <CreateFlyout />

      {/* 3. Interactive Infinite Canvas with Camera Matrix (Milestone 2.1) */}
      <CanvasViewport>
        <div
          id="whiteboard-canvas-root"
          style={{
            position: 'absolute',
            width: '100%',
            height: '100%',
            pointerEvents: 'none',
            touchAction: 'none',
          }}
        />
      </CanvasViewport>

      {/* 4. Floating Ink Ribbon Bar (Milestone 1.3) */}
      <InkToolbar />

      {/* 5. Bottom-Right Zoom & Dark Mode HUD Pill (Milestone 1.4) */}
      <ZoomHUD />

      {/* 6. Feedback Toast Banner (Milestone 19.2) */}
      <Toast />
    </div>
  );
};
