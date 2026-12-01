/** Pure render planning (no Pixi, no browser): flag parsing, specs, ffmpeg args, scene listing. */
import { makeSpec, type RenderSpec } from "./formats";

const BOOLEAN_FLAGS = new Set(["draft", "still", "sound", "dry-run"]);
const VALUE_FLAGS = new Set(["format", "fps", "scale", "palette"]);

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

/** Scene classes a file exports (`export class Name`). */
export const listScenes = (source: string): string[] =>
  [...source.matchAll(/^export class (\w+)/gm)].map((m) => m[1]!);

export const toSnake = (n: string): string =>
  n.replace(/([a-z0-9])([A-Z])/g, "$1_$2").replace(/[-\s]+/g, "_").toLowerCase();

export const toCamel = (n: string): string =>
  toSnake(n).split("_").filter(Boolean).map((w) => w[0]!.toUpperCase() + w.slice(1)).join("");
