import { useSyncExternalStore } from 'react';

export type ViewportTier = 'phone' | 'tablet' | 'desktop';

export interface ViewportInfo {
  width: number;
  height: number;
  tier: ViewportTier;
  isPhone: boolean;
  isTablet: boolean;
  isDesktop: boolean;
  /** Elevates ZoomHUD above the 582px centered InkToolbar so the two bars keep >= 25px clearance. */
  isCompactHud: boolean;
  isShortViewport: boolean;
  isCoarsePointer: boolean;
}

export const PHONE_MAX_WIDTH = 640;
export const TABLET_MAX_WIDTH = 1024;
export const COMPACT_HUD_MAX_WIDTH = 1080;
export const SHORT_VIEWPORT_MAX_HEIGHT = 500;

export function classifyViewport(
  width: number,
  height: number,
  isCoarsePointer: boolean
): ViewportInfo {
  const safeWidth = Number.isFinite(width) && width > 0 ? Math.round(width) : 1280;
  const safeHeight = Number.isFinite(height) && height > 0 ? Math.round(height) : 720;
  const tier: ViewportTier =
    safeWidth < PHONE_MAX_WIDTH
      ? 'phone'
      : safeWidth < TABLET_MAX_WIDTH
      ? 'tablet'
      : 'desktop';

  return {
    width: safeWidth,
    height: safeHeight,
    tier,
    isPhone: tier === 'phone',
    isTablet: tier === 'tablet',
    isDesktop: tier === 'desktop',
    isCompactHud: safeWidth < COMPACT_HUD_MAX_WIDTH,
    isShortViewport: safeHeight <= SHORT_VIEWPORT_MAX_HEIGHT,
    isCoarsePointer,
  };
}

/**
 * Computes the horizontal shift needed to keep a centered popover anchored at
 * `anchorLeft` inside `[margin, viewportWidth - margin]`.
 */
export function clampPopoverBox(
  anchorLeft: number,
  popoverWidth: number,
  viewportWidth: number,
  margin: number = 12
): number {
  const effectiveWidth = Math.min(popoverWidth, Math.max(0, viewportWidth - margin * 2));
  const halfW = effectiveWidth / 2;
  const left = anchorLeft - halfW;
  const right = anchorLeft + halfW;

  if (left < margin) {
    return margin - left;
  }
  if (right > viewportWidth - margin) {
    return viewportWidth - margin - right;
  }
  return 0;
}

function readBrowserViewport(): ViewportInfo {
  if (typeof window === 'undefined') {
    return classifyViewport(1280, 720, false);
  }
  const width = window.visualViewport?.width ?? window.innerWidth;
  const height = window.visualViewport?.height ?? window.innerHeight;
  const isCoarsePointer =
    typeof window.matchMedia === 'function'
      ? window.matchMedia('(pointer: coarse)').matches
      : false;
  return classifyViewport(width, height, isCoarsePointer);
}

let currentViewport: ViewportInfo = readBrowserViewport();
const listeners = new Set<() => void>();
let isListening = false;
let rafId: number | null = null;
let pointerMediaQuery: MediaQueryList | null = null;

function notifyIfChanged() {
  const next = readBrowserViewport();
  if (
    next.width === currentViewport.width &&
    next.height === currentViewport.height &&
    next.isCoarsePointer === currentViewport.isCoarsePointer
  ) {
    return;
  }
  currentViewport = next;
  for (const listener of listeners) {
    listener();
  }
}

function scheduleViewportSync() {
  if (typeof window === 'undefined' || rafId !== null) return;
  rafId = window.requestAnimationFrame(() => {
    rafId = null;
    notifyIfChanged();
  });
}

function ensureSubscribed() {
  if (isListening || typeof window === 'undefined') return;
  isListening = true;
  currentViewport = readBrowserViewport();
  window.addEventListener('resize', scheduleViewportSync, { passive: true });
  window.visualViewport?.addEventListener('resize', scheduleViewportSync, { passive: true });
  if (typeof window.matchMedia === 'function') {
    pointerMediaQuery = window.matchMedia('(pointer: coarse)');
    pointerMediaQuery.addEventListener?.('change', scheduleViewportSync);
  }
}

function teardownIfIdle() {
  if (!isListening || listeners.size > 0 || typeof window === 'undefined') return;
  isListening = false;
  if (rafId !== null) {
    window.cancelAnimationFrame(rafId);
    rafId = null;
  }
  window.removeEventListener('resize', scheduleViewportSync);
  window.visualViewport?.removeEventListener('resize', scheduleViewportSync);
  pointerMediaQuery?.removeEventListener?.('change', scheduleViewportSync);
  pointerMediaQuery = null;
}

function subscribe(listener: () => void): () => void {
  ensureSubscribed();
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
    teardownIfIdle();
  };
}

export function getViewportSnapshot(): ViewportInfo {
  return currentViewport;
}

/**
 * Granular viewport subscription backed by a single rAF-throttled listener.
 * Always select primitive values to avoid unnecessary re-renders on pixel resizes.
 */
export function useViewportSelector<T>(selector: (info: ViewportInfo) => T): T {
  return useSyncExternalStore(
    subscribe,
    () => selector(currentViewport),
    () => selector(currentViewport)
  );
}

export const useIsPhone = () => useViewportSelector((v) => v.isPhone);
export const useIsCompactHud = () => useViewportSelector((v) => v.isCompactHud);
export const useIsShortViewport = () => useViewportSelector((v) => v.isShortViewport);
export const useIsCoarsePointer = () => useViewportSelector((v) => v.isCoarsePointer);
