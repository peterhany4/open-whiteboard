# Open Whiteboard — REA Investigation & Full Recreation Master Plan (`plan.md`)

## 1. Agent Operating Rules & Single-Agent Protocol (Spec Kit + REA + Gemini)

This project operates on a **Single-Agent Architecture** governed by **GitHub Spec Kit** (`.specify/memory/constitution.md`), **REA (`morluto/rea`)**, and automated **Quality & Optimization Guard Skills** under `~\.agents\skills\`.

### Role Definition & Capabilities

```
┌────────────────────────────────────────────────────────┐
│  Gemini (agy CLI)                                      │
│  Role: Architect, REA Investigator, Lead Implementer   │
│        & Self-Reviewer                                 │
│  Skills: REA (mcp/rea), Web Search, speckit-*,         │
│          docs-guard, clean-code-guard, react-ui-guard, │
│          test-guard, vercel-react-best-practices,      │
│          vercel-optimize, git                          │
│  Scope: Reverse engineering, Spec Kit authoring,       │
│         src/ implementation, scratch/ test authoring,    │
│         build & self-review, checklist sync, git push. │
│  Rule: Strict adherence to Spec Kit tasks; no drift.   │
└──────────────────────────┬─────────────────────────────┘
                           │
                           ▼
   Phase 1: Plan & Spec  ──►  Phase 2: Implement & Gates
                           ──►  Phase 3: Self-Review, Approve & Push
