/** The render record on disk: one writer at a time, never a half-written file. */
import { mkdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { formatRecord, parseRecord, RECORD_NAME, type RenderRecord } from "../core/record";

const RETRY_MS = 20;
/** A change takes milliseconds: a lock this old was left by a process that was killed. */
const LOCK_STALE_MS = 10_000;

/** The record of an output folder; null when there is none, or none that can be read. */
export function readRecord(dir: string): RenderRecord | null {
  try {
    return parseRecord(readFileSync(join(dir, RECORD_NAME), "utf8"));
  } catch {
    return null;
  }
}

async function lock(path: string): Promise<void> {
  for (;;) {
    try {
      mkdirSync(path);
      return;
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code !== "EEXIST") throw e;
    }
    const held = statSync(path, { throwIfNoEntry: false });
    // shortcut: two waiters can break one stale lock at the same instant; use an OS file lock if that is ever seen.
    if (held && Date.now() - held.mtimeMs > LOCK_STALE_MS) rmSync(path, { recursive: true, force: true });
    else await new Promise((r) => setTimeout(r, RETRY_MS));
  }
}

/** Reads the record of `dir` again, changes it and writes it, while no other render can: entries of other files stay. */
export async function changeRecord(dir: string, change: (record: RenderRecord) => void): Promise<void> {
  const held = join(dir, ".motion-renders.lock");
  await lock(held);
  try {
    const record: RenderRecord = readRecord(dir) ?? new Map();
    change(record);
    const temp = join(held, "next.json");
    writeFileSync(temp, formatRecord(record));
    renameSync(temp, join(dir, RECORD_NAME));
  } finally {
    rmSync(held, { recursive: true, force: true });
  }
}
