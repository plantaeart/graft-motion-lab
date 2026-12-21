/** Reusable visual helpers: responsive layout, glow, gradients. Pixi-dependent (browser). */
import { Container, FillGradient, Graphics, Text } from "pixi.js";
import type { RenderSpec } from "./formats";
import { FONT } from "./theme";

// Share of the vertical frame covered by platform UI (captions, buttons) in 9:16 videos.
export const VERTICAL_TOP_UI = 0.12;
export const VERTICAL_BOTTOM_UI = 0.18;
/** Manim-style stroke widths (points) -> scene units. */
export const sw = (points: number): number => points / 100;

/** Pick a value by orientation: `orient(spec, [3.4, 0], [0, -1.8])`. */
export const orient = <T>(spec: RenderSpec, horizontal: T, vertical: T): T =>
  spec.isVertical ? vertical : horizontal;

export interface SafeFrame { left: number; right: number; top: number; bottom: number; width: number; height: number }

/** Usable area in scene units (y down: top < bottom): the format's safe box, minus the margin. In 9:16, also keeps clear of top/bottom UI. */
export function safeFrame(spec: RenderSpec, margin = 0.6, platformUi = true): SafeFrame {
  let top = -spec.safeHeight / 2 + margin, bottom = spec.safeHeight / 2 - margin;
  if (platformUi && spec.format === "vertical") {
    top += spec.frameHeight * VERTICAL_TOP_UI;
    bottom -= spec.frameHeight * VERTICAL_BOTTOM_UI;
  }
  const left = -spec.safeWidth / 2 + margin, right = spec.safeWidth / 2 - margin;
  return { left, right, top, bottom, width: right - left, height: bottom - top };
}

/** Scale a display object down (never up) so it fits the given size in scene units. */
export function fit<T extends Container>(obj: T, maxWidth?: number, maxHeight?: number): T {
  let k = 1;
  if (maxWidth && obj.width > maxWidth) k = Math.min(k, maxWidth / obj.width);
  if (maxHeight && obj.height > maxHeight) k = Math.min(k, maxHeight / obj.height);
  if (k < 1) obj.scale.set(obj.scale.x * k, obj.scale.y * k);
  return obj;
}

const TEXT_RASTER = 3; // Pixi rasterises text at fontSize*3 px, scaled back down: crisp at 1080p and above

/** Horizontal gradient text. `fontSize` follows Manim's scale: 100 = 1 scene unit tall em. */
export function gradientText(text: string, colors: readonly string[], fontSize = 72, weight: "bold" | "normal" = "bold", family = FONT): Text {
  const gradient = new FillGradient({
    type: "linear",
    start: { x: 0, y: 0 },
    end: { x: 1, y: 0 },
    colorStops: colors.map((color, i) => ({ offset: colors.length === 1 ? 0 : i / (colors.length - 1), color })),
    textureSpace: "local",
  });
  const t = new Text({
    text,
    style: { fontFamily: family, fontSize: fontSize * TEXT_RASTER, fontWeight: weight, fill: gradient },
    resolution: 1,
  });
  t.anchor.set(0.5);
  // em = fontSize / 100 units => scale = (fontSize / 100) / (fontSize * RASTER) = 1 / (100 * RASTER)
  t.scale.set(1 / (100 * TEXT_RASTER));
  return t;
}

// Pixi picks a circle's segment count from its size in local units, so unit-sized circles come out as
// polygons. Draw in hundredths of a unit and scale the Graphics back down: smooth at any radius.
const FINE = 100;

/** Stroked circle with a soft halo (layered translucent wider strokes). Redraw each frame; radius in scene units. */
export function drawGlowCircle(g: Graphics, radius: number, color: string, layers: ReadonlyArray<readonly [number, number]> = [[24, 0.1], [12, 0.25], [5, 1]]): Graphics {
  g.scale.set(1 / FINE);
  g.clear();
  for (const [w, a] of layers) g.circle(0, 0, radius * FINE).stroke({ width: w, color, alpha: a });
  return g;
}

/** Filled dot with a halo. */
export function glowDot(radius: number, color: string, halos = 3): Graphics {
  const g = new Graphics();
  g.scale.set(1 / FINE);
  for (let i = halos; i >= 1; i--) g.circle(0, 0, (radius + 0.06 * i) * FINE).fill({ color, alpha: 0.35 / i });
  g.circle(0, 0, radius * FINE).fill({ color });
  return g;
}

/** Radial rays, handy for hits and reveals. Rays are drawn at length k in [0,1] by the caller via `setBurst`. */
export class BurstLines extends Container {
  private readonly g = new Graphics();
  constructor(private readonly colors: readonly string[], private readonly n = 16, private readonly inner = 0.4, private readonly outer = 1.6, private readonly strokePoints = 5) {
    super();
    this.addChild(this.g);
  }
  /** grow 0..1: how far the rays have extended; fade 0..1: how far they have faded and expanded. */
  set(grow: number, fade: number): void {
    this.g.clear();
    this.alpha = 1 - fade;
    const scale = 1 + 0.5 * fade;
    for (let i = 0; i < this.n; i++) {
      const a = (2 * Math.PI * i) / this.n;
      const c = Math.cos(a), s = Math.sin(a);
      const r1 = this.inner * scale, r2 = (this.inner + (this.outer - this.inner) * grow) * scale;
      this.g.moveTo(c * r1, s * r1).lineTo(c * r2, s * r2).stroke({ width: sw(this.strokePoints), color: this.colors[i % this.colors.length]!, cap: "round" });
    }
  }
}

/** Vertical gradient filling the whole frame (pixel space: add to app.stage, not to the world). */
export function gradientBackground(width: number, height: number, top: string, bottom: string): Graphics {
  const gradient = new FillGradient({
    type: "linear",
    start: { x: 0, y: 0 },
    end: { x: 0, y: 1 },
    colorStops: [{ offset: 0, color: top }, { offset: 1, color: bottom }],
    textureSpace: "local",
  });
  return new Graphics().rect(0, 0, width, height).fill(gradient);
}