```

---

### Step-by-Step Single-Agent Lifecycle

#### Phase 1: Architecture, REA & Spec Kit
1. **Target Investigation:** Investigate Microsoft Whiteboard bundles or binaries with REA (`inspect_analysis_view`, `trace_javascript_semantics`, decompilation, CDP).
2. **Spec Kit Authoring:**
   - Run `speckit-specify` → Create `.specify/specs/<feature>/spec.md` (user scenarios, acceptance criteria).
   - Run `speckit-plan` → Create `.specify/specs/<feature>/plan.md` (technical architecture + extracted REA evidence/formulas).
   - Run `speckit-tasks` → Create `.specify/specs/<feature>/tasks.md` (sequenced checklist).
3. **Quality Gate 1 (`docs-guard`):** Run `docs-guard` to eliminate documentation-vs-code drift and verify all referenced module IDs and symbols.
4. **Master Plan Update:** Add the new Milestone and sub-tasks to Section 3 of `Plan.md`.

#### Phase 2: Implementation & Quality Gates
1. **Implementation:** Implement the code in `src/` following `.specify/specs/<feature>/tasks.md`.
2. **Quality Gate 2 (`clean-code-guard` + `react-ui-guard`):** Immediately audit changed code in `src/` against Clean Code, SOLID, DRY, KISS, YAGNI, and LLM anti-patterns, plus run `react-ui-guard` on React `.tsx`/`.jsx` edits.
3. **Test Authoring & Quality Gate 3 (`test-guard`):** Write `scratch/test_milestone<X>_<name>.js` (and `scratch/verify_*.ts` as needed) and audit with `test-guard` for real assertions and edge-case coverage.
4. **Optimization Gate 5 (`vercel-react-best-practices` & `vercel-optimize`):** Apply on React/Vite changes and dedicated optimization milestones (re-renders, async waterfalls, bundle splitting, `vercel.json`).
5. **Quality Gate 4 (Build & Sync):** Run `node scratch/test_*.js` and `npm run build` (must pass with 0 errors).

#### Phase 3: Self-Review, Sign-Off & Git Push
1. **Diff & Spec Audit:** Audit `git diff` and modified files against `spec.md`, `plan.md`, `tasks.md`, and REA formulas.
2. **Quality Verification:** Confirm 100% test pass rate and clean `npm run build` across renderer and Electron targets.
3. **Docs Sync & Push:** Run final `docs-guard`, mark completed items `[x]` in `tasks.md` and `Plan.md`, update Section 4 as `APPROVED`, commit, and push to `origin/main`.

---

### Session Startup Cheatsheet

| Workflow | Environment | Session Opener | Ground Truth Files |
| :--- | :--- | :--- | :--- |
| **Plan** | **`agy` CLI** | *"Read Plan.md and constitution.md. Let's plan Milestone [X]: [Feature]."* | `Plan.md`, `.specify/memory/constitution.md`, REA targets |
| **Implement** | **`agy` CLI** | *"Execute Milestone [X] following .specify/specs/<feature>/tasks.md."* | `Plan.md`, `.specify/specs/<feature>/tasks.md` |
| **Resume** | **`agy` CLI** | *"Read Plan.md Section 4 and resume from our last checkpoint."* | `Plan.md`, active `tasks.md` |
| **Review** | **`agy` CLI** | *"Review Milestone [X] (or latest commit) against spec and quality gates."* | `git diff`, `scratch/test_*.js`, `npm run build` |

---

### Part B: Persistent Memory, Token Quota & REA Reverse-Engineering Protocol
1. **Read Persistent Memory First:** Always read **Section 2 (REA Evidence Registry)** and **Section 4 (Session Handoff Tracker)** before calling any tools. If `ROOT_EVIDENCE_ID` or a local `--snapshot` / `--evidence-bundle` already exists in Section 2, **DO NOT** re-run `analyze_javascript_application` on the entire bundle folder. Query the cached evidence using `inspect_analysis_view`.
2. **One Micro-Task at a Time:** To protect context limits and token quotas, execute **ONLY ONE sub-task checkbox (`[ ]`)** per turn unless explicitly instructed otherwise.
3. **Mandatory 3-Step Loop (`Inspect -> Trace -> Recreate`):**
   - **Step A (Inspect & Trace):** Use REA (`search`, `inspect_analysis_view`, `trace_javascript_semantics`, or passive CDP) to locate the exact CSS tokens, SVG paths, or algorithm for the active micro-task. Record the Evidence ID and file/line ranges in Section 2.
   - **Step B (Recreate):** Implement the clean TypeScript/React module in `src/` matching the verified evidence.
   - **Step C (Checkpoint Update):** Mark the task `[x]` in Section 3, update Section 4 with the next task ID, and stop for user review.
4. **Never Dump Raw Minified Bundles:** Never read raw multi-megabyte `.js` bundles directly into chat context. Always use REA's bounded pagination (`inspect_analysis_view` with `retained-evidence`).

---

## 2. Cached REA Evidence & Snapshot Registry (Persistent Memory)
> **Agent Note:** Update this section immediately after completing Milestone 0.1 and after every new feature trace.

- **Target Bundles Path:** `d:/Programming/whiteboard-REA/targets/whiteboard-bundles`
- **Cached Snapshot / Evidence Bundle Path:** `./rea-artifacts/whiteboard-evidence.json`
- **Root Application Evidence ID (`ROOT_EVIDENCE_ID`):** `ev_831acd44c31a321e3a17ab3924bd5869f9570d8df2628d65420e4a83373549de`
- **Active Analysis Provider:** `javascript-static` (and `cdp` if live browser attached)

### Discovered Module & Evidence Lookup Table
| Feature / Layer | REA Evidence ID | Source Bundle / Module Path | Byte / Line Range | Key Symbols & Notes |
| :--- | :--- | :--- | :--- | :--- |
| **Theme & Dark Mode Tokens** | `ev_831acd44c31a321e3a17ab3924bd5869f9570d8df2628d65420e4a83373549de` | `blueboard/chunks/91115.*.js`, `6076.*.js`, `82132.*.js` | Modules 260008, 922127, 944277 | Fluent UI Light/Dark palettes, canvas `#FFFFFF`/`#1F1F1F`, grid `rgba(64,64,64,.188)`, shadows, acrylic |
| **SVG Icon Sprite / Definitions** | `ev_831acd44c31a321e3a17ab3924bd5869f9570d8df2628d65420e4a83373549de` | `blueboard/chunks/91464.*.js`, `3644.*.js`, `16494.*.js`, `45173.*.js` | Modules 453072, 667907, 25810, 736830, 181117, 31350, 950686, 865891, 681271 | `Kl` icon resolver, Inking (Pen, Highlighter, Laser, SlideEraser, Ruler, Lasso), Navigation (Undo, Redo, ZoomIn, ZoomOut, FitToScreen), Creation (Note, Text, Shapes, Reactions, Image, Document, PDF), Shell (Settings, Sun, Moon, More, Dismiss, Copilot) |
| **Floating Ink Ribbon & Popovers** | `ev_831acd44c31a321e3a17ab3924bd5869f9570d8df2628d65420e4a83373549de` | `blueboard/chunks/40049.*.js`, `8854.*.js`, `53113.*.js`, `91464.*.js` | Modules 900158, 804397, 786285, 4101, 12248, 434554, 133066, 578889, 70855 | Inking tools (Pen1..Pen5, Highlighter, Laser, Eraser, Ruler, Lasso), active pen-lift animation (-8px), 15 pen swatches, Rainbow & Galaxy effects, 15 highlighter swatches, 6 laser colors, thicknesses [1,2,4,6,8,12] / [8,12,16,24,28,32], arrow modes (NoArrow, Single, Double), PointEraser/StrokeEraser |
| **Top Bar, Create Flyout & Zoom HUD** | `ev_831acd44c31a321e3a17ab3924bd5869f9570d8df2628d65420e4a83373549de` | `blueboard/chunks/app-router.*.js`, `8854.*.js`, `40049.*.js`, `46453.*.js` | Modules 795434, 560673, 576456, 891771, 796400 | Header height 48px, editable board title, undo/redo state, Copilot, Settings dropdown with paper colors, Left Create (+) panel (Notes, Text, Shapes, Reactions, Images, Documents), Zoom HUD (0.1x to 10.0x) + Light/Dark mode toggle |
| **Infinite Canvas & Camera Matrix** | `ev_831acd44c31a321e3a17ab3924bd5869f9570d8df2628d65420e4a83373549de` | `blueboard/chunks/8854.*.js`, `BoardEditorComponent-852bcd1f.*.js` | Modules 891771, 415906, 241369 | Camera matrix { scale, positionX, positionY }, screenToWorld / worldToScreen projection, cursor-centered zoom M(), spacebar/middle-click pan, two-finger pinch-to-zoom |
| **Adaptive Dot-Grid Background** | `ev_831acd44c31a321e3a17ab3924bd5869f9570d8df2628d65420e4a83373549de` | `BoardEditorComponent-852bcd1f.*.js`, `91464.*.js`, `6076.*.js` | Modules 897381, 922127, lines 10–16 | PaperGrid (9 patterns: Dot, Cubic, Graph, CubicDot, CompactRule, WideRule, SlantedCubic, Triangular, Neutral), Moiré suppression threshold (scale < 0.2 -> Neutral), Module 897381 Dt.z translate3d remainder formula ((i % a) - a - i), dark mode paper contrast (rgba(255,255,255,0.22)) |
| **Scene Graph, Culling & Undo/Redo** | `ev_831acd44c31a321e3a17ab3924bd5869f9570d8df2628d65420e4a83373549de` | `blueboard/chunks/9114.*.js`, `8854.*.js`, `93425.*.js` | Modules 127580, 770023, 796400, lines 1–16 | UndoRedoStack class U (undoUIStack, redoUIStack, beginUndoGroup, endUndoGroup, performUndo, performRedo), spatial AABB bounds Su() / zX(), 2D viewport frustum culling, framing formula Y() |
| **Inking & Bezier Smoothing** | `ev_831acd44c31a321e3a17ab3924bd5869f9570d8df2628d65420e4a83373549de` | `blueboard/chunks/45330.*.js`, `17406.*.js`, `8854.*.js` | Modules 135647, 360568, 518266, 726577, 170887, 834265, 805859, 773625, 472657 | `getCoalescedEvents` pointer micro-batching, 0.25px deduplication filter, tremor jitter filter (0.17*curr + 1.33*out1 - 0.5*out2), Catmull-Rom to Cubic Bezier curve fitting (C1 = P1 + (P2-P0)/6, C2 = P2 - (P3-P1)/6), resting pressure 0.5 with velocity/stylus stroke modulation, arrowhead geometry (directionThreshold=5, strokeLengthThreshold=25, arrowLength=max(12, width*3*sqrt(2)), arrowAngle=PI/2), live inking overlay, undo/redo sceneStore integration |
| **Highlighter & Laser Pointer** | `ev_831acd44c31a321e3a17ab3924bd5869f9570d8df2628d65420e4a83373549de` | `blueboard/chunks/65345.*.js`, `45330.*.js`, `BoardEditorComponent-3257753e.*.js`, `BoardEditorComponent-84781932.*.js` | Modules 65345, 272120, 605051, 807952, 228858, 84781932 | Chisel-tip "rectangle" tip geometry, 15 swatches, thicknesses [8,12,16,24,28,32], mixBlendMode multiply in Light mode and screen/overlay in Dark mode, anchoring zIndex 150 beneath pen ink, Ephemeral laser trail, 6 neon colors, dual-layer drop-shadow blur, requestAnimationFrame tail-shrinking (pointsPerMs=0.045) and 1000ms smoothstep opacity decay |
| **Eraser (Stroke & Partial)** | `ev_831acd44c31a321e3a17ab3924bd5869f9570d8df2628d65420e4a83373549de` | `blueboard/chunks/40049.*.js`, `45330.*.js`, `BoardEditorComponent-84781932.*.js` | Modules 40049, 804397, 45330 (line 47), 84781932 (classes rt & wt), 501270 | VelocityEraser speed calculation (accumulatedDistance / s, speedSensitivityFactor 350, dynamic radius 14-48px), StrokeEraser (perpendicular point-to-segment distance <= R + width/2 whole-stroke deletion), PointEraser (stroke splitting along eraser circle boundary with atomic sub-stroke replacement), visual cursor ring indicator, full Undo/Redo integration |
| **Ruler & Lasso Selection** | `ev_831acd44c31a321e3a17ab3924bd5869f9570d8df2628d65420e4a83373549de` | `blueboard/chunks/46977.*.js`, `45330.*.js`, `BoardEditorComponent-84781932.*.js` | Modules 46977, 45330, 57773, 671029, 84781932 (class Kt), 6097 | Ruler geometry (960x120px, halfWidth 60px, snapWidth 32px), compass protractor dial (64px dia, 10° ticks, 0°–360° readout), 5° magnetic angle snap on wheel/drag, snapToEdge magnetic ink projection in PenTool & HighlighterTool, FreeformLasso (fill rgba(0,120,215,0.2), stroke rgb(0,120,215)), ray-casting point-in-polygon containment test, Fluent selection bounding box with 8 resize handles, rotation handle, floating context menu (Color Picker, Bring to Front/Send to Back, Duplicate, Lock, Delete), multi-object drag translation & transforms with atomic Undo/Redo |
| **Sticky Notes, Text & Shapes** | `ev_831acd44c31a321e3a17ab3924bd5869f9570d8df2628d65420e4a83373549de` | `blueboard/chunks/93425.*.js`, `8854.*.js`, `821516.*.js` | Modules 93425, 8854, 770023, 821516, 887699 | Sticky notes (200x200px, 8 Fluent pastel swatches: Yellow, Green, Blue, Pink, Purple, Orange, Grey, Charcoal, folded corner dog-ear shadow, inline textarea, reaction stamps), NoteGrid (editable title, responsive 3-column card flow, dynamic "+" Add Note button with automatic height expansion), PlainText (resizable, auto-wrapping, adaptive Light/Dark contrast), Geometric shapes (Rectangle, Circle, Diamond, Triangle, Parallelogram, Arrow, Line with cardinal border anchor dots and inline double-click text editing), Reactions & stickers (Like, Heart, Check, Question, Celebrate with entrance bounce) |
| **Image & PDF Layer Locking & Export** | `ev_831acd44c31a321e3a17ab3924bd5869f9570d8df2628d65420e4a83373549de` | `blueboard/chunks/93425.*.js`, `40049.*.js`, `8854.*.js`, `770023.*.js` | Modules 93425, 560673, 8854, 770023 | ImageWidget with authentic "Lock to Background" behavior (zIndex: 50, below inking layer, immune to accidental lasso/click selection and eraser clipping, acrylic unlock chip), file input/drag-and-drop/clipboard paste (Ctrl+V) for PNG, JPG, WEBP, SVG, Local PDF Importer & Page Picker Modal (pdfjs-dist, crisp 2x DPI thumbnails, Select/Deselect All, horizontal side-by-side / grid / vertical layout), spatial document anchoring (moving unlocked PDF/image translates all overlapping ink strokes, highlighters, and sticky notes), ExportEngine (High-Res 2x and Super-Res 3x PNG rasterization, standalone Vector SVG, and Annotated PDF binary export) |
| **Board Picker & Welcome Gallery** | `ev_831acd44c31a321e3a17ab3924bd5869f9570d8df2628d65420e4a83373549de` | `blueboard/chunks/boardpicker.12301e16597e2cf06401.js`, `boardpicker-appbar.1bb2fcd98920ca196d3d.js`, `app-router.2afacb1fd044797c70a6.js` | Modules 517955, 796936, 179019, 795434, F.J | Board repository (IndexedDB/local multi-board persistence, auto-save, canvas snapshot serialization), BoardPicker gallery (recent boards grid, "+ Create new whiteboard" hero tile, card thumbnail preview, last modified timestamp, rename/duplicate/delete/export context menu), TopBar "< Back to My Whiteboards" navigation |
| **Select / Pan Navigation & Global Shortcuts** | `ev_831acd44c31a321e3a17ab3924bd5869f9570d8df2628d65420e4a83373549de` | `blueboard/chunks/40049.7fda10c837609f18159b.js`, `91464.7aeadf3b6ddc55b8cdc3.js`, `BoardEditorComponent-84781932.a42f38c8c9aa0e756cd7.js` | Modules 179019, 40049, 804397, 84781932 | Select Tool (Arrow cursor, default mode on board entry, interactive clicks on canvas objects without ink stroke collision), Hand / Pan Tool (left-drag pan mode), comprehensive keyboard shortcuts engine (V/S=Select, H=Hand, P/1-5=Pens, X=Highlighter, E=Eraser, L=Lasso, R=Ruler, N=Note, T=Text, Ctrl+Z/Y, Ctrl+D, Ctrl+A, Delete, Esc, +/- zoom), shortcut badge tooltips |
| **Electron Desktop Packaging & Native Windows Integration** | `ev_831acd44c31a321e3a17ab3924bd5869f9570d8df2628d65420e4a83373549de` | `blueboard/chunks/startup-nativewindows.bd7de3895048f6c0aadd.js`, `blueboard/chunks/appwrapper.14452b135005dd7a8466.js` | Modules startup-nativewindows, appwrapper, 939487 | Electron main/preload bridge, frameless acrylic/mica window styling with native Windows caption buttons (Minimize, Maximize/Restore, Close), AI image generation (`generate_image`) for custom app & installer branding + multi-resolution icon generation (.ico 16-256px from signature SVG), local filesystem save/load (.whiteboard project files), production packaging (electron-builder, NSIS Windows installer & portable exe) |
| **Selection Engine, Action Bar, Native Dialogs & UX Polish** | `ev_831acd44c31a321e3a17ab3924bd5869f9570d8df2628d65420e4a83373549de` | `BoardEditorComponent-84781932.*.js`, `boardpicker.*.js`, `appwrapper.*.js` | Modules 84781932, 179019, 517955 | Select Tool single-click hit testing & rectangular marquee group selection, floating context menu event propagation fix, native Electron file import without focus traps / ESC key, default launch to Board Picker, dark mode context menu contrast |
| **Interactive PDF Document Viewer** | `ev_831acd44c31a321e3a17ab3924bd5869f9570d8df2628d65420e4a83373549de` | `blueboard/chunks/93425.*.js`, `40049.*.js` | Modules 93425, 560673 | PDF.js continuous vertical multi-page viewer widget on canvas (full vertical height across all pages without internal scroll traps), selectable text layer with native copy-paste, coordinate-synchronized inking layer across all pages, spatial document anchoring |
| **Tool Cursors & Chisel Highlighter Icon** | `ev_831acd44c31a321e3a17ab3924bd5869f9570d8df2628d65420e4a83373549de` | `blueboard/chunks/65345.*.js`, `45330.*.js` | Modules 65345, 807952 | Wide-body chisel-cut fluorescent marker icon, dynamic tool cursors (precision crosshair dot for pen, chisel nib bounding box for highlighter, rings for eraser) |
| **Laser Active Tracking & Glow Physics** | `ev_831acd44c31a321e3a17ab3924bd5869f9570d8df2628d65420e4a83373549de` | `blueboard/chunks/65345.*.js`, `BoardEditorComponent-84781932.*.js` | Modules 65345, 272120, 84781932 | Continuous hover tracking laser focal bead with radial Gaussian glow halo, decaying trail ribbon physics |
| **Adaptive Canvas Paper Theme & Grid Contrast** | `ev_831acd44c31a321e3a17ab3924bd5869f9570d8df2628d65420e4a83373549de` | `src/theme/tokens.ts`, `src/canvas/grid.ts` | Modules 517955 | Automatic Mode-Driven Canvas Surface (#FFFFFF in Light, #1E1E1E in Dark), crisp contrast grid lines (#D2D0CE Light, #3B3A39 Dark), removal of redundant paper color swatches |
| **Pro Navigation & Quick Inking Gestures** | `ev_831acd44c31a321e3a17ab3924bd5869f9570d8df2628d65420e4a83373549de` | `src/canvas/CanvasViewport.tsx`, `src/canvas/camera.ts` | Modules 84781932, 40049 | Right-click drag viewport pan with context menu suppression, middle-click (wheel) drag quick erase without tool switching |
| **Shortcuts & TopBar Action Cleanup** | `ev_831acd44c31a321e3a17ab3924bd5869f9570d8df2628d65420e4a83373549de` | `src/tools/ShortcutEngine.ts`, `src/components/header/TopBar.tsx` | Modules 40049 | Ergonomic shortcuts (Alt+W for Pen 1, Alt+X for Eraser), removal of unused mockup buttons (Copilot, Share) |
| **Enhance Inked Shapes (Ink-to-Shape)** | `ev_831acd44c31a321e3a17ab3924bd5869f9570d8df2628d65420e4a83373549de` | `blueboard/chunks/45330.*.js`, `8854.*.js`, `93425.*.js` | Modules 40049, 45330, 8854, 84781932 | Geometric stroke classification (Circle, Ellipse, Rectangle, Square, Triangle, Diamond, Line), Settings toggle, conversion to mathematically straightened beautified InkStrokeEntity (AddBeautifiedInk) directly erasable with Stroke/Point eraser, dual-mode ShapeEntity hit-testing and in-shape text editing |
| **Board Session Isolation & Reset** | `ev_831acd44c31a321e3a17ab3924bd5869f9570d8df2628d65420e4a83373549de` | `src/store/boardStore.ts`, `src/store/inkingStore.ts` | Modules 517955, 795434 | Per-board ruler coordinates and camera matrix persistence, pristine initial state on new board creation (Select tool default, ruler hidden & centered, camera reset) |
| **Clear Canvas Action & History Integration** | `ev_831acd44c31a321e3a17ab3924bd5869f9570d8df2628d65420e4a83373549de` | `src/components/toolbar/EraserPopover.tsx`, `src/canvas/history.ts` | Modules 40049, 804397 | Clear Canvas action directly connected to sceneStore with undoable ClearCanvasCommand in history.ts |
| **Locked Object Selection & Unlock Action** | `ev_831acd44c31a321e3a17ab3924bd5869f9570d8df2628d65420e4a83373549de` | `blueboard/chunks/93425.*.js`, `BoardEditorComponent-84781932.*.js` | Modules 93425, 84781932 | Inking mode pointerEvents isolation, Select mode locked entity selection state, one-click Unlock context action |
| **Sticky Note & Text Direct Inline Editing** | `ev_831acd44c31a321e3a17ab3924bd5869f9570d8df2628d65420e4a83373549de` | `blueboard/chunks/93425.*.js`, `8854.*.js` | Modules 93425, 8854, 770023 | Selection box interior pointer pass-through, click-to-edit focus lifecycle, textarea auto-expand, Escape blur |
| **Smart PDF Text Highlighting & Quick Bar** | `ev_831acd44c31a321e3a17ab3924bd5869f9570d8df2628d65420e4a83373549de` | `blueboard/chunks/93425.*.js`, `65345.*.js` | Modules 93425, 65345 | PDF.js text layer selection coordinates, floating Fluent highlight/copy mini-bar, proximity snap-to-text line highlights |
| **PdfCraft Text Selection & Reading-Order Engine** | `C:\Program Files\PdfCraft\pdfcraft.exe` & `storytold/pdfcraft` | `crates/ui-egui/src/canvas.rs`, `crates/render/src/text.rs` | Magnetic line-lock with 3.0x vertical penalty (`nearest(x, y)`), continuous line rect merging (`merged_rects`), progressive multi-click expansion (1=char, 2=word, 3=line, 4=page), block/column select (`Alt` key), clean text reconstruction without ragged DOM artifacts |
| **Responsive Mobile UI & Graphic Tablet Inking Engine** | Microsoft Whiteboard Touch & Stylus Spec, W3C Pointer Events Level 3 | `CanvasViewport.tsx`, `PenTool.ts`, `InkToolbar.tsx`, `TopBar.tsx` | Touch-Action CSS Spec (`touch-action: none`), pointerType discrimination (`pen` vs `touch`), hardware palm rejection, two-finger pinch-to-zoom & pan, dynamic stylus pressure sensitivity (`p^0.75` stroke width modulation), horizontally scrollable mobile ink ribbon, collision-free HUD layout |
| **Toolbar Popovers Portals & Milestone 16 Shortcuts Restoration** | Microsoft Whiteboard Module 40049, 127580, 852bcd1f | `PenPopover.tsx`, `EraserPopover.tsx`, `InkToolbar.tsx`, `ShortcutEngine.ts` | React Portals to document.body, dynamic bounds clamping (shiftX), international keycode matching (e.code KeyZ/KeyY/KeyA), Alt+W (Pen 1) & Alt+X (Eraser), strict blocking of single-key shortcuts |
| **Universal Canvas Object Copy & Paste Engine** | Module 517955 & 84781932, W3C Async Clipboard API | `ShortcutEngine.ts`, `CanvasViewport.tsx`, `SelectionOverlay.tsx`, `selectionStore.ts` | Universal JSON entity clipboard serialization (`Ctrl+C`), spatial offset paste (`Ctrl+V`), atomic undoable duplicate/paste command groups, input isolation |
| **Galaxy & Rainbow Inking Robustness & Pattern Shading** | Module 133066, 4101 (`effectFile`, `userSpaceOnUse`, `fallbackColor`) | `CanvasEntities.tsx`, `CanvasViewport.tsx`, `PenTool.ts` | Persistent SVG defs, `userSpaceOnUse` gradient/pattern units eliminating 0-width vertical stroke invisibility, authentic fallback colors, translation color preservation |
| **Ink-to-Shape Precision Engine & Rounded Fillet Corners** | Module 40049 (`AddBeautifiedInk`, `WetShapeRecognitionHappened`) | `ShapeRecognitionEngine.ts`, `PenTool.ts` | Circle-first classification priority, removal of circle-hijacking rectangle heuristics, smooth circular corner fillet generation (`rx, ry` rounded heads) |
| **Microsoft Whiteboard Inking & Bezier Restoration** | Module 834265, 170887, 805859, 726577 | `PenTool.ts`, `CanvasEntities.tsx`, `CanvasViewport.tsx` | Pure Catmull-Rom cubic Bezier splines (C1 = P1 + (P2-P0)/6, C2 = P2 - (P3-P1)/6), elimination of jagged linear outline regression from Milestone 29, clean mouse/standard pen uniform width preservation, smooth Bezier pressure dynamics |
| **Natural Handwriting Engine (Bitangent Envelopes, Segment Folding & Velocity Calligraphy)** | `ev_831acd44c31a321e3a17ab3924bd5869f9570d8df2628d65420e4a83373549de` | `blueboard/chunks/45330.*.js`, `46977.*.js`, `BoardEditorComponent-84781932.*.js` | Modules 188610, 357044, 917068, 316556, 317294, 946193, 170887, 154175 | Authentic linear pressure affine curve R(p) = R_base * (1.5*p + 0.25) (Module 188610), circle bitangent envelope algorithm with circular joints (Module 357044), Schneider least-squares Bezier segment folding with scale-adaptive tolerance (Module 316556), collinear point simplifier (Module 317294), dynamic velocity calligraphy modulation for mouse/touch, velocity extrapolation stroke tip predictor (Module 170887), direct requestAnimationFrame inking render loop (Module 154175) |
| **Inking End-Stroke Parity, 5 Unified Pen Slots & Color Picker** | `ev_831acd44c31a321e3a17ab3924bd5869f9570d8df2628d65420e4a83373549de` | `blueboard/chunks/40049.*.js`, `45330.*.js`, `53113.*.js`, `8854.*.js` | Modules 357044, 900158, 786285, 4101, 12248, 578889, 434554 | Module 357044 exact run rendering loop `(i === e.length - 1 || isNaN(e[i].outgoingTangent1.x)) && (renderBitangentRun(nodes, s, i), s = i + 1)`, elimination of end-stroke truncation bug, 5 unified standard pen slots (Pen1..Pen5) with default swatches, custom Color Picker integration with hex/RGB support in PenPopover |
| **Circle Arc Sweep Orientation & Full Hemispherical Cap Parity** | `ev_831acd44c31a321e3a17ab3924bd5869f9570d8df2628d65420e4a83373549de` | `blueboard/chunks/45330.*.js` | Modules 357044, 247778 | Module 247778 exact circularArc definition `A rx,ry 0 ${a ? 1 : 0} ${h ? 0 : 1} o,n` with `h = !0` evaluating to sweep flag 0, elimination of inverted half-cut circle caps, full convex bullet dome caps on start and end |
| **Dynamic Per-Stroke Rainbow & Galaxy Inking** | `ev_831acd44c31a321e3a17ab3924bd5869f9570d8df2628d65420e4a83373549de` | `BoardEditorComponent-84781932.*.js`, `8854.*.js`, `40049.*.js` | Modules 917068, 133066, 40049, 65345, 30962 | Module 917068 `ensurePattern` per-stroke anchoring `patternTransform: translate(beginPoint.x, beginPoint.y) scale(0.5, 0.5)`, deterministic phase offset $\phi$, compact 100px diagonal vector at 45°, complete elimination of location/camera-zoom color locking, translation and SVG export parity |
| **Magnetic Alignment Guides & Object Snapping (Smart Guides)** | `ev_831acd44c31a321e3a17ab3924bd5869f9570d8df2628d65420e4a83373549de` | `blueboard/chunks/BoardEditorComponent-852bcd1f.*.js`, `BoardEditorComponent-3257753e.*.js`, `44315.*.js` | Lines 200–213, Lines 6 & 16 | Modules 852bcd1f (functions T, L, B, O, H, K, R), 3257753e, 422723, 386294. SimpleAlignment (edges and centers), PositionAlignment (gap spacing), dxAdjusted/dyAdjusted, screen-invariant threshold $\tau = 8/\text{scale}$, break-away threshold $14/\text{scale}$, Alt key bypass, SVG guide lines, EnableAlignmentSnapping ECS flag |
| **Rebuilt Highlighter Engine & QuickBar Removal** | `C:\Program Files\PdfCraft\pdfcraft.exe` & `storytold/pdfcraft` | `crates/ui-egui/src/comments.rs`, `crates/render/src/text.rs`, `crates/render/src/raster.rs` | Lines 184–222, 271–284, 3269–3277 | PdfCraft `CommentTool::Highlight` parity, total elimination of Type 1 text-selection quickbar (`#wb-pdf-text-toolbar`) and in-page highlight annotations, nearest glyph search with 3.0x vertical penalty, merged line rectangles, unified InkStrokeEntity with zIndex 90, mixBlendMode multiply/screen, full eraser & spatial document anchoring parity |
| **Lasso Over PDFs, Pure Black/White Swatches & Reaction Stamps** | `ev_831acd44c31a321e3a17ab3924bd5869f9570d8df2628d65420e4a83373549de` | `src/tools/LassoTool.ts`, `src/components/canvas/SelectionOverlay.tsx`, `src/store/inkingStore.ts`, `src/components/toolbar/PenPopover.tsx`, `src/canvas/sceneGraph.ts`, `src/components/canvas/ReactionWidget.tsx`, `src/tools/ExportEngine.ts` | Commits `69642c6`, `5020ae4`, `2915009` | `LassoToolEngine` (`maxClientDragDistance`, full `stroke.points` loop, 4-corner PDF containment), `SelectionOverlay` (`topOrder > maxSelectedOrder` & `topEntity.type !== 'pdf_document'`), `PEN_COLOR_SWATCHES` (`#000000` Black, `#FFFFFF` White), `ReactionKind` (`smile`, `star`, `fire`), transparent `ReactionWidget` (`size * 0.78`), `ExportEngine` reaction `emojiMap` |


---

## 3. Master Feature & Micro-Milestone Checklist

### Milestone 0: One-Time REA Baseline & Project Scaffolding
- [x] **0.1 Run Baseline REA Static Analysis & Export Bundle:** Run `analyze_javascript_application` once on the target bundles directory, export the canonical Evidence v2 bundle/snapshot to `./rea-artifacts/whiteboard-evidence.json`, and record `ROOT_EVIDENCE_ID` in Section 2.
- [x] **0.2 Scaffold Clean Local App:** Initialize a Vite + React + TypeScript project (`src/components`, `src/canvas`, `src/tools`, `src/theme`, `src/store`, `src/assets/icons`) with zero placeholder bloat.

### Milestone 1: Exact UI Shell, Original SVG Icons & Dark Mode (TOP PRIORITY)
- [x] **1.1 Inspect & Recreate Light/Dark Theme Tokens:** Use REA search/inspection (or CDP styles) to extract the exact Microsoft Whiteboard Fluent UI color variables, elevation shadows, acrylic backdrop-filter values, and canvas surface colors for both **Light Mode** and **Dark Mode**. Implement `src/theme/tokens.ts` and theme provider.
- [x] **1.2 Extract Original Inline SVG Icons:** Locate and extract the exact SVG `<path>` definitions from the Whiteboard bundle/DOM for all toolbar icons (Ballpoint Pens, Highlighter, Laser Pointer, Eraser, Ruler, Lasso Select, Undo, Redo, Sticky Note, Text, Shapes, Reactions, Image/Document, Zoom, Settings/Theme). Save into `src/assets/icons/`.
- [x] **1.3 Build the Floating Ink Ribbon & Tool Popovers:** Recreate the exact bottom/floating Ink Toolbar with pen slot selection, active pen lift animation, and the pop-up thickness + color palette card (including rainbow/galaxy ink swatches if present).
- [x] **1.4 Build Top Bar, Left "Create" Flyout & Zoom/Dark Mode HUD:** Recreate the top board header, the collapsible left `+` Create panel (Notes, Text, Shapes, Reactions, Images, PDFs), and the bottom-right Zoom/Fit-to-Screen pill with an instant **Light/Dark Mode toggle**.

### Milestone 2: Infinite Canvas Core & Spatial Engine
- [x] **2.1 Trace & Recreate Camera Transform Matrix:** Trace how Whiteboard maps screen pointer coordinates `(clientX, clientY)` to world coordinates `(worldX, worldY)`. Implement smooth pan (spacebar+drag, middle-click, two-finger scroll) and cursor-centered zoom (`10%` to `1000%`).
- [x] **2.2 Adaptive Dot-Grid Background:** Implement the zoom-responsive dot/square grid background canvas that adjusts grid density at zoom thresholds and switches contrast automatically in Dark Mode.
- [x] **2.3 Scene Graph, Viewport Culling & Undo/Redo Stack:** Implement the spatial entity store with bounding-box viewport culling (only render visible elements) and a deterministic Command History stack (`Ctrl+Z` / `Ctrl+Y`).

### Milestone 3: Original Inking Engine (Pens, Highlighter, Laser, Eraser)
- [x] **3.1 Ballpoint & Felt-Tip Pen Smoothing:** Trace Whiteboard's pointer event buffer (`pointerdown`, `pointermove`, `getCoalescedEvents`) and curve interpolation (Catmull-Rom / Quadratic Bezier smoothing + velocity/pressure variable stroke width). Recreate in `src/tools/PenTool.ts` including optional arrow-end caps.
- [x] **3.2 Highlighter Tool:** Trace and implement the chisel-tip Highlighter with proper alpha/multiply blending so overlapping strokes don't wash out text or invert poorly in Dark Mode.
- [x] **3.3 Laser Pointer Tool:** Trace and implement the real-time glowing laser trail that holds briefly on pointer movement and smoothly fades out (`opacity` + tail-shrinking decay).
- [x] **3.4 Dual-Mode Eraser (Partial & Entire Stroke):** Trace and implement both "Erase entire stroke" (single touch removes stroke) and "Partial/Point erase" (splits Bezier stroke paths where the eraser circle intersects, with eraser radius scaling dynamically with cursor velocity).

### Milestone 4: Precision & Selection Tools
- [x] **4.1 Interactive Ruler Overlay:** Trace and recreate the semi-transparent draggable Ruler widget with tick marks, center degree readout (`0°–360°`), scroll-wheel/two-finger rotation, and magnetic ink-to-edge projection so drawing near the ruler edge produces a perfectly straight line.
- [x] **4.2 Lasso & Object Selection Tool:** Trace and implement freeform polygonal Lasso selection + click selection. Render the exact Fluent selection bounding box with 8 resize handles, rotation handle, and floating context bar (Color, Copy, Bring to Front/Send to Back, Lock to Background, Delete).

### Milestone 5: Original Canvas Objects (Notes, Text, Shapes, Reactions)
- [x] **5.1 Sticky Notes & Note Grids:** Recreate single Sticky Notes and dynamic Note Grids ("Add note" button) with authentic folded-corner shadow styling, background color picker, auto-scaling handwriting/text layout, and corner reaction stamps.
- [x] **5.2 Rich Text Boxes:** Implement resizable, rotatable canvas text elements with inline editing, font-size scaling, and Light/Dark Mode adaptive text contrast.
- [x] **5.3 Shapes, Lines & Connectors:** Implement geometric shapes (Rectangle, Circle, Diamond, Triangle, Parallelogram) and straight/elbow arrows that snap to object borders.
- [x] **5.4 Reactions / Stickers:** Add draggable thumbs-up, heart, checkmark, question mark, and celebration stickers from the Create menu.

### Milestone 6: Images & Local PDF Annotation Engine
- [x] **6.1 Image Insertion & "Lock to Background":** Support pasting (`Ctrl+V`), dragging-and-dropping, or selecting local photos (`.png`, `.jpg`, `.webp`, `.svg`). Include the **"Lock to Background"** context action so locked images sit beneath the ink layer without accidentally moving while drawing.
- [x] **6.2 Local PDF Importer & Page Picker Modal:** Integrate `pdfjs-dist` locally. When the user selects a `.pdf` file from the Create menu or drops it onto the board, open a clean Page Selection sidebar/modal (preview thumbnails, "Insert Selected Pages" or "Insert All Pages") and rasterize selected pages at high DPI onto the canvas.
- [x] **6.3 Ink-on-Document Grouping & High-Res Export:** Ensure ink strokes, highlighters, and sticky notes placed on top of a PDF page or image remain spatially anchored to that page (so unlocking and moving a PDF page moves its annotations with it), and add board export to high-DPI PNG and annotated PDF.

### Milestone 7: Home / Welcome Page & Multi-Board Hub (BoardPicker)
- [x] **7.1 Multi-Board Persistence Engine:** Trace and implement the multi-board storage repository in `src/store/boardStore.ts` (IndexedDB / LocalStorage) with board metadata (`id`, `title`, `thumbnailDataUrl`, `createdAt`, `updatedAt`, `canvasData`), debounced auto-saving, and board duplication/deletion.
- [x] **7.2 Authentic Whiteboard Home Gallery UI (`BoardPicker`):** Trace and implement `src/components/home/BoardGallery.tsx` matching `boardpicker.js`:
  - Signature "+ Create new whiteboard" card with Fluent acrylic gradient styling.
  - Responsive grid of board cards displaying high-DPI board preview thumbnail, title, relative edit time ("Just now", "2 hours ago"), and "..." card context menu (Open, Rename inline, Duplicate, Export PNG/PDF, Delete).
  - Search filter input to quickly search boards by title.
- [x] **7.3 Shell Route & Navigation Integration:** Trace `app-router.js` and add a TopBar "< Back to My Whiteboards" button beside the logo in `TopBar.tsx`, providing instant client-side routing between the Board Gallery and the active Whiteboard canvas with zero page reloads.

### Milestone 8: Navigation Tools (Select & Pan), Default Cursor & Global Shortcuts
- [x] **8.1 Select Tool & Hand / Pan Tool in Inking Dock:** Trace `toolsDockBaseBar` (Module 179019) and implement `Select` (`CursorIcon`) and `Hand` (`HandIcon`) tool modes in `src/store/inkingStore.ts` and `src/components/toolbar/InkingToolbar.tsx`:
  - **Select Tool as Default**: When entering a whiteboard, default active tool is `Select` so left-clicking buttons (Delete, Lock, Duplicate, Color) and selecting objects feels native and never creates accidental ink lines.
  - **Pan Tool**: Left-clicking and dragging pans the infinite canvas smoothly without requiring `Spacebar` or middle-click.
  - Authentic cursor icons: Arrow cursor for Select, Open/Closed Hand for Pan.
- [x] **8.2 Global Keyboard Shortcuts Engine:** Trace all authentic Microsoft Whiteboard keyboard shortcuts and implement `src/tools/ShortcutEngine.ts`:
  - `V` / `S`: Select Tool (default)
  - `H`: Hand / Pan Tool
  - `P` / `1`–`5`: Switch to Pen slots
  - `X`: Switch to Highlighter
  - `E`: Switch to Eraser
  - `L`: Switch to Lasso
  - `R`: Toggle Interactive Ruler
  - `N`: Insert Sticky Note
  - `T`: Insert Text Box
  - `Delete` / `Backspace`: Delete selected items
  - `Ctrl+D`: Duplicate selected items
  - `Ctrl+A`: Select all items
  - `Esc`: Clear selection / return to Select Tool
  - `+` / `-` / `Ctrl+0`: Zoom In / Zoom Out / Reset Zoom
  - Tooltips with hotkey badges across all UI toolbar buttons.

### Milestone 9: Electron Desktop Packaging, Custom Icon & Native Windows Integration
- [x] **9.1 Electron Main & Preload Process:** Configure Electron main process (`electron/main.ts` / `electron/preload.ts`) with frameless acrylic/mica window styling, window state persistence (position and dimensions), and custom Fluent Windows titlebar controls (Minimize, Maximize/Restore, Close).
- [x] **9.2 Custom App Executable, Installer Branding & AI Icon Assets:**
  - Utilize AI image generation (`generate_image`) and vector compositing to craft high-resolution Fluent-styled Microsoft Whiteboard app icon assets (based on the signature whiteboard frame vector `<svg>...</svg>`) and NSIS installer branding (installer header graphic, wizard welcome banner).
  - Generate multi-resolution `.ico` (16x16, 24x24, 32x32, 48x48, 64x64, 128x128, 256x256) and crisp `.png` assets for `Whiteboard.exe`, Windows taskbar, desktop shortcut, and setup installer.
- [x] **9.3 Desktop Packaging & Native File System Integration:** Configure `electron-builder` for Windows (`x64` NSIS installer and standalone portable executable), and support direct desktop disk operations (saving/opening `.whiteboard` bundle files). Add `npm run electron:dev` and `npm run electron:build` scripts.

### Milestone 10: Canvas Selection Engine, UI Action Bar & Polish
- [x] **10.1 Select Tool Single-Tap Hit-Testing & Rectangular Marquee Group Selection:**
  - Implement full selection engine for the default `Select` tool in `CanvasViewport.tsx` (and `src/tools/SelectTool.ts`):
    - **Single-Click / Tap Hit-Testing**: Clicking any ink stroke or highlighter (distance to polyline segments <= 8px), or box entity (sticky note, text box, shape, reaction, image) selects it; holding `Shift` or `Ctrl` toggles selection. Clicking on empty canvas clears selection.
    - **Live Rectangular Marquee Box**: Dragging on empty canvas renders a live Fluent marquee rectangle (`rgba(0, 120, 215, 0.15)` fill with `1px dashed #0078D4` border).
    - **Group Selection on Release**: On pointer release, all entities enclosed by or intersecting the marquee rectangle are selected via `selectionStore.selectMultiple(ids, isAdditive)`.
- [x] **10.2 Floating Selection Action Bar Event Interception Fix:**
  - Fix premature `clearSelection` in `CanvasViewport.tsx`: update interactive check from `#selection-overlay` to include `#wb-selection-container`, `#wb-selection-context-menu`, `[id^="wb-context-"]`, and `.wb-selection-action-btn`.
  - Add `onPointerDown={(e) => e.stopPropagation()}` on the floating context menu pill and all action buttons (Delete, Duplicate, Bring to Front, Send to Back, Change Color) so clicking them immediately executes the action without unmounting the menu.
- [x] **10.3 Seamless File & PDF Import (Zero-ESC Native Electron Dialogs):**
  - Implement native Electron IPC handlers (`file:open-image`, `file:open-document`) in `electron/main.cts` and `electron/preload.cts` using `dialog.showOpenDialog` to eliminate Chromium `<input type="file">` modal focus locks and focus traps.
  - Refactor `CreateFlyout.tsx`: trigger file pickers programmatically via buttons instead of wrapped `<label>`, auto-close the flyout upon triggering the file dialog, and add `onPointerDown={(e) => e.stopPropagation()}` to `PdfPagePickerModal` with clean Escape and outside-click dismiss.
- [x] **10.4 Whiteboard Picker Default Launch Route & Dark Mode Card Menu Contrast:**
  - Update `src/store/boardStore.ts`: set initial launch route to `currentView: 'gallery'` in `initialize()`, so the application always opens into the Whiteboard Picker (`BoardGallery`) whether boards exist or not.
  - Fix dark mode context menu contrast in `src/components/home/BoardCard.tsx`: define `--wb-menu-background` in `src/theme/tokens.ts` (`#FFFFFF` in light mode, `#252423` in dark mode) and style the dropdown menu with `1px solid var(--colorNeutralStroke1)` and `var(--colorNeutralForeground1)` for crisp readability.
- [x] **10.5 Electron Window Caption Buttons (Fitts's Law Full-Height & DWM No-Drag):**
  - Update `src/components/electron/WindowControls.tsx`: apply explicit `WebkitAppRegion: 'no-drag'` directly to each button.
  - Stretch window controls to the full header height (`height: 100%`, `minHeight: 40px`, `alignSelf: 'stretch'`) and place them flush against the top-right corner in both `TopBar.tsx` and `BoardGalleryHeader.tsx` so clicking the corner always triggers the Close button.
  - Ensure titlebars support double-clicking to toggle maximize/restore.

### Milestone 11: Interactive Canvas PDF Document Viewer (Continuous Multi-Page Flow, Select, Copy & Ink Anchoring)
- [x] **11.1 Embedded PDF Document Canvas Entity & Continuous Multi-Page Renderer:**
  - Create `PDFDocumentEntity` in `src/canvas/sceneGraph.ts` with `{ id, type: 'pdf_document', x, y, width, height, title, pdfUrl, pdfData, currentPage, totalPages, isLocked, zIndex, bounds }`.
  - Implement `src/components/canvas/PDFDocumentWidget.tsx`: render all PDF pages vertically in a continuous layout directly on the canvas without internal scroll clipping or wheel traps; scrolling/panning the whiteboard naturally navigates through all pages; includes modern Fluent Acrylic header (title, PDF badge, total page count, fit/expand width toggle between 600px and 900px, lock/unlock, delete).
  - Compute total vertical height across all pages up-front in `insertPdfDocument` (`src/canvas/CanvasViewport.tsx`) and dynamically synchronize height upon rendering.
- [x] **11.2 Selectable & Copyable PDF.js Text Layer Overlay:**
  - Embed transparent PDF.js `textLayer` overlay on each page aligned with rendered PDF canvas coordinates.
  - Enable native text selection, clipboard copy (`Ctrl+C`), and sentence highlighting when the `Select` tool is active.
  - Tool-Mode Isolation: Apply `pointer-events: isSelectTool ? 'auto' : 'none'` on each page sheet so inking tools (`Pen`, `Highlighter`, `Laser`, `Eraser`) draw smoothly across pages without text selection interference.
- [x] **11.3 Synchronized Inking & Multi-Page Coordinate Anchoring:**
  - Support inking over any PDF page directly in canvas world coordinates without offset drift, with highlighters blending over document content (`multiply` in Light mode, `screen` in Dark mode).
  - Multi-Page Spatial Anchoring: Extend spatial document anchoring in `SelectionOverlay.tsx` to `pdf_document` entities so translating the document automatically detects and moves all overlapping ink strokes, highlighters, and notes across all pages in lockstep with full Undo/Redo integration.
- [x] **11.4 Multi-Page Selection, TextLayer Scale Alignment & Non-Blocking Overlay Fix:**
  - Fixed out-of-sync document bounds by measuring all page aspect ratios up front upon loading the document, immediately updating `height` and `bounds` in `sceneStore` so that `SelectTool` hit-testing and marquee selection accurately enclose all pages.
  - Eliminated the cancel loop in `PDFPageItem` by decoupling height measurement from page item effects, passing `height` directly as a prop with stable dependencies `[pdfDoc, pageNumber, width]`, ensuring all pages render their canvas and `TextLayer` without cancellation.
  - Configured required PDF.js v6 CSS variables (`--total-scale-factor`, `--min-font-size`, `--text-scale-factor`) on `.textLayer` in `index.css` and `PDFPageItem` for pixel-accurate font scaling and highlight dimensions.
  - Set `pointerEvents: 'none'` on `#wb-selection-box` when a PDF document is selected so the selection box does not shield pointer events from the text layer, enabling seamless text selection across all pages while keeping the acrylic header draggable for moving the document.

### Milestone 12: Distinct Inking Icons & Tool-Specific Custom Cursors
- [x] **12.1 Distinct Chisel Highlighter & Refined Pen SVG Icons:**
  - Replace the generic highlighter icon with an authentic wide-body, chisel-cut fluorescent marker icon (`HighlighterIcon.tsx`).
  - Refine `PenIcon.tsx` with a distinct fine-point technical pen nib to prevent visual confusion between Pen and Highlighter slots.
- [x] **12.2 Real-Time Dynamic Inking Cursors:**
  - Implement tool-specific cursors on the canvas:
    - **Pen**: Precision crosshair dot with a live ring matching the active pen's color swatch and thickness.
    - **Highlighter**: Semi-transparent rectangular chisel nib showing true stroke thickness & highlight color.
    - **Laser**: Glowing focal bead with pulsating core.
    - **Eraser**: Polish dynamic circular ring matching current velocity eraser radius.

### Milestone 13: Laser Pointer Active Tracking Cursor & Trail Glow Physics (REA Trace)
- [x] **13.1 & 13.2 (Retained & Settled in Milestone 12):**
  - Retained the responsive, instant 1:1 single-path laser trail with 3-pass Fluent glow (`feGaussianBlur` neon blur halo, bright neon core, white center highlight, leading focal bead, and 60fps decay animation loop over 1000ms with smoothstep easing) and live hover bead from Milestone 12.2.

### Milestone 14: Dynamic Theme Paper Color & High-Contrast Grid Patterns
- [x] **14.1 Automatic Mode-Driven Canvas Surface & Palette Cleanup:**
  - Remove redundant "Canvas Paper Color" palette picker from `TopBar.tsx` Settings menu.
  - Automatically bind canvas surface to active Theme mode: pure crisp White (`#FFFFFF`) in Light Mode, deep slate (`#1E1E1E`) in Dark Mode.
- [x] **14.2 Adaptive High-Contrast Grid Math:**
  - Update `src/canvas/grid.ts` and `GridBackground.tsx` to ensure all 9 grid patterns (Dot, Cubic, Graph, Rule, Triangular, etc.) have crisp, legible contrast:
    - Light Mode: `#D2D0CE` lines / dots (never washed out).
    - Dark Mode: `#3B3A39` lines / dots (never dim or muddy).

### Milestone 15: Natural Navigation & Inking Gestures (Right-Click Pan & Middle-Click Erase)
- [x] **15.1 Right-Click Hold & Drag Viewport Pan:**
  - In `src/canvas/CanvasViewport.tsx`, intercepted `pointerdown` with `e.button === 2` (right click): captures pointer, enters panning mode (`canvasStore.setIsPanning(true)`), updates cursor feedback to `'grabbing'`, and translates the camera matrix smoothly on drag without needing to switch to the Hand tool.
  - Suppressed the native browser context menu on the canvas surface and during/following right-click pan drags (`e.preventDefault()`).
- [x] **15.2 Middle-Click (Scroll Wheel) Hold & Drag Quick Erase:**
  - In `src/canvas/CanvasViewport.tsx`, intercepted `pointerdown` with `e.button === 1` (middle click / scroll wheel): saves the previously active tool, activates Quick Erase mode, and forwards pointer events directly to `eraserTool`.
  - Updated `src/tools/EraserTool.ts` to allow middle-click (`e.button === 1`) in `onPointerDown`, displaying the live velocity eraser ring overlay and erasing overlapping strokes/segments in real time with Undo/Redo integration.
  - Automatically commits erased strokes, cleanly dismisses the eraser ring overlay, and restores the user's previously active inking tool upon releasing the middle mouse button.

### Milestone 16: Refined Keyboard Shortcuts (`Alt+W`, `Alt+X`) & TopBar Header Cleanup
- [x] **16.1 Re-map Ergonomic Shortcuts (`Alt+W` Pen 1, `Alt+X` Eraser) & Strict Shortcut Whitelist:**
  - Update `src/tools/ShortcutEngine.ts`: register `Alt+W` to activate Pen 1 (`inkingStore.selectPen('Pen1')`) and `Alt+X` to activate Eraser (`inkingStore.setSelectedTool('Eraser')`), with `e.preventDefault()`. Removed all non-whitelisted single-key shortcuts (V, S, H, P, 1-5, X, E, L, Q, R, N, T) and removed Ctrl+0 and bare +/-. Strictly preserved Ctrl++ / Ctrl+- (zoom), Ctrl+Z / Ctrl+Y (undo/redo), Ctrl+D (duplicate), Ctrl+A (select all), Delete / Backspace, and Escape.
  - Update shortcut badge tooltips in `InkToolbar.tsx`, `ZoomHUD.tsx`, and documentation table in `README.md`.
- [x] **16.2 TopBar Header Action Pruning:**
  - Remove dead/unused mockup buttons (`Copilot` and `Share`) and unused `CopilotIcon` import from `src/components/header/TopBar.tsx`.
  - Streamline header right section: Export menu ➔ Settings / Theme button ➔ Window caption controls with consistent gap and vertical centering.

### Milestone 17: "Enhance Inked Shapes" Engine & Settings Toggle (Inspect ➔ Trace ➔ Recreate)
- [x] **17.1 REA Investigation & Evidence Trace for Shape Recognition:**
  - Inspected Blueboard bundle modules (Module 40049 and Module 84781932: `WetShapeRecognitionHappened`, `DrawAndHoldRecognitionHappened`, `AddBeautifiedInk`, `InkToShape`). Implemented a 100% offline, zero-latency client-side geometric recognition engine running instantly on `onPointerUp`.
- [x] **17.2 Geometric Stroke Classification Engine:**
  - Implemented `src/tools/ShapeRecognitionEngine.ts`:
    - Contour pre-filtering (point count, path length, and endpoint closure heuristics).
    - Ramer-Douglas-Peucker (RDP) adaptive polygon simplification.
    - Geometric classifiers for Circle / Ellipse (circularity $\ge 0.70$, low radial variance), Rectangle / Square (4 corners, $90^\circ \pm 25^\circ$ angles, aspect ratio square snap), Triangle (3 corners, angle sum $\approx 180^\circ$), Diamond (4 corners at cardinal midpoints), and Straight Line (straightness $\ge 0.92$, $7^\circ$ magnetic horizontal/vertical snapping).
- [x] **17.3 Settings Toggle & Beautified Ink Stroke Replacement:**
  - Added `isEnhanceInkedShapesEnabled` in `src/store/canvasStore.ts` (persisted in `localStorage` under `'wb-enhance-inked-shapes'`).
  - Added Fluent "Enhance inked shapes" toggle row in `TopBar.tsx` Settings popover.
  - In `src/tools/PenTool.ts` (`onPointerUp`), when enabled and ruler is inactive, recognized geometric strokes (confidence $\ge 0.85$) are automatically converted into mathematically straightened `InkStrokeEntity` strokes (Module 40049: `AddBeautifiedInk` / `LineModeStrokeCreated`) matching pen color and thickness. This ensures drawn shapes render on the SVG ink layer and are erased by both `StrokeEraser` and `PointEraser` just like normal pen handwriting.
  - In `src/tools/EraserTool.ts`, added boundary and area hit-testing for `ShapeEntity` widgets (e.g. shapes placed via the Create `+` menu), ensuring all shapes can be cleanly erased with the eraser.
  - In `src/components/canvas/ShapeWidget.tsx`, added double-click inline text editing with tool-mode pointer-event isolation (`pointerEvents: 'none'` during inking so pen strokes across shapes draw without interference).

### Milestone 18: Individual Board Session Isolation & Pristine Board Initialization
- [x] **18.1 Clean New Board Initialization:**
  - Added `rulerEngine.reset(x, y, angle, isVisible)` to reset ruler position, angle (0°), and visibility (`false`) in `src/tools/RulerEngine.ts`.
  - Updated `createNewBoard` in `src/store/boardStore.ts` to ensure creating a new board opens in a pristine default state: Select tool default (`inkingStore.selectTool('Select')`), active popovers closed (`inkingStore.closePopover()`), entity selection cleared (`selectionStore.clearSelection()`), ruler hidden and centered at angle 0° (`rulerEngine.reset(0, 0, 0, false)`), camera matrix reset to 100% `{ scale: 1.0, positionX: 0, positionY: 0 }`, and history stacks cleared (`historyManager.clear()`).
- [x] **18.2 Per-Board Canvas State Isolation:**
  - Defined `BoardRulerData` and extended `BoardCanvasData` in `src/store/boardStore.ts` to persist per-board ruler coordinates (`{ x, y, angle, isVisible }`) and camera matrix (`{ scale, positionX, positionY }`).
  - Updated `flushSave` and `beforeunload` to persist current camera and ruler state alongside entities and grid pattern.
  - Updated `openBoard(id)` to save current board before switching, clear selection/history/popovers, reset tool to `'Select'`, and restore the target board's isolated camera, ruler, grid pattern, and entities.
  - Updated `duplicateBoard(id)` and `importBoard(title, canvasData)` to clone/isolate camera and ruler configurations.
  - Updated `deleteBoard` to reset camera, ruler, history, selection, and tools to pristine default when no boards remain.

### Milestone 19: Clear Canvas Action & Undo History Integration
- [x] **19.1 Connect Clear Canvas in EraserPopover:**
  - Fix `handleClearCanvas` in `src/components/toolbar/EraserPopover.tsx`: clear active selection with `selectionStore.clearSelection()`, call `sceneStore.clearEntities(true)`, immediately flush save to storage via `boardStore.flushSave()`, close popover, and trigger the feedback notification banner with an interactive Undo button.
- [x] **19.2 Undo/Redo Command History Integration & Fluent Toast Banner:**
  - Implement dedicated `ClearCanvasCommand` in `src/canvas/history.ts` storing the complete snapshot of cleared entities, ensuring invoking Undo (`Ctrl+Z`, TopBar Undo, or toast Undo button) flawlessly restores all previous canvas entities.
  - Implement reactive `toastStore` in `src/store/toastStore.ts` and floating Fluent Acrylic toast component in `src/components/common/Toast.tsx` mounted in `src/App.tsx`.

### Milestone 20: Locked Object Selection, Visual Feedback & One-Click Unlock
- [x] **20.1 Fix Locked Pointer Trap & Transparent Image Rendering:**
  - In `src/components/canvas/ImageWidget.tsx`:
    - Fix the CSS pointer-events trap: in inking modes (`Pen`, `Highlighter`, `Laser`, `Eraser`), apply `pointerEvents: 'none'` so drawing over locked photos/diagrams has zero interference.
    - In `Select` mode, keep `pointerEvents: 'auto'` on the widget container so hovering and clicking are always detected.
    - Removed intrusive badge overlays ("Locked to Background" / "Lock to Background" message pills) from the image surface; locking and unlocking are controlled cleanly via the top selection context bar (`#wb-context-lock`) and right-click context menu.
    - Eliminated white background and letterbox bars on image resize by setting `backgroundColor: 'transparent'` and `objectFit: 'fill'`, and adding proportional aspect ratio preservation on corner handle resize in `SelectionOverlay.tsx`.
- [x] **20.2 Selection Tool & Overlay Locked State Integration:**
  - In `src/tools/SelectTool.ts`:
    - Allow clicking locked entities in `Select` mode to select them in a designated locked state (`selectionStore.select(entity.id)`).
  - In `src/components/canvas/SelectionOverlay.tsx`:
    - When a selected entity is locked:
      - Hide resize handles and rotation stem.
      - Render a distinct subtle dashed border (`1.5px dashed rgba(0, 120, 212, 0.7)`).
      - In the floating context menu pill, highlight the Lock button as active with a prominent **"Unlock from Background"** action that unlocks the entity and returns it to standard movable/resizable state with full Undo/Redo (`Ctrl+Z`).

### Milestone 21: Sticky Note & Text Box Seamless Editing & Pointer Pass-Through
- [x] **21.1 Selection Overlay Interior Pointer Pass-Through:**
  - In `src/components/canvas/SelectionOverlay.tsx`:
    - When a single text-editable entity (`note`, `text`, or `shape`) is selected, set `pointerEvents: 'none'` on the interior body of `#wb-selection-box` while keeping the outer border and handles interactive (`pointerEvents: 'auto'`).
    - This allows all clicks, text selections, and typing events inside the note/text box to reach the `<textarea>` unimpeded without losing selection.
- [x] **21.2 Natural Click-to-Edit & Textarea Focus Lifecycle:**
  - In `src/components/canvas/StickyNoteWidget.tsx` and `src/components/canvas/TextBoxWidget.tsx`:
    - When an already-selected note or text box is clicked, immediately focus into the `<textarea>` and activate editing mode (`isEditing: true`).
    - Add Escape key listener to exit editing mode cleanly and commit text changes to `sceneStore` with full Undo/Redo history.
    - Ensure dynamic text auto-wrapping and height expansion so multi-line text expands smoothly as the user types.

### Milestone 22: Smart PDF Text Highlighting (Snap-to-Text & Quick Highlight Toolbar)
- [x] **22.1 PDF Text Layer Selection Toolbar (Edge/Acrobat Style):**
  - In `src/components/canvas/PDFDocumentWidget.tsx`:
    - When the user selects text across PDF pages in `Select` mode, calculate the screen bounding box of the selection and display a floating Fluent mini-toolbar.
    - Include:
      - Quick Highlight color pills (Fluorescent Yellow, Green, Cyan, Pink).
      - "Copy Text" button (`Ctrl+C`).
    - Clicking a highlight color automatically generates a straight, aligned `InkStrokeEntity` or highlight segment matching the exact line bounds of the selected words.
- [x] **22.2 Smart Snap-to-Text when Drawing with Highlighter Tool:**
  - In `src/tools/HighlighterTool.ts`:
    - When drawing over a PDF document, check if the stroke intersects PDF text lines within a proximity tolerance ($\approx 12\text{px}$).
    - If dragging along a line of text, automatically snap the highlighter trajectory to the exact horizontal baseline and height of the printed text line, producing crisp, professional document highlights while keeping freehand drawing in margins and diagrams.

### Milestone 23: PDF Text Selection Visuals & High-Legibility Highlighter Palette
- [x] **23.1 Fix PDF.js Text Selection Double-Letter Ghosting:**
  - In `src/index.css`:
    - Add `-webkit-text-fill-color: transparent !important` to `.textLayer span`, `.textLayer ::selection`, and `.textLayer span::selection`.
    - Set `caret-color: transparent !important` so dragging selections does not render blinking carats or glyph artifacts.
    - Tune `.textLayer ::selection` background to authentic Fluent translucent selection blue (`rgba(0, 120, 215, 0.22)`).
    - This eliminates browser selection text overdraw and prevents letters from appearing twice or misaligned over the underlying high-DPI PDF canvas.
- [x] **23.2 High-Legibility Edge/Acrobat Pastel Highlighter Palette:**
  - In `src/components/canvas/PDFDocumentWidget.tsx`:
    - Replace the harsh, dark, saturated colors (`#00CC6A`, `#FF007F`, `#00BCF2`) with calibrated, high-luminance Edge/Acrobat pastel highlighter tones:
      - Soft Yellow: `#FFE843`
      - Soft Mint Green: `#95F09B`
      - Soft Sky Cyan: `#7AE3FF`
      - Soft Pastel Pink: `#FF9EC6`
      - Soft Lavender: `#D4B8FF`
    - Update floating toolbar color pills to display these authentic pastel swatches with subtle borders (`1px solid rgba(0, 0, 0, 0.12)`).
  - In `src/canvas/CanvasEntities.tsx`, `src/canvas/CanvasViewport.tsx`, and `src/tools/ExportEngine.ts`:
    - Calibrate highlighter stroke opacity (`0.38` in light mode, `0.55` in dark mode) so black text maintains maximum contrast and remains 100% crystal-clear and effortlessly readable beneath the highlight.

---

### Milestone 24: Inking Layer Hierarchy (Highlighters Behind Words), Viewport-Centered Ruler & Complete Tool Defaults Reset
- [x] **24.1 Highlighters Layer Rendering Behind Words & Text Entities:**
  - In `src/canvas/CanvasEntities.tsx`:
    - Separate highlighter strokes from pen strokes into a dedicated background highlight layer (`#highlighterLayerSvg` with `zIndex: 90` rendered beneath text widgets and text containers), while regular pen strokes remain on `#inkLayerSvg` (`zIndex: 200` above widgets).
    - Apply `mix-blend-mode: multiply` on the highlighter layer and optimize stacking context isolation so that text characters in PDF documents, Sticky Notes, and Text Boxes sit 100% crisp, pure, and untouched on top of the soft pastel highlight without any letter discoloration.
  - In `src/canvas/CanvasViewport.tsx`:
    - Update `#liveHighlighterOverlay` to render with `mix-blend-mode: multiply` at the background highlight layer depth so active highlighter inking immediately appears behind the text without obscuring letter glyphs.
  - In `src/components/canvas/PDFDocumentWidget.tsx`:
    - Ensure both quick selection highlights and pen highlighter strokes over PDF documents render seamlessly behind printed text vectors and characters.
- [x] **24.2 Viewport-Centered Ruler Activation & Toggle:**
  - In `src/tools/RulerEngine.ts`:
    - Implement `centerOnCamera(camera, windowWidth, windowHeight)` to compute the world coordinate center of the active camera viewport:
      $$\text{worldX} = (\text{windowWidth} / 2 - \text{camera.positionX}) / \text{camera.scale}$$
      $$\text{worldY} = (\text{windowHeight} / 2 - \text{camera.positionY}) / \text{camera.scale}$$
    - Update `toggle(camera)` and `reset()` so that whenever the ruler is toggled ON without prior on-screen coordinates, it automatically appears centered directly inside the user's visible screen at angle 0° rather than at world `(0, 0)`.
  - In `src/components/toolbar/InkToolbar.tsx`:
    - Pass current camera state to `rulerEngine.toggle()` so activating the ruler via the toolbar centers it instantly in the user's view.
- [x] **24.3 Complete Inking & Tool Defaults Reset on Pristine Board Creation:**
  - In `src/store/inkingStore.ts`:
    - Add `resetToDefaults()` method to restore all pen slots (Pen1–Pen5, PenEffect colors, thicknesses, arrow modes, recent colors), highlighter (default `#FCFC00`, thickness 16), laser (`#E3182D`, thickness 4), eraser (`PointEraser`), active tool (`Select`), and close any open popover.
  - In `src/store/boardStore.ts`:
    - In `createNewBoard()`, invoke `inkingStore.resetToDefaults()` so every newly created board starts with pristine factory defaults across all tools, pen colors, sizes, and highlighter settings.
    - Also invoke `resetToDefaults()` in `deleteBoard()` when all boards are cleared.

---

### Milestone 25: Custom Vector Selection Overlay, In-Page Highlight Annotations & Granular Undo History
- [x] **25.1 Custom Vector Text Selection Overlay (Acrobat / Google Docs Architecture):**
  - In `src/index.css`:
    - Set `.textLayer ::selection, .textLayer span::selection { background: transparent !important; color: transparent !important; -webkit-text-fill-color: transparent !important; }`.
    - Completely hide native Chromium selection background to prevent Chromium from forcibly overdrawing text characters with fallback system fonts.
  - In `src/components/canvas/PDFDocumentWidget.tsx`:
    - Implement an in-page vector selection overlay rendering Fluent translucent blue boxes (`rgba(0, 120, 215, 0.22)`) over the active selection range rects.
    - Completely eliminate double-letter artifacts and kerning mismatches while keeping native selection, double-click word selection, and clipboard copy (`Ctrl+C`) 100% functional.
- [x] **25.2 Structured Page-Relative Highlight Annotations (Acrobat / Edge Standard):**
  - In `src/canvas/sceneGraph.ts`:
    - Define `PDFHighlightAnnotation` interface (`id`, `pageNumber`, `color`, `rects: { relX, relY, width, height }[]`, `createdAt`).
    - Add `highlights?: PDFHighlightAnnotation[]` to `PDFDocumentEntity`.
  - In `src/components/canvas/PDFDocumentWidget.tsx`:
    - In `PDFPageItem`, render `<svg className="wb-pdf-page-highlights">` positioned directly between the PDF page canvas and the selectable text layer (`zIndex: 1`, beneath `.textLayer` at `zIndex: 2`) with `mix-blend-mode: multiply`.
    - Ensure highlights are physically underneath the text layer, guaranteeing pure vector black text glyphs with zero discoloration.
    - Because highlights are page-relative child elements of the page card, they move, lock, and scale (600px ↔ 900px) natively with the PDF document with zero offset or drift.
    - Support freehand highlighter drawing over PDF pages by mapping intersecting strokes into page-relative highlight annotations.
- [x] **25.3 Granular One-by-One Undo/Redo (Ctrl+Z / Ctrl+Y) for PDF Highlights:**
  - In `src/components/canvas/PDFDocumentWidget.tsx`:
    - Fix highlight history recording so each highlight addition records an isolated, granular command in `historyManager` (`execute: addHighlight`, `undo: removeHighlight`).
    - Ensure pressing `Ctrl+Z` removes **strictly the last highlight added**, never wiping out all prior highlights on the document.
    - Support full one-by-one redo (`Ctrl+Y`).

---

### Milestone 26: Unified Single-Keydown Undo Engine & Microsoft Whiteboard Layered Objects Architecture
- [x] **26.1 Single Authority Undo/Redo Engine (Eliminate Double Undo on Ctrl+Z):**
  - In `src/canvas/history.ts`:
    - Remove the duplicate global `window.addEventListener('keydown')` listener (lines 74–105).
    - Retain custom window event listeners (`wb-undo` and `wb-redo`) so TopBar buttons, Eraser popover, and `ShortcutEngine` dispatch directly to `historyManager`.
  - In `src/tools/ShortcutEngine.ts`:
    - Confirm `ShortcutEngine` remains the single global authority for keyboard shortcuts, cleanly dispatching `canvasStore.triggerUndo()` and `triggerRedo()` exactly once per keypress while respecting active text inputs.
- [x] **26.2 Microsoft Whiteboard Layered Objects Hit-Testing & Selection Passing:**
  - Reverse-Engineered REA Architecture (`BoardEditorComponent-852bcd1f`, `32660`, `69997`):
    - In Microsoft Whiteboard, overlapping objects are resolved by stacking order (`zIndex`). The selection bounding box does not block pointer events for entities visually on top of the selected object.
    - When clicking within an object's bounding box, hit-testing prioritizes the top-most z-index entity under the cursor. If an unselected entity (e.g., Text, Sticky Note, Shape, Reaction) sits on top of a selected object (e.g., Image), clicking immediately transfers selection to that top entity.
  - In `src/components/canvas/SelectionOverlay.tsx`:
    - In `handleBodyPointerDown`: Perform a spatial hit-test at pointer world coordinates against all scene entities in descending visual order (`a.zIndex - b.zIndex`).
    - If an entity under the cursor has a higher `zIndex` than the currently selected entity, or is an unselected entity on top, immediately transfer selection to it (`selectionStore.select(topEntity.id, isAdditive)`).
    - If the user double-clicks, immediately activate inline editing for editable entities (Text, Notes, Shapes).
    - If the pointerdown hits the selected entity with no overlapping top entity, proceed seamlessly with move/translation dragging.
  - In `src/components/canvas/ImageWidget.tsx`:
    - Fix container element id from `id="image-${image.id}"` to `id="wb-image-${image.id}"` to match `CanvasViewport`'s interactive selector `[id^="wb-image-"]`.
    - Harmonize pointerdown and click event bubbling across all canvas widgets (`ImageWidget`, `TextBoxWidget`, `StickyNoteWidget`, `ShapeWidget`, `ReactionWidget`).
- [x] **26.3 Complete Object Z-Ordering (Bring to Front, Send to Back & Fluent Shortcuts):**
  - Reverse-Engineered REA Evidence (`69997`, `8854`, `BoardEditorComponent-852bcd1f`):
    - Target methods: `bringToFrontMethod` (`bringToFrontAction`), `sendToBackMethod` (`sendToBackAction`), shortcuts: `Ctrl+Shift+]` / `}` (Bring to Front) and `Ctrl+Shift+[` / `{` (Send to Back).
  - In `src/store/sceneStore.ts`:
    - Implement `bringToFront(ids: string[])`: Elevates entities to `maxZ + 1`, recorded in `historyManager` undo groups.
    - Implement `sendToBack(ids: string[])`: Lowers entities to bottom-most unlocked layer (above background/locked entities at `zIndex: 50`, setting minimum `zIndex: 60`), recorded in `historyManager`.
    - Implement `bringForward(ids: string[])` and `sendBackward(ids: string[])` for step-wise layer adjustments.
  - In `src/components/canvas/SelectionOverlay.tsx`:
    - Connect `#wb-context-front` and `#wb-context-back` context menu buttons directly to `sceneStore.bringToFront` and `sceneStore.sendToBack`.
  - In `src/tools/ShortcutEngine.ts`:
    - Add global keyboard shortcuts:
      - `Ctrl+]` and `Ctrl+Shift+]` (or `}`): Bring to Front.
      - `Ctrl+[` and `Ctrl+Shift+[` (or `{`): Send to Back.
- [x] **26.4 Automated Test Verification & Clean Production Build:**
  - Create `scratch/test_milestone26_undo_and_layering.js` validating:
    1. Single Undo on `Ctrl+Z`: exactly 1 action popped per keypress.
    2. Layered Object Hit-Testing: clicking Text over an Image transfers selection directly to Text without needing to lock the image.
    3. Z-order reordering: `bringToFront` and `sendToBack` update stacking order cleanly above locked background items.
  - Run test suite with Node.js and verify `npm run build` passes with 0 TypeScript errors.

---

### Milestone 27: Unified Object Lifecycle (Universal Lock/Unlock Standard & Right-Click Context/Pan Parity)
- [x] **27.1 Microsoft Whiteboard Right-Click Interaction Parity (Single-Click Context Menu vs Drag Panning):**
  - Reverse-Engineered REA Architecture (`BoardEditorComponent-852bcd1f`, `722545`, `731369`):
    - Mouse button 2 (`pointerdown` with `e.button === 2`): Records start pointer coordinates without immediately locking the viewport into drag mode.
    - Pointer move: If the cursor travels beyond the drag threshold (`> 3px`), engage canvas pan with the grabbing hand cursor and update camera matrix coordinates.
    - Pointer up:
      - If dragged $\rightarrow$ cleanly terminates viewport pan; suppresses context menu.
      - If released without dragging (`dist <= 3px`, single right-click tap):
        - Hit-tests the canvas at pointer world coordinates.
        - If an entity is under the cursor: selects that entity (or keeps it selected if already selected) and displays its floating context menu (`#wb-selection-context-menu`).
        - If empty canvas: deselects all objects.
  - In `src/canvas/CanvasViewport.tsx`:
    - Refactor right-click pointer handling to distinguish single right-click tap (select & show context options) from right-click drag pan (viewport navigation).
- [x] **27.2 Universal Object Lock/Unlock Lifecycle (Selectable Locked Objects, Dashed Outline & Unlock Button):**
  - Standardize behavior across ALL canvas entities (Images, Sticky Notes, Text boxes, Shapes, Reactions, Note Grids, Documents):
    - In `src/tools/SelectTool.ts`:
      - Update `findTopEntityAtPoint` to use two-pass hit-testing:
        - Pass 1: Prioritize topmost unlocked entity under the cursor.
        - Pass 2: Fallback to topmost locked entity under cursor if no unlocked entity is present.
    - In `src/components/canvas/SelectionOverlay.tsx`:
      - Remove `selectionStore.clearSelection()` in `handleToggleLock` so locking keeps the object selected.
      - Render locked selection with Fluent dashed outline (`1.5px dashed rgba(0, 120, 212, 0.7)`), hide resize & rotation handles, and disable drag translation.
      - In `#wb-selection-box`, preserve selection when clicking inside a locked object, while allowing selection transfer if an unlocked entity sits on top.
      - Ensure the Unlock button (`<UnlockIcon />`) in the context bar unlocks the object on click.
    - In `src/tools/ShortcutEngine.ts`:
      - Add global `Ctrl+L` shortcut to toggle lock/unlock on all selected entities.
- [x] **27.3 Eliminate ImageWidget-Specific Hacks & Standardize All Canvas Entities:**
  - In `src/components/canvas/ImageWidget.tsx`:
    - Remove the hardcoded, non-standard `onContextMenu={handleToggleLock}`.
    - Remove `if (!isLocked)` in `handlePointerDown` so locked images can be selected with left-click like all other entities.
    - Remove redundant local `handleToggleLock` in favor of universal `SelectionOverlay` and `ShortcutEngine` actions.
- [x] **27.4 Automated Test Verification & Clean Production Build:**
  - Create `scratch/test_milestone27_lock_and_rightclick.js` verifying:
    1. Right-click tap selects an object; right-click drag pans the viewport.
    2. Locking an object retains selection with dashed border and exposes the Unlock action.
    3. Re-selecting a locked object works via left-click or right-click.
    4. Unlock action (context button or `Ctrl+L`) restores unlocked state across all object types.
  - Run test suite with Node.js and verify `npm run build` passes with 0 TypeScript errors.

---

### Milestone 28: PdfCraft-Engineered Reading-Order PDF Selection Engine (Magnetic Line Lock, Multi-Click Expansion & Clean Line Merging)
- [x] **28.1 Target Architecture & Algorithms Extraction (PdfCraft REA Analysis):**
  - Reverse-Engineered from `C:\Program Files\PdfCraft` (PE x86_64, ArtCraft Team) and open-source Rust workbench (`storytold/pdfcraft`):
    - `crates/render/src/text.rs`:
      - `nearest(x, y)` with **3.0x vertical distance penalty**: `dist = dx + 3.0 * dy`. Prevents horizontal text selection drag from jumping erratically to lines above or below when slight pointer vertical jitter occurs.
      - `merged_rects` / `line_rects`: Iterates over selected glyphs on the same line, merging adjacent or consecutive glyphs into single, continuous vector highlight rectangles (`union(rect, &g.rect)`).
      - `word_at(page, idx)` and `line_at(page, idx)`: Resolves word and line boundaries by whitespace and line cluster analysis.
      - `column_text` / `Span::Column`: Spatial bounding-box glyph gathering with tab-separated column formatting.
    - `crates/ui-egui/src/canvas.rs`:
      - `selection_drag` state machine: Tracks `start_glyph`, `current_glyph`, and `click_unit`.
      - Multi-click progression: 1 click = Character, 2 clicks = Word (`word_at`), 3 clicks = Line (`line_at`), 4 clicks = Whole Page. Dragging after double/triple-click expands the selection in units of words or lines rather than raw characters.
- [x] **28.2 Dedicated PDF Text Layout & Hit-Testing Module (`src/components/canvas/pdfTextLayout.ts`):**
  - Implement a high-performance text layout engine for PDF pages:
    - Extract structured glyphs / character tokens from PDF.js `textContent` (`items` with `transform`, `width`, `height`, and `str`).
    - Build normalized character array `PDFGlyphItem[]` with `relX`, `relY`, `width`, `height`, `char`, `lineIndex`, and `wordIndex`.
    - Implement `findNearestGlyph(x, y, glyphs)` applying PdfCraft's exact algorithm:
      - If point is inside glyph quad: direct hit (distance = 0).
      - If outside: compute horizontal distance `dx` and vertical distance `dy`, returning the minimum weighted score `dx + 3.0 * dy`.
    - Implement `computeMergedLineRects(glyphs, startIndex, endIndex)`:
      - Groups selected glyphs by `lineIndex`.
      - Computes exactly ONE unbroken bounding rectangle per line.
    - Implement semantic boundary helpers:
      - `getWordRangeAt(glyphs, index)`: Scans outward to preceding/succeeding whitespace or punctuation.
      - `getLineRangeAt(glyphs, index)`: Returns all glyphs sharing the same `lineIndex`.
      - `extractCleanText(glyphs, startIndex, endIndex)`: Formats clean text with appropriate spacing and newlines for clipboard copy (`Ctrl+C`).
- [x] **28.3 Direct Pointer-Driven Selection Engine & Fluent Overlay in `PDFDocumentWidget.tsx`:**
  - Transition from native DOM browser selection traps to direct canvas-level pointer tracking:
    - In `PDFPageItem`:
      - Wire `onPointerDown`, `onPointerMove`, and `onPointerUp` on the page card when in `Select` mode (`pointerId` capture).
      - Track click timestamps to detect single, double, triple, and quadruple clicks:
        - 1 click: Drag selects character-by-character with 3.0x magnetic line lock.
        - 2 clicks (double-click): Selects word and dragging expands word-by-word.
        - 3 clicks (triple-click): Selects full line and dragging expands line-by-line.
        - 4 clicks: Selects entire page.
      - Option/Alt key support: rectangular block selection across columns.
    - Render in-page vector selection overlay:
      - Render crisp Fluent translucent blue rectangles (`rgba(0, 120, 215, 0.22)`) directly inside the page's SVG/vector layer using the merged line rects.
      - Completely eliminate kerning mismatches, overlapping boxes, and double-letter artifacts.
    - Integrate with Quick Bar & Page Highlights:
      - Floating Quick Bar appears smoothly at selection end with 5 pastel highlight pills, `Copy (Ctrl+C)`, and `Dismiss (Esc)`.
      - Clicking a highlight color creates structured `PDFHighlightAnnotation` rects derived directly from `computeMergedLineRects`, guaranteeing 100% pixel alignment between selection preview and permanent highlight!
    - Clipboard Synchronization:
      - Register document-level `copy` listener (`Ctrl+C`) to copy `extractCleanText` to system clipboard.
- [x] **28.4 Automated Test Verification & Clean Production Build:**
  - Create `scratch/test_milestone28_pdfcraft_selection.js` verifying:
    1. Magnetic Line Lock: vertical jitter of ±5px on a line does not cause premature jump to adjacent line due to 3.0x penalty.
    2. Continuous Line Merging: consecutive glyphs on the same line produce exactly 1 unified rect, not N fragmented rects.
    3. Multi-Click Unit Expansion: double-click extracts word boundaries, triple-click extracts full line boundaries.
    4. Text Extraction & Clipboard: `extractCleanText` reconstructs words and newlines cleanly without missing whitespace.
  - Run test suite with Node.js and verify `npm run build` passes with 0 TypeScript errors.

---

### Milestone 29: Responsive Mobile UI & Graphic Tablet Inking Engine (Stylus Discrimination, Hardware Palm Rejection, Pressure Dynamics & Responsive Ribbon)
- [x] **29.1 Canvas Viewport Touch/Stylus Discrimination & Hardware Palm Rejection:**
  - W3C Pointer Events Level 3 & Mobile Viewport CSS:
    - Add `touchAction: 'none'` across the canvas container and `#whiteboard-canvas-root` to completely block mobile browser pull-to-refresh, address-bar jitter, swipe-navigation, and default pinch-zoom gestures.
    - Set `-webkit-user-select: none; user-select: none; -webkit-touch-callout: none;` on canvas interactions.
  - Pointer Event Routing in `src/canvas/CanvasViewport.tsx`:
    - Track active pointer types: `e.pointerType === 'pen'`, `'touch'`, or `'mouse'`.
    - **Hardware Palm Rejection**: When a `pen` pointer is active (`isPenActive`), discard or suppress all simultaneous `'touch'` pointer events so palms resting on the tablet screen do not trigger stray strokes or accidental canvas panning.
    - **Touch vs Stylus Discrimination**:
      - If `e.pointerType === 'pen'`: Routes directly to the active inking tool (`penTool`, `highlighterTool`, `eraserTool`, etc.).
      - If `e.pointerType === 'touch'`: Respect `inkWithTouch` setting (stored in `inkingStore.ts`).
        - If `inkWithTouch === false` (default for graphic tablet and stylus workflow): Single touch pans the canvas; multi-touch (2+ fingers) pinch-zooms and pans seamlessly.
        - If `inkWithTouch === true`: Single touch draws ink, but if a 2nd touch pointer arrives (`activeTouches.size >= 2`), immediately abort/cancel the in-progress single-touch stroke without leaving stray ink dots, and smoothly transition to two-finger pan/pinch-zoom.
  - In `src/store/inkingStore.ts`:
    - Add `inkWithTouch: boolean` state (default `false` for dedicated stylus/tablet mode with auto-detection).
    - Add `setInkWithTouch(enabled: boolean)` action and persist preference in `localStorage`.
- [x] **29.2 Dynamic Real-Time Pressure Sensitivity for Graphic Tablets:**
  - Hardware Stylus Pressure Tracking:
    - In `src/tools/PenTool.ts`:
      - Extract `e.pressure` from W3C Pointer Events.
      - Apply calibrated power curve: `p_norm = p > 0 ? Math.pow(p, 0.75) : 0.5`.
      - Compute dynamic variable thickness: `width_i = baseWidth * (0.35 + 0.65 * p_norm)`.
      - Store per-point pressure / width in `InkPoint` (`pressure: number`, `width?: number`).
      - Apply smooth calligraphic tapering at stroke entry and exit (velocity & pressure easing).
  - Variable-Width Stroke Rendering:
    - In `src/canvas/CanvasEntities.tsx`:
      - For strokes with variable pressure points, generate dynamic outline polygon geometry or variable-width stroke segments using the smooth Catmull-Rom sampled points, rendering fluid calligraphic lines on graphic tablets (Wacom, Apple Pencil, Surface Pen, S-Pen).
      - Maintain full backward compatibility for static-width strokes and highlighter strokes.
    - In `src/tools/ExportEngine.ts`:
      - Ensure high-res PNG and PDF export accurately preserves variable-thickness pressure strokes.
- [x] **29.3 Horizontally Scrollable Mobile Inking Ribbon & Popover Clamping:**
  - In `src/components/toolbar/InkToolbar.tsx`:
    - Mobile Responsive Layout:
      - Constrain width on small screens: `max-width: calc(100vw - 24px)`.
      - Make toolbar horizontally scrollable on mobile: `overflow-x: auto; overflow-y: hidden; scrollbar-width: none; -webkit-overflow-scrolling: touch;`.
      - Add dynamic gradient edge masks (`mask-image: linear-gradient(...)`) indicating scrollability when content overflows.
      - Ensure 44x44px touch targets compliant with mobile accessibility standards.
  - In `src/components/toolbar/PenPopover.tsx`, `HighlighterPopover.tsx`, `EraserPopover.tsx`:
    - Viewport Clamping:
      - Calculate bounding rect dynamically: ensure popovers are clamped within `window.innerWidth` and `window.innerHeight` with a 12px margin, preventing swatches or sliders from clipping off-screen on phones.
- [x] **29.4 Responsive TopBar, Create Flyout & HUD Collision Avoidance:**
  - In `src/components/header/TopBar.tsx`:
    - Screen width breakpoint (<640px):
      - Truncate board title to fit small screens.
      - Collapse secondary buttons (Settings, Theme, Export) into a compact Fluent mobile overflow menu (`...`).
      - Hide non-essential labels while preserving icon touch buttons.
  - In `src/components/hud/ZoomHUD.tsx`:
    - Collision Avoidance:
      - On screens <640px, reposition the ZoomHUD or elevate it above the bottom toolbar (`bottom: 80px` or top-right below TopBar), preventing the centered mobile toolbar from obscuring the zoom controls.
  - In `src/components/create/CreateFlyout.tsx`:
    - Mobile bottom sheet / responsive drawer styling:
      - On phone screens (<640px), open as a slide-up bottom sheet with swipe-down dismissal instead of a fixed left sidebar that covers half the screen.
- [x] **29.5 Automated Test Verification & Clean Production Build:**
  - Create `scratch/test_milestone29_responsive_and_tablet.js` verifying:
    1. Touch/Stylus pointer discrimination logic: stylus draws while touch pans when `inkWithTouch` is false.
    2. Two-finger touch detection: transitions to pinch-zoom and cancels single-touch stroke without artifacts.
    3. Pressure modulation formula: `p_norm = p^0.75` modulates stroke thickness across `[0.35 * base, base]`.
    4. Viewport clamping helper: clamps popover coordinates within mobile viewport bounds.
  - Run test suite with Node.js and verify `npm run build` succeeds with 0 TypeScript/lint errors.

### Milestone 30: Toolbar Popover Viewport Portals & Milestone 16 Shortcuts Restoration
- [x] **30.1 Pen & Tool Popover React Portal Architecture:**
  - In `src/components/toolbar/PenPopover.tsx` and `src/components/toolbar/EraserPopover.tsx`:
    - Refactored to render into `document.body` via React's `createPortal`, completely decoupling popovers from the horizontal scrolling ribbon `<nav>` and eliminating the `overflowY: 'hidden'` clipping bug.
    - Measure button bounding rect dynamically by anchor element ID (`wb-tool-pen1..5`, `wb-tool-highlighter`, `wb-tool-laser`, `wb-tool-eraser`), positioning popovers precisely 14px above the active button.
    - Maintain dynamic screen bounds clamping (`shiftX`) with a 12px viewport edge margin and counter-shifting pointer chevron so arrows always point to the trigger button on phones, tablets, and desktop.
    - Listen to ribbon scroll events and window resize to update popover coordinates smoothly in real time.
    - Restored complete pen color switching (all 15 Fluent swatches, Rainbow, and Galaxy) across desktop, tablets, and mobile.
- [x] **30.2 Hardware-Independent Keyboard Shortcuts Engine (`Ctrl+Z`, `Ctrl+Y`, `Ctrl+A`, `Ctrl+D`):**
  - In `src/tools/ShortcutEngine.ts`:
    - Add dual key/code matching (`key === 'z' || code === 'KeyZ'`, `key === 'y' || code === 'KeyY'`) ensuring shortcuts execute flawlessly across international keyboard layouts (Arabic, French AZERTY, German QWERTZ, etc.) and graphic tablet express keys (Wacom, Huion, XP-Pen).
    - Attach keydown listener in capture phase (`{ capture: true }`) so global shortcuts are never swallowed by intermediate DOM nodes.
    - Prevent `AltGr` conflicts by isolating `isCtrlOrMeta && !e.altKey`.
- [x] **30.3 Strict Milestone 16 Whitelist Integrity (`Alt+W`, `Alt+X`, and Single-Key Blocking):**
  - In `src/tools/ShortcutEngine.ts`:
    - Strictly honor Milestone 16 whitelist:
      - `Alt+W` activates Pen 1 (`inkingStore.selectPen('Pen1')`).
      - `Alt+X` activates Eraser (`inkingStore.setSelectedTool('Eraser')`).
      - Non-whitelisted single keys (V, S, H, P, 1-5, X, E, L, Q, R, N, T) and bare +/- remain strictly disabled so typing and inking are never accidentally intercepted.
    - Document registered shortcuts in `getRegisteredShortcuts()`.
- [x] **30.4 Stylus Palm Rejection Lifecycle & SVG Arc Hardening:**
  - In `src/canvas/CanvasViewport.tsx`:
    - Reset `isPenActiveRef.current` cleanly on `pointerleave`, `pointercancel`, and window `blur` so resting palm rejection never locks out touch interaction.
    - Blur active text inputs upon canvas pointerdown so shortcuts immediately resume without being trapped.
  - In `src/tools/PenTool.ts`:
    - Guard SVG ribbon outline arc radius with `Math.max(0.5, ...)` preventing zero-radius SVG rendering errors.
- [x] **30.5 Automated Test Verification & Clean Production Build:**
  - Created `scratch/test_milestone30_shortcuts_and_popovers.js` verifying:
    1. Popover anchor calculation & viewport clamping formulas.
    2. International layout shortcut detection: `e.code === 'KeyZ'` triggers `canvasStore.triggerUndo()`.
    3. Redo detection: `Ctrl+Y` and `Ctrl+Shift+Z` trigger `canvasStore.triggerRedo()`.
    4. Milestone 16 Ergonomic shortcuts: `Alt+W` selects Pen 1, `Alt+X` selects Eraser.
    5. Strict whitelist integrity: Bare single keys (V, 1, X, E) are not intercepted.
    6. Stylus palm rejection state reset on pointer leave.
  - All 6 test suites passed and `npm run build` compiled with 0 TypeScript/lint errors.

---

### Milestone 31: Universal Canvas Object Copy & Paste Engine (`Ctrl+C` / `Ctrl+V`)
- [x] **31.1 Universal Canvas Object Serialization & Clipboard Copy (`Ctrl+C`):**
  - Implement canvas object clipboard serializer supporting all entity types (`stroke`, `note`, `noteGrid`, `text`, `shape`, `reaction`, `image`, `pdf_document`).
  - Wire `Ctrl+C` / `Cmd+C` in `src/tools/ShortcutEngine.ts` when canvas objects are selected, strictly isolating text inputs (typing in note/text/PDF text selection preserves native text copy).
  - Write serialized JSON to system clipboard (`navigator.clipboard.writeText`) with format metadata and fallback internal clipboard cache.
  - Add "Copy (Ctrl+C)" button to the selection context bar (`#wb-context-copy`) in `src/components/canvas/SelectionOverlay.tsx`.
- [x] **31.2 Clipboard Deserialization, Spatial Offset & Paste Engine (`Ctrl+V`):**
  - Extend paste handler in `src/canvas/CanvasViewport.tsx` to detect whiteboard JSON payload in clipboard data.
  - Deserialize entities, generate fresh UUIDs, apply standard duplicate offset (+24px, +24px) or cursor-centered positioning.
  - Group additions into a single atomic undoable command (`historyManager.inUndoGroup('Paste Objects')`).
  - Add to `sceneStore` and automatically select newly pasted entities (`selectionStore.selectMultiple(newIds)`).
- [x] **31.3 Automated Test Verification & Clean Production Build:**
  - Create test script `scratch/test_milestone31_copy_paste.js` verifying copy/paste serialization, offset math, ID regeneration, undo/redo integration, and input isolation.
  - Run test suite with Node.js and verify `npm run build` passes with 0 TypeScript errors.

---

### Milestone 32: Galaxy & Rainbow Inking Robustness & Viewport Pattern Shading
- [x] **32.1 Root Cause Elimination: UserSpaceOnUse & Persistent Effect Pattern Shaders:**
  - In `src/canvas/CanvasEntities.tsx` and `src/canvas/CanvasViewport.tsx`:
    - Fix the SVG gradient clipping bug where vertical strokes (0px width in `objectBoundingBox`) or small dots turn completely invisible.
    - Switch gradient / pattern definitions to `gradientUnits="userSpaceOnUse"` or SVG `<pattern>` (Module 133066 spec) with persistent `<defs>` in root SVG layers.
    - Provide robust fallback stroke color (`#FF4E00` for Rainbow, `#AE198D` for Galaxy) so strokes always render reliably.
- [x] **32.2 Trajectory Alignment & Consistent Color Rendering During Translation:**
  - Ensure galaxy and rainbow strokes maintain consistent, vibrant appearance during live drawing, selection, and translation dragging without sudden color jumps or distortion.
  - Harmonize color picker popover to handle effect-based strokes cleanly without stripping or corrupting effect properties.
- [x] **32.3 Automated Test Verification & Clean Production Build:**
  - Create test script `scratch/test_milestone32_galaxy_rainbow.js` verifying stroke visibility on vertical lines/dots, gradient units, and translation preservation.
  - Run test suite with Node.js and verify `npm run build` passes with 0 TypeScript errors.

---

### Milestone 33: Ink-to-Shape Precision Engine (Circle vs Rectangle Discrimination & Rounded Heads)
- [x] **33.1 Circle / Ellipse Priority Classification & Rectangle Metric Hardening:**
  - In `src/tools/ShapeRecognitionEngine.ts`:
    - Reorder closed-stroke classification: evaluate Circle / Ellipse (`circularity >= 0.80 && normRsd <= 0.08`) BEFORE 4-corner polygons.
    - Remove overly permissive `circularity >= 0.6` condition from Rectangle / Square detection that was hijacking hand-drawn circles.
    - Require true right-angle corner detection and circularity ceiling (`circularity < 0.85`) for 4-corner polygons.
- [x] **33.2 Rounded Corner Fillets ("Heads") for Rectangles & Squares:**
  - In `src/tools/ShapeRecognitionEngine.ts` (`generateBeautifiedPoints`):
    - Eliminate duplicated corner points that caused Catmull-Rom spline loops/pinch knots ("weird heads").
    - Generate smooth circular arc fillets at each corner with radius $r = \min(10, \max(3, \min(\text{width}, \text{height}) \times 0.08))$.
    - Sample intermediate arc points so Catmull-Rom smoothly curves around corners without knotting or sharp bulbous artifacts.
- [x] **33.3 Automated Test Verification & Clean Production Build:**
  - Create test script `scratch/test_milestone33_shape_recognition.js` verifying circle classification on imperfect circles, rectangle corner angle checks, and rounded corner fillet geometry.
  - Run test suite with Node.js and verify `npm run build` passes with 0 TypeScript errors.

---

### Milestone 34: Microsoft Whiteboard REA Inking & Bezier Spline Restoration (Undo Milestone 29 Regression)
- [x] **34.1 REA Deep-Dive on Target Inking Smoothing (Modules 834265, 170887, 805859):**
  - Verify exact Microsoft Whiteboard cubic Bezier spline formulation ($C_1 = P_1 + \frac{P_2 - P_0}{6}$, $C_2 = P_2 - \frac{P_3 - P_1}{6}$).
  - Restore pure Catmull-Rom Bezier spline paths as the primary rendering engine for all standard pen drawing with round caps and round joins (`strokeLinecap="round" strokeLinejoin="round"`).
- [x] **34.2 Eliminate Milestone 29 Jittery Linear Outline Regression & Unwanted Tapering:**
  - Remove forced entry/exit width tapering on standard pen strokes that was triggering `hasVariation = true` across all mouse and default strokes.
  - Remove the linear polyline ribbon generator (`L ${leftPts[i].x} ${leftPts[i].y}`) that replaced smooth Bezier curves with jagged straight lines.
  - Ensure standard mouse and pen drawing renders with pristine uniform width and buttery-smooth curves identical to Microsoft Whiteboard.
- [x] **34.3 Smooth Bezier Variable Pressure for Graphic Tablets Only:**
  - For true graphic tablet / stylus input (`e.pointerType === 'pen'` with variable pressure), interpolate variable width smoothly along the Bezier curve without breaking into jagged linear polyline segments.
  - Maintain calligraphic elegance while ensuring standard mouse/stylus inking remains silky-smooth.
- [x] **34.4 Automated Test Verification & Clean Production Build:**
  - Create test script `scratch/test_milestone34_bezier_inking.js` verifying smooth Catmull-Rom Bezier output, uniform width on mouse/standard pen strokes, absence of jagged linear polygons, and build passing with 0 errors.

---

### Milestone 35: Microsoft Whiteboard REA Natural Handwriting Engine (PC & Graphic Tablet Parity)
- [x] **35.1 REA Bitangent Envelope Ribbon Engine & Authentic Pressure Calibration (Modules 357044, 188610 & 917068):**
  - Implement Microsoft Whiteboard's exact circle bitangent outer envelope algorithm (`Module 357044`) in `src/tools/PenTool.ts` and `src/canvas/CanvasEntities.tsx`:
    - For consecutive variable-radius circles $(C_1, C_2)$ with centers $(x_1, y_1), (x_2, y_2)$ and radii $r_1, r_2$, calculate exact outer bitangent coordinates $(t_{1a}, t_{1b})$ and $(t_{2a}, t_{2b})$ via direction cosine and distance ratio $d = (r_2 - r_1) / \text{dist}$.
    - Connect bitangents with circular arc joints and tangent intersection points (`h(outgoing, incoming)`), completely eliminating self-intersecting ribbons, twisted bowtie artifacts, and polygon spikes.
    - Implement authentic linear affine stylus pressure scaling: $R(p) = R_{\text{base}} \times (1.5 \times p + 0.25)$ (`Module 188610`), providing natural dynamic range from $0.25\times$ to $1.75\times$ with resting pressure $0.5$ at exactly $1.0\times$.
- [x] **35.2 PC & Mouse Dynamic Velocity-to-Thickness Calligraphy Engine (Modules 946193 & 45330):**
  - In `src/tools/PenTool.ts`:
    - When drawing with `mouse` or non-pressure pointers, track instantaneous inter-point velocity: $v = \text{dist} / \Delta t$.
    - Apply exponential smoothing to velocity: $v_{\text{smooth}} = 0.35 \times v + 0.65 \times v_{\text{prev}}$.
    - Modulate stroke thickness calligraphically: $w(v) = w_{\text{base}} \times (1.18 - 0.36 \times \min(1.0, v / v_{\text{ref}}))$, producing authentic ballpoint/fountain pen behavior on PC where deliberate slow curves are fuller and fast flicks taper smoothly.
- [x] **35.3 Dual-Stage Post-Processing: Collinear Simplification & Bezier Segment Folding (Modules 317294 & 316556):**
  - In `src/tools/PenTool.ts` (`onPointerUp`):
    - Implement collinear micro-point simplifier (`Module 317294` / `class j`) with scale-adaptive threshold $b = (8 \times 10^{-4}) / \text{scale}$, stripping redundant collinear micro-jitter points.
    - Implement Schneider least-squares Bezier segment folding (`Module 316556` / `class o`, `TryGetFoldInSegment`) with tolerance $M = 0.035 \times (0.1 + 1/\text{scale}) / 100$:
      - Parameterize candidate micro-segments at chord distances $t = 0.25, 0.5, 0.75$.
      - Solve the $2 \times 2$ least-squares system ($480429 d f - 281961 g^2$) to fit a single continuous cubic Bezier curve.
      - If residual error $\le M$, fold segments together into a single unified Bezier arc, eliminating jagged staircase steps and micro-wobbles from mouse and tablet writing.
- [x] **35.4 Real-Time Velocity Extrapolation Predictor & Direct RAF Inking Loop (Modules 170887 & 154175):**
  - Implement stroke tip velocity predictor (`Module 170887` / `class d`):
    - When `supportsPrediction()` is true (standard pens without ruler), extrapolate the stroke tip forward along the instantaneous velocity tangent by $\approx 1.2 \times \Delta t$ during live drawing.
    - Projects ink directly beneath the physical pen/cursor tip, eliminating perceived input lag.
  - In `src/canvas/CanvasViewport.tsx`:
    - Implement dedicated `requestAnimationFrame` render loop (`Module 154175` / `class k`) for the live inking overlay:
    - Update the live SVG path directly via DOM reference (`setAttribute('d', ...)`) instead of triggering React state reconciliation on every pointer move, ensuring locked 60Hz/120Hz rendering without stutter.
- [x] **35.5 Automated Test Verification, Clean Production Build & Git Commit / Push:**
  - Create test script `scratch/test_milestone35_handwriting.js` verifying:
    1. Bitangent outer envelope calculations and circular arc cap joints.
    2. Linear affine pressure curve $R(p) = R_{\text{base}} \times (1.5p + 0.25)$ matching Module 188610.
    3. Dynamic velocity-to-thickness modulation for mouse/touch inputs.
    4. Collinear simplification and Bezier segment folding fitting precision.
    5. Velocity extrapolation tip predictor math.
  - Run test suite with Node.js and verify `npm run build` succeeds with 0 TypeScript/lint errors.

---

### Milestone 36: Microsoft Whiteboard REA Inking End-Stroke Parity, 5 Unified Pen Slots & Custom Color Picker
- [x] **36.1 REA End-Stroke Completion & Bitangent Envelope Truncation Fix (Eliminate "Cut Stroke" Bug):**
  - In `src/tools/PenTool.ts`:
    - Fix `buildBitangentEnvelope` to match exact Module 357044 logic: pass `i` rather than `i - 1`, ensuring the final circle node and ending arc cap are always rendered.
    - In `onPointerUp(e)`: extract and sample the final pointer event coordinate so release micro-movements are recorded.
    - Reconcile live velocity predictor with pointer-up termination to prevent any visual snap-back.
- [x] **36.2 Unify 5 Pen Slots with Authentic Microsoft Whiteboard Engine Parity:**
  - In `src/components/toolbar/InkToolbar.tsx` and `src/store/inkingStore.ts`:
    - Configure 5 standard pen slots (`Pen1`, `Pen2`, `Pen3`, `Pen4`, `Pen5`) matching Module 900158 & 786285.
    - Set default authentic palette colors (Pen 1: `#1F1F1F`, Pen 2: `#E71224`, Pen 3: `#02A556`, Pen 4: `#0069BF`, Pen 5: `#00B44B`).
    - Guarantee all 5 slots use the exact same Catmull-Rom Bezier splines, bitangent circle envelope, pressure calibration, and velocity calligraphy.
- [x] **36.3 Custom Color Picker in Pen Popover:**
  - In `src/components/toolbar/PenPopover.tsx`:
    - Add a custom Color Picker tile in the color palette section with native color dropper/picker and hex color selection.
    - Update `recentColors` in `inkingStore` when a custom color is chosen.
    - Show an active indicator ring when a custom color is active.
- [x] **36.4 Automated Test Verification, Clean Production Build & Git Commit / Push:**
  - Create test script `scratch/test_milestone36_pen_enhancements.js` verifying bitangent end-stroke node retention, 5 pen slots configuration, and color picker integration.
  - Verify `npm run build` succeeds with 0 errors.
  - Update `Plan.md` and commit/push changes to GitHub.

---

### Milestone 37: Microsoft Whiteboard REA Circle Arc Sweep Orientation & Full Hemispherical Cap Parity (Modules 357044 & 247778)
- [x] **37.1 REA Bitangent Envelope Sweep Flag Alignment (Modules 357044 & 247778):**
  - In `src/tools/PenTool.ts` (`renderBitangentRun`):
    - Update the End Cap arc: `A ${curr.radius} ${curr.radius} 0 ${isEndBigger ? 1 : 0} 0 ${curr.incomingTangent2.x} ${curr.incomingTangent2.y}` (sweep flag `0`, bowing outwards into a full round dome).
    - Update the Start Cap arc: `A ${curr.radius} ${curr.radius} 0 ${isStartBigger ? 1 : 0} 0 ${curr.outgoingTangent1.x} ${curr.outgoingTangent1.y}` (sweep flag `0`, bowing outwards into a full round dome).
    - Update intermediate contour joints on Side 1 and Side 2 to use sweep flag `0` matching Module 247778.
- [x] **37.2 Single-Node Circle Dot Arc Symmetry:**
  - In `src/tools/PenTool.ts`:
    - Ensure single-tap points (`s === i`) render two seamless 180° semi-circles using sweep flag `0` matching Module 357044:
      `M (cx - r) cy A r r 0 0 0 (cx + r) cy A r r 0 0 0 (cx - r) cy Z`.
- [x] **37.3 Automated Test Verification, Clean Production Build & Git Commit / Push:**
  - Create test script `scratch/test_milestone37_caps.js` verifying that end cap and start cap coordinates reach maximum convex bounding extents beyond circle centers ($x > x_{\text{end}}$ and $x < x_{\text{start}}$), confirming full hemispherical domes without inward cuts.
  - Run `npm run build` with 0 errors.
  - Update `Plan.md` and commit/push changes to GitHub.

---

### Milestone 38: Strict Whitelisted Shortcut Engine (Alt+X Eraser Only) & Universal Object Copy/Paste (Ctrl+C / Ctrl+V)
- [x] **38.1 Bug Fix: Web Browser Alt+X Eraser Tool Activation (Strictly Alt+X, No 'E', No 'Alt+E'):**
  - In `src/tools/ShortcutEngine.ts`:
    - Intercept bare `Alt` on both `keydown` and `keyup` (`e.preventDefault()`), preventing Windows browsers (Chrome, Edge, Firefox) from activating/arming the window/system menu bar.
    - Support both `code === 'KeyX'` and `key === 'x'` as well as `keyCode === 88` with `isAlt` (including Left Alt and Right Alt / `AltGr`).
    - Add `keyup` fallback to guarantee `Alt+X` tool switching even if a browser extension or quirk consumes `keydown`.
    - When `Alt+X` fires: switch `selectedTool` to `'Eraser'`, close active popovers via `inkingStore.closePopover()`, and clear selection via `selectionStore.clearSelection()`.
    - Disallow single-key `E` and `Alt+E`: erasing is strictly mapped to `Alt+X`.
    - Whitelist strictly the 11 shortcuts requested: `Alt+W`, `Alt+X`, `Ctrl++`, `Ctrl+-`, `Ctrl+Z/Ctrl+Y`, `Ctrl+D`, `Delete/Backspace`, `Ctrl+A`, `Escape`, `Ctrl+C`, `Ctrl+V`.
    - Remove non-whitelisted shortcuts (`Ctrl+X` Cut, `Ctrl+L` Lock, `Ctrl+[/]` Layer ordering, single-key `E`, `Alt+E`).
- [x] **38.2 Canvas Object Copy & Paste Engine (Ctrl+C & Ctrl+V):**
  - In `src/tools/ShortcutEngine.ts`:
    - On `Ctrl+C`: copy selected canvas objects to system clipboard and in-memory buffer via `copySelectedToClipboard()`.
    - On `Ctrl+V`: paste entities into the active canvas via `executeUniversalPaste()`.
  - In `src/tools/clipboard.ts`:
    - Universal object cloning supporting all canvas entities (ink strokes, sticky notes, note grids, text boxes, shapes, images, reactions, and PDF documents).
    - Incremental spatial cascade offset (+24px, +48px) for consecutive pastes.
    - Atomic Undo/Redo registration via `historyManager.inUndoGroup('Paste Objects', ...)`.
    - Immediate selection of newly pasted entities.
- [x] **38.3 Automated Test Verification, Clean Production Build & Git Commit / Push (Including scratch/ folder):**
  - Run verification suite `scratch/test_milestone38_copy_paste_altx.js` verifying Alt+X activation, rejection of 'E' and 'Alt+E', whitelist enforcement, and `Ctrl+C` / `Ctrl+V` copy-paste with undo/redo.
  - Run `npm run build` with 0 errors across renderer and electron.
  - Update `Plan.md` and commit/push all changes to GitHub.

---

### Milestone 39: Dynamic Per-Stroke Rainbow & Galaxy Inking (Location & Zoom Invariance Parity)
- [x] **39.1 Dynamic Per-Stroke Shader Architecture (Modules 917068, 133066 & 40049):**
  - In `src/canvas/effectGradients.ts` (shared pure module) and `src/canvas/CanvasEntities.tsx`:
    - Eliminate static world-origin `#wbRainbowGradient` and `#wbGalaxyGradient` that locked strokes to a static global coordinate grid.
    - Implement `calculateStrokeGradientCoords(stroke)` anchoring gradient coordinates $(x_1, y_1)$ to each stroke's initial point $p_0 = \text{stroke.points}[0]$ with deterministic phase offset $\phi \in [0, 1)$ derived from `stroke.id`.
    - Apply diagonal cycle period $L \approx 100\text{px}$ ($\Delta x = \Delta y \approx 70.71\text{px}$) with seamless color stop wrapping so handwriting and short strokes visibly transition through full color spectrum.
    - Dynamically render per-stroke `<linearGradient id={`wb-effect-${stroke.id}`} ...>` in SVG `<defs>` and bind stroke fill/stroke to `url(#wb-effect-${stroke.id})`, with Module 133066 fallback colors when a paint server is unavailable.
- [x] **39.2 Real-Time Live Inking Viewport Synchronization:**
  - In `src/canvas/CanvasViewport.tsx`:
    - Dynamically anchor `liveRainbowGradient` and `liveGalaxyGradient` in `#liveStrokeOverlay` to `liveStroke.points[0]` with matching $100\text{px}$ diagonal period.
    - Ensure zero flicker, color flash, or pop-in when transitioning from live inking preview to committed scene stroke on pointer release, because both states derive the same phase from the shared stroke ID and the same anchor from `points[0]`.
- [x] **39.3 Spatial Translation Invariance & Vector SVG Export Parity:**
  - In `src/canvas/SelectionOverlay.tsx` & `src/tools/clipboard.ts`:
    - Verify that translating strokes shifts `stroke.points[0]` in lockstep, preserving identical stroke colors without background grid morphing; clipboard paste preserves effect properties and generates fresh stroke IDs.
  - In `src/tools/ExportEngine.ts`:
    - Update standalone vector SVG export to emit per-stroke anchored gradient definitions through `buildEffectGradientSvgDefs`, matching `calculateStrokeGradientCoords`.
- [x] **39.4 Automated Test Verification, Clean Production Build & Git Commit / Push:**
  - Create test script `scratch/test_milestone39_effect_colors.js` verifying:
    1. Per-stroke origin anchoring (drawing at (2500, 2500) produces identical dynamic spectrum as (0, 0)).
    2. Camera zoom invariance (proportional color cycle across handwriting scale, including camera round-trips at 3.0x and 5.0x).
    3. Deterministic phase variation across consecutive strokes.
    4. Non-zero gradient vector safety on zero-width vertical strokes and single-tap dots.
    5. Translation invariance (zero color shift during object dragging) and live/committed pen-up gradient continuity.
    6. Seamless palette wrapping and standalone SVG export parity.
  - Run `node scratch/test_milestone39_effect_colors.js` and verify all assertions pass.
  - Run `npm run build` with 0 TypeScript/lint errors.
  - Update `Plan.md` and commit/push all changes to GitHub.

---

### Milestone 40: Magnetic Alignment Guides & Object Snapping (Smart Guides)
- [x] **40.1 REA Magnetic Alignment & Snap Calculation Engine (`src/tools/AlignmentEngine.ts`):**
  - Implement entity bounding box and alignment axis extraction utilities covering all canvas entities (notes, text, shapes, reactions, images, PDF documents, strokes).
  - Implement Simple Alignment (`computeSimpleAlignment` matching Module 852bcd1f Function `T`):
    - Vertical axes ($X$): `left`, `centerX = (left + right) / 2`, `right`.
    - Horizontal axes ($Y$): `top`, `centerY = (top + bottom) / 2`, `bottom`.
    - Screen-invariant magnetic snap threshold $\tau_{\text{world}} = 8 / \text{camera.scale}$.
    - Support edge-to-edge abutting alignment (right-to-left flush, bottom-to-top flush).
    - Compute adjusted deltas `dxAdjusted, dyAdjusted`.
  - Implement Guide Line Construction & Collinear Merging (Module 852bcd1f Function `O`):
    - Generate `AlignmentGuideLine` instances spanning between the dragged object and all aligned stationary targets.
    - Merge collinear guide lines along the same axis into unified segments.
  - Implement break-away threshold ($\approx 14 / \text{scale}$) and freeform bypass modifier (`Alt` key).
  - Implement Equal Spacing / Gap Alignment (Module 852bcd1f Function `L`) detecting matching intervals between adjacent items.
- [x] **40.2 Interactive Drag Snapping & Spatial Translation Integration (`src/components/canvas/SelectionOverlay.tsx`):**
  - In `handleBodyPointerDown`: initialize drag session; query candidate entities from `sceneStore` excluding all currently selected objects.
  - In `handlePointerMove`:
    - When `isDraggingBodyRef.current`: if `canvasStore.isObjectSnappingEnabled && !e.altKey`, invoke `AlignmentEngine.computeObjectAlignment(...)`.
    - Apply `dxAdjusted, dyAdjusted` to translate all selected entities in `sceneStore`.
    - Update active guide lines state.
  - In `handlePointerUp`: clear active guide lines and commit atomic movement to `historyManager`.
- [x] **40.3 Visual Alignment Guide Lines SVG Overlay (`src/components/canvas/AlignmentGuidesOverlay.tsx`):**
  - Create dedicated SVG overlay rendering active alignment guide lines in canvas world space.
  - Style lines with Fluent Blue `#0078D4` / `#2899F5`, width $1.5 / \text{scale}$, dash array `4 4 / scale`, and subtle terminal tick marks.
  - Mount inside `CanvasViewport.tsx` above canvas entities and below HUD controls.
  - Return `null` when no guide lines are active with zero render overhead.
- [x] **40.4 Equal Spacing / Gap Snapping & Settings Toggle (`src/store/canvasStore.ts`, `src/components/header/TopBar.tsx`):**
  - Add `isObjectSnappingEnabled` state to `canvasStore.ts` with `localStorage` persistence (key `wb_object_snapping_enabled`, default `true`).
  - Add actions `toggleObjectSnapping()` and `setObjectSnapping(boolean)`.
  - Add "Snap and align objects" toggle row in TopBar Settings popover with snap icon.
- [x] **40.5 Automated Test Verification, Clean Production Build & Git Commit / Push:**
  - Author automated test suite `scratch/test_milestone40_object_alignment.js` verifying (33 assertions):
    1. Bounds and six-axis extraction for every entity type.
    2. Horizontal edge & center alignment.
    3. Vertical edge & center alignment.
    4. Abutting edge-to-edge alignment.
    5. Multi-object selection bounds snapping and centre-to-edge exclusion.
    6. Zoom invariance (constant 8px screen threshold across 0.2x, 1.0x, 3.0x).
    7. Break-away threshold when dragging past snap limit.
    8. Alt key bypass suppression.
    9. Collinear guide line merging.
    10. Equal gap detection.
    11. Production wiring across the drag overlay, SVG overlay, stores, and settings toggle.
  - Run test suite with Node.js and verify 100% assertions pass.
  - Run `npm run build` and verify 0 TypeScript/lint errors across renderer and electron targets.
  - Update `Plan.md` and commit/push all changes to GitHub.

---

### Milestone 41: Rebuild Highlighter Engine (PdfCraft Parity & Text-Selection QuickBar Removal)
- [x] **41.1 Removal of Type 1 PDF Text-Selection QuickBar & Annotations (`src/components/canvas/PDFDocumentWidget.tsx`, `src/tools/EraserTool.ts`, `src/canvas/sceneGraph.ts`, `src/canvas/pdfHighlightCommands.ts`):**
  - Completely eliminate `#wb-pdf-text-toolbar`, `handleApplyHighlight`, 5-color highlight buttons, and `<svg className="wb-pdf-page-highlights">` from `PDFDocumentWidget.tsx`.
  - Ensure text selection with the `Select` tool is purely for reading and copying (`Ctrl+C` / native clipboard copy) without any floating toolbar popups or in-page highlight annotations.
  - Remove bespoke PDF highlight hit-testing and `removePDFHighlight` calls in `EraserTool.ts`.
  - Clean up / deprecate `docEntity.highlights` and legacy functions in `pdfHighlightCommands.ts`.
- [x] **41.2 PDF Text Spatial Registry Glyphs Registration (`src/canvas/pdfTextRegistry.ts`, `src/components/canvas/PDFDocumentWidget.tsx`):**
  - Add `glyphsByDocPage` map and registration methods (`registerDocPageGlyphs`, `getDocPageGlyphs`) to `pdfTextRegistry.ts`.
  - In `PDFDocumentWidget.tsx`: register extracted layout glyphs with `pdfTextRegistry` during page text parsing.
- [x] **41.3 Core Dual-Mode Pen Highlighter Rebuild (`src/tools/HighlighterTool.ts`):**
  - Rebuild `HighlighterToolEngine` with PdfCraft parity:
    - Mode A (Over PDF Text): Query page glyphs from `pdfTextRegistry`. Detect proximity via `findNearestGlyph(x, y)` (3.0x vertical penalty). Compute continuous line rectangles (`computeMergedLineRects`). In `onPointerUp`, create straight `InkStrokeEntity` objects per line (wrapped in an atomic undo group for multi-line drags).
    - Mode B (Over Canvas / Diagrams / Margins): Draw freehand chisel-tip highlighter strokes with Catmull-Rom Bezier smoothing and tremor filtering.
  - Support magnetic ruler edge snapping in freehand mode.
- [x] **41.4 Canvas Layering, Live Preview & Blend Mode Parity (`src/canvas/CanvasViewport.tsx`, `src/canvas/CanvasEntities.tsx`):**
  - Synchronize `#liveHighlighterOverlay` with `mixBlendMode: isDark ? 'screen' : 'multiply'`, `strokeLinecap="square"`, and `opacity: isDark ? 0.55 : 0.38`.
  - Ensure all committed highlighters render at `zIndex: 90` with identical multiply/screen composite.
- [x] **41.5 EraserTool, Spatial Document Anchoring & ExportEngine Parity (`src/tools/EraserTool.ts`, `src/components/canvas/SelectionOverlay.tsx`, `src/tools/ExportEngine.ts`):**
  - Verify standard Stroke and Point erasing on all highlighter strokes in `sceneStore`.
  - Verify spatial document anchoring: moving an unlocked PDF translates overlapping highlighter strokes in unison.
  - Verify standalone Vector SVG and High-Res PNG export parity via `ExportEngine.ts`.
- [x] **41.6 Automated Test Verification, Clean Production Build & Git Commit / Push:**
  - Author automated test suite `scratch/test_milestone41_highlighter_rebuild.js` covering:
    1. Total removal of Type 1 QuickBar elements and `docEntity.highlights`.
    2. Nearest-glyph search with 3.0x vertical penalty.
    3. Merged line rectangle generation.
    4. Pen Highlighter over PDF text creating `InkStrokeEntity` objects with `zIndex: 90`.
    5. Multi-line drag generating atomic undo groups.
    6. Freehand chisel-tip strokes on blank canvas.
    7. Universal stroke eraser deletion and undo/redo.
    8. Spatial document anchoring translation.
    9. Camera zoom scale invariance (0.1x to 10.0x).
  - Run `node scratch/test_milestone41_highlighter_rebuild.js` (100% assertions must pass).
  - Run `npm run build` with 0 TypeScript/lint errors across renderer and electron.
  - Update `Plan.md` and commit/push changes.

---

### Milestone 42: Reliable Board Persistence & External Image Clipboard Paste Fix
- [x] **42.1 Electron Native Disk Board Persistence & Clipboard IPC (`electron/main.cts`, `electron/preload.cts`, `src/types/electron.d.ts`):**
  - Store boards atomically as `<safeId>.json` in `path.join(app.getPath('userData'), 'boards')` with temp-file + `renameSync`, `_deleted.json` tombstones, and synchronous `boards:save-sync` for `beforeunload` close safety.
  - Expose `boards:list`, `boards:get`, `boards:save`, `boards:delete`, `boards:save-sync`, `clipboard:read`, and `clipboard:write-text` via `electronAPI`.
- [x] **42.2 Multi-Backend Board Storage Hardening & Race-Free `BoardStore` (`src/store/boardStore.ts`, `src/tools/ExportEngine.ts`):**
  - Await `tx.oncomplete` (not `req.onsuccess`) and `await` promises inside `try/catch` in `BoardStorage`.
  - Reset `dbPromise` on error, block, close, or versionchange so transient IndexedDB failures self-heal.
  - Reconcile boards across Electron disk, IndexedDB, and all `localStorage` `whiteboard:board:*` keys by `updatedAt` with deletion tombstones so boards never vanish or resurrect.
  - Serialize `flushSave()` via `saveQueue`, guard `openBoard`/`createNewBoard`/`importBoard`/`initialize` transitions against premature `scheduleAutoSave()`, cancel `autoSaveTimer` on `deleteBoard`, and add a `2000ms` timeout to `loadImage()` in `ExportEngine.generateThumbnail()`.
- [x] **42.3 System-Clipboard-First Universal Paste & Buffer Invalidation (`src/tools/clipboard.ts`, `src/canvas/CanvasViewport.tsx`):**
  - Inspect live system clipboard (Electron `readClipboard()` / W3C `navigator.clipboard.read()` & `readText()`) for `open-whiteboard-entities` JSON, `image/*` blobs/files, and external `text/plain` BEFORE falling back to `inMemoryClipboardBuffer`.
  - Clear `inMemoryClipboardBuffer` (`clearInMemoryClipboardBuffer()`) whenever an external image or external plain text is detected on the clipboard so copied pen strokes never block subsequent photo/text pastes.
  - Align `CanvasViewport.tsx` `handlePaste(e: ClipboardEvent)` with the same priority order and `e.clipboardData.files` support.
- [x] **42.4 Quality Gates, Automated Verification, Build & Git Sync:**
  - Run `clean-code-guard` on all modified files.
  - Author `scratch/test_milestone42_persistence_clipboard.js` and audit with `test-guard`.
  - Run `node scratch/test_milestone42_persistence_clipboard.js` and `node scratch/test_milestone38_copy_paste_altx.js` (100% pass).
  - Run `npm run build` with 0 errors, update `Plan.md`, and commit/push.
- [x] **42.5 Regression Fix — Prevent Deleted/Stale Canvas State Overwriting Reopened Boards (`src/store/boardStore.ts`):**
  - Track `loadedBoardId` in `BoardStore` and refuse to snapshot/flush (`captureSnapshot()`, `beforeunload`) unless `loadedBoardId === activeBoardId`.
  - In `deleteBoard()`, when `wasActive || loadedBoardId === id`, clear `loadedBoardId = null`, reset canvas stores inside `runTransition()`, and set `activeBoardId: null` in gallery view instead of reassigning `activeBoardId` to `remaining[0].id`.
  - In `openBoard()`, `createNewBoard()`, and `importBoard()`, only call `flushSave()` when `currentView === 'board'` (otherwise await `saveQueue`).
  - Add regression test in `scratch/verify_m42_persistence_clipboard.ts` (save `b0` → create `b1`, `b2` → gallery → delete `b2`, `b1` → open `b0` → verify `b0` untouched).

---

### Milestone 43: Updated Pen Defaults & Cross-Board Tool Preferences Persistence
- [x] **43.1 New Pen 1–5 Default Palette & Level-3 Thickness (`src/store/inkingStore.ts`, `src/components/toolbar/InkToolbar.tsx`):**
  - Set default pen colors and level-3 thickness (`4` px in `PEN_THICKNESSES = [1, 2, 4, 6, 8, 12]`):
    - `Pen1`: `#EC008C`, `thickness: 4`
    - `Pen2`: `#914BB8`, `thickness: 4`
    - `Pen3`: `#7EC400`, `thickness: 4`
    - `Pen4`: `#3ECCFD`, `thickness: 4`
    - `Pen5`: `#000000`, `thickness: 4`
  - Update `penSlots` tooltips in `src/components/toolbar/InkToolbar.tsx` to slot-based labels (`Pen 1 (Alt+W)`, `Pen 2`, `Pen 3`, `Pen 4`, `Pen 5`).
- [x] **43.2 Global Cross-Board Tool Preferences Persistence & Session Reset Separation (`src/store/inkingStore.ts`, `src/store/boardStore.ts`):**
  - Persist `pens` (`Pen1`–`Pen5`, `PenEffect`), `highlighter`, `laser`, and `eraser.mode` (`PointEraser` | `StrokeEraser`) in `localStorage` (`openwhiteboard_inking_preferences_v1`) with strict per-field validation on hydration and immediate write-through on mutation.
  - Add `inkingStore.resetSessionToolState()` resetting only ephemeral UI state (`selectedTool: 'Select'`, `activePopover: null`, `isRulerActive: false`), and call it from `boardStore.ts` (`initialize`, `createNewBoard`, `deleteBoard`) instead of `resetToDefaults()` so user pen/eraser customizations survive across all whiteboards without cross-board active-tool leakage.
- [x] **43.3 Quality Gates, Automated Verification, Build & Git Sync:**
  - Run `clean-code-guard` on modified files.
  - Author `scratch/test_milestone43_pen_defaults_persistence.js` + `scratch/verify_m43_pen_defaults_persistence.ts` and audit with `test-guard`.
  - Run `node scratch/test_milestone43_pen_defaults_persistence.js`, `node scratch/test_milestone42_persistence_clipboard.js`, and `node scratch/test_milestone38_copy_paste_altx.js` (100% pass).
  - Run `npm run build` with 0 errors, update `Plan.md`, and commit/push.

---

### Milestone 44: Multi-Object Lasso Over PDFs, Pure Black/White Swatches & Reaction Stamp Fixes
> **Retroactive Documentation:** Implemented on `main` via commits `69642c6`, `5020ae4`, and `2915009` (George Ashraf, 2026-12-15) and documented in `.specify/specs/044-lasso-pdf-palette-reactions-fixes/`.

- [x] **44.1 Multi-Object Lasso Selection & Drag Preservation Over PDF Layers (`69642c6` — `src/tools/LassoTool.ts`, `src/components/canvas/SelectionOverlay.tsx`):**
  - Track `maxClientDragDistance` in `LassoToolEngine` (`onPointerDown`, `onPointerMove`, `onPointerUp`, `cleanup`) so closed-loop lassos returning near `startClientPt` are not misclassified as single-click taps (`maxDragDistance < 6 || this.rawPoints.length < 3`).
  - Iterate every point in `stroke.points` in `hitTestPolygon()` instead of sampling with `step`, ensuring short or sparse strokes are never skipped.
  - Require all four bounding-box corners (`pdfCorners.every(...)`) inside the lasso polygon before selecting `pdf_document` or `pdf_*` image layers, preventing foreground lassos over a PDF from capturing the PDF.
  - In `SelectionOverlay.tsx` (`handleBodyPointerDown`), compare `topOrder` against `maxSelectedOrder` in `sceneStore.getAllEntities()` and restrict selection transfer to `topEntity.type !== 'pdf_document' && !isTopLocked && topOrder > maxSelectedOrder`, preventing foreground drags over a PDF from transferring selection downward.
- [x] **44.2 Pure Black & White Pen Palette Swatches (`5020ae4` — `src/store/inkingStore.ts`, `src/components/toolbar/PenPopover.tsx`):**
  - Update `PEN_COLOR_SWATCHES` in `src/store/inkingStore.ts`: change `Black` from `#1F1F1F` to `#000000` (`highContrastColor: '#FFFFFF'`) and replace `Light Gray` (`#EBEBEB`) with `White` (`#FFFFFF`).
  - Update the selected swatch inner dot contrast check in `src/components/toolbar/PenPopover.tsx` to `swatch.color === '#000000' || swatch.color === '#1F1F1F' || isRainbow ? '#FFFFFF' : '#1F1F1F'`.
- [x] **44.3 Transparent Reaction Stamps & Smile/Star/Fire Rendering (`2915009` — `src/canvas/sceneGraph.ts`, `src/components/canvas/ReactionWidget.tsx`, `src/tools/ExportEngine.ts`):**
  - Extend `ReactionKind` in `src/canvas/sceneGraph.ts` to include `'smile' | 'star' | 'fire'` alongside `'like' | 'heart' | 'check' | 'question' | 'celebrate'`.
  - Update `src/components/canvas/ReactionWidget.tsx`: remove the white circle container (`borderRadius: '50%'`, `backgroundColor: '#FFFFFF'`, `boxShadow`) in favor of `backgroundColor: 'transparent'`, increase `iconSize` to `Math.max(20, size * 0.78)`, and render `smile` (`😊`), `star` (`⭐`), and `fire` (`🔥`) in `renderIcon`.
  - Add `smile: '😊'`, `star: '⭐'`, and `fire: '🔥'` to `emojiMap` in `src/tools/ExportEngine.ts` (`case 'reaction':`).
- [x] **44.4 Documentation Sync & Build Verification:**
  - Author Spec Kit artifacts under `.specify/specs/044-lasso-pdf-palette-reactions-fixes/` (`spec.md`, `plan.md`, `tasks.md`) and update `Plan.md`.
  - Verify `npm run build` succeeds with 0 TypeScript/Vite errors across renderer and electron targets. *(Note: No `scratch/test_milestone44_*.js` regression script has been authored yet.)*

---

### Milestone 45: Shell UX, Shortcuts Guide & Tool-Switch Deselection
> **Spec Kit:** `.specify/specs/045-shell-shortcuts-tool-deselect/`

- [x] **45.1 Board Picker GitHub Repository Link (`src/assets/icons/GitHubIcon.tsx`, `src/assets/icons/index.ts`, `src/components/home/BoardGalleryHeader.tsx`):**
  - Add `GitHubIcon` SVG component and export from `src/assets/icons/index.ts`.
  - Add external GitHub repo link (`https://github.com/peterhany4/open-whiteboard`, `target="_blank" rel="noopener noreferrer"`) in `BoardGalleryHeader.tsx` (`WebkitAppRegion: 'no-drag'`), verified compatible with Electron `setWindowOpenHandler` (`shell.openExternal`).
- [x] **45.2 Whiteboard Shortcuts & Gestures Popover (`src/tools/ShortcutEngine.ts`, `src/components/header/TopBar.tsx`):**
  - Expand `ShortcutEngine` with `getShortcutCatalog()` categorized into `Tools`, `Selection & Editing`, and `Canvas, Zoom & Ruler` covering all implemented shortcuts and pointer gestures (including `Alt+W`, `Alt+X`, `Middle-Click+Drag`, `Alt+Drag` alignment bypass, `Space+Drag`, `Right-Click+Drag`, `Ctrl+Wheel`, `Ctrl++/-`, `Ctrl+Z/Y/A/C/V/D`, `Delete/Backspace`, `Escape`, Ruler `Wheel`/`Shift+Wheel`), keeping `getRegisteredShortcuts()` backwards-compatible.
  - Add a click-to-toggle Keyboard Shortcuts icon button and Fluent Acrylic popover (`#wb-shortcuts-btn`, `#wb-shortcuts-popover`) in `TopBar.tsx` with outside-click and `Escape` dismissal.
- [x] **45.3 Auto-Deselect Active Selection on Pen / Drawing Tool Switch (`src/store/inkingStore.ts`):**
  - In `inkingStore.selectTool(tool)`, call `selectionStore.clearSelection()` whenever switching to `Pen1`–`Pen5`, `Highlighter`, `Laser`, `Eraser`, or `FreeformLasso`, while preserving selection on `Select`, `Hand`, and `Ruler` toggles.
- [x] **45.4 Quality Gates, Automated Verification, Build & Git Sync:**
  - Run `clean-code-guard` on modified `src/` files.
  - Author `scratch/test_milestone45_shell_shortcuts_deselect.js` and audit with `test-guard`.
  - Run `node scratch/test_milestone45_shell_shortcuts_deselect.js`, `node scratch/test_milestone38_copy_paste_altx.js`, and `npm run build` (0 errors).
  - Update `Plan.md` checkboxes & Section 4, run `docs-guard`, and commit/push.
  - **Verification:** Milestone 45 suite (7 groups: catalog structure/coverage, 11-shortcut backwards compatibility, 9-tool auto-deselect, Select/Hand/Ruler preservation, Esc guide guard, shell source wiring) passes; Milestone 38 suite passes all 11 groups; `npm run build` succeeds with 0 renderer/electron errors.

---

### Milestone 46: Select Tool Over PDFs & PDF Header Streamlining
> **Spec Kit:** `.specify/specs/046-select-over-pdf-and-header-cleanup/`

- [x] **46.1 Normal Select Tool Parity Over PDF Layers (`src/canvas/CanvasViewport.tsx`, `src/tools/SelectTool.ts`, `src/components/canvas/PDFDocumentWidget.tsx`):**
  - In `CanvasViewport.tsx` (`insertPdfDocument`), set initial `zIndex: 70` (below highlighters at `90` and pen strokes at `200`).
  - In `CanvasViewport.tsx` (`handlePointerDown` for `Select`), remove `[id^="pdf-"], [id^="wb-pdf-"]` from the blanket `isInteractive` block (keeping `.wb-pdf-header`) so rectangular marquee drags start cleanly over PDF pages.
  - In `SelectTool.ts`, require full 4-corner marquee enclosure (`b.minX >= box.minX && b.maxX <= box.maxX && b.minY >= box.minY && b.maxY <= box.maxY`) for `pdf_document` and `pdf_*` image layers in `hitTestMarquee` (matching `LassoTool.ts`), and prioritize foreground non-PDF entities over PDF layers in `findTopEntityAtPoint`.
  - In `PDFDocumentWidget.tsx` and `pdfTextLayout.ts`, remove page-body PDF auto-selection and use `findDirectTextGlyph` + `findTopEntityAtPoint` so direct clicks/drags on PDF text select words/sentences normally while foreground objects, blank margins/gaps, and `Shift+Drag` flow to `SelectTool`.
- [x] **46.2 Natural PDF Upload Width & Header Button Cleanup (`src/canvas/CanvasViewport.tsx`, `src/components/canvas/PDFDocumentWidget.tsx`):**
  - In `insertPdfDocument`, compute `targetWidth = Math.min(1400, Math.max(420, Math.round(firstVp.width * (96 / 72))))` instead of hardcoded `600`.
  - In `PDFDocumentWidget.tsx`, remove `handleToggleFitWidth`, `handleToggleLock`, `handleDelete`, and the Fit Width, Lock/Unlock, and Delete buttons from `.wb-pdf-header` (since Lock and Delete already exist in `SelectionOverlay`'s floating action bar).
  - Update `handleHeaderPointerDown` to select `docEntity.id` on click even when `isLocked === true` (without dragging), keeping locked PDFs unlockable/deletable via `SelectionOverlay`.
- [x] **46.3 Quality Gates, Automated Verification, Build & Git Sync:**
  - Run `clean-code-guard` on modified `src/` files.
  - Author `scratch/test_milestone46_select_pdf_header.js` and audit with `test-guard`.
  - Run `node scratch/test_milestone46_select_pdf_header.js`, `node scratch/test_milestone41_highlighter_rebuild.js`, and `npm run build` (0 errors).
  - Update `Plan.md` checkboxes & Section 4, run `docs-guard`, and commit/push.
  - **Verification:** Milestone 46 suite (19 checks: PDF background classification, foreground click priority over high-z PDFs, locked-PDF click immunity, 4-corner marquee enclosure for `pdf_document` and `pdf_*` layers, locked-PDF marquee immunity, CSS-DPI width formula evaluated from source, Select-mode pointerdown selector, header control removal, text-selection gate, locked-header selectability) passes 19/19; Milestone 41 suite passes 50/50; `npm run build` succeeds with 0 renderer/electron errors.

---

### Milestone 47: Precision Zoom Controls & Reliable Board Picker Thumbnails
> **Spec Kit:** `.specify/specs/047-precision-zoom-and-live-thumbnails/`

- [x] **47.1 Fine-Grained Zoom Controls (`src/store/canvasStore.ts`, `src/canvas/camera.ts`, `src/canvas/CanvasViewport.tsx`, `src/components/hud/ZoomHUD.tsx`, `src/tools/ShortcutEngine.ts`):**
  - Reduce `ZOOM_STEP` in `canvasStore.ts` from `1.25` to `1.10` and add `setZoom(targetScale, centerScreenPt?, viewportRect?)`.
  - Normalize `e.deltaMode` via `normalizeWheelDeltaY` / `calculateWheelZoomFactor` in `src/canvas/camera.ts` and `CanvasViewport.tsx` (`handleWheel`) with `Math.pow(1.0007, -delta)` (`Math.pow(1.0002, -delta)` with `e.shiftKey`).
  - Add a click-to-toggle Zoom Popover (`#wb-zoom-popover`) on the `{zoomPercent}%` pill in `ZoomHUD.tsx` with a zoom slider, editable `%` input, quick presets (`50%`–`200%`), `Reset to 100%`, and `Escape` guard in `ShortcutEngine.ts`.
- [x] **47.2 Live Non-Empty Board Picker Thumbnails (`src/tools/ExportEngine.ts`, `src/canvas/pdfBytes.ts`, `src/store/boardStore.ts`, `electron/main.cts`, `src/types/electron.d.ts`):**
  - Extract pure `dataUrlToUint8Array` into `src/canvas/pdfBytes.ts`, add `case 'pdf_document':` to `ExportEngine.renderEntityToCanvas()` with bounded-timeout Page-1 PDF rasterization in `generateThumbnail()`, frame multi-page PDF thumbnail bounds around Page 1 + annotations, and enforce minimum thumbnail stroke width (`Math.max(stroke.width, 1.25 / scale)`).
  - Fix `boardStore.ts` `beforeunload` to fall back to `this.state.boards.find((b) => b.id === id)?.thumbnailDataUrl` before `localStorage`, mark `thumbnailVersion: 1` if edits are pending at unload, keep empty boards at `''` (adaptive dot grid in `BoardCard`), and backfill missing or pre-M47 stale thumbnails (`thumbnailVersion < CURRENT_THUMBNAIL_VERSION`) for non-empty boards.
- [x] **47.3 Quality Gates, Automated Verification, Build & Git Sync:**
  - Run `clean-code-guard` and `vercel-react-best-practices` on modified `src/` files.
  - Author `scratch/test_milestone47_zoom_thumbnails.js` + `scratch/verify_m47_zoom_thumbnails.ts` and audit with `test-guard`.
  - Run `node scratch/test_milestone47_zoom_thumbnails.js`, `node scratch/test_milestone45_shell_shortcuts_deselect.js`, `node scratch/test_milestone42_persistence_clipboard.js`, and `npm run build` (0 errors).
  - Update `Plan.md` checkboxes & Section 4, run `docs-guard`, and commit/push.

---

### Milestone 48A: Runtime Re-Renders, Drag Snapshots & Memoization (APPROVED)
> **Spec Kit:** `.specify/specs/048a-runtime-rerender-optimization/`  
> **Skills Gate:** `vercel-react-best-practices`, `react-ui-guard`, `clean-code-guard`, `test-guard`, `docs-guard`

- [x] **48A.1 Hot-Path Rendering & Drag Snapshots (`src/canvas/entitySnapshot.ts`, `SelectionOverlay.tsx`, `PDFDocumentWidget.tsx`, `CanvasViewport.tsx`, `sceneStore.ts`, `CanvasEntities.tsx`):**
  - Replace all 5 `JSON.parse(JSON.stringify(...))` drag snapshots with `cloneEntitySnapshot` (sharing immutable `pdfData`/`src` strings by reference).
  - Remove `hoverPoint` / `isHoveringCanvas` `useState` from `CanvasViewport.tsx` and drive the hover cursor via DOM refs / `requestAnimationFrame` (skipping non-inking tools).
  - Memoize `useVisibleEntities` in `sceneStore.ts`, partitioning/sorting in `CanvasEntities.tsx`, and stroke path generation in `RenderStroke`.
- [x] **48A.2 Granular Store Selectors (`boardStore.ts`, `inkingStore.ts`, `selectionStore.ts`, shell & canvas widgets):**
  - Add `useBoardSelector`, `useInkingSelector`, `useIsEntitySelected`, and `useIsEntityEditing`.
  - Migrate `App.tsx`, `BoardGallery.tsx`, `TopBar.tsx`, `CreateFlyout.tsx`, `ZoomHUD.tsx`, `PdfPagePickerModal.tsx`, and all canvas entity widgets off whole-store subscriptions (`useCanvasSelector` already exists with 0 callers).
- [x] **48A.3 Quality Gates, Verification, Docs Sync & Push:**
  - Run `clean-code-guard` + `react-ui-guard`, author `scratch/test_milestone48a_runtime_opt.js` (`test-guard`), verify Milestone 38–48A suites + `npm run build`, update `Plan.md`, commit, and push.
  - **Verification:** Milestone 48A (4/4), 47 (25/25), 46 (19/19), 45, 42 (27/27), 41 (50/50), and 38 (11/11) all pass; `npm run build` exits `0` across renderer and Electron (`dist/assets/index-DZeN7gcX.js` 1,027.59 kB / gzip 292.84 kB).

---

### Milestone 48B: Bundle Splitting, Lazy PDF.js, Preview Cache & Vercel Headers (APPROVED)
> **Spec Kit:** `.specify/specs/048b-bundle-splitting-vercel-cache/`  
> **Skills Gate:** `vercel-react-best-practices`, `vercel-optimize` (platform/static rules), `clean-code-guard`, `react-ui-guard`, `test-guard`, `docs-guard`  
> **Before → After:** `dist/assets/index-*.js` = `1,027.59 kB` (`292.84 kB` gzip) → **`101.87 kB` (`29.95 kB` gzip)** (`-90.1%`); `pdfjs` = `430.38 kB` (`129.53 kB` gzip, lazy); `react-vendor` = `218.75 kB` (`68.27 kB` gzip); `WhiteboardCanvas` = `204.44 kB` (`45.95 kB` gzip); `BoardGallery` = `20.18 kB` (`5.18 kB` gzip); `PdfPagePickerModal` = `11.18 kB` (`3.70 kB` gzip); `pdf.worker.min` = `1,264.34 kB`. `0` `[INEFFECTIVE_DYNAMIC_IMPORT]` / `> 500 kB` warnings.

- [x] **48B.1 Lazy PDF.js Loader & LRU Preview Cache (`src/canvas/pdfLoader.ts`, `CanvasViewport.tsx`, `PDFDocumentWidget.tsx`, `PdfPagePickerModal.tsx`, `ExportEngine.ts`):**
  - Create `src/canvas/pdfLoader.ts` (`loadPdfJs()`, centralized `PDF_CMAP_URL = 'https://unpkg.com/pdfjs-dist@6.4.299/cmaps/'` — avoiding copying 169 CJK files / ~1.11 MB into builds).
  - Migrate all static `pdfjs-dist` imports to `import type` + `await loadPdfJs()`, eliminating `[INEFFECTIVE_DYNAMIC_IMPORT]`.
  - Convert `pdfPreviewCache` in `ExportEngine.ts` to a 24-entry LRU cache and export `evictPdfPreview(docId)` (evicted on document deletion in `PDFDocumentWidget.tsx`, not on frustum culling unmount).
- [x] **48B.2 Code Splitting & Vercel Static Caching (`App.tsx`, `src/components/WhiteboardCanvas.tsx`, `CanvasViewport.tsx`, `vite.config.ts`, `vercel.json`):**
  - Lazy-load `PdfPagePickerModal` and `WhiteboardCanvas`/`BoardGallery` via `React.lazy` + `Suspense`.
  - Configure Vite 8 Rolldown `codeSplitting.groups` (`react-vendor`, `pdfjs`) so main entry chunk is `101.87 kB` (`< 500 kB`).
  - Add `Cache-Control: public, max-age=31536000, immutable` for `/assets/(.*)` in `vercel.json`.
- [x] **48B.3 Quality Gates, Verification, Docs Sync & Push:**
  - Run `clean-code-guard` + `react-ui-guard`, author `scratch/test_milestone48b_bundle_cache.js` (`test-guard`), verify all suites + `npm run build` with before/after chunk sizes, update `Plan.md`, commit, and push.
  - **Verification:** M48B (`3/3`), M48A (`4/4`), M47 (`25/25`), M46 (`19/19`), M45, M42 (`27/27`), M41 (`50/50`), and M38 (`11/11`) all pass; `npm run build` exited `0` in `444ms` with zero chunk/import warnings.

---

### Milestone 49: Responsive Design Across Phones, Tablets & Device Resolutions (APPROVED — Manual Device Check Recommended)
> **Spec Kit:** `.specify/specs/049-responsive-devices-and-resolutions/`  
> **Skills Gate:** `docs-guard`, `clean-code-guard`, `react-ui-guard`, `test-guard`, `vercel-react-best-practices`  
> **Execution Order (Option A):** `48A` → `48B` → `49` → fresh post-milestone optimization audit.

- [x] **49.1 Viewport Foundations, Safe-Area Tokens & Shared Hook (`index.html`, `src/index.css`, `src/theme/tokens.ts`, `src/hooks/useViewport.ts`):**
  - Add `viewport-fit=cover` + light/dark `theme-color` meta tags, `100dvh`, `--wb-safe-*` tokens, `.wb-hide-scrollbar`, and non-shifting keyframes (`wbMenuFadeIn`, `wbSheetSlideUp`, `wbPortalPopoverFadeIn`).
  - Create singleton `useViewport.ts` with pure `classifyViewport` (`phone < 640`, `tablet 640–1023`, `desktop >= 1024`, `isCompactHud < 1080`, `isShortViewport <= 500`, `isCoarsePointer`), `clampPopoverBox`, and granular `useViewportSelector` hooks.
- [x] **49.2 Collision-Free Whiteboard Shell (`TopBar.tsx`, `InkToolbar.tsx`, `PenPopover.tsx`, `EraserPopover.tsx`, `ZoomHUD.tsx`, `CreateFlyout.tsx`, `Toast.tsx`):**
  - Phone `TopBar` `More (...)` overflow menu (`#wb-mobile-header-menu`), safe-area padding, clamped popovers, non-clipping `-8px` active tool lift in `InkToolbar`, popover `maxHeight` scroll on landscape phones, elevated `ZoomHUD` when `width < 1080` (top-right on landscape phones), `wbSheetSlideUp` bottom sheet for `CreateFlyout`, and clamped `Toast`.
- [x] **49.3 Responsive Gallery & PDF Page Picker Modal (`BoardGalleryHeader.tsx`, `BoardGallery.tsx`, `BoardCard.tsx`, `NewBoardCard.tsx`, `PdfPagePickerModal.tsx`):**
  - Two-row stacked gallery header on phones, responsive grid `minmax(min(260px, 100%), 1fr)`, touch-safe card menu (`!isCoarsePointer` guard on `onMouseLeave`), and phone bottom sheet with wrapping toolbar/footer in `PdfPagePickerModal` (keeping lazy `loadPdfJs()` intact).
- [x] **49.4 Canvas Sizing, `fitToScreen` Insets, Selection & Ruler (`CanvasViewport.tsx`, `GridBackground.tsx`, `canvasStore.ts`, `SelectionOverlay.tsx`, `RulerEngine.ts`):**
  - Switch `CanvasViewport` and `GridBackground` to `ResizeObserver` + `visualViewport`; add optional backwards-compatible `safeInsets` to `fitToScreen`.
  - Counter-scale `SelectionOverlay` handles and `#wb-selection-context-menu` via ref-driven `--wb-inv-scale` (zero pan/zoom re-renders) + viewport clamping; dynamically size initial ruler length on `< 1024px` (`Math.min(960, Math.max(280, Math.round(windowWidth - 48)))`).
- [x] **49.5 Quality Gates, Verification, Docs Sync & Push:**
  - Run `clean-code-guard` + `react-ui-guard`, author `scratch/test_milestone49_responsive.js` (`test-guard`), verify Milestone 38–49 suites + `npm run build`, update `Plan.md`, commit, and push. Manual device matrix (`T017`) remains open for user check on real phone/tablet/DevTools viewports.
  - **Verification:** M49 (`6/6`), M48B (`3/3`), M48A (`4/4`), M47 (`25/25`), M46 (`19/19`), M45, M42 (`27/27`), M41 (`50/50`), and M38 (`11/11`) all pass; `npm run build` exited `0` in `458ms` (`dist/assets/index-BJAyB9X0.js` `102.26 kB` / gzip `30.11 kB`, `0` warnings).

---

## 4. Session Resume Tracker
> **Single-Agent Protocol:** Update these fields before concluding each milestone or session so work resumes cleanly in Gemini (`agy` CLI).

- **Last Completed Sub-Task:** `Milestones 48A, 48B & 49 Shipped: M48A runtime optimization (4/4), M48B lazy PDF.js + bundle splitting + LRU cache + Vercel headers (entry 1,027.59 kB → 102.26 kB, 0 warnings, 3/3), and M49 responsive layout across phones/tablets/resolutions (6/6). All suites M38–M49 and npm run build passed (458ms).`
- **Current Active Sub-Task:** `Ready for fresh post-milestone optimization audit + manual device verification (T017) across 360px/390px/844x390/768px/desktop.`
- **Active Spec Kit Path:** `.specify/specs/049-responsive-devices-and-resolutions/tasks.md`
- **Next Recommended Action:** *Run fresh optimization & React performance audit across the app after Milestones 48A, 48B, and 49, and complete manual device matrix check (`T017`).*
