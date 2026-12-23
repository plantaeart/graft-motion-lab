/**
 * How each render was made: one `motion-renders.json` in every output folder, written by the CLI and read by the
 * Creations module. Pure. Paths are relative to the home, so a home can be moved or copied whole.
 *
 * A render is outdated when the fingerprint of its sources is no longer the recorded one. Sources: the animation's
 * folder (its tests left out), the brand's `brand.json` and the logos, fonts and audio it names. Text files (code, json,
 * svg) count by content. Everything else counts by name and size only: reading every font and picture would be slow, and
 * a date changes when a folder is copied. So a picture replaced by another of the very same size is not noticed.
 * A source that is in the Graft and not in the home (an example) does not count.
 */
import { parseBrand } from "../motionlab/brand.ts";
import { basename, cleanPath, dirname, entriesOf, isFolderName, join, walk, type Found, type List, type Read } from "./files.ts";

export const RECORD_NAME = "motion-renders.json";

const MADE_KINDS = ["video", "video-sound", "gif", "webp", "still", "audio"] as const;
export type MadeKind = (typeof MADE_KINDS)[number];

export type Made = {
  kind: MadeKind;
  /** The scene file (a sound: its sound.ts), `animations/<name>/...`. */
  scene: string;
  /** The scene class. */
  class: string;
  brand?: string;
  palette?: string;
  format?: string;
  fps?: number;
  draft?: boolean;
  /** Seconds of the frame a still shows; absent: the last frame. */
  at?: number;
  /** Fingerprint of the sources when it was rendered. */
  sources: string;
};
/** File name in the output folder -> how it was made. */
export type RenderRecord = Map<string, Made>;

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const isWord = (v: unknown): v is string => typeof v === "string" && /^[\w-]{1,100}$/.test(v);
const isAmount = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v) && v >= 0;
const optional = (v: unknown, ok: (v: unknown) => boolean): boolean => v === undefined || ok(v);

/** The animation folder of a scene path, or null when the path is no file of an animation. */
export const animationOf = (scene: unknown): string | null => /^animations\/[^/]+(?=\/)/.exec(cleanPath(scene) ?? "")?.[0] ?? null;

const isMade = (v: unknown): v is Made =>
  isObject(v) && MADE_KINDS.includes(v.kind as MadeKind) && animationOf(v.scene) !== null && isWord(v.class) && isWord(v.sources) &&
  optional(v.brand, isFolderName) && optional(v.palette, isWord) && optional(v.format, isWord) && optional(v.fps, isAmount) &&
  optional(v.draft, (d) => typeof d === "boolean") && optional(v.at, isAmount);

/** Null when the text is not a record this version can read: the files then have no record. */
export function parseRecord(text: string): RenderRecord | null {
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    return null;
  }
  if (!isObject(json) || json.version !== 1 || !isObject(json.files)) return null;
  const files = Object.entries(json.files);
  return files.every(([name, made]) => isFolderName(name) && isMade(made)) ? new Map(files as [string, Made][]) : null;
}

export const formatRecord = (record: RenderRecord): string =>
  `${JSON.stringify({ version: 1, files: Object.fromEntries([...record].sort(([a], [b]) => (a < b ? -1 : 1))) }, null, 2)}\n`;

/** 64 bits as hex, to see an edit (cyrb53's mix; not for security: `crypto.subtle` is absent on a plain http page). Line endings do not count. */
export function hashText(text: string): string {
  let a = 0xdeadbeef;
  let b = 0x41c6ce57;
  for (const byte of new TextEncoder().encode(text.replaceAll("\r\n", "\n"))) {
    a = Math.imul(a ^ byte, 2654435761);
    b = Math.imul(b ^ byte, 1597334677);
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return [b, a].map((n) => (n >>> 0).toString(16).padStart(8, "0")).join("");
}

const TEXT = /\.(ts|js|mjs|json|svg|glsl|vert|frag|wgsl|txt|csv|md)$/i;
/** AFE reads no text file over 1 MiB; a bigger one counts by its size. */
const TEXT_MAX_BYTES = 1024 * 1024;
const ANIMATION_LIMITS = { depth: 3, limit: 300 };

/** The files a render depends on that are in the home. */
async function sourcesOf(list: List, read: Read, home: string, made: Pick<Made, "scene" | "brand">): Promise<Found[]> {
  const { files } = await walk(list, join(home, animationOf(made.scene)!), ANIMATION_LIMITS);
  const sources = files.filter((f) => !/\.test\.[jt]s$/.test(f.name));
  if (made.brand === undefined) return sources;

  const folder = join(home, "brands", made.brand);
  const config = (await entriesOf(list, folder)).find((e) => e.name === "brand.json");
  if (!config) return sources;
  const path = join(folder, "brand.json");
  sources.push({ ...config, path });
  let assets: string[] = [];
  try {
    const brand = parseBrand(made.brand, JSON.parse(await read(path)));
    assets = [...Object.values(brand.logos), ...Object.values(brand.fonts), ...(brand.audio ? [brand.audio] : [])];
  } catch {
    // A brand.json that cannot be used names no asset; its own text still counts.
  }
  const folders = new Map<string, ReturnType<typeof entriesOf>>();
  for (const asset of new Set(assets)) {
    const at = join(folder, asset);
    const dir = dirname(at);
    if (!folders.has(dir)) folders.set(dir, entriesOf(list, dir));
    const entry = (await folders.get(dir)!).find((e) => e.name === basename(at));
    if (entry) sources.push({ ...entry, path: at });
  }
  return sources;
}

/** What the sources of a render hold now, as one short text. */
export async function fingerprint(list: List, read: Read, home: string, made: Pick<Made, "scene" | "brand">): Promise<string> {
  const lines = await Promise.all(
    (await sourcesOf(list, read, home, made)).map(async (f) => {
      const holds = TEXT.test(f.name) && f.size <= TEXT_MAX_BYTES ? hashText(await read(f.path)) : `${f.size} bytes`;
      return `${home ? f.path.slice(home.length + 1) : f.path} ${holds}`;
    }),
  );
  return hashText(lines.sort().join("\n"));
}
