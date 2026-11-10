# Implementation Plan: Dynamic Per-Stroke Rainbow & Galaxy Inking

**Branch**: `039-rainbow-galaxy-colors` | **Date**: 2026-11-10 | **Spec**: [.specify/specs/039-rainbow-galaxy-colors/spec.md](file:///D:/Programming/whiteboard-REA/.specify/specs/039-rainbow-galaxy-colors/spec.md)

---

## Summary

Milestone 39 eliminates the static world-grid color mapping bug in the Rainbow and Galaxy pen rendering engines. Currently, gradients are defined globally at world origin `(0, 0)` spanning `300px x 300px`, causing stroke colors to be locked to a single static hue depending on where on the canvas the user writes and what zoom level the camera is set to.

Drawing on Microsoft Whiteboard REA evidence (`Module 917068` / `ensurePattern` and `Module 133066`), this plan introduces:
1. **Per-Stroke Anchor Geometry**: Gradients are anchored to each stroke's initial point `stroke.points[0]`.
2. **Adaptive Period & Diagonal Vector**: A compact repetition cycle ($L \approx 100\text{px}$) oriented diagonally at $45^\circ$ ensures normal handwriting and short strokes visibly cycle through the full color spectrum.
3. **Deterministic Color Phase Offset**: Consecutive strokes cycle through varied color phases so words and letters display dynamic, diverse colors rather than identical starting shades.
4. **Live Inking & Translation Synchronization**: Live drawing previews and translation dragging maintain spatial synchronization with zero color shift.

---

## REA Ground Truth & Evidence

### Module 917068 (`blueboard/chunks/BoardEditorComponent-84781932.a42f38c8c9aa0e756cd7.js`)
In Microsoft Whiteboard, every effect stroke dynamically anchors its pattern to the stroke's initial point:
```javascript
setFill() {
  if (1 === this.attributes.effect.type) {
    const t = this.attributes.effect,
          e = this.effectResolver.toSVGImageElement(t);
    if (void 0 !== e)
      return this.currentPathInfo.fill = this.ensurePattern(
        new a.H(e),
        t.offsetX ? t.offsetX : this.beginPoint.x,
        t.offsetY ? t.offsetY : this.beginPoint.y,
        0.5,
        0.5
      ),
      void (this.currentPathInfo.opacity = `${this.attributes.color.a}`);
  }
  this.currentPathInfo.fill = this.colorResolver.toCSSColor(this.attributes.color);
}

ensurePattern(t, e, i, n, o) {
  const r = this.formatPosition(e), // offsetX or beginPoint.x!
        a = this.formatPosition(i), // offsetY or beginPoint.y!
        h = {
          id: this.nextId(),
          width: `${s.cy}`,  // 540
          height: `${s.Wm}`, // 540
          x: "0",
          y: "0",
          patternUnits: "userSpaceOnUse",
          patternTransform: `translate(${r} ${a}) scale(${n} ${o})`, // translate(beginPoint.x, beginPoint.y) scale(0.5, 0.5)
          href: `#${t.imageSource.id}`
        };
  return this.context.addPattern(h), `url(#${h.id})`;
}
```

### Module 133066 (`blueboard/chunks/8854.dc82cdca8d333ca4e131.js`)
Defines the canonical effect configurations and fallback colors:
```javascript
const a = { name: "Rainbow", pattern: "rainbow", effectFile: n, fallbackColor: { r: 255, g: 78, b: 0, a: 1 } };
const c = { name: "Galaxy", pattern: "galaxy", effectFile: r, fallbackColor: { r: 174, g: 25, b: 141, a: 1 } };
```

---

## Technical Architecture & Mathematical Formulations

### 1. Per-Stroke Gradient Anchor & Direction Vector
For any given stroke with points $P = [p_0, p_1, \dots, p_n]$:
- Anchor Point:
  $$x_0 = p_0.x, \quad y_0 = p_0.y$$
- Base Period Length: $L = 100\text{px}$ (calibrated for standard whiteboard pen handwriting).
- Diagonal Direction Vector ($45^\circ$ angle ensures both horizontal $\Delta x$ and vertical $\Delta y$ movements cycle through colors):
  $$\vec{v} = (L \cdot \cos(45^\circ), L \cdot \sin(45^\circ)) \approx (70.71, 70.71)$$

### 2. Deterministic Color Phase Offset $\phi$
To ensure consecutive strokes in a word or paragraph display varied colors rather than repeating the same starting hue:
- For committed strokes:
  $$\text{hash}(id) = \sum_{k=0}^{|id|-1} \text{charCodeAt}(k) \times 31^{|id|-1-k} \pmod{1000003}$$
  $$\phi = \frac{\text{hash}(id) \pmod{1000}}{1000} \in [0, 1)$$
- Phase-Shifted Anchor:
  $$x_{\text{start}} = x_0 + \phi \cdot 70.71, \quad y_{\text{start}} = y_0 + \phi \cdot 70.71$$
  $$x_{\text{end}} = x_{\text{start}} + 70.71, \quad y_{\text{end}} = y_{\text{start}} + 70.71$$
- Gradient Definition:
  ```xml
  <linearGradient
    id={`wb-effect-${stroke.id}`}
    gradientUnits="userSpaceOnUse"
    x1={x_start}
    y1={y_start}
    x2={x_end}
    y2={y_end}
    spreadMethod="repeat"
  >
  ```

### 3. Live Inking Preview Alignment
- On `pointerdown`, initialize `liveStroke` with:
  - `origin = { x: startX, y: startY }`
  - `phase = (Date.now() / 1500) % 1`
- Live SVG def:
  ```xml
  <linearGradient
    id="liveEffectGradient"
    gradientUnits="userSpaceOnUse"
    x1={liveStart.x}
    y1={liveStart.y}
    x2={liveEnd.x}
    y2={liveEnd.y}
    spreadMethod="repeat"
  >
  ```
- On `pointerup`, pass the calculated `phase` or let the committed stroke compute its deterministic phase so the transition is seamless.

### 4. Translation & Object Manipulation Immunity
- In `SelectionOverlay.tsx`, translating selected entities applies:
  $$p.x \leftarrow p.x + \Delta x, \quad p.y \leftarrow p.y + \Delta y$$
- Since $x_0$ and $y_0$ are derived directly from $p_0$, the gradient anchor translates by $(\Delta x, \Delta y)$ automatically in exact lockstep with the stroke.
- No color morphing occurs when moving objects.

### 5. Color Palette Stops (Authentic Fluent Swatches)
- **Rainbow Effect**:
  - `0%`: `#E71224` (Fluent Red)
  - `17%`: `#F36323` (Fluent Orange)
  - `34%`: `#FED430` (Fluent Yellow)
  - `51%`: `#02A556` (Fluent Green)
  - `68%`: `#0069BF` (Fluent Blue)
  - `85%`: `#914BB8` (Fluent Purple)
  - `100%`: `#E71224` (Loop back to Red for seamless `spreadMethod="repeat"`)
