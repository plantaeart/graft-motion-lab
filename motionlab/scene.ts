/**
 * MotionScene: base class for every scene.
 *
 * A scene is a PURE FUNCTION OF TIME: `update(t)` poses the display list for time t (seconds) and
 * nothing else. The preview plays it with a wall clock, the exporter calls it with t = i / fps, so
 * both produce identical frames. Never use requestAnimationFrame, Date.now or Math.random in a scene.
 *
 * Units: origin at the centre, short side = 8 units (see formats.ts), x right, y DOWN.
 */
import type { Application, Container } from "pixi.js";
import type { RenderSpec } from "./formats";
import type { Palette } from "./theme";
import { safeFrame, type SafeFrame } from "./fx";

export interface SceneContext {
  app: Application;
  /** Scene-unit container (centered and scaled); add everything here. */
  world: Container;
  spec: RenderSpec;
  palette: Palette;
}

export abstract class MotionScene {
  /** Total length in seconds. */
  abstract readonly duration: number;
  readonly app: Application;
  readonly world: Container;
  readonly spec: RenderSpec;
  readonly palette: Palette;

  constructor(ctx: SceneContext) {
    this.app = ctx.app;
    this.world = ctx.world;
    this.spec = ctx.spec;
    this.palette = ctx.palette;
  }

  get safe(): SafeFrame {
    return safeFrame(this.spec);
  }

  /** Create display objects (called once, before the first update). May be async (assets). */
  abstract build(): void | Promise<void>;
  /** Pose everything for time t in seconds. */
  abstract update(t: number): void;
}

export type SceneClass = new (ctx: SceneContext) => MotionScene;
