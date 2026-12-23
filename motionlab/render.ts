/** Pure render planning (no Pixi, no browser): flag parsing, specs, ffmpeg args, scene listing. */
import { makeSpec, type RenderSpec } from "./formats";

const BOOLEAN_FLAGS = new Set(["draft", "still", "sound", "dry-run", "gif", "webp"]);
const VALUE_FLAGS = new Set(["format", "fps", "scale", "palette", "brand", "max-width", "max-bytes", "at", "home"]);

export interface Args { positionals: string[]; flags: Record<string, string | true> }

export function parseArgs(argv: string[]): Args {
  const positionals: string[] = [];
  const flags: Record<string, string | true> = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]!;
    if (!a.startsWith("--")) { positionals.push(a); continue; }
    const key = a.slice(2);
    if (BOOLEAN_FLAGS.has(key)) { flags[key] = true; continue; }
    if (!VALUE_FLAGS.has(key)) throw new Error(`unknown flag --${key}; known: ${[...BOOLEAN_FLAGS, ...VALUE_FLAGS].map((f) => `--${f}`).join(" ")}`);
    const v = argv[++i];
    if (v === undefined) throw new Error(`--${key} needs a value`);
    flags[key] = v;
  }
  return { positionals, flags };
}

/** Draft = half resolution, max 30 fps. */
export const effectiveSpec = (spec: RenderSpec, draft: boolean): RenderSpec =>
  draft ? makeSpec({ format: spec.format, fps: Math.min(spec.fps, 30), scale: spec.scale * 0.5 }) : spec;

export const outputName = (scene: string, spec: RenderSpec, draft: boolean): string =>
  `${scene}_${spec.label}${draft ? "_draft" : ""}`;

/** ffmpeg reading a PNG stream on stdin. */
export const buildFfmpegArgs = (fps: number, out: string): string[] => [
  "ffmpeg", "-v", "error", "-y",
  "-f", "image2pipe", "-framerate", String(fps), "-c:v", "png", "-i", "-",
  "-c:v", "libx264", "-preset", "medium", "-crf", "16", "-pix_fmt", "yuv420p",
  "-movflags", "+faststart", out,
];

/** Animated GIF / WebP profiles: small enough for social feeds and website heroes. */
export const GIF_PROFILE = { fps: 20, maxWidth: 720, maxBytes: 8_000_000 } as const;
export const WEBP_PROFILE = { fps: 30, maxWidth: 1080, maxBytes: 5_000_000 } as const;

export interface Encoding { fps: number; maxWidth: number }

const scaleFilter = (maxWidth: number): string => `scale='min(${maxWidth},iw)':-2:flags=lanczos`;

/** ffmpeg converting a rendered video into a looping, palette-optimised GIF. */
export const buildGifArgs = (src: string, out: string, fps: number = GIF_PROFILE.fps, maxWidth: number = GIF_PROFILE.maxWidth): string[] => [
  "ffmpeg", "-v", "error", "-y", "-i", src,
  "-filter_complex", `fps=${fps},${scaleFilter(maxWidth)},split[a][b];[a]palettegen=stats_mode=diff[p];[b][p]paletteuse=dither=bayer:bayer_scale=5:diff_mode=rectangle`,
  "-loop", "0", out,
];

/** ffmpeg converting a rendered video into a looping animated WebP. */
export const buildWebpArgs = (src: string, out: string, fps: number = WEBP_PROFILE.fps, maxWidth: number = WEBP_PROFILE.maxWidth): string[] => [
  "ffmpeg", "-v", "error", "-y", "-i", src,
  "-vf", `fps=${fps},${scaleFilter(maxWidth)}`,
  "-c:v", "libwebp_anim", "-lossless", "0", "-quality", "80", "-loop", "0", "-an", out,
];

/** Next attempt when an encoding is over its byte budget: fewer frames first, then fewer pixels; null = give up. */
export const shrinkEncoding = (o: Encoding): Encoding | null =>
  o.fps > 10 ? { fps: Math.max(10, o.fps - 5), maxWidth: o.maxWidth }
    : o.maxWidth > 240 ? { fps: o.fps, maxWidth: Math.round(o.maxWidth * 0.75) }
      : null;

/** Scene classes a file exports (`export class Name`). */
export const listScenes = (source: string): string[] =>
  [...source.matchAll(/^export class (\w+)/gm)].map((m) => m[1]!);

export const toSnake = (n: string): string =>
  n.replace(/([a-z0-9])([A-Z])/g, "$1_$2").replace(/[-\s]+/g, "_").toLowerCase();

export const toCamel = (n: string): string =>
  toSnake(n).split("_").filter(Boolean).map((w) => w[0]!.toUpperCase() + w.slice(1)).join("");