- **Galaxy Effect**:
  - `0%`: `#230735` (Deep Space Dark Purple)
  - `25%`: `#591782` (Nebula Indigo)
  - `50%`: `#AD217B` (Cosmic Magenta)
  - `75%`: `#3AB0FF` (Stellar Cyan)
  - `90%`: `#FFD93D` (Supernova Gold)
  - `100%`: `#230735` (Loop back to Dark Purple for seamless `spreadMethod="repeat"`)

---

## Target Files to Modify

1. `src/canvas/CanvasEntities.tsx`:
   - Replace static global `#wbRainbowGradient` and `#wbGalaxyGradient` defs with dynamic per-stroke gradient defs generated for visible effect strokes.
   - Point stroke fill/stroke to `url(#wb-effect-${stroke.id})`.
2. `src/canvas/CanvasViewport.tsx`:
   - Update `liveStroke` rendering to anchor `liveRainbowGradient` / `liveGalaxyGradient` to `liveStroke.points[0]`.
3. `src/tools/ExportEngine.ts`:
   - Update SVG export logic to emit per-stroke anchored gradient defs matching the canvas coordinates.
4. `scratch/test_milestone39_effect_colors.js`:
   - Verification suite validating per-stroke origin calculation, phase diversity, diagonal vector length, translation invariance, and zero collapse on dots/vertical strokes.

---

## Quality Gate Checklist

1. **Gate 1 (`docs-guard`)**: Verify all module references (`917068`, `133066`, `40049`) and formulas against `Plan.md`.
2. **Gate 2 (`clean-code-guard`)**: Ensure modular helpers, clean typing, and zero redundant code.
3. **Gate 3 (`test-guard`)**: Comprehensive assertions covering vertical lines, dots, multi-stroke phase variation, and translation.
4. **Gate 4 (Build Verification)**: `npm run build` passes with 0 TypeScript/lint errors.
