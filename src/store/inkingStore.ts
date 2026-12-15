/**
 * Open Whiteboard — Inking State Store
 *
 * Reverse-Engineered from REA Evidence:
 * - Evidence ID: ev_831acd44c31a321e3a17ab3924bd5869f9570d8df2628d65420e4a83373549de
 * - Source Modules:
 *   - Module 900158 (blueboard/chunks/40049.*.js) -> Pen enum (Pen1..Pen5, Highlighter, Eraser, Laser, Lasso, Ruler)
 *   - Module 804397 (blueboard/chunks/40049.*.js) -> Action creators (CHANGE_PEN, CHANGE_PEN_THICKNESS, etc.)
 *   - Module 786285 (blueboard/chunks/40049.*.js) -> Initial pen settings (fills, thicknesses, recent colors)
 *   - Module 4101 (blueboard/chunks/40049.*.js) -> Raw RGB color objects & Galaxy effect
 *   - Module 434554 (blueboard/chunks/8854.*.js) -> 15 Color swatches, thickness arrays [1,2,4,6,8,12], arrow modes
 *   - Module 133066 (blueboard/chunks/8854.*.js) -> Rainbow & Galaxy effect definitions
 *   - Module 578889 (blueboard/chunks/53113.*.js) -> State model & selectors
 */

import { useSyncExternalStore } from 'react';
import { selectionStore } from './selectionStore';

export type PenSlot = 'Pen1' | 'Pen2' | 'Pen3' | 'Pen4' | 'Pen5' | 'PenEffect';
export type InkingTool = 'Select' | 'Hand' | PenSlot | 'Highlighter' | 'Laser' | 'Eraser' | 'Ruler' | 'FreeformLasso';
export type PenArrowMode = 'NoArrow' | 'InkSingleArrow' | 'InkDoubleArrow';
export type EraserMode = 'PointEraser' | 'StrokeEraser';

export interface ColorSwatch {
  name: string;
  color: string;
  effect?: 'rainbow' | 'galaxy';
  highContrastColor?: string;
}

// 1. Exact 15 Whiteboard Pen Palette Swatches (Module 434554: S)
export const PEN_COLOR_SWATCHES: ColorSwatch[] = [
  { name: 'Black', color: '#000000', highContrastColor: '#FFFFFF' },
  { name: 'Yellow', color: '#FED430' },
  { name: 'Light Orange', color: '#FBAE17' },
  { name: 'Orange', color: '#F36323' },
  { name: 'Red', color: '#E71224' },
  { name: 'Dark Red', color: '#C10051' },
  { name: 'Magenta', color: '#CF1278' },
  { name: 'Dark Purple', color: '#5B318D' },
  { name: 'Purple', color: '#914BB8' },
  { name: 'Light Blue', color: '#3ECCFD' },
  { name: 'Blue', color: '#0069BF' },
  { name: 'Light Green', color: '#7EC400' },
  { name: 'Green', color: '#02A556' },
  { name: 'White', color: '#FFFFFF' },
  { name: 'Gray', color: '#B6B6B6' },
];

// Special Effect Swatches (Module 434554: P, Module 133066)
export const EFFECT_SWATCHES: ColorSwatch[] = [
  { name: 'Rainbow', color: '#FF4E00', effect: 'rainbow' },
  { name: 'Galaxy', color: '#AE198D', effect: 'galaxy' },
];

// 2. Exact 15 Highlighter Palette Swatches (Module 434554: k)
export const HIGHLIGHTER_COLOR_SWATCHES: ColorSwatch[] = [
  { name: 'Yellow', color: '#FCFC00' },
  { name: 'Orange', color: '#FD842D' },
  { name: 'Red', color: '#EB1750' },
  { name: 'Pink', color: '#FD4CFC' },
  { name: 'Light Green', color: '#28F62D' },
  { name: 'Green', color: '#00B44B' },
  { name: 'Faded Green', color: '#A2D469' },
  { name: 'Purple', color: '#D7AFFD' },
  { name: 'Light Blue', color: '#2CFCFE' },
  { name: 'Blue', color: '#0E6AAC' },
  { name: 'Faded Blue', color: '#AAD8FD' },
  { name: 'Faded Red', color: '#FDACD4' },
  { name: 'Light Gray', color: '#F5F5F5' },
  { name: 'Gray', color: '#959595' },
  { name: 'Black', color: '#1F1F1F' },
];

