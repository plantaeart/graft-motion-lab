/** Time helpers. Always think in seconds, never in frames, so fps stays a render option. */

/** Duration in seconds of n beats at the given tempo. */
export function beat(bpm: number, n = 1): number {
  if (bpm <= 0) throw new Error("bpm must be positive");
  return (60 / bpm) * n;
}

export const bar = (bpm: number, beatsPerBar = 4, n = 1): number => beat(bpm, beatsPerBar * n);

/** Frames a render produces: exactly round(seconds * fps). */
export const frameCount = (seconds: number, fps: number): number => Math.round(seconds * fps);

/** Scene time of frame i. A loop of `seconds` renders t in [0, seconds): frame N-1 is one step before frame 0. */
export const frameTime = (i: number, fps: number): number => i / fps;

export const clamp = (v: number, lo = 0, hi = 1): number => Math.min(hi, Math.max(lo, v));

/** 0..1 progress of time t through [start, start + duration]. */
export const progress = (t: number, start: number, duration: number): number =>
  clamp((t - start) / duration);

export const easeInOutCubic = (x: number): number =>
  x < 0.5 ? 4 * x ** 3 : 1 - (-2 * x + 2) ** 3 / 2;

export const easeOutCubic = (x: number): number => 1 - (1 - x) ** 3;

export const easeOutBack = (x: number): number => {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * (x - 1) ** 3 + c1 * (x - 1) ** 2;
};

/**
 * Stagger helper (like Manim's LaggedStart): item i of n runs on a shared 0..1 clock, each shifted
 * by `lag` of its own length. Returns a function mapping the shared progress to the item progress.
 */
export const lagged = (i: number, n: number, lag: number) => (k: number): number => {
  const span = 1 + lag * (n - 1);
  return clamp((k * span - lag * i));
};
