/** Pure timeline math for HelloVibrant (no Pixi), unit-tested. All times in seconds. */
import { clamp, lagged, progress } from "../../motionlab/timing";

export const RING_COUNT = 6;
export const RING_START = 0.6;
export const RING_STEP = 0.45;
export const PULSE_AMPLITUDE = 0.12;
export const ORBIT_SECONDS = 3;
export const HOLD = 1;
export const DOT_COUNT = 3;

export const POP_SECONDS = 1.5;
export const POP_LAG = 0.12;
export const TITLE_START = POP_SECONDS;
export const TITLE_SECONDS = 1;
export const ORBIT_START = TITLE_START + TITLE_SECONDS;
export const BURST_START = ORBIT_START + ORBIT_SECONDS;
export const BURST_GROW = 0.25;
export const BURST_FADE = 0.5;
export const DURATION = BURST_START + BURST_GROW + BURST_FADE + HOLD;

const TAU = 2 * Math.PI;
const orbitPhase = (t: number): number => progress(t, ORBIT_START, ORBIT_SECONDS);

/** Ring i pops in with a lag (alpha, scale), then pulses in sync with the orbit. */
export function ringState(i: number, t: number): { alpha: number; scale: number; radius: number; pulse: number } {
  const k = lagged(i, RING_COUNT, POP_LAG)(progress(t, 0, POP_SECONDS));
  const pulse = PULSE_AMPLITUDE * Math.sin(TAU * orbitPhase(t) + i * 0.8);
  return { alpha: k, scale: 0.3 + 0.7 * k, radius: RING_START + RING_STEP * i + pulse, pulse };
}

export const titleProgress = (t: number): number => progress(t, TITLE_START, TITLE_SECONDS);

export const orbitRadius = (): number => RING_START + RING_STEP * (RING_COUNT - 1) + 0.5;

export const orbitAngle = (dot: number, t: number): number => (TAU * dot) / DOT_COUNT + TAU * orbitPhase(t);

export const dotsVisible = (t: number): boolean => t >= ORBIT_START;

/** Rays grow for BURST_GROW, then fade out and expand for BURST_FADE. */
export function burstState(t: number): { grow: number; fade: number; alpha: number } {
  const grow = progress(t, BURST_START, BURST_GROW);
  const fade = progress(t, BURST_START + BURST_GROW, BURST_FADE);
  const visible = t >= BURST_START && t < BURST_START + BURST_GROW + BURST_FADE;
  return { grow, fade, alpha: visible ? clamp(1 - fade) : 0 };
}
