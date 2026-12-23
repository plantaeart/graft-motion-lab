/** Where the Creations module looks: the folders the user granted, the Dev chat's project and the private files of chats. */
import { findHomes } from "./creations.ts";
import { cleanPath, entriesOf, join, statusOf, type Entry, type List, type Read } from "./files.ts";

export type T = (key: string, values?: Record<string, string | number>) => string;
/** A file of a chat: `path` whole, `name` below the chat's folder. */
export type ChatFile = { path: string; name: string; size: number; mtime: number; chat?: string };
export type Root = { id: string; label: string; mode: string; folder?: string; path?: string };
/** The part of `AfeContext` used here. */
export type Afe = {
  t: T;
  locale: () => string;
  outputs: (chatId?: string) => Promise<ChatFile[]>;
  fileUrl: (path: string) => string;
  files: {
    roots: () => Promise<Root[]>;
    list: (root: string, path: string) => Promise<Entry[]>;
    read: (root: string, path: string) => Promise<string>;
    url: (root: string, path: string) => string;
  };
};

/** Files read one way whatever holds them. `root`: the id to delete with, only on a folder granted read-write. */
export type Source = { list: List; read: Read; url: (path: string) => string; root?: string; /** The whole path of a file, or what the assistant calls it. */ full: (path: string) => string };
export type Place = Source & { key: string; kind: "folder" | "project" | "private"; label: string; home: string; chatId?: string };

export function rootSource(afe: Afe, root: Root): Source {
  const sep = root.path && !root.path.includes("/") ? "\\" : "/";
  return {
    list: (path) => afe.files.list(root.id, path),
    read: (path) => afe.files.read(root.id, path),
    url: (path) => afe.files.url(root.id, path),
    ...(root.mode === "read-write" && root.id !== "chat" ? { root: root.id } : {}),
    full: (path) => [root.id === "chat" ? "workspace" : (root.path ?? root.label).replace(/[\\/]$/, ""), ...path.split("/").filter(Boolean)].join(sep),
  };
}

const gone = (path: string): Error => Object.assign(new Error(path), { status: 404 });

/** The files the assistant made in one chat, as a folder that can be listed. */
export function chatSource(afe: Afe, files: ChatFile[]): Source {
  const paths = new Map<string, string>();
  const folders = new Map<string, Map<string, Entry>>([["", new Map()]]);
  for (const f of files) {
    const name = f.name.replaceAll("\\", "/");
    paths.set(name, f.path);
    const parts = name.split("/");
    parts.forEach((part, i) => {
      const dir = parts.slice(0, i).join("/");
      const file = i === parts.length - 1;
      if (!folders.has(dir)) folders.set(dir, new Map());
      folders.get(dir)!.set(part, { name: part, kind: file ? "file" : "folder", size: file ? f.size : 0, mtime: f.mtime });
    });
  }
  const first = files[0];
  return {
    list: async (path) => {
      const entries = folders.get(path);
      if (!entries) throw gone(path);
      return [...entries.values()];
    },
    read: async (path) => {
      const file = paths.get(path);
      if (file === undefined) throw gone(path);
      const answer = await fetch(afe.fileUrl(file));
      if (!answer.ok) throw Object.assign(new Error(path), { status: answer.status });
      return answer.text();
    },
    url: (path) => afe.fileUrl(paths.get(path) ?? path),
    full: (path) => (first ? first.path.slice(0, first.path.length - first.name.length) : "") + path,
  };
}

/** A readable reason for a failed call. */
export function errorText(err: unknown, t: T): string {
  const status = statusOf(err);
  if (["403", "404", "413", "503"].includes(status)) return t(`motion.error.${status}`);
  return t("motion.error.other", { message: err instanceof Error ? err.message : String(err) });
}

export const isGranted = (root: Root): boolean => root.id !== "own" && root.id !== "chat";
const folderName = (root: Root): string => root.folder ?? root.label;

/** `problems`: one line per place that could not be read, the others still show; `without`: granted folders with no home. */
export type Places = { places: Place[]; problems: string[]; without: string[] };

