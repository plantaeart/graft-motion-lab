/**
 * Output formats and frame rates.
 *
 * Convention: the SHORT side of the frame is always 8 scene units, so a scene keeps the same
 * visual scale in horizontal, vertical and square. Horizontal is 14.22 x 8 units, vertical 8 x 14.22.
 * Scene units: origin at the centre, x to the right, y DOWN (Pixi), so "up" is negative y.
 */

export const SHORT_SIDE_UNITS = 8;
export const DEFAULT_FORMAT = "horizontal";
export const DEFAULT_FPS = 60;
export const FPS_CHOICES = [24, 30, 60, 120] as const;
export const MAX_FPS = 240;

export const BASE_SIZES: Record<string, readonly [number, number]> = {
  horizontal: [1920, 1080],
  vertical: [1080, 1920],
  square: [1080, 1080],
  feed45: [1080, 1350], // 4:5 feed post
  link: [1200, 630], // 1.91:1 link card / OG image
  banner: [2560, 1440], // wide channel banner
};

/** Centred platform-safe box in pixels, for formats whose edges are covered by UI (YouTube banner). */
const SAFE_PIXELS: Record<string, readonly [number, number]> = { banner: [1546, 423] };

/** H.264 needs even pixel dimensions. */
const even = (v: number): number => {
  const n = Math.round(v);
  return n % 2 === 0 ? n : n + 1;
};

export interface RenderSpec {
  readonly format: string;
  readonly fps: number;
  readonly scale: number;
  readonly width: number;
  readonly height: number;
  readonly isVertical: boolean;
  readonly frameWidth: number;
  readonly frameHeight: number;
  /** Centred safe box in scene units: the full frame, or the platform-safe band of the format. */
  readonly safeWidth: number;
  readonly safeHeight: number;
  readonly label: string;
}

export function makeSpec(
  o: { format?: string; fps?: number; scale?: number } = {},
): RenderSpec {
  const format = o.format ?? DEFAULT_FORMAT;
  const fps = o.fps ?? DEFAULT_FPS;
  const scale = o.scale ?? 1;
  const base = BASE_SIZES[format];
  if (!base) throw new Error(`unknown format '${format}'; choose from ${Object.keys(BASE_SIZES).sort().join(", ")}`);
  if (!(fps >= 1 && fps <= MAX_FPS)) throw new Error(`fps must be between 1 and ${MAX_FPS}, got ${fps}`);
  if (!(scale > 0 && scale <= 4)) throw new Error(`scale must be in (0, 4], got ${scale}`);
  const [bw, bh] = base;
  const frameWidth = bw <= bh ? SHORT_SIDE_UNITS : (SHORT_SIDE_UNITS * bw) / bh;
  const frameHeight = bh <= bw ? SHORT_SIDE_UNITS : (SHORT_SIDE_UNITS * bh) / bw;
  const unitsPerPx = SHORT_SIDE_UNITS / Math.min(bw, bh);
  const safe = SAFE_PIXELS[format];
  return {
    format,
    fps,
    scale,
    width: even(bw * scale),
    height: even(bh * scale),
    isVertical: bh > bw,
    frameWidth,
    frameHeight,
    safeWidth: safe ? safe[0] * unitsPerPx : frameWidth,
    safeHeight: safe ? safe[1] * unitsPerPx : frameHeight,
    label: `${format}_${fps}fps`,
  };
}

const items = (v: string, what: string): string[] => {
  const out = v.split(",").map((s) => s.trim()).filter(Boolean);
  if (!out.length) throw new Error(`empty ${what} list`);
  return out;
}

/** 'horizontal,vertical' -> list; 'all' -> horizontal + vertical. */
export function parseFormatList(value: string): string[] {
  const out: string[] = [];
  for (const item of items(value, "format"))
    for (const f of item === "all" ? ["horizontal", "vertical"] : [item]) {
      if (!BASE_SIZES[f]) throw new Error(`unknown format '${f}'; choose from ${Object.keys(BASE_SIZES).sort().join(", ")}`);
      if (!out.includes(f)) out.push(f);
    }
  return out;
}

export function parseFpsList(value: string): number[] {
  const out: number[] = [];
  for (const item of items(value, "fps")) {
    const fps = Number(item);
    if (!Number.isInteger(fps)) throw new Error(`invalid fps '${item}'`);
    makeSpec({ fps }); // validates range
    if (!out.includes(fps)) out.push(fps);
  }
  return out;
}
