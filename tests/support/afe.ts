/** A fake `afe` over real folders: granted roots, the chat's project and the files of chats; English texts from the real catalogue. */
import { existsSync, readdirSync, readFileSync, rmSync, statSync } from "node:fs";
import { join } from "node:path";
import en from "../../ui/locales/en.json";
import type { ChatFile, Root } from "../../core/places";
import { diskFiles } from "../../motionlab/home";

/** The ICU subset the catalogue uses. */
export function text(key: string, values: Record<string, string | number> = {}): string {
  const found = key.split(".").reduce<unknown>((o, k) => (o as Record<string, unknown> | undefined)?.[k], en);
  if (typeof found !== "string") return key;
  return found
    .replace(/\{(\w+), plural, one \{([^}]*)\} other \{([^}]*)\}\}/g, (_, name: string, one: string, other: string) => (Number(values[name]) === 1 ? one : other).replace("#", String(values[name])))
    .replace(/\{(\w+)\}/g, (_, name: string) => String(values[name] ?? ""));
}

export type Sent = { text: string; note?: string };
type FakeRoot = { path: string; mode?: string; label?: string; folder?: string; fail?: number };
type Reaction = { trigger: string; seq: number } | null;

export function fakeAfe(o: { roots?: Record<string, FakeRoot>; chats?: Record<string, string>; chatId?: string; request?: () => void; moveFiles?: (options: object) => Promise<{ moved: boolean }>; reaction?: () => Reaction } = {}) {
  const roots = o.roots ?? {};
  const chats = o.chats ?? {};
  const asked: Sent[] = [];
  const removed: string[] = [];
  const toasts: string[] = [];
  const disk = (id: string) => {
    const root = roots[id];
    const status = root ? root.fail : 404;
    if (status) throw Object.assign(new Error(`Request failed (${status})`), { status });
    return diskFiles(root!.path);
  };
  const filesOf = (chat: string): ChatFile[] =>
    existsSync(chats[chat]!)
      ? readdirSync(chats[chat]!, { recursive: true, encoding: "utf8" }).flatMap((name) => {
          const path = join(chats[chat]!, name);
          const s = statSync(path);
          return s.isFile() ? [{ path, name, size: s.size, mtime: s.mtimeMs, chat }] : [];
        })
      : [];
  const afe = {
    t: text,
    locale: () => "en",
    chatId: () => o.chatId,
    toast: (message: string) => void toasts.push(message),
    mascot: () => ({ reaction: o.reaction?.() ?? null }),
    confirmSend: async (message: string, options?: { note?: string }) => {
      asked.push({ text: message, note: options?.note });
      return { sent: true, chatId: "c" };
    },
    ...(o.moveFiles ? { moveFiles: o.moveFiles } : {}),
    fileUrl: (path: string) => `/chat-file?path=${encodeURIComponent(path)}`,
    outputs: async (chat?: string) => (chat ? [chat] : Object.keys(chats)).flatMap(filesOf),
    files: {
      roots: async (): Promise<Root[]> => [
        { id: "own", label: "Own", mode: "read-write" },
        ...Object.entries(roots).map(([id, r]) => (id === "chat" ? { id, label: "Chat folder", mode: "read" } : { id, label: r.label ?? "Creations", mode: r.mode ?? "read-write", folder: r.folder ?? id, path: r.path })),
      ],
      list: async (id: string, path: string) => disk(id).list(path),
      read: async (id: string, path: string) => disk(id).read(path),
      url: (id: string, path: string) => `/files/${id}/${path}`,
      request: async () => void o.request?.(),
      remove: async (id: string, path: string) => {
        disk(id);
        removed.push(path);
        rmSync(join(roots[id]!.path, path));
      },
    },
  };
  return { afe, asked, removed, toasts, roots };
}

/** What the browser answers for `afe.fileUrl`. */
export const fetchChatFile = async (url: string): Promise<{ ok: boolean; status: number; text: () => Promise<string> }> => {
  const path = decodeURIComponent(url.split("path=")[1] ?? "");
  return existsSync(path) ? { ok: true, status: 200, text: async () => readFileSync(path, "utf8") } : { ok: false, status: 404, text: async () => "" };
};
