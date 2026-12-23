/** Moves a brand, or everything, from one home to another: copy, check every byte, only then delete. Never overwrites. */
import { constants, copyFileSync, existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, rmSync, rmdirSync, statSync, utimesSync } from "node:fs";
import { dirname, join, relative, sep } from "node:path";
import { animationOf, RECORD_NAME, type RenderRecord } from "../core/record";
import { isFolderName } from "../core/files";
import { fromCaller, isInside, realPath, refuseGraft } from "./home";
import { changeRecord, readRecord } from "./record-file";

const FOLDERS = ["brands", "animations", "outputs", "briefs"];

export interface Moved { from: string; to: string; files: number; animations: string[]; copiedAnimations: string[] }

const isFolder = (path: string): boolean => statSync(path, { throwIfNoEntry: false })?.isDirectory() ?? false;

/** Every file below `dir`, relative to `home`; a link is refused, since what it points to is not in the home. */
function filesOf(home: string, dir: string): string[] {
  const at = join(home, dir);
  if (!isFolder(at)) return [];
  return readdirSync(at, { withFileTypes: true }).flatMap((e) => {
    const path = join(dir, e.name);
    if (e.isDirectory()) return filesOf(home, path);
    if (!e.isFile()) throw new Error(`${join(home, path)} is a link or a special file: replace it with the file itself first`);
    return [path];
  });
}

const isRecord = (f: string): boolean => f.startsWith(`outputs${sep}`) && f.endsWith(sep + RECORD_NAME);

const sameFile = (a: string, b: string): boolean => statSync(a).size === statSync(b).size && readFileSync(a).equals(readFileSync(b));

/** The animation folders of the home that the renders of an output folder used; a render that is gone does not count. */
const usedBy = (home: string, output: string): string[] =>
  [...(readRecord(join(home, output)) ?? [])].filter(([file]) => existsSync(join(home, output, file))).map(([, made]) => join(animationOf(made.scene)!))
    .filter((animation) => isFolder(join(home, animation)));

const outputFolders = (home: string): string[] =>
  isFolder(join(home, "outputs"))
    ? ["outputs", ...readdirSync(join(home, "outputs"), { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => join("outputs", e.name))]
    : [];

/** Deletes the folders below and above `dir` that are empty now, never the home's own four. */
function pruneEmpty(home: string, dir: string): void {
  const at = join(home, dir);
  if (!isFolder(at)) return;
  for (const e of readdirSync(at, { withFileTypes: true })) if (e.isDirectory()) pruneEmpty(home, join(dir, e.name));
  if (!FOLDERS.includes(dir) && !readdirSync(at).length) rmdirSync(at);
}

export async function move(fromPath: string, toPath: string, brand?: string): Promise<Moved> {
  const from = refuseGraft(realPath(fromCaller(fromPath)));
  const to = refuseGraft(realPath(fromCaller(toPath)));
  if (!isFolder(from)) throw new Error(`${from} is not a folder`);
  if (from === to) throw new Error("the two homes are the same folder");
  if (isInside(from, to)) throw new Error(`${to} is inside ${from}: choose a folder outside it`);

  let dirs = FOLDERS;
  let kept: string[] = [];
  if (brand !== undefined) {
    if (!isFolderName(brand)) throw new Error(`'${brand}' is not a brand folder name`);
    const output = join("outputs", brand);
    const used = [...new Set(usedBy(from, output))].sort();
    const usedElsewhere = new Set(outputFolders(from).filter((o) => o !== output).flatMap((o) => usedBy(from, o)));
    kept = used.filter((a) => usedElsewhere.has(a));
    dirs = [join("brands", brand), output, ...used];
  }
  const files = dirs.flatMap((dir) => filesOf(from, dir));
  if (!files.length) throw new Error(brand === undefined ? `${from} holds nothing to move` : `${from} has no brand '${brand}'`);

  // A record is merged, never copied; one that cannot be read stays where it is.
  const records = new Map<string, RenderRecord>();
  for (const f of files.filter(isRecord)) {
    const record = readRecord(join(from, dirname(f)));
    if (record) records.set(dirname(f), record);
  }
  const content = files.filter((f) => !isRecord(f));

  // The same file already there (an animation copied with another brand) is no conflict.
  const there = (f: string): boolean => lstatSync(join(to, f), { throwIfNoEntry: false }) !== undefined;
  const conflicts = content.filter((f) => there(f) && !(statSync(join(to, f), { throwIfNoEntry: false })?.isFile() && sameFile(join(from, f), join(to, f))));
  if (conflicts.length) throw new Error(`nothing was moved: ${to} already has another version of\n${conflicts.map((f) => `  ${f}`).join("\n")}`);

  const made: string[] = [];
  try {
    for (const f of content) {
      const [source, target] = [join(from, f), join(to, f)];
      if (there(f)) continue;
      mkdirSync(dirname(target), { recursive: true });
      made.push(target);
      copyFileSync(source, target, constants.COPYFILE_EXCL);
      const { atime, mtime } = statSync(source);
      utimesSync(target, atime, mtime);
    }
    for (const f of content) if (!sameFile(join(from, f), join(to, f))) throw new Error(`${join(to, f)} is not the same as its source`);
    for (const [dir, record] of records) {
      const moved = [...record].filter(([file]) => existsSync(join(to, dir, file)));
      if (moved.length) await changeRecord(join(to, dir), (r) => moved.forEach(([file, entry]) => r.set(file, entry)));
    }
  } catch (e) {
    for (const target of made) rmSync(target, { force: true });
    throw new Error(`nothing was moved, ${from} is untouched: ${(e as Error).message}`, { cause: e });
  }

  const stays = (f: string): boolean => kept.some((a) => f.startsWith(a + sep));
  for (const f of [...content.filter((c) => !stays(c)), ...[...records.keys()].map((dir) => join(dir, RECORD_NAME))]) rmSync(join(from, f));
  for (const dir of dirs) pruneEmpty(from, dir);
  const animations = brand === undefined ? [] : dirs.slice(2).map((d) => relative("animations", d));
  return { from, to, files: content.length, animations, copiedAnimations: kept.map((d) => relative("animations", d)) };
}
