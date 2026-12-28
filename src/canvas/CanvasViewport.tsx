import React, { lazy, Suspense, useRef, useEffect, useState, useCallback } from 'react';
import { useCanvasStore, canvasStore } from '../store/canvasStore';
import { useVisibleEntities, sceneStore } from '../store/sceneStore';
import { selectionStore } from '../store/selectionStore';
import { inkingStore, useInkingStore } from '../store/inkingStore';
import type { PenSlot, InkingTool } from '../store/inkingStore';
import { useTheme } from '../theme/ThemeProvider';
import { penTool } from '../tools/PenTool';
import type { LiveStrokeState } from '../tools/PenTool';
import { highlighterTool } from '../tools/HighlighterTool';
import type { LiveHighlighterState } from '../tools/HighlighterTool';
import { laserTool } from '../tools/LaserTool';
import type { LaserStrokeState } from '../tools/LaserTool';
import { eraserTool } from '../tools/EraserTool';
import type { EraserCursorState } from '../tools/EraserTool';
import { lassoTool } from '../tools/LassoTool';
import { selectTool, findTopEntityAtPoint } from '../tools/SelectTool';
import type { LiveMarqueeState } from '../tools/SelectTool';
import { RulerWidget } from '../components/canvas/RulerWidget';
import { SelectionOverlay } from '../components/canvas/SelectionOverlay';
import { AlignmentGuidesOverlay } from '../components/canvas/AlignmentGuidesOverlay';
import { toTransformStyle, screenToWorld, calculateWheelZoomFactor } from './camera';
import type { Point } from './camera';
import type { CanvasEntity, PDFDocumentEntity } from './sceneGraph';
import { EFFECT_GRADIENT_STOPS, calculateStrokeGradientCoords } from './effectGradients';
import { GridBackground } from './GridBackground';
import { CanvasEntities } from './CanvasEntities';
import { historyManager } from './history';
import { loadPdfJs, PDF_CMAP_URL } from './pdfLoader';
import { dataUrlToUint8Array } from '../canvas/pdfBytes';
import { toastStore } from '../store/toastStore';
import { parseClipboardPayload, pasteEntities, getClipboardEntities, pasteImageBlob, pastePlainText, clearInMemoryClipboardBuffer } from '../tools/clipboard';

const PdfPagePickerModal = lazy(() =>
  import('../components/pdf/PdfPagePickerModal').then((module) => ({
    default: module.PdfPagePickerModal,
  }))
);

function resolveBaseCursor(
  isPanning: boolean,
  isSpacePressed: boolean,
  selectedTool: InkingTool
): string {
  if (isPanning) return 'grabbing';
  if (isSpacePressed || selectedTool === 'Hand') return 'grab';
  if (selectedTool === 'FreeformLasso') return 'crosshair';
  return 'default';
}

interface CanvasViewportProps {
  children?: React.ReactNode;
}

