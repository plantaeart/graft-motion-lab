/**
 * The home: the user's folder holding `brands/`, `animations/`, `outputs/` (and `briefs/`), given with `--home` or
 * MOTION_HOME. The Graft's own folder is replaced on every update, so without a home only its tracked examples work.
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, realpathSync, statSync } from "node:fs";
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from "node:path";
import { animationOf } from "../core/record.ts";
import { isFolderName, type List, type Read } from "../core/files.ts";

export const ROOT = realpathSync(resolve(import.meta.dirname, ".."));
/** The scenes and the brand tracked in the Graft. */
export const EXAMPLES = ["animations/hello_vibrant", "animations/cube_orbit", "animations/brand_showcase"];
const EXAMPLE_BRAND = "example";
const HOW = "give the folder that holds your work: --home <folder> (or MOTION_HOME=<folder>); it keeps your brands/, animations/ and outputs/";

/** `own`: the user's folder; else the Graft itself, for the examples only. */
export interface Home { dir: string; own: boolean }
/** A file as `base` + a path below it with `/`. */
export interface Located { base: string; rel: string; file: string }

/** Relative paths are the caller's: `just` runs the CLI from the Graft and gives the folder it was called from. */
export const fromCaller = (path: string): string => resolve(process.env.MOTION_CWD || process.cwd(), path);

export const isInside = (dir: string, path: string): boolean => {
  const rel = relative(dir, path);
  return rel === "" || (rel !== ".." && !rel.startsWith(`..${sep}`) && !isAbsolute(rel));
};

/** The real path, links followed, of a path whose end may not exist yet. */
export function realPath(path: string): string {
  if (existsSync(path)) return realpathSync(path);
  const parent = dirname(path);
  return parent === path ? path : join(realPath(parent), basename(path));
}

/** Refuses a folder in the Graft: an update would delete it. */
export function refuseGraft(dir: string): string {
  if (isInside(ROOT, dir)) throw new Error(`${dir} is inside the Graft, whose folder is replaced on every update; ${HOW}`);
  return dir;
}

/** `create`: the command writes, so a home that is not there yet and its missing folders are made. */
export function openHome(value: string | undefined, create: boolean): Home {
  if (!value) return { dir: ROOT, own: false };
  const dir = refuseGraft(realPath(fromCaller(value)));
  if (!existsSync(dir) && !create) throw new Error(`the home ${dir} does not exist`);
  if (existsSync(dir) && !statSync(dir).isDirectory()) throw new Error(`the home ${dir} is not a folder`);
  if (create) for (const name of ["brands", "animations", "outputs"]) mkdirSync(join(dir, name), { recursive: true });
  return { dir, own: true };
}

export function ownHome(home: Home, what: string): string {
  if (!home.own) throw new Error(`${what} needs a home: ${HOW}`);
  return home.dir;
}

const posix = (path: string): string => path.split(sep).join("/");

/** An existing file given as a path below the home, below the caller's folder, or absolute. */
function locate(home: Home, path: string): string | undefined {
  return (isAbsolute(path) ? [path] : [join(home.dir, path), fromCaller(path), join(ROOT, path)]).find((p) => existsSync(p));
}

/** A scene.ts or sound.ts: in `animations/<name>/` of the home, or of a tracked example. */
export function findScene(home: Home, path: string): Located {
  const found = locate(home, path);
  if (!found) throw new Error(`${path} not found${home.own ? ` in ${home.dir}` : `; without a home only the examples work: ${HOW}`}`);
  const file = realpathSync(found);
  if (home.own && isInside(home.dir, file)) {
    const rel = posix(relative(home.dir, file));
    if (!animationOf(rel)) throw new Error(`${path}: scenes live in ${join(home.dir, "animations", "<name>")}`);
    return { base: home.dir, rel, file };
  }
  const rel = posix(relative(ROOT, file));
  if (EXAMPLES.includes(animationOf(rel) ?? "")) return { base: ROOT, rel, file };
  throw new Error(home.own ? `${path} is outside the home ${home.dir}` : `${path} is not one of the Graft's examples; ${HOW}`);
}

/** The folder of a brand: the home's, else the tracked example's. */
export function findBrand(home: Home, slug: string): string {
  if (!isFolderName(slug)) throw new Error(`'${slug}' is not a brand folder name`);
  const own = join(home.dir, "brands", slug);
  if (home.own && existsSync(join(own, "brand.json"))) return own;
  if (slug === EXAMPLE_BRAND) return join(ROOT, "brands", slug);
  throw new Error(home.own ? `brand '${slug}' not found: ${join(own, "brand.json")}` : `brand '${slug}' is not the Graft's example; ${HOW}`);
}

/** An existing render: only files in `outputs/`, since what is made from one is written next to it. */
export function findRender(home: Home, path: string): string {
  const found = locate(home, path);
  if (!found) throw new Error(`${path} not found`);
  const file = realpathSync(found);
  if (!isInside(join(home.dir, "outputs"), file)) throw new Error(`${path} is outside ${join(home.dir, "outputs")}${home.own ? "" : `; ${HOW}`}`);
  return file;
}

const missing = (path: string): Error => Object.assign(new Error(`${path} not found`), { status: 404 });

/** The files of a folder on disk, as the Creations module sees them through `afe.files`. */
export function diskFiles(dir: string): { list: List; read: Read } {
  return {
    list: async (path) => {
      const at = join(dir, path);
      if (!existsSync(at)) throw missing(at);
      return readdirSync(at).flatMap((name) => {
        const s = statSync(join(at, name), { throwIfNoEntry: false });
        return s ? [{ name, kind: s.isDirectory() ? "folder" : "file", size: s.isDirectory() ? 0 : s.size, mtime: s.mtimeMs }] : [];
      });
    },
    read: async (path) => readFileSync(join(dir, path), "utf8"),
  };
}
