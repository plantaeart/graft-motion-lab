/** What a Motion home holds, for the Creations module: its brands and its renders, each with how it was made. Pure. */
import { parseBrand, type Brand } from "../motionlab/brand.ts";
import { basename, dirname, entriesOf, join, skipped, walk, type Entry, type Found, type List, type Read } from "./files.ts";
import { animationOf, fingerprint, parseRecord, RECORD_NAME, type Made, type RenderRecord } from "./record.ts";

export const GROUPS = ["videos", "animated", "pictures", "sounds"] as const;
export type GroupId = (typeof GROUPS)[number];
/** The kind AFE's MediaView draws. */
export const MEDIA_KIND = { videos: "video", animated: "image", pictures: "image", sounds: "audio" } as const satisfies Record<GroupId, string>;

const EXTENSIONS: Record<string, GroupId> = {
  mp4: "videos", webm: "videos", mov: "videos", gif: "animated", webp: "animated",
  png: "pictures", jpg: "pictures", jpeg: "pictures", wav: "sounds", mp3: "sounds", m4a: "sounds", ogg: "sounds",
};
export const groupOf = (name: string): GroupId | null => EXTENSIONS[/\.(\w+)$/.exec(name)?.[1]?.toLowerCase() ?? ""] ?? null;

/** Work files: draft renders and what the review recipes write (contact sheets, spectrograms, frames `<video>_1.5s.png`). */
export const isDraft = (name: string): boolean => /_draft|_contact\.|_spectrogram\.|_\d+(\.\d+)?s\.png$/.test(name);

export type Creation = {
  path: string;
  name: string;
  group: GroupId;
  size: number;
  mtime: number;
  /** Its folder in outputs/; null for a render without a brand. */
  brand: string | null;
  draft: boolean;
  made: Made | null;
  /** Its sources changed since it was made. */
  outdated: boolean;
};
/** `brand` null: no brand.json, or (`broken`) one that cannot be used. */
export type BrandInfo = { slug: string; name: string; brand: Brand | null; broken: boolean };
export type Loaded = { brands: BrandInfo[]; creations: Creation[]; truncated: boolean };

const HOME_FOLDERS = ["brands", "animations", "outputs"];
/** AFE moves a chat's files to `<folder>/<chat name>/motion/`: a home is not only at the top of a folder. */
const HOME_DEPTH = 3;
/** Folders read to find the homes of one place, so a huge folder stays quick. */
const HOME_READS = 400;
/** What tells a folder of a home from another of the same name: a file in one of its subfolders. */
const MARKS: Record<string, string> = { brands: "brand.json", animations: "scene.ts", outputs: RECORD_NAME };
const OUTPUT_LIMITS = { depth: 2, limit: 500 };

const isFolder = (e: Entry): boolean => e.kind === "folder";

/** The homes at or below the root, `""` for the root itself. A home is not searched further. */
export async function findHomes(list: List): Promise<string[]> {
  let reads = 0;
  const below = async (path: string): Promise<Entry[]> => {
    if (reads++ >= HOME_READS) return [];
    // A subfolder that may not be read (rights, too many files) holds no home we could show.
    return entriesOf(list, path).catch(() => []);
  };
  const marked = async (path: string, name: string): Promise<boolean> => {
    const entries = await below(join(path, name));
    if (name === "outputs" && entries.some((e) => e.name === RECORD_NAME)) return true;
    for (const e of entries.filter(isFolder)) if ((await below(join(path, name, e.name))).some((f) => f.name === MARKS[name])) return true;
    return false;
  };
  const visit = async (path: string, entries: Entry[], left: number): Promise<string[]> => {
    const folders = entries.filter(isFolder).map((e) => e.name);
    const own = HOME_FOLDERS.filter((name) => folders.includes(name));
    if (own.length === HOME_FOLDERS.length) return [path];
    for (const name of own) if (await marked(path, name)) return [path];
    if (left === 0) return [];
    const found = await Promise.all(folders.map(async (name) => visit(join(path, name), await below(join(path, name)), left - 1)));
    return found.flat();
  };
  // The root itself must be readable: its error is the one to show.
  return visit("", (await list("")).filter((e) => !skipped(e.name)), HOME_DEPTH);
}

