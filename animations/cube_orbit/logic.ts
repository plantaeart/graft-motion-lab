/** Pure timeline math for CubeOrbit (no three.js / Pixi), unit-tested. All times in seconds. */
import { easeOutBack, progress } from "../../motionlab/timing";

export const DURATION = 6;
export const INTRO_SECONDS = 1;
export const CAMERA_RADIUS = 7;
const TAU = 2 * Math.PI;

/** One turn around x and two around y over the loop: state at 0 equals state at DURATION. */
export const cubeRotation = (t: number): { x: number; y: number } => ({
  x: (TAU * t) / DURATION,
  y: (2 * TAU * t) / DURATION,
});

/** The camera circles the origin once per loop at constant distance, slightly above. */
export function cameraOrbit(t: number): { x: number; y: number; z: number } {
  const a = (TAU * t) / DURATION;
  return { x: CAMERA_RADIUS * Math.sin(a), y: 1.5, z: CAMERA_RADIUS * Math.cos(a) };
}

export const introScale = (t: number): number => easeOutBack(progress(t, 0, INTRO_SECONDS));
