/**
 * Open Whiteboard — Legacy PDF In-Page Highlight Commands (RETIRED)
 *
 * Milestone 41 removed the bespoke PDF text-selection highlight architecture.
 * PDF text selection is now purely for reading and copying (`Ctrl+C`), and all
 * highlighters are first-class `InkStrokeEntity` objects committed to `sceneStore`
 * by the Pen Highlighter tool.
 *
 * This module is intentionally empty to prevent compiler breakages from stale
 * imports while keeping the retired surface area explicit.
 */

export {};