async function loadBrand(list: List, read: Read, home: string, slug: string): Promise<BrandInfo> {
  const folder = join(home, "brands", slug);
  if (!(await entriesOf(list, folder)).some((e) => e.name === "brand.json")) return { slug, name: slug, brand: null, broken: false };
  try {
    const brand = parseBrand(slug, JSON.parse(await read(join(folder, "brand.json"))));
    return { slug, name: brand.name, brand, broken: false };
  } catch {
    return { slug, name: slug, brand: null, broken: true };
  }
}

/** The renders among `files`, all of one home; the record of each folder is read once, and so are shared sources. */
async function creationsOf(list: List, read: Read, home: string, files: Found[]): Promise<Creation[]> {
  const outputs = join(home, "outputs");
  const records = new Map<string, Promise<RenderRecord | null>>();
  const prints = new Map<string, Promise<string | null>>();
  const recordOf = (folder: string): Promise<RenderRecord | null> => {
    if (!records.has(folder)) records.set(folder, read(join(folder, RECORD_NAME)).then(parseRecord, () => null));
    return records.get(folder)!;
  };
  // Sources that cannot be read now say nothing: the render is not called outdated.
  const printOf = (made: Made): Promise<string | null> => {
    const key = `${animationOf(made.scene)}\n${made.brand ?? ""}`;
    if (!prints.has(key)) prints.set(key, fingerprint(list, read, home, made).catch(() => null));
    return prints.get(key)!;
  };
  const creations = await Promise.all(
    files.map(async (f): Promise<Creation | null> => {
      const group = groupOf(f.name);
      if (!group) return null;
      const folder = dirname(f.path);
      const made = (await recordOf(folder))?.get(f.name) ?? null;
      const print = made && (await printOf(made));
      const brand = folder === outputs ? null : folder.slice(outputs.length + 1).split("/")[0]!;
      return { path: f.path, name: f.name, group, size: f.size, mtime: f.mtime, brand, draft: isDraft(f.name), made, outdated: !!print && print !== made.sources };
    }),
  );
  return creations.filter((c) => c !== null).sort((a, b) => b.mtime - a.mtime);
}

/** The brands and the renders of a home, newest render first. */
export async function loadHome(list: List, read: Read, home: string): Promise<Loaded> {
  const [{ files, truncated }, folders] = await Promise.all([walk(list, join(home, "outputs"), OUTPUT_LIMITS), entriesOf(list, join(home, "brands"))]);
  const creations = await creationsOf(list, read, home, files);
  const slugs = new Set([...folders.filter(isFolder).map((e) => e.name), ...creations.flatMap((c) => c.brand ?? [])]);
  const brands = await Promise.all([...slugs].sort().map((slug) => loadBrand(list, read, home, slug)));
  return { brands, creations, truncated };
}

/** One render by its path: the home is what comes before `outputs/`. Null when the file is not there. */
export async function loadCreation(list: List, read: Read, path: string): Promise<{ home: string; creation: Creation } | null> {
  const entry = (await entriesOf(list, dirname(path))).find((e) => e.kind === "file" && e.name === basename(path));
  const parts = path.split("/");
  const at = parts.slice(0, -1).lastIndexOf("outputs");
  if (!entry || at < 0) return null;
  const home = parts.slice(0, at).join("/");
  const [creation] = await creationsOf(list, read, home, [{ path, name: entry.name, size: entry.size, mtime: entry.mtime }]);
  return creation ? { home, creation } : null;
}

/** The brand filter: every creation, one brand, or `null` for those without a brand. */
export type Pick = { brand: string | null } | "all";

export function grouped(creations: Creation[], pick: Pick, drafts: boolean): { id: GroupId; creations: Creation[] }[] {
  const shown = creations.filter((c) => (pick === "all" || c.brand === pick.brand) && (drafts || !c.draft));
  return GROUPS.map((id) => ({ id, creations: shown.filter((c) => c.group === id) })).filter((g) => g.creations.length);
}