// 3. Exact 6 Laser Pointer Colors (Module 434554: v)
export const LASER_COLOR_SWATCHES: ColorSwatch[] = [
  { name: 'Red', color: '#E3182D' },
  { name: 'Pink', color: '#FD4CFC' },
  { name: 'Light Orange', color: '#FBAE17' },
  { name: 'Yellow', color: '#FFFC00' },
  { name: 'Light Green', color: '#28F62D' },
  { name: 'Light Blue', color: '#2CFCFE' },
];

// 4. Thickness presets (Module 434554: u & p)
export const PEN_THICKNESSES = [1, 2, 4, 6, 8, 12] as const;
export const HIGHLIGHTER_THICKNESSES = [8, 12, 16, 24, 28, 32] as const;
export const LASER_THICKNESSES = [2, 4, 6, 8] as const;

export interface PenSlotState {
  color: string;
  thickness: number;
  arrowMode: PenArrowMode;
  effect?: 'rainbow' | 'galaxy';
  recentColors: string[];
}

export interface InkingState {
  selectedTool: InkingTool;
  lastSelectedPenSlot: PenSlot;
  pens: Record<PenSlot, PenSlotState>;
  highlighter: {
    color: string;
    thickness: number;
    opacity: number;
  };
  laser: {
    color: string;
    thickness: number;
  };
  eraser: {
    mode: EraserMode;
  };
  isRulerActive: boolean;
  activePopover: InkingTool | null;
  clearCanvasSignal: number;
  inkWithTouch: boolean;
}

export const INKING_PREFS_STORAGE_KEY = 'openwhiteboard_inking_preferences_v1';

const PEN_SLOTS: PenSlot[] = ['Pen1', 'Pen2', 'Pen3', 'Pen4', 'Pen5', 'PenEffect'];
const PEN_ARROW_MODES: PenArrowMode[] = ['NoArrow', 'InkSingleArrow', 'InkDoubleArrow'];
const ERASER_MODES: EraserMode[] = ['PointEraser', 'StrokeEraser'];

/**
 * Drawing, erasing, and lasso tools replace whatever was selected, so the
 * floating selection box and context bar must not linger over the canvas.
 * Select, Hand, and the Ruler toggle keep the current selection intact.
 */
function clearsSelectionOnToolSwitch(tool: InkingTool): boolean {
  return (
    tool.startsWith('Pen') ||
    tool === 'Highlighter' ||
    tool === 'Laser' ||
    tool === 'Eraser' ||
    tool === 'FreeformLasso'
  );
}

// Default initial state according to Module 786285 / 578889: Select Tool is default on board entry!
const storedInkWithTouch =
  typeof window !== 'undefined'
    ? window.localStorage.getItem('openwhiteboard_ink_with_touch') === 'true'
    : false;

function clonePenState(pen: PenSlotState): PenSlotState {
  return { ...pen, recentColors: [...pen.recentColors] };
}

