/** Demo scene: glowing pulsing rings, orbiting dots, gradient title. Works in any format. */
import { Container, Graphics } from "pixi.js";
import { BurstLines, drawGlowCircle, fit, glowDot, gradientText, orient } from "../../motionlab/fx";
import { MotionScene } from "../../motionlab/scene";
import { easeOutCubic } from "../../motionlab/timing";
import { burstState, dotsVisible, DOT_COUNT, DURATION, orbitAngle, orbitRadius, RING_COUNT, ringState, titleProgress } from "./logic";

// --- Easy-to-tweak parameters -------------------------------------------------
const TITLE = "MOTION LAB";
const TITLE_SIZE = 96;

export class HelloVibrant extends MotionScene {
  readonly duration = DURATION;
  private rings: Container[] = [];
  private ringGraphics: Graphics[] = [];
  private dots: Container[] = [];
  private burst!: BurstLines;
  private titleScale = 1;
  private title!: ReturnType<typeof gradientText>;
  private center = { x: 0, y: 0 };

  build(): void {
    const { palette: pal, spec, safe } = this;
    // Layout adapts to orientation: side by side when wide, stacked when tall.
    const [rx, ry] = orient(spec, [-3.4, 0], [0, -1.8]);
    const [tx, ty] = orient(spec, [3.8, 0], [0, 2.6]);
    this.center = { x: rx, y: ry };

    this.title = gradientText(TITLE, pal.colors, TITLE_SIZE);
    fit(this.title, orient(spec, 5.2, safe.width));
    this.title.position.set(tx, ty);
    this.world.addChild(this.title);
    this.titleScale = this.title.scale.x;

    for (let i = 0; i < RING_COUNT; i++) {
      const c = new Container();
      const g = new Graphics();
      c.addChild(g);
      c.position.set(rx, ry);
      this.world.addChild(c);
      this.rings.push(c);
      this.ringGraphics.push(g);
    }
    for (let i = 0; i < DOT_COUNT; i++) {
      const d = glowDot(0.12, pal.colors[(i + 1) % pal.colors.length]!);
      this.world.addChild(d);
      this.dots.push(d);
    }
    this.burst = new BurstLines(pal.colors);
    this.burst.position.set(rx, ry);
    this.world.addChild(this.burst);
  }

  update(t: number): void {
    const { palette: pal } = this;
    this.rings.forEach((c, i) => {
      const s = ringState(i, t);
      c.alpha = s.alpha;
      c.scale.set(s.scale);
      c.visible = s.alpha > 0;
      drawGlowCircle(this.ringGraphics[i]!, s.radius, pal.colors[i % pal.colors.length]!);
    });

    // "Write" reveal: fade in while settling from a slightly smaller size.
    const p = titleProgress(t);
    this.title.alpha = p;
    this.title.scale.set(this.titleScale * (0.85 + 0.15 * easeOutCubic(p)));

    const r = orbitRadius();
    this.dots.forEach((d, i) => {
      const a = orbitAngle(i, t);
      d.position.set(this.center.x + r * Math.cos(a), this.center.y + r * Math.sin(a));
      d.visible = dotsVisible(t);
    });

    const bs = burstState(t);
    this.burst.visible = bs.alpha > 0;
    if (this.burst.visible) {
      this.burst.set(bs.grow, bs.fade);
    }
  }
}
