/**
 * Open Whiteboard — Ephemeral Alignment Guide Store
 *
 * Holds the guide lines for the active drag only. Kept separate from the shell
 * canvas store so high-frequency pointer-move updates re-render just the SVG
 * overlay instead of the entire viewport tree.
 */

import { useSyncExternalStore } from 'react';
import type {
  AlignmentGuideLine,
  AlignmentSpacingGuide,
} from '../tools/AlignmentEngine';

export interface AlignmentGuideState {
  guideLines: readonly AlignmentGuideLine[];
  spacingGuides: readonly AlignmentSpacingGuide[];
}

const EMPTY_STATE: AlignmentGuideState = Object.freeze({
  guideLines: Object.freeze([]) as readonly AlignmentGuideLine[],
  spacingGuides: Object.freeze([]) as readonly AlignmentSpacingGuide[],
});

let currentState: AlignmentGuideState = EMPTY_STATE;
const listeners = new Set<() => void>();

function emit() {
  for (const listener of listeners) {
    listener();
  }
}

export const alignmentStore = {
  getState: (): AlignmentGuideState => currentState,

  subscribe: (listener: () => void) => {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },

  setGuides: (
    guideLines: readonly AlignmentGuideLine[],
    spacingGuides: readonly AlignmentSpacingGuide[] = []
  ) => {
    if (guideLines.length === 0 && spacingGuides.length === 0) {
      alignmentStore.clear();
      return;
    }

    if (
      currentState.guideLines === guideLines &&
      currentState.spacingGuides === spacingGuides
    ) {
      return;
    }

    currentState = {
      guideLines: [...guideLines],
      spacingGuides: [...spacingGuides],
    };
    emit();
  },

  clear: () => {
    if (currentState !== EMPTY_STATE) {
      currentState = EMPTY_STATE;
      emit();
    }
  },
};

export function useAlignmentGuides(): AlignmentGuideState {
  return useSyncExternalStore(alignmentStore.subscribe, alignmentStore.getState);
}