/** The page (`tool` false): granted folders, then every chat's private creations. The Toolbox: the project, the open chat's, then the folders. */
export async function findPlaces(afe: Afe, { tool, chatId }: { tool: boolean; chatId?: string }): Promise<Places> {
  const problems: string[] = [];
  const without: string[] = [];

  const ofRoot = async (root: Root): Promise<Place[]> => {
    const source = rootSource(afe, root);
    const name = root.id === "chat" ? afe.t("motion.place.project") : folderName(root);
    try {
      const homes = await findHomes(source.list);
      if (!homes.length && isGranted(root)) without.push(name);
      return homes.map((home) => ({ ...source, key: `${root.id}:${home}`, kind: root.id === "chat" ? "project" : "folder", label: [name, ...home.split("/").filter(Boolean)].join(" / "), home }));
    } catch (err) {
      problems.push(statusOf(err) === "404" ? afe.t("motion.place.gone", { folder: name }) : `${name}: ${errorText(err, afe.t)}`);
      return [];
    }
  };

  const ofChat = async (id: string, files: ChatFile[], complete: boolean): Promise<Place[]> => {
    let source = chatSource(afe, files);
    const homes = await findHomes(source.list);
    // The list of every chat stops at the newest files: a chat that counts is read whole.
    if (homes.length && !complete) source = chatSource(afe, await afe.outputs(id));
    return Promise.all(homes.map(async (home) => ({ ...source, key: `private:${id}:${home}`, kind: "private" as const, chatId: id, home, label: tool ? afe.t("motion.place.thisChat") : await privateLabel(source, home, files) })));
  };
  // A module is not told the names of the chats: the brands and the day tell which one it is.
  const privateLabel = async (source: Source, home: string, files: ChatFile[]): Promise<string> => {
    const brands = (await entriesOf(source.list, join(home, "brands"))).map((e) => e.name);
    const date = new Intl.DateTimeFormat(afe.locale(), { dateStyle: "medium" }).format(Math.max(...files.map((f) => f.mtime)));
    return brands.length ? afe.t("motion.place.privateOf", { brands: brands.slice(0, 3).join(", ") + (brands.length > 3 ? "…" : ""), date }) : afe.t("motion.place.private", { date });
  };
  const privates = async (): Promise<Place[]> => {
    if (tool && !chatId) return [];
    try {
      const files = await afe.outputs(tool ? chatId : undefined);
      if (tool) return await ofChat(chatId!, files, true);
      const chats = Map.groupBy(files.filter((f) => f.chat), (f) => f.chat!);
      return (await Promise.all([...chats].map(([id, own]) => ofChat(id, own, false)))).flat();
    } catch (err) {
      problems.push(`${afe.t("motion.place.chats")}: ${errorText(err, afe.t)}`);
      return [];
    }
  };

  const roots = await afe.files.roots();
  const [project, granted, own] = await Promise.all([
    Promise.all(roots.filter((r) => tool && r.id === "chat").map(ofRoot)),
    Promise.all(roots.filter(isGranted).map(ofRoot)),
    privates(),
  ]);
  const places = tool ? [...project.flat(), ...own, ...granted.flat()] : [...granted.flat(), ...own];
  // Two places of one name get a number.
  const names = places.map((p) => p.label);
  return {
    places: places.map((p, i) => (names.filter((n) => n === p.label).length > 1 ? { ...p, label: `${p.label} (${names.slice(0, i + 1).filter((n) => n === p.label).length})` } : p)),
    problems,
    without,
  };
}

/** AFE's name for a linked folder in `afe-context/`. */
const linkName = (name: string): string => name.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-+|-+$/g, "");

/**
 * The files a chat path (as the assistant writes it) may be in: `workspace/...` the project, `afe-context/<name>/...` a
 * granted folder (the one of that name first), anything else the chat's own files. Null: not a path of a chat.
 */
export async function sourcesOfPath(afe: Afe, value: unknown, chatId: string | undefined): Promise<{ path: string; sources: Source[] } | null> {
  const path = cleanPath(value);
  if (path === null) return null;
  const [top, second, ...rest] = path.split("/");
  if (top === "workspace") return { path: join(second ?? "", ...rest), sources: (await afe.files.roots()).filter((r) => r.id === "chat").map((r) => rootSource(afe, r)) };
  if (top === "afe-context") {
    const named = (r: Root): boolean => linkName(folderName(r)) === second;
    const roots = (await afe.files.roots()).filter(isGranted);
    return { path: join(...rest), sources: [...roots.filter(named), ...roots.filter((r) => !named(r))].map((r) => rootSource(afe, r)) };
  }
  return { path, sources: chatId ? [chatSource(afe, await afe.outputs(chatId))] : [] };
}
