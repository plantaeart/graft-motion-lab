/** Reading a folder the same way in the browser (`afe.files`, a chat's files) and in the CLI (the disk). Paths are relative, with `/`. */

export type Entry = { name: string; kind: string; size: number; mtime: number };
/** The entries of a folder; rejects with `status` 404 when it is not there. */
export type List = (path: string) => Promise<Entry[]>;
/** The text of a file. */
export type Read = (path: string) => Promise<string>;
export type Found = { path: string; name: string; size: number; mtime: number };

export const join = (...parts: string[]): string => parts.filter(Boolean).join("/");
export const basename = (path: string): string => path.slice(path.lastIndexOf("/") + 1);
export const dirname = (path: string): string => (path.includes("/") ? path.slice(0, path.lastIndexOf("/")) : "");

/** The HTTP status of a failed `afe.files` call (AFE's rejection carries `status`), as text. */
export const statusOf = (err: unknown): string => String((err as { status?: unknown } | null)?.status ?? "");

/** Hidden files and what AFE never lists: skipped everywhere, so both sides see the same files. */
export const skipped = (name: string): boolean => name.startsWith(".") || name === "node_modules";

const byName = (a: Entry, b: Entry): number => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0);

/** The entries of a folder in name order, none when it is not there. */
export async function entriesOf(list: List, path: string): Promise<Entry[]> {
  try {
    return (await list(path)).filter((e) => !skipped(e.name)).sort(byName);
  } catch (err) {
    if (statusOf(err) === "404") return [];
    throw err;
  }
}

/** The files below `dir`, `depth` folder levels down, at most `limit`; `truncated` when something was left out. */
export async function walk(list: List, dir: string, { depth, limit }: { depth: number; limit: number }): Promise<{ files: Found[]; truncated: boolean }> {
  const files: Found[] = [];
  let truncated = false;
  const visit = async (path: string, left: number): Promise<void> => {
    for (const e of await entriesOf(list, path)) {
      const full = join(path, e.name);
      if (e.kind === "folder") {
        if (left > 0) await visit(full, left - 1);
        else truncated = true;
      } else if (files.length < limit) files.push({ path: full, name: e.name, size: e.size, mtime: e.mtime });
      else truncated = true;
    }
  };
  await visit(dir, depth);
  return { files, truncated };
}

/** A plain relative path of one file, else null. */
export function cleanPath(value: unknown): string | null {
  // eslint-disable-next-line no-control-regex -- a control character in a path would break the message it is quoted in
  if (typeof value !== "string" || !value || value.length > 500 || /[\0-\x1f\\]/.test(value)) return null;
  return value.split("/").some((p) => p === "" || p === "." || p === "..") ? null : value;
}

/** A brand's or an animation's folder name: one visible path segment. */
export const isFolderName = (value: unknown): value is string =>
  cleanPath(value) !== null && !(value as string).includes("/") && !skipped(value as string);