export function createDefaultInkingState(): InkingState {
  return {
    selectedTool: 'Select',
    lastSelectedPenSlot: 'Pen1',
    pens: {
      Pen1: {
        color: '#EC008C',
        thickness: 4,
        arrowMode: 'NoArrow',
        recentColors: ['#EC008C', '#914BB8', '#7EC400', '#3ECCFD'],
      },
      Pen2: {
        color: '#914BB8',
        thickness: 4,
        arrowMode: 'NoArrow',
        recentColors: ['#914BB8', '#EC008C', '#7EC400', '#3ECCFD'],
      },
      Pen3: {
        color: '#7EC400',
        thickness: 4,
        arrowMode: 'NoArrow',
        recentColors: ['#7EC400', '#EC008C', '#914BB8', '#3ECCFD'],
      },
      Pen4: {
        color: '#3ECCFD',
        thickness: 4,
        arrowMode: 'NoArrow',
        recentColors: ['#3ECCFD', '#EC008C', '#914BB8', '#7EC400'],
      },
      Pen5: {
        color: '#000000',
        thickness: 4,
        arrowMode: 'NoArrow',
        recentColors: ['#000000', '#EC008C', '#914BB8', '#3ECCFD'],
      },
      PenEffect: {
        color: '#AE198D',
        thickness: 2,
        arrowMode: 'NoArrow',
        effect: 'galaxy',
        recentColors: ['#AE198D', '#FF4E00', '#000000', '#3ECCFD'],
      },
    },
    highlighter: {
      color: '#FCFC00',
      thickness: 16,
      opacity: 0.5,
    },
    laser: {
      color: '#E3182D',
      thickness: 4,
    },
    eraser: {
      mode: 'PointEraser',
    },
    isRulerActive: false,
    activePopover: null,
    clearCanvasSignal: 0,
    inkWithTouch: storedInkWithTouch,
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function isValidColor(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function isValidThickness(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0;
}

function isPenArrowMode(value: unknown): value is PenArrowMode {
  return typeof value === 'string' && (PEN_ARROW_MODES as string[]).includes(value);
}

function isEraserMode(value: unknown): value is EraserMode {
  return typeof value === 'string' && (ERASER_MODES as string[]).includes(value);
}

function normalizeRecentColors(value: unknown, fallback: string[]): string[] {
  if (!Array.isArray(value)) return [...fallback];
  const colors = value.filter((entry): entry is string => isValidColor(entry)).slice(0, 4);
  return colors.length > 0 ? colors : [...fallback];
}

function normalizePenState(raw: unknown, fallback: PenSlotState): PenSlotState {
  if (!isRecord(raw)) return clonePenState(fallback);
  const effect = raw.effect;
  return {
    color: isValidColor(raw.color) ? raw.color : fallback.color,
    thickness: isValidThickness(raw.thickness) ? raw.thickness : fallback.thickness,
    arrowMode: isPenArrowMode(raw.arrowMode) ? raw.arrowMode : fallback.arrowMode,
    effect: effect === 'rainbow' || effect === 'galaxy' ? effect : fallback.effect,
    recentColors: normalizeRecentColors(raw.recentColors, fallback.recentColors),
  };
}

function normalizeHighlighter(
  raw: unknown,
  fallback: InkingState['highlighter']
): InkingState['highlighter'] {
  if (!isRecord(raw)) return { ...fallback };
  return {
    color: isValidColor(raw.color) ? raw.color : fallback.color,
    thickness: isValidThickness(raw.thickness) ? raw.thickness : fallback.thickness,
    opacity:
      typeof raw.opacity === 'number' &&
      Number.isFinite(raw.opacity) &&
      raw.opacity >= 0 &&
      raw.opacity <= 1
        ? raw.opacity
        : fallback.opacity,
  };
}

function normalizeLaser(
  raw: unknown,
  fallback: InkingState['laser']
): InkingState['laser'] {
  if (!isRecord(raw)) return { ...fallback };
  return {
    color: isValidColor(raw.color) ? raw.color : fallback.color,
    thickness: isValidThickness(raw.thickness) ? raw.thickness : fallback.thickness,
  };
}

function readPersistedPreferences(): unknown {
  try {
    if (typeof window === 'undefined') return null;
    const raw = window.localStorage.getItem(INKING_PREFS_STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function loadPersistedPreferences(baseState: InkingState): InkingState {
  const stored = readPersistedPreferences();
  if (!isRecord(stored)) return baseState;

  const penSource = isRecord(stored.pens) ? stored.pens : {};
  const pens = {} as Record<PenSlot, PenSlotState>;
  for (const slot of PEN_SLOTS) {
    pens[slot] = normalizePenState(penSource[slot], baseState.pens[slot]);
  }

  const eraserSource = isRecord(stored.eraser) ? stored.eraser : {};
  return {
    ...baseState,
    pens,
    highlighter: normalizeHighlighter(stored.highlighter, baseState.highlighter),
    laser: normalizeLaser(stored.laser, baseState.laser),
    eraser: {
      mode: isEraserMode(eraserSource.mode) ? eraserSource.mode : baseState.eraser.mode,
    },
  };
}

export function persistPreferences(state: InkingState): void {
  try {
    if (typeof window === 'undefined') return;
    window.localStorage.setItem(
      INKING_PREFS_STORAGE_KEY,
      JSON.stringify({
        version: 1,
        pens: state.pens,
        highlighter: state.highlighter,
        laser: state.laser,
        eraser: state.eraser,
      })
    );
  } catch {
    // Persistence is best effort; the in-memory state remains authoritative.
  }
}

let currentState = loadPersistedPreferences(createDefaultInkingState());
const listeners = new Set<() => void>();

function emitChange() {
  for (const listener of listeners) {
    listener();
  }
}

export const inkingStore = {
  getState: () => currentState,

  subscribe: (listener: () => void) => {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },

  selectTool: (tool: InkingTool) => {
    if (tool === 'Ruler') {
      // Ruler is a toggle widget, does not change the active drawing tool
      currentState = {
        ...currentState,
        isRulerActive: !currentState.isRulerActive,
      };
      emitChange();
      return;
    }

    const isPenSlot = tool.startsWith('Pen');
    if (clearsSelectionOnToolSwitch(tool)) {
      selectionStore.clearSelection();
    }
    currentState = {
      ...currentState,
      selectedTool: tool,
      lastSelectedPenSlot: isPenSlot ? (tool as PenSlot) : currentState.lastSelectedPenSlot,
    };
    emitChange();
  },

  selectSelectTool: () => {
    inkingStore.selectTool('Select');
  },

  selectHandTool: () => {
    inkingStore.selectTool('Hand');
  },

  selectPen: (slot: PenSlot) => {
    inkingStore.selectTool(slot);
  },

  setSelectedTool: (tool: InkingTool) => {
    inkingStore.selectTool(tool);
  },

  togglePopover: (tool: InkingTool | null) => {
    currentState = {
      ...currentState,
      activePopover: currentState.activePopover === tool ? null : tool,
    };
    emitChange();
  },

  closePopover: () => {
    if (currentState.activePopover !== null) {
      currentState = { ...currentState, activePopover: null };
      emitChange();
    }
  },

  setPenThickness: (slot: PenSlot, thickness: number) => {
    const pen = currentState.pens[slot];
    if (!pen) return;
    currentState = {
      ...currentState,
      pens: {
        ...currentState.pens,
        [slot]: { ...pen, thickness },
      },
    };
    persistPreferences(currentState);
    emitChange();
  },

  setPenColor: (slot: PenSlot, color: string, effect?: 'rainbow' | 'galaxy') => {
    const pen = currentState.pens[slot];
    if (!pen) return;
    const recent = [color, ...pen.recentColors.filter((c) => c !== color)].slice(0, 4);
    currentState = {
      ...currentState,
      pens: {
        ...currentState.pens,
        [slot]: {
          ...pen,
          color,
          effect,
          recentColors: recent,
        },
      },
    };
    persistPreferences(currentState);
    emitChange();
  },

  setPenArrowMode: (slot: PenSlot, arrowMode: PenArrowMode) => {
    const pen = currentState.pens[slot];
    if (!pen) return;
    currentState = {
      ...currentState,
      pens: {
        ...currentState.pens,
        [slot]: { ...pen, arrowMode },
      },
    };
    persistPreferences(currentState);
    emitChange();
  },

  setHighlighterThickness: (thickness: number) => {
    currentState = {
      ...currentState,
      highlighter: { ...currentState.highlighter, thickness },
    };
    persistPreferences(currentState);
    emitChange();
  },

  setHighlighterColor: (color: string) => {
    currentState = {
      ...currentState,
      highlighter: { ...currentState.highlighter, color },
    };
    persistPreferences(currentState);
    emitChange();
  },

  setLaserThickness: (thickness: number) => {
    currentState = {
      ...currentState,
      laser: { ...currentState.laser, thickness },
    };
    persistPreferences(currentState);
    emitChange();
  },

  setLaserColor: (color: string) => {
    currentState = {
      ...currentState,
      laser: { ...currentState.laser, color },
    };
    persistPreferences(currentState);
    emitChange();
  },

  setEraserMode: (mode: EraserMode) => {
    currentState = {
      ...currentState,
      eraser: { mode },
    };
    persistPreferences(currentState);
    emitChange();
  },

  setRulerActive: (active: boolean) => {
    currentState = {
      ...currentState,
      isRulerActive: active,
    };
    emitChange();
  },

  setInkWithTouch: (enabled: boolean) => {
    currentState = {
      ...currentState,
      inkWithTouch: enabled,
    };
    try {
      if (typeof window !== 'undefined') {
        window.localStorage.setItem('openwhiteboard_ink_with_touch', String(enabled));
      }
    } catch {}
    emitChange();
  },

  clearCanvas: () => {
    currentState = {
      ...currentState,
      clearCanvasSignal: Date.now(),
      activePopover: null,
    };
    emitChange();
  },

  reloadPersistedPreferences: () => {
    currentState = loadPersistedPreferences(createDefaultInkingState());
    emitChange();
  },

  resetSessionToolState: () => {
    currentState = {
      ...currentState,
      selectedTool: 'Select',
      activePopover: null,
      isRulerActive: false,
    };
    emitChange();
  },

  resetToDefaults: () => {
    currentState = createDefaultInkingState();
    try {
      if (typeof window !== 'undefined') {
        window.localStorage.removeItem(INKING_PREFS_STORAGE_KEY);
      }
    } catch {}
    emitChange();
  },
};

/**
 * Custom hook to read and subscribe to inking store state
 */
export function useInkingStore(): InkingState {
  return useSyncExternalStore(inkingStore.subscribe, inkingStore.getState);
}

/**
 * Custom hook with selector for optimal re-rendering
 */
export function useInkingSelector<T>(selector: (state: InkingState) => T): T {
  return useSyncExternalStore(inkingStore.subscribe, () => selector(inkingStore.getState()));
}