export const CanvasViewport: React.FC<CanvasViewportProps> = ({ children }) => {
  const { camera, isPanning, isSpacePressed } = useCanvasStore();
  const inking = useInkingStore();
  const { isDark } = useTheme();
  const viewportRef = useRef<HTMLDivElement>(null);
  const transformWrapperRef = useRef<HTMLDivElement>(null);

  const [liveStroke, setLiveStroke] = useState<LiveStrokeState | null>(null);
  const [liveHighlighter, setLiveHighlighter] = useState<LiveHighlighterState | null>(null);
  const [laserStroke, setLaserStroke] = useState<LaserStrokeState | null>(null);
  const [eraserCursor, setEraserCursor] = useState<EraserCursorState | null>(null);
  const [liveMarquee, setLiveMarquee] = useState<LiveMarqueeState | null>(null);
  const [pdfPickerFile, setPdfPickerFile] = useState<File | null>(null);

  // Real-time hover cursor tracking via DOM refs & rAF (zero React re-renders on pointermove)
  const hoverCursorGroupRef = useRef<SVGGElement>(null);
  const isHoveringCanvasRef = useRef(false);
  const hoverPosRef = useRef<{ x: number; y: number } | null>(null);
  const hoverRafRef = useRef<number | null>(null);
  const isInkingToolRef = useRef(false);

  const syncHoverCursorDom = useCallback(() => {
    const group = hoverCursorGroupRef.current;
    const viewport = viewportRef.current;
    const show = isInkingToolRef.current && isHoveringCanvasRef.current && hoverPosRef.current !== null;

    if (group) {
      if (show && hoverPosRef.current) {
        group.setAttribute(
          'transform',
          `translate(${hoverPosRef.current.x}, ${hoverPosRef.current.y})`
        );
        group.style.display = '';
      } else {
        group.style.display = 'none';
      }
    }

    if (viewport) {
      const canvasState = canvasStore.getState();
      const selectedTool = inkingStore.getState().selectedTool;
      viewport.style.cursor =
        show && !canvasState.isPanning && !canvasState.isSpacePressed
          ? 'none'
          : resolveBaseCursor(canvasState.isPanning, canvasState.isSpacePressed, selectedTool);
    }
  }, []);

  const scheduleHoverCursorUpdate = useCallback(() => {
    if (hoverRafRef.current !== null) return;
    hoverRafRef.current = requestAnimationFrame(() => {
      hoverRafRef.current = null;
      syncHoverCursorDom();
    });
  }, [syncHoverCursorDom]);

  useEffect(() => {
    return () => {
      if (hoverRafRef.current !== null) {
        cancelAnimationFrame(hoverRafRef.current);
      }
    };
  }, []);

  useEffect(() => {
    // Direct requestAnimationFrame inking loop (Module 154175 class k)
    // Synchronizes live pen strokes with monitor refresh (60Hz/120Hz/144Hz) without event congestion
    let pendingStroke: LiveStrokeState | null = null;
    let rafId: number | null = null;

    const onLiveStroke = (stroke: LiveStrokeState | null) => {
      pendingStroke = stroke;
      if (stroke === null) {
        if (rafId !== null) {
          cancelAnimationFrame(rafId);
          rafId = null;
        }
        setLiveStroke(null);
        return;
      }
      if (rafId === null) {
        rafId = requestAnimationFrame(() => {
          rafId = null;
          setLiveStroke(pendingStroke);
        });
      }
    };

    const unsubPen = penTool.subscribeLiveStroke(onLiveStroke);
    const unsubHighlighter = highlighterTool.subscribeLiveStroke(setLiveHighlighter);
    const unsubLaser = laserTool.subscribe(setLaserStroke);
    const unsubEraser = eraserTool.subscribeCursor(setEraserCursor);
    const unsubSelect = selectTool.subscribe(setLiveMarquee);

    return () => {
      if (rafId !== null) {
        cancelAnimationFrame(rafId);
      }
      unsubPen();
      unsubHighlighter();
      unsubLaser();
      unsubEraser();
      unsubSelect();
    };
  }, []);

  // Clear eraser cursor if activeTool changes away from Eraser
  useEffect(() => {
    if (inking.selectedTool !== 'Eraser') {
      eraserTool.cancel();
    }
  }, [inking.selectedTool]);

  const [viewportSize, setViewportSize] = useState({
    width: typeof window !== 'undefined' ? (window.visualViewport?.width ?? window.innerWidth) : 1920,
    height: typeof window !== 'undefined' ? (window.visualViewport?.height ?? window.innerHeight) : 1080,
  });

  useEffect(() => {
    function handleResize() {
      const el = viewportRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const nextWidth = Math.round(rect.width);
      const nextHeight = Math.round(rect.height);
      setViewportSize((prev) =>
        prev.width === nextWidth && prev.height === nextHeight
          ? prev
          : { width: nextWidth, height: nextHeight }
      );
    }
    handleResize();
    let observer: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined' && viewportRef.current) {
      observer = new ResizeObserver(handleResize);
      observer.observe(viewportRef.current);
    }
    window.addEventListener('resize', handleResize, { passive: true });
    window.visualViewport?.addEventListener('resize', handleResize, { passive: true });
    return () => {
      observer?.disconnect();
      window.removeEventListener('resize', handleResize);
      window.visualViewport?.removeEventListener('resize', handleResize);
    };
  }, []);

  // Keep SelectionOverlay handles & context bar counter-scaled via CSS var (zero extra re-renders)
  useEffect(() => {
    const invScale = 1 / Math.min(2, Math.max(0.4, camera.scale));
    transformWrapperRef.current?.style.setProperty('--wb-inv-scale', invScale.toFixed(4));
  }, [camera.scale]);

  const visibleEntities = useVisibleEntities(camera, viewportSize);

  // References for active panning and gestures
  const isDraggingRef = useRef(false);
  const lastPointerRef = useRef<Point>({ x: 0, y: 0 });
  const isRightClickDownRef = useRef(false);
  const isRightClickPanningRef = useRef(false);
  const hasRightClickDraggedRef = useRef(false);
  const rightClickStartPosRef = useRef<Point>({ x: 0, y: 0 });
  const isMiddleClickErasingRef = useRef(false);
  const previousToolRef = useRef<InkingTool | null>(null);
  const touchStateRef = useRef<{
    initialDistance: number;
    initialScale: number;
    lastMidpoint: Point;
  } | null>(null);

  // Milestone 29: Stylus & Touch Discrimination with Hardware Palm Rejection
  const isPenActiveRef = useRef(false);
  const activeTouchPointersRef = useRef<Map<number, Point>>(new Map());

  // 1. Wheel & Pinch-to-Zoom Listener (passive: false to prevent browser zoom)
  useEffect(() => {
    const el = viewportRef.current;
    if (!el) return;

    function handleWheel(e: WheelEvent) {
      e.preventDefault();
      const rect = el?.getBoundingClientRect();

      if (e.ctrlKey) {
        // Pinch-to-zoom on trackpad or Ctrl+MouseWheel (Shift = micro-zoom)
        const zoomFactor = calculateWheelZoomFactor(e.deltaY, e.deltaMode, e.shiftKey);
        const targetScale = canvasStore.getState().camera.scale * zoomFactor;

        canvasStore.zoomAtPoint(targetScale, { x: e.clientX, y: e.clientY }, rect);
      } else {
        // Two-finger scroll on trackpad or regular MouseWheel to Pan
        const dx = -e.deltaX;
        const dy = -e.deltaY;
        canvasStore.panBy(dx, dy);
      }
    }

    el.addEventListener('wheel', handleWheel, { passive: false });
    return () => el.removeEventListener('wheel', handleWheel);
  }, []);

  // 2. Spacebar Key Listener for Pan Navigation
  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      const target = e.target as HTMLElement;
      if (
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)
      ) {
        return;
      }

      if (e.code === 'Space' && !e.repeat) {
        e.preventDefault();
        canvasStore.setIsSpacePressed(true);
      }
    }

    function handleKeyUp(e: KeyboardEvent) {
      if (e.code === 'Space') {
        canvasStore.setIsSpacePressed(false);
        if (isDraggingRef.current) {
          isDraggingRef.current = false;
          canvasStore.setIsPanning(false);
        }
      }
    }

    function handleBlur() {
      isPenActiveRef.current = false;
      activeTouchPointersRef.current.clear();
      touchStateRef.current = null;
    }

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    window.addEventListener('blur', handleBlur);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      window.removeEventListener('blur', handleBlur);
    };
  }, []);

  // Reusable PDF document canvas widget creator (Milestone 11.1)
  const insertPdfDocument = useCallback((file: File, worldPoint?: Point) => {
    const reader = new FileReader();
    reader.onload = async (event) => {
      const dataUrl = event.target?.result as string;
      if (!dataUrl) return;

      try {
        const pdfjsLib = await loadPdfJs();
        const bytes = dataUrlToUint8Array(dataUrl);
        const loadingTask = pdfjsLib.getDocument({
          data: bytes,
          cMapUrl: PDF_CMAP_URL,
          cMapPacked: true,
        });
        const pdfDoc = await loadingTask.promise;
        // PDF user units are 1/72", while CSS pixels are 1/96": import at the
        // page's natural CSS-DPI width, clamped to a readable canvas range.
        const firstPage = await pdfDoc.getPage(1);
        const firstVp = firstPage.getViewport({ scale: 1.0 });
        const targetWidth = Math.min(1400, Math.max(420, Math.round(firstVp.width * (96 / 72))));
        const pageGap = 16;
        const headerHeight = 46;
        let totalPagesHeight = 0;
        for (let p = 1; p <= pdfDoc.numPages; p++) {
          const vp = p === 1 ? firstVp : (await pdfDoc.getPage(p)).getViewport({ scale: 1.0 });
          totalPagesHeight += Math.round((vp.height / vp.width) * targetWidth);
          if (p < pdfDoc.numPages) {
            totalPagesHeight += pageGap;
          }
        }
        const targetHeight = totalPagesHeight + headerHeight;

        const rect = viewportRef.current?.getBoundingClientRect();
        const screenCenter = {
          x: rect ? rect.left + rect.width / 2 : window.innerWidth / 2,
          y: rect ? rect.top + rect.height / 2 : window.innerHeight / 2,
        };
        const insertPt = worldPoint || screenToWorld(screenCenter, camera, rect);

        const timestamp = Date.now();
        const posX = Math.round(insertPt.x - targetWidth / 2);
        const posY = Math.round(insertPt.y - Math.min(100, targetHeight / 2));

        const docEntity: PDFDocumentEntity = {
          id: `pdf_${timestamp}_${Math.random().toString(36).slice(2, 6)}`,
          type: 'pdf_document',
          x: posX,
          y: posY,
          width: targetWidth,
          height: targetHeight,
          title: file.name || 'PDF Document',
          pdfData: dataUrl,
          currentPage: 1,
          totalPages: pdfDoc.numPages,
          isLocked: false,
          zIndex: 70,
          bounds: {
            minX: posX,
            minY: posY,
            maxX: posX + targetWidth,
            maxY: posY + targetHeight,
          },
          createdAt: timestamp,
          updatedAt: timestamp,
        };

        historyManager.inUndoGroup(`Insert PDF Document: ${file.name}`, () => {
          sceneStore.addEntity(docEntity, true);
        });
        selectionStore.select(docEntity.id);
        toastStore.show({
          message: `Inserted "${file.name}" (${pdfDoc.numPages} ${pdfDoc.numPages === 1 ? 'page' : 'pages'})`,
          durationMs: 3000,
        });
      } catch (pdfErr) {
        console.error('[CanvasViewport] Failed to parse PDF:', pdfErr);
        toastStore.show({
          message: 'Failed to parse PDF document.',
          durationMs: 4000,
        });
      }
    };
    reader.readAsDataURL(file);
  }, [camera]);

  // 3. Object Insertion Listener from Create Flyout (Module 93425)
  useEffect(() => {
    function handleInsertObject(e: Event) {
      const customEvent = e as CustomEvent<{ type: string; payload?: any }>;
      const { type, payload } = customEvent.detail;
      const rect = viewportRef.current?.getBoundingClientRect();

      const screenCenter = {
        x: rect ? rect.left + rect.width / 2 : window.innerWidth / 2,
        y: rect ? rect.top + rect.height / 2 : window.innerHeight / 2,
      };

      const worldCenter = screenToWorld(screenCenter, camera, rect);
      const timestamp = Date.now();
      let entity: CanvasEntity | null = null;

      switch (type) {
        case 'note': {
          entity = {
            id: `note_${timestamp}_${Math.random().toString(36).slice(2, 6)}`,
            type: 'note',
            x: Math.round(worldCenter.x - 100),
            y: Math.round(worldCenter.y - 100),
            width: 200,
            height: 200,
            text: '',
            color: payload?.color || '#FFF1A8',
            reactions: [],
            zIndex: 200,
            bounds: {
              minX: worldCenter.x - 100,
              minY: worldCenter.y - 100,
              maxX: worldCenter.x + 100,
              maxY: worldCenter.y + 100,
            },
            createdAt: timestamp,
            updatedAt: timestamp,
          };
          break;
        }

        case 'noteGrid': {
          const defaultNotes = [
            { id: `g1_${timestamp}`, text: '', color: '#FFF1A8', reactions: [] },
            { id: `g2_${timestamp}`, text: '', color: '#D4F5B0', reactions: [] },
            { id: `g3_${timestamp}`, text: '', color: '#C8EBFA', reactions: [] },
          ];
          entity = {
            id: `notegrid_${timestamp}_${Math.random().toString(36).slice(2, 6)}`,
            type: 'noteGrid',
            x: Math.round(worldCenter.x - 270),
            y: Math.round(worldCenter.y - 140),
            width: 540,
            height: 280,
            title: 'Note Grid',
            notes: defaultNotes,
            zIndex: 200,
            bounds: {
              minX: worldCenter.x - 270,
              minY: worldCenter.y - 140,
              maxX: worldCenter.x + 270,
              maxY: worldCenter.y + 140,
            },
            createdAt: timestamp,
            updatedAt: timestamp,
          };
          break;
        }

        case 'text': {
          const fontSize = payload?.fontSize || 18;
          entity = {
            id: `text_${timestamp}_${Math.random().toString(36).slice(2, 6)}`,
            type: 'text',
            x: Math.round(worldCenter.x - 120),
            y: Math.round(worldCenter.y - 30),
            width: 240,
            height: fontSize >= 24 ? 60 : 40,
            text: payload?.text || (fontSize >= 24 ? 'Heading' : 'Click to type...'),
            fontSize,
            color: '#1F1F1F',
            zIndex: 200,
            bounds: {
              minX: worldCenter.x - 120,
              minY: worldCenter.y - 30,
              maxX: worldCenter.x + 120,
              maxY: worldCenter.y + 30,
            },
            createdAt: timestamp,
            updatedAt: timestamp,
          };
          break;
        }

        case 'shape': {
          const shapeType = payload?.shapeType || 'rectangle';
          const isLineOrArrow = shapeType === 'arrow' || shapeType === 'line';
          const w = isLineOrArrow ? 200 : 160;
          const h = isLineOrArrow ? 40 : 140;
          entity = {
            id: `shape_${timestamp}_${Math.random().toString(36).slice(2, 6)}`,
            type: 'shape',
            x: Math.round(worldCenter.x - w / 2),
            y: Math.round(worldCenter.y - h / 2),
            width: w,
            height: h,
            shapeType,
            strokeColor: '#0078D4',
            fillColor: 'transparent',
            strokeWidth: 2,
            zIndex: 200,
            bounds: {
              minX: worldCenter.x - w / 2,
              minY: worldCenter.y - h / 2,
              maxX: worldCenter.x + w / 2,
              maxY: worldCenter.y + h / 2,
            },
            createdAt: timestamp,
            updatedAt: timestamp,
          };
          break;
        }

        case 'reaction': {
          const size = 48;
          entity = {
            id: `reaction_${timestamp}_${Math.random().toString(36).slice(2, 6)}`,
            type: 'reaction',
            x: Math.round(worldCenter.x - size / 2),
            y: Math.round(worldCenter.y - size / 2),
            size,
            reactionType: payload?.reactionType || 'like',
            zIndex: 250,
            bounds: {
              minX: worldCenter.x - size / 2,
              minY: worldCenter.y - size / 2,
              maxX: worldCenter.x + size / 2,
              maxY: worldCenter.y + size / 2,
            },
            createdAt: timestamp,
            updatedAt: timestamp,
          };
          break;
        }

        case 'image': {
          const imgW = payload?.width || 360;
          const imgH = payload?.height || 270;
          const posX = Math.round(payload?.x !== undefined ? payload.x : worldCenter.x - imgW / 2);
          const posY = Math.round(payload?.y !== undefined ? payload.y : worldCenter.y - imgH / 2);
          const isLocked = Boolean(payload?.isLockedToBackground);

          entity = {
            id: `image_${timestamp}_${Math.random().toString(36).slice(2, 6)}`,
            type: 'image',
            x: posX,
            y: posY,
            width: imgW,
            height: imgH,
            src: payload?.url || '',
            isLockedToBackground: isLocked,
            isLocked: isLocked,
            fileName: payload?.name,
            zIndex: isLocked ? 50 : 100,
            bounds: {
              minX: posX,
              minY: posY,
              maxX: posX + imgW,
              maxY: posY + imgH,
            },
            createdAt: timestamp,
            updatedAt: timestamp,
          };
          break;
        }
      }

      if (entity) {
        sceneStore.addEntity(entity, true);
        if (!entity.isLocked && !(entity.type === 'image' && (entity as any).isLockedToBackground)) {
          inkingStore.selectTool('Select');
          selectionStore.select(entity.id);
        }
      }
    }

    // Listen to PDF Picker trigger event: inserts interactive PDF document widget (Milestone 11.1)
    function handleOpenPdf(e: Event) {
      const customEvent = e as CustomEvent<{ file: File; useModal?: boolean }>;
      if (customEvent.detail?.file) {
        if (customEvent.detail.useModal) {
          setPdfPickerFile(customEvent.detail.file);
        } else {
          insertPdfDocument(customEvent.detail.file);
        }
      }
    }

    // Clipboard Paste Listener (Ctrl+V / Paste)
    async function handlePaste(e: ClipboardEvent) {
      const target = e.target as HTMLElement;
      if (
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)
      ) {
        return;
      }

      // 1. Serialized whiteboard entities
      const clipboardText = e.clipboardData?.getData('text/plain') || '';
      const payload = parseClipboardPayload(clipboardText);
      if (payload && payload.entities && payload.entities.length > 0) {
        e.preventDefault();
        pasteEntities(payload.entities);
        return;
      }

      // 2. Images from clipboard items OR files (image wins over accompanying text)
      const clipboardFiles: File[] = [];
      const dataTransfer = e.clipboardData;
      if (dataTransfer?.files) {
        for (let i = 0; i < dataTransfer.files.length; i += 1) {
          const file = dataTransfer.files[i];
          if (file && file.type.startsWith('image/')) clipboardFiles.push(file);
        }
      }
      if (dataTransfer?.items) {
        for (let i = 0; i < dataTransfer.items.length; i += 1) {
          const item = dataTransfer.items[i];
          if (item.kind === 'file' && item.type.startsWith('image/')) {
            const file = item.getAsFile();
            if (file) clipboardFiles.push(file);
          }
        }
      }

      const imageFile = clipboardFiles[0];
      if (imageFile) {
        e.preventDefault();
        clearInMemoryClipboardBuffer();
        await pasteImageBlob(imageFile);
        return;
      }

      // 3. Fresh external plain text invalidates any previously copied canvas objects
      if (clipboardText.trim().length > 0) {
        e.preventDefault();
        clearInMemoryClipboardBuffer();
        pastePlainText(clipboardText.trim());
        return;
      }

      // 4. Fallback: live system clipboard entities or the in-memory buffer
      const fallbackEntities = await getClipboardEntities();
      if (fallbackEntities && fallbackEntities.length > 0) {
        e.preventDefault();
        pasteEntities(fallbackEntities);
        return;
      }
    }

    window.addEventListener('wb-insert-object', handleInsertObject);
    window.addEventListener('wb-open-pdf-picker', handleOpenPdf);
    window.addEventListener('paste', handlePaste);

    return () => {
      window.removeEventListener('wb-insert-object', handleInsertObject);
      window.removeEventListener('wb-open-pdf-picker', handleOpenPdf);
      window.removeEventListener('paste', handlePaste);
    };
  }, [camera, insertPdfDocument]);

  // 4. Pointer Handlers (Panning & Inking Tools: Select, Hand, Pen, Highlighter, Laser, Eraser)
  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    // If an editable input is active, blur it when clicking the canvas
    if (
      document.activeElement &&
      document.activeElement instanceof HTMLElement &&
      (document.activeElement.tagName === 'INPUT' ||
        document.activeElement.tagName === 'TEXTAREA' ||
        document.activeElement.isContentEditable)
    ) {
      const targetEl = e.target as HTMLElement;
      if (!targetEl.closest('input, textarea, [contenteditable="true"]')) {
        document.activeElement.blur();
      }
    }

    const activeTool = inkingStore.getState().selectedTool;
    const target = e.target as HTMLElement;

    // Check if clicked over interactive floating UI
    const isInteractiveFloatingUI = Boolean(
      target.closest &&
        target.closest(
          '#whiteboard-ink-toolbar, .wb-topbar, #topbar, .wb-acrylic-topbar, .wb-pdf-header, .wb-modal-overlay, #create-panel-menu, #wb-create-flyout, #wb-selection-context-menu, [id^="wb-context-"], .wb-selection-action-btn, .wb-color-picker-popover, #wb-selection-container button, [id^="wb-note-"] textarea, [id^="wb-text-"] textarea'
        )
    );

    const isPen = e.pointerType === 'pen';
    const isTouch = e.pointerType === 'touch';

    // Hardware Palm Rejection: If stylus pen is active/down, discard incoming touch events
    if (isPenActiveRef.current && isTouch) {
      return;
    }

    if (isPen) {
      isPenActiveRef.current = true;
    }

    if (isTouch) {
      activeTouchPointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

      // Multi-touch gesture handling (pinch-to-zoom & two-finger pan)
      if (activeTouchPointersRef.current.size >= 2) {
        // Cancel active single-touch stroke immediately to prevent stray ink dots
        if (penTool.isCurrentlyDrawing()) penTool.cancel();
        if (highlighterTool.isCurrentlyDrawing()) highlighterTool.cancel();
        if (laserTool.isCurrentlyDrawing()) laserTool.cancel();
        if (eraserTool.isCurrentlyErasing()) eraserTool.cancel();
        if (lassoTool.isCurrentlyLassoing()) lassoTool.cancel();
        selectTool.cancel();

        const [t1, t2] = Array.from(activeTouchPointersRef.current.values()) as [Point, Point];
        const dist = Math.hypot(t1.x - t2.x, t1.y - t2.y);
        const midpoint = { x: (t1.x + t2.x) / 2, y: (t1.y + t2.y) / 2 };

        touchStateRef.current = {
          initialDistance: Math.max(10, dist),
          initialScale: camera.scale,
          lastMidpoint: midpoint,
        };
        isDraggingRef.current = false;
        canvasStore.setIsPanning(true);
        return;
      }

      // Single touch navigation when inkWithTouch is disabled
      if (!inking.inkWithTouch) {
        if (!isInteractiveFloatingUI) {
          e.preventDefault();
          try {
            e.currentTarget.setPointerCapture(e.pointerId);
          } catch {}
          isDraggingRef.current = true;
          lastPointerRef.current = { x: e.clientX, y: e.clientY };
          canvasStore.setIsPanning(true);
        }
        return;
      }
    }

    // 1. Right-Click Hold & Drag Viewport Pan (Milestone 15.1 & Milestone 27.1)
    if (e.button === 2) {
      if (!isInteractiveFloatingUI) {
        e.preventDefault();
        try {
          e.currentTarget.setPointerCapture(e.pointerId);
        } catch {
          // Ignore if pointer capture fails
        }
        isRightClickDownRef.current = true;
        isRightClickPanningRef.current = false;
        hasRightClickDraggedRef.current = false;
        rightClickStartPosRef.current = { x: e.clientX, y: e.clientY };
        lastPointerRef.current = { x: e.clientX, y: e.clientY };
        return;
      }
    }

    // 2. Middle-Click (Scroll Wheel) Hold & Drag Quick Erase (Milestone 15.2)
    if (e.button === 1) {
      e.preventDefault();
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // Ignore if pointer capture fails
      }
      previousToolRef.current = activeTool;
      isMiddleClickErasingRef.current = true;
      const rect = viewportRef.current?.getBoundingClientRect();
      eraserTool.onPointerDown(e, camera, rect);
      return;
    }

    // 3. Spacebar + Left Click or Hand Tool Pan
    const isSpacePan = isSpacePressed && e.button === 0;
    const isHandPan = activeTool === 'Hand' && e.button === 0;

    if (isSpacePan || isHandPan) {
      e.preventDefault();
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // Ignore if pointer capture fails
      }
      isDraggingRef.current = true;
      lastPointerRef.current = { x: e.clientX, y: e.clientY };
      canvasStore.setIsPanning(true);
      return;
    }

    if (e.button === 0) {
      const rect = viewportRef.current?.getBoundingClientRect();

      if (rect && isInkingToolRef.current) {
        hoverPosRef.current = {
          x: e.clientX - rect.left,
          y: e.clientY - rect.top,
        };
        isHoveringCanvasRef.current = true;
        scheduleHoverCursorUpdate();
      }

      // In Select mode: hit-test or initiate rectangular marquee drag
      if (activeTool === 'Select') {
        const isInteractive = Boolean(
          target.closest &&
            target.closest(
              '#wb-selection-container, #wb-selection-context-menu, [id^="wb-context-"], .wb-selection-action-btn, [id^="wb-note-"], [id^="wb-notegrid-"], [id^="wb-text-"], [id^="wb-shape-"], [id^="wb-reaction-"], [id^="wb-image-"], .wb-pdf-header, .textLayer, [id^="wb-grid-"], #whiteboard-ink-toolbar, #create-panel-menu, #wb-create-flyout'
            )
        );
        if (!isInteractive) {
          e.preventDefault();
          try {
            e.currentTarget.setPointerCapture(e.pointerId);
          } catch {}
          selectTool.onPointerDown(e, camera, rect);
        }
        return;
      }

      if (activeTool.startsWith('Pen')) {
        e.preventDefault();
        try {
          e.currentTarget.setPointerCapture(e.pointerId);
        } catch {}
        penTool.onPointerDown(e, camera, rect);
      } else if (activeTool === 'Highlighter') {
        e.preventDefault();
        try {
          e.currentTarget.setPointerCapture(e.pointerId);
        } catch {}
        highlighterTool.onPointerDown(e, camera, rect);
      } else if (activeTool === 'Laser') {
        e.preventDefault();
        try {
          e.currentTarget.setPointerCapture(e.pointerId);
        } catch {}
        laserTool.onPointerDown(e, camera, rect);
      } else if (activeTool === 'Eraser') {
        e.preventDefault();
        try {
          e.currentTarget.setPointerCapture(e.pointerId);
        } catch {}
        eraserTool.onPointerDown(e, camera, rect);
      } else if (activeTool === 'FreeformLasso') {
        e.preventDefault();
        try {
          e.currentTarget.setPointerCapture(e.pointerId);
        } catch {}
        lassoTool.onPointerDown(e, camera, rect);
      }
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const isTouch = e.pointerType === 'touch';

    // Hardware Palm Rejection: Discard touch movements when pen is active
    if (isPenActiveRef.current && isTouch) {
      return;
    }

    if (isTouch && activeTouchPointersRef.current.has(e.pointerId)) {
      activeTouchPointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

      // Multi-touch pinch-to-zoom & pan
      if (activeTouchPointersRef.current.size >= 2 && touchStateRef.current) {
        e.preventDefault();
        const [t1, t2] = Array.from(activeTouchPointersRef.current.values()) as [Point, Point];
        const dist = Math.hypot(t1.x - t2.x, t1.y - t2.y);
        const midpoint = { x: (t1.x + t2.x) / 2, y: (t1.y + t2.y) / 2 };

        const dx = midpoint.x - touchStateRef.current.lastMidpoint.x;
        const dy = midpoint.y - touchStateRef.current.lastMidpoint.y;
        touchStateRef.current.lastMidpoint = midpoint;
        canvasStore.panBy(dx, dy);

        const rect = viewportRef.current?.getBoundingClientRect();
        const distanceRatio = dist / touchStateRef.current.initialDistance;
        const targetScale = touchStateRef.current.initialScale * distanceRatio;
        canvasStore.zoomAtPoint(targetScale, midpoint, rect);
        return;
      }

      // Single-touch pan when inkWithTouch is off
      if (!inking.inkWithTouch && isDraggingRef.current) {
        e.preventDefault();
        const dx = e.clientX - lastPointerRef.current.x;
        const dy = e.clientY - lastPointerRef.current.y;
        lastPointerRef.current = { x: e.clientX, y: e.clientY };
        canvasStore.panBy(dx, dy);
        return;
      }
    }
    // 1. Right-Click Drag Pan (Threshold > 3px activates smooth panning hand)
    if (isRightClickDownRef.current) {
      e.preventDefault();
      const dist = Math.hypot(
        e.clientX - rightClickStartPosRef.current.x,
        e.clientY - rightClickStartPosRef.current.y
      );
      if (dist > 3) {
        if (!hasRightClickDraggedRef.current) {
          hasRightClickDraggedRef.current = true;
          isRightClickPanningRef.current = true;
          isDraggingRef.current = true;
          canvasStore.setIsPanning(true);
        }
        const dx = e.clientX - lastPointerRef.current.x;
        const dy = e.clientY - lastPointerRef.current.y;
        lastPointerRef.current = { x: e.clientX, y: e.clientY };
        canvasStore.panBy(dx, dy);
      }
      return;
    }

    // 2. Active Viewport Panning (Space+Drag, Hand Drag)
    if (isDraggingRef.current) {
      e.preventDefault();
      const dx = e.clientX - lastPointerRef.current.x;
      const dy = e.clientY - lastPointerRef.current.y;
      lastPointerRef.current = { x: e.clientX, y: e.clientY };
      canvasStore.panBy(dx, dy);
      return;
    }

    const rect = viewportRef.current?.getBoundingClientRect();

    // 2. Middle-Click Quick Erase Drag (Milestone 15.2)
    if (isMiddleClickErasingRef.current) {
      e.preventDefault();
      eraserTool.onPointerMove(e, camera, rect);
      return;
    }

    const activeTool = inkingStore.getState().selectedTool;

    // Track hover position for real-time dynamic inking cursors (skip non-inking tools)
    if (rect && isInkingToolRef.current) {
      const target = e.target as HTMLElement;
      const isOverFloatingUI = Boolean(
        target.closest &&
          target.closest(
            '#whiteboard-ink-toolbar, .wb-topbar, #topbar, .wb-acrylic-topbar, .wb-pdf-header, .wb-modal-overlay, #create-panel-menu, #wb-create-flyout, #wb-selection-context-menu, [id^="wb-context-"], .wb-selection-action-btn, .wb-color-picker-popover, #wb-selection-container button, [id^="wb-note-"] textarea, [id^="wb-text-"] textarea, [id^="wb-shape-"] textarea'
          )
      );

      if (isOverFloatingUI) {
        if (isHoveringCanvasRef.current) {
          isHoveringCanvasRef.current = false;
          scheduleHoverCursorUpdate();
        }
      } else {
        hoverPosRef.current = {
          x: e.clientX - rect.left,
          y: e.clientY - rect.top,
        };
        isHoveringCanvasRef.current = true;
        scheduleHoverCursorUpdate();
      }
    }

    if (activeTool === 'Select') {
      selectTool.onPointerMove(e, camera, rect);
    } else if (penTool.isCurrentlyDrawing()) {
      e.preventDefault();
      penTool.onPointerMove(e, camera, rect);
    } else if (highlighterTool.isCurrentlyDrawing()) {
      e.preventDefault();
      highlighterTool.onPointerMove(e, camera, rect);
    } else if (laserTool.isCurrentlyDrawing()) {
      e.preventDefault();
      laserTool.onPointerMove(e, camera, rect);
    } else if (lassoTool.isCurrentlyLassoing()) {
      e.preventDefault();
      lassoTool.onPointerMove(e, camera, rect);
    }

    if (activeTool === 'Eraser' || eraserTool.isCurrentlyErasing()) {
      eraserTool.onPointerMove(e, camera, rect);
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'pen') {
      isPenActiveRef.current = false;
    }

    if (e.pointerType === 'touch') {
      activeTouchPointersRef.current.delete(e.pointerId);
      if (activeTouchPointersRef.current.size < 2) {
        touchStateRef.current = null;
      }
      if (activeTouchPointersRef.current.size === 0) {
        if (isDraggingRef.current && !inking.inkWithTouch) {
          isDraggingRef.current = false;
          canvasStore.setIsPanning(false);
          try {
            e.currentTarget.releasePointerCapture(e.pointerId);
          } catch {}
          return;
        }
      }
    }
    // 1. Release Right-Click (Pan Hand vs Single-Click Context Options)
    if (e.button === 2 || isRightClickDownRef.current) {
      const wasDragged = hasRightClickDraggedRef.current;
      isRightClickDownRef.current = false;
      isRightClickPanningRef.current = false;
      hasRightClickDraggedRef.current = false;
      isDraggingRef.current = false;
      canvasStore.setIsPanning(false);

      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {
        // Ignore if already released
      }

      if (wasDragged) {
        // Panning session finished cleanly without triggering selection or context menu
        return;
      }

      // Single Right-Click Click & Release without dragging:
      // Hit-test at pointer world coordinates!
      const rect = viewportRef.current?.getBoundingClientRect();
      const clickWorld = screenToWorld({ x: e.clientX, y: e.clientY }, camera, rect);
      const hitEntity = findTopEntityAtPoint(clickWorld, 8);

      if (hitEntity) {
        // If the hit entity is not currently selected, select it
        if (!selectionStore.isSelected(hitEntity.id)) {
          selectionStore.select(hitEntity.id, false);
        }
        // Floating context bar is automatically rendered for the selected entity!
      } else {
        // Single right-click on empty canvas: deselect all
        selectionStore.clearSelection();
      }
      return;
    }

    // 2. Release Viewport Pan (Space, Hand)
    if (isDraggingRef.current) {
      isDraggingRef.current = false;
      canvasStore.setIsPanning(false);
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {
        // Ignore if already released
      }
      return;
    }

    const rect = viewportRef.current?.getBoundingClientRect();

    // 2. Release Middle-Click Quick Erase (Milestone 15.2)
    if (isMiddleClickErasingRef.current) {
      isMiddleClickErasingRef.current = false;
      eraserTool.onPointerUp(e);
      eraserTool.cancel();
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {
        // Ignore if already released
      }

      if (previousToolRef.current) {
        inkingStore.selectTool(previousToolRef.current);
        previousToolRef.current = null;
      }
      return;
    }

    const activeTool = inkingStore.getState().selectedTool;

    if (activeTool === 'Select') {
      selectTool.onPointerUp(e, camera, rect);
    }
    if (penTool.isCurrentlyDrawing()) {
      penTool.onPointerUp(e, camera, rect);
    }
    if (highlighterTool.isCurrentlyDrawing()) {
      highlighterTool.onPointerUp(e);
    }
    if (laserTool.isCurrentlyDrawing()) {
      laserTool.onPointerUp(e);
    }
    if (eraserTool.isCurrentlyErasing()) {
      eraserTool.onPointerUp(e);
    }
    if (lassoTool.isCurrentlyLassoing()) {
      lassoTool.onPointerUp(e, camera, rect);
    }

    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // Ignore if already released
    }
  };

  const handlePointerCancel = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'pen') {
      isPenActiveRef.current = false;
    }
    if (e.pointerType === 'touch') {
      activeTouchPointersRef.current.delete(e.pointerId);
      if (activeTouchPointersRef.current.size < 2) {
        touchStateRef.current = null;
      }
      if (activeTouchPointersRef.current.size === 0 && !inking.inkWithTouch) {
        isDraggingRef.current = false;
        canvasStore.setIsPanning(false);
      }
    }
    isRightClickDownRef.current = false;
    hasRightClickDraggedRef.current = false;
    isRightClickPanningRef.current = false;
    if (isDraggingRef.current) {
      isDraggingRef.current = false;
      canvasStore.setIsPanning(false);
    }
    if (isMiddleClickErasingRef.current) {
      isMiddleClickErasingRef.current = false;
      eraserTool.cancel();
      if (previousToolRef.current) {
        inkingStore.selectTool(previousToolRef.current);
        previousToolRef.current = null;
      }
    }
    const activeTool = inkingStore.getState().selectedTool;
    if (activeTool === 'Select') {
      selectTool.cancel();
    }
    if (penTool.isCurrentlyDrawing()) {
      penTool.cancel();
    }
    if (highlighterTool.isCurrentlyDrawing()) {
      highlighterTool.cancel();
    }
    if (laserTool.isCurrentlyDrawing()) {
      laserTool.cancel();
    }
    if (eraserTool.isCurrentlyErasing()) {
      eraserTool.cancel();
    }
    if (lassoTool.isCurrentlyLassoing()) {
      lassoTool.cancel();
    }
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // Ignore if already released
    }
  };

  const handlePointerLeave = () => {
    isPenActiveRef.current = false;
    if (isHoveringCanvasRef.current || hoverPosRef.current !== null) {
      isHoveringCanvasRef.current = false;
      hoverPosRef.current = null;
      syncHoverCursorDom();
    }
    if (!isMiddleClickErasingRef.current) {
      eraserTool.onPointerLeave();
    }
  };

  // 4. Touch Handlers for Two-Finger Pan and Pinch-Zoom
  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (e.touches.length === 2) {
      const t1 = e.touches[0];
      const t2 = e.touches[1];
      const distance = Math.hypot(t1.clientX - t2.clientX, t1.clientY - t2.clientY);
      const midpoint = {
        x: (t1.clientX + t2.clientX) / 2,
        y: (t1.clientY + t2.clientY) / 2,
      };

      touchStateRef.current = {
        initialDistance: distance,
        initialScale: camera.scale,
        lastMidpoint: midpoint,
      };
      canvasStore.setIsPanning(true);
    }
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    if (e.touches.length === 2 && touchStateRef.current) {
      e.preventDefault();
      const t1 = e.touches[0];
      const t2 = e.touches[1];
      const distance = Math.hypot(t1.clientX - t2.clientX, t1.clientY - t2.clientY);
      const midpoint = {
        x: (t1.clientX + t2.clientX) / 2,
        y: (t1.clientY + t2.clientY) / 2,
      };

      // 1. Pan delta
      const dx = midpoint.x - touchStateRef.current.lastMidpoint.x;
      const dy = midpoint.y - touchStateRef.current.lastMidpoint.y;
      touchStateRef.current.lastMidpoint = midpoint;
      canvasStore.panBy(dx, dy);

      // 2. Pinch zoom
      const rect = viewportRef.current?.getBoundingClientRect();
      const distanceRatio = distance / touchStateRef.current.initialDistance;
      const targetScale = touchStateRef.current.initialScale * distanceRatio;
      canvasStore.zoomAtPoint(targetScale, midpoint, rect);
    }
  };

  const handleTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    if (e.touches.length < 2) {
      touchStateRef.current = null;
      canvasStore.setIsPanning(false);
    }
  };

  // Determine dynamic cursor (Milestone 12.2)
  const activeTool = inking.selectedTool;
  const isPenActive = activeTool.startsWith('Pen');
  const isInkingTool =
    isPenActive ||
    activeTool === 'Highlighter' ||
    activeTool === 'Laser' ||
    activeTool === 'Eraser';
  isInkingToolRef.current = isInkingTool;

  // Re-sync imperative cursor visibility whenever tool or pan state changes.
  useEffect(() => {
    syncHoverCursorDom();
  }, [activeTool, isInkingTool, isPanning, isSpacePressed, eraserCursor?.isDown, syncHoverCursorDom]);

  const cursorStyle = resolveBaseCursor(isPanning, isSpacePressed, activeTool);

  // Live inking cursor dimensions & colors (Milestone 12.2)
  const activeSlot = isPenActive ? (activeTool as PenSlot) : 'Pen1';
  const currentPen = inking.pens[activeSlot] || inking.pens.Pen1;
  const penScreenRadius = Math.max(2, (currentPen.thickness * camera.scale) / 2);
  const penDisplayColor =
    currentPen.effect === 'rainbow'
      ? '#FF4E00'
      : currentPen.effect === 'galaxy'
      ? '#AE198D'
      : currentPen.color;

  // Milestone 39: the live preview uses the same deterministic anchor/phase as
  // the committed stroke (identical stroke ID + points[0]) for a seamless pen-up.
  const liveGradientCoords = liveStroke ? calculateStrokeGradientCoords(liveStroke) : null;
  const liveEffectPaint =
    liveStroke?.effect === 'rainbow'
      ? 'url(#liveRainbowGradient)'
      : liveStroke?.effect === 'galaxy'
      ? 'url(#liveGalaxyGradient)'
      : liveStroke?.color;

  const hlWidth = Math.max(8, inking.highlighter.thickness * camera.scale);
  const hlHeight = Math.max(3, inking.highlighter.thickness * 0.35 * camera.scale);

  // Drag and drop handlers for local images & PDF documents
  const handleDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'copy';
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    const files = e.dataTransfer.files;
    if (!files || files.length === 0) return;

    const rect = viewportRef.current?.getBoundingClientRect();
    const dropWorld = screenToWorld({ x: e.clientX, y: e.clientY }, camera, rect);

    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      if (file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')) {
        insertPdfDocument(file, dropWorld);
        break;
      } else if (file.type.startsWith('image/') || /\.(png|jpe?g|webp|svg)$/i.test(file.name)) {
        const reader = new FileReader();
        const offsetX = i * 24;
        const offsetY = i * 24;
        reader.onload = (event) => {
          const dataUrl = event.target?.result as string;
          const img = new Image();
          img.onload = () => {
            let w = img.naturalWidth || 360;
            let h = img.naturalHeight || 270;
            const maxDim = 480;
            if (w > maxDim || h > maxDim) {
              if (w > h) {
                h = Math.round((h * maxDim) / w);
                w = maxDim;
              } else {
                w = Math.round((w * maxDim) / h);
                h = maxDim;
              }
            }

            const timestamp = Date.now();
            const imageEntity: CanvasEntity = {
              id: `image_drop_${timestamp}_${Math.random().toString(36).slice(2, 6)}`,
              type: 'image',
              x: Math.round(dropWorld.x + offsetX - w / 2),
              y: Math.round(dropWorld.y + offsetY - h / 2),
              width: w,
              height: h,
              src: dataUrl,
              isLockedToBackground: false,
              isLocked: false,
              fileName: file.name,
              zIndex: 100,
              bounds: {
                minX: Math.round(dropWorld.x + offsetX - w / 2),
                minY: Math.round(dropWorld.y + offsetY - h / 2),
                maxX: Math.round(dropWorld.x + offsetX + w / 2),
                maxY: Math.round(dropWorld.y + offsetY + h / 2),
              },
              createdAt: timestamp,
              updatedAt: timestamp,
            };

            historyManager.inUndoGroup(`Drop Image: ${file.name}`, () => {
              sceneStore.addEntity(imageEntity, true);
            });
            selectionStore.select(imageEntity.id);
          };
          img.src = dataUrl;
        };
        reader.readAsDataURL(file);
      }
    }
  };

  return (
    <div
      id="canvasViewPort"
      ref={viewportRef}
      role="region"
      aria-label="Interactive Canvas Viewport"
      tabIndex={0}
      onDragOver={handleDragOver}
      onDrop={handleDrop}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerCancel}
      onPointerLeave={handlePointerLeave}
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      onTouchCancel={handleTouchEnd}
      onContextMenu={(e) => {
        // Suppress native browser context menu during or following right-click drag pan (Milestone 15.1)
        const target = e.target as HTMLElement;
        const isEditable =
          target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable;
        if (!isEditable) {
          e.preventDefault();
        }
      }}
      style={{
        width: '100%',
        height: '100%',
        position: 'relative',
        overflow: 'hidden',
        cursor: cursorStyle,
        outline: 'none',
        backgroundColor: 'var(--wb-canvas-background)',
        transition: 'background-color 0.25s ease',
      }}
    >
      {/* Transform Wrapper for Canvas Objects & Inking Layers (Module 415906: transformWrapper) */}
      <div
        ref={transformWrapperRef}
        id="transformWrapper"
        style={{
          position: 'absolute',
          top: 0,
          left: 0,
          width: '100%',
          height: '100%',
          pointerEvents: 'auto',
          ...toTransformStyle(camera),
        }}
      >
        {/* Open Whiteboard Adaptive Vector Grid Background */}
        <GridBackground viewportSize={viewportSize} />

        <div id="canvasContent" style={{ position: 'relative', width: '100%', height: '100%' }}>
          {/* Spatial Viewport-Culled Canvas Entities */}
          <CanvasEntities entities={visibleEntities} />

          {/* Open Whiteboard Interactive Ruler Overlay */}
          <RulerWidget />

          {/* Magnetic Alignment Guide Lines (Milestone 40) */}
          <AlignmentGuidesOverlay />

          {/* Fluent Selection Bounding Box & Handles */}
          <SelectionOverlay />

          {/* Fluent Rectangular Marquee Selection Box */}
          {liveMarquee && liveMarquee.isMarqueeActive && (
            <div
              id="wb-marquee-box"
              style={{
                position: 'absolute',
                left: `${liveMarquee.worldBox.minX}px`,
                top: `${liveMarquee.worldBox.minY}px`,
                width: `${liveMarquee.worldBox.maxX - liveMarquee.worldBox.minX}px`,
                height: `${liveMarquee.worldBox.maxY - liveMarquee.worldBox.minY}px`,
                border: '1.5px dashed #0078D4',
                backgroundColor: 'rgba(0, 120, 215, 0.15)',
                pointerEvents: 'none',
                zIndex: 650,
              }}
            />
          )}

          {/* 1. Real-Time Live Highlighter Inking Preview (zIndex: 90 behind text/widgets) */}
          {liveHighlighter && (
            <svg
              id="liveHighlighterOverlay"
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
              <path
                d={liveHighlighter.pathD}
                fill="none"
                stroke={liveHighlighter.color}
                strokeWidth={liveHighlighter.width}
                strokeLinecap="square"
                strokeLinejoin="bevel"
                opacity={isDark ? 0.55 : 0.38}
              />
            </svg>
          )}

          {/* 2. Real-Time Live Pen Stroke Overlay */}
          {liveStroke && liveGradientCoords && (
            <svg
              id="liveStrokeOverlay"
              style={{
                position: 'absolute',
                top: 0,
                left: 0,
                width: '100%',
                height: '100%',
                overflow: 'visible',
                pointerEvents: 'none',
                zIndex: 400,
              }}
            >
              <defs>
                <linearGradient
                  id="liveRainbowGradient"
                  gradientUnits="userSpaceOnUse"
                  x1={liveGradientCoords.x1}
                  y1={liveGradientCoords.y1}
                  x2={liveGradientCoords.x2}
                  y2={liveGradientCoords.y2}
                  spreadMethod="repeat"
                >
                  {EFFECT_GRADIENT_STOPS.rainbow.map((stop) => (
                    <stop
                      key={stop.offset}
                      offset={`${stop.offset * 100}%`}
                      stopColor={stop.color}
                    />
                  ))}
                </linearGradient>
                <linearGradient
                  id="liveGalaxyGradient"
                  gradientUnits="userSpaceOnUse"
                  x1={liveGradientCoords.x1}
                  y1={liveGradientCoords.y1}
                  x2={liveGradientCoords.x2}
                  y2={liveGradientCoords.y2}
                  spreadMethod="repeat"
                >
                  {EFFECT_GRADIENT_STOPS.galaxy.map((stop) => (
                    <stop
                      key={stop.offset}
                      offset={`${stop.offset * 100}%`}
                      stopColor={stop.color}
                    />
                  ))}
                </linearGradient>
              </defs>
              {liveStroke.outlineD ? (
                <path
                  d={liveStroke.outlineD}
                  fill={liveEffectPaint}
                  stroke="none"
                />
              ) : (
                <path
                  d={liveStroke.pathD}
                  fill="none"
                  stroke={liveEffectPaint}
                  strokeWidth={liveStroke.width}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              )}
              {liveStroke.arrowStartGeometry && (
                <polyline
                  points={`${liveStroke.arrowStartGeometry.wing1.x},${liveStroke.arrowStartGeometry.wing1.y} ${liveStroke.arrowStartGeometry.tip.x},${liveStroke.arrowStartGeometry.tip.y} ${liveStroke.arrowStartGeometry.wing2.x},${liveStroke.arrowStartGeometry.wing2.y}`}
                  fill="none"
                  stroke={liveEffectPaint}
                  strokeWidth={liveStroke.width}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              )}
              {liveStroke.arrowEndGeometry && (
                <polyline
                  points={`${liveStroke.arrowEndGeometry.wing1.x},${liveStroke.arrowEndGeometry.wing1.y} ${liveStroke.arrowEndGeometry.tip.x},${liveStroke.arrowEndGeometry.tip.y} ${liveStroke.arrowEndGeometry.wing2.x},${liveStroke.arrowEndGeometry.wing2.y}`}
                  fill="none"
                  stroke={liveEffectPaint}
                  strokeWidth={liveStroke.width}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              )}
            </svg>
          )}

          {/* 3. Real-Time Glowing Neon Laser Trail Overlay */}
          {laserStroke && (
            <svg
              id="laserStrokeOverlay"
              style={{
                position: 'absolute',
                top: 0,
                left: 0,
                width: '100%',
                height: '100%',
                overflow: 'visible',
                pointerEvents: 'none',
                zIndex: 500,
                opacity: laserStroke.opacity,
              }}
            >
              <defs>
                <filter id="laserGlowFilter" x="-50%" y="-50%" width="200%" height="200%">
                  <feGaussianBlur in="SourceGraphic" stdDeviation={laserStroke.width * 1.5} result="blur" />
                  <feMerge>
                    <feMergeNode in="blur" />
                    <feMergeNode in="SourceGraphic" />
                  </feMerge>
                </filter>
              </defs>
              {/* Outer blurred halo glow */}
              <path
                d={laserStroke.pathD}
                fill="none"
                stroke={laserStroke.color}
                strokeWidth={laserStroke.width * 3.5}
                strokeLinecap="round"
                strokeLinejoin="round"
                opacity={0.65}
                filter="url(#laserGlowFilter)"
              />
              {/* Inner bright core */}
              <path
                d={laserStroke.pathD}
                fill="none"
                stroke={laserStroke.color}
                strokeWidth={laserStroke.width}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              {/* White center highlight */}
              <path
                d={laserStroke.pathD}
                fill="none"
                stroke="#FFFFFF"
                strokeWidth={Math.max(1, laserStroke.width * 0.4)}
                strokeLinecap="round"
                strokeLinejoin="round"
                opacity={0.85}
              />
              {/* Glowing head point */}
              {laserStroke.headPoint && (
                <>
                  <circle
                    cx={laserStroke.headPoint.x}
                    cy={laserStroke.headPoint.y}
                    r={laserStroke.width * 2.5}
                    fill={laserStroke.color}
                    opacity={0.5}
                    filter="url(#laserGlowFilter)"
                  />
                  <circle
                    cx={laserStroke.headPoint.x}
                    cy={laserStroke.headPoint.y}
                    r={laserStroke.width * 1.2}
                    fill="#FFFFFF"
                  />
                </>
              )}
            </svg>
          )}

          {/* 4. Real-Time Dynamic Velocity Eraser Cursor Ring Overlay */}
          {eraserCursor && (
            <svg
              id="eraserCursorOverlay"
              style={{
                position: 'absolute',
                top: 0,
                left: 0,
                width: '100%',
                height: '100%',
                overflow: 'visible',
                pointerEvents: 'none',
                zIndex: 600,
              }}
            >
              <circle
                cx={eraserCursor.x}
                cy={eraserCursor.y}
                r={eraserCursor.radius}
                fill={eraserCursor.isDown ? 'rgba(0, 120, 212, 0.16)' : 'rgba(128, 128, 128, 0.08)'}
                stroke={eraserCursor.isDown ? '#0078D4' : 'var(--colorNeutralStroke1, #8A8886)'}
                strokeWidth={eraserCursor.isDown ? 2 : 1.5}
                strokeDasharray={eraserCursor.isDown ? 'none' : '3 3'}
              />
            </svg>
          )}

          {children}
        </div>
      </div>

      {/* 5. Real-Time Dynamic Inking Cursor Overlay (ref-driven, zero re-renders) */}
      {isInkingTool && activeTool !== 'Eraser' && !isPanning && !eraserCursor?.isDown && (
        <svg
          id="wb-inking-cursor-overlay"
          style={{
            position: 'absolute',
            inset: 0,
            width: '100%',
            height: '100%',
            overflow: 'visible',
            pointerEvents: 'none',
            zIndex: 650,
          }}
        >
          {/* Laser Glow Filter Definition */}
          <defs>
            <filter id="laserHoverGlow" x="-50%" y="-50%" width="200%" height="200%">
              <feGaussianBlur stdDeviation="3.5" result="coloredBlur" />
              <feMerge>
                <feMergeNode in="coloredBlur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>

          <g
            ref={hoverCursorGroupRef}
            transform="translate(0, 0)"
            style={{ display: 'none' }}
          >
            {/* A. Live Pen Cursor (Pen 1 to Pen 5) */}
            {isPenActive && (
              <g id="livePenCursor">
                {/* Outer Subtle High-Contrast Ring */}
                <circle
                  cx={0}
                  cy={0}
                  r={penScreenRadius + 0.6}
                  fill="none"
                  stroke={isDark ? 'rgba(255, 255, 255, 0.45)' : 'rgba(0, 0, 0, 0.35)'}
                  strokeWidth={0.6}
                />
                {/* Concentric Inking Stroke Width Ring */}
                <circle
                  cx={0}
                  cy={0}
                  r={penScreenRadius}
                  fill="none"
                  stroke={penDisplayColor}
                  strokeWidth={1.2}
                />
                {/* Precision Center Dot */}
                <circle
                  cx={0}
                  cy={0}
                  r={1.2}
                  fill={penDisplayColor}
                />
                <circle
                  cx={0}
                  cy={0}
                  r={1.7}
                  fill="none"
                  stroke={isDark ? 'rgba(0, 0, 0, 0.6)' : 'rgba(255, 255, 255, 0.8)'}
                  strokeWidth={0.5}
                />
              </g>
            )}

            {/* B. Live Highlighter Chisel Nib Cursor */}
            {activeTool === 'Highlighter' && (
              <g id="liveHighlighterCursor" transform="rotate(-45)">
                {/* Semi-transparent angled rectangular chisel nib preview */}
                <rect
                  x={-hlWidth / 2}
                  y={-hlHeight / 2}
                  width={hlWidth}
                  height={hlHeight}
                  rx={1}
                  fill={inking.highlighter.color}
                  opacity={0.55}
                  stroke={inking.highlighter.color}
                  strokeWidth={1.2}
                />
                {/* Subtle High-Contrast Border */}
                <rect
                  x={-hlWidth / 2 - 0.5}
                  y={-hlHeight / 2 - 0.5}
                  width={hlWidth + 1}
                  height={hlHeight + 1}
                  rx={1.5}
                  fill="none"
                  stroke={isDark ? 'rgba(255, 255, 255, 0.35)' : 'rgba(0, 0, 0, 0.25)'}
                  strokeWidth={0.6}
                />
                {/* Precision Center Guide Dot */}
                <circle
                  cx={0}
                  cy={0}
                  r={1.2}
                  fill={isDark ? '#FFFFFF' : '#1F1F1F'}
                  opacity={0.8}
                />
              </g>
            )}

            {/* C. Live Laser Hover Cursor (Pulsating Focal Bead) */}
            {activeTool === 'Laser' && (
              <g id="liveLaserCursor">
                {/* Pulsating Neon Blurred Halo */}
                <circle
                  cx={0}
                  cy={0}
                  r={12}
                  fill={inking.laser.color}
                  opacity={0.65}
                  filter="url(#laserHoverGlow)"
                >
                  <animate
                    attributeName="r"
                    values="10;14;10"
                    dur="1.5s"
                    repeatCount="indefinite"
                  />
                  <animate
                    attributeName="opacity"
                    values="0.55;0.75;0.55"
                    dur="1.5s"
                    repeatCount="indefinite"
                  />
                </circle>
                {/* Inner Bright Neon Core */}
                <circle
                  cx={0}
                  cy={0}
                  r={5}
                  fill={inking.laser.color}
                  opacity={0.9}
                />
                {/* Pure White Concentric Focal Center */}
                <circle
                  cx={0}
                  cy={0}
                  r={2}
                  fill="#FFFFFF"
                />
              </g>
            )}
          </g>
        </svg>
      )}

      {/* Open Whiteboard PDF Page Picker Modal */}
      {pdfPickerFile && (
        <Suspense fallback={null}>
          <PdfPagePickerModal
            file={pdfPickerFile}
            onClose={() => setPdfPickerFile(null)}
          />
        </Suspense>
      )}
    </div>
  );
};
