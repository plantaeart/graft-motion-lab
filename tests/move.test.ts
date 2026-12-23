import { chmodSync, existsSync, mkdirSync, readFileSync, readdirSync, symlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { fingerprint, RECORD_NAME } from "../core/record";
import { diskFiles, ROOT } from "../motionlab/home";
import { move } from "../motionlab/move";
import { readRecord } from "../motionlab/record-file";
import { makeHome, tempFolder, write } from "./support/home";

const all = (dir: string): string[] => (readdirSync(dir, { recursive: true, withFileTypes: true }).filter((e) => e.isFile()).map((e) => join(e.parentPath, e.name).slice(dir.length + 1)).sort());

describe("move a brand", () => {
  it("takes the brand, its renders with their record and its own animation; a shared animation is copied", async () => {
    const [from, to] = [await makeHome(), join(tempFolder(), "new home")];
    const moved = await move(from, to, "acme");
    expect(moved).toMatchObject({ animations: ["intro", "solo"], copiedAnimations: ["intro"] });
    expect(all(to)).toEqual([
      "animations/intro/scene.ts", "animations/solo/scene.ts",
      "brands/acme/assets/jingle.mp3", "brands/acme/assets/logo.png", "brands/acme/assets/logo.svg", "brands/acme/brand.json",
      "outputs/acme/Intro_square_30fps.mp4", "outputs/acme/Solo_square_30fps.gif", `outputs/acme/${RECORD_NAME}`,
    ]);
    expect(all(from)).toEqual([
      "animations/intro/scene.ts", "animations/plain/scene.ts", "brands/zen/brand.json",
      "outputs/Plain_square_30fps_draft.mp4", `outputs/${RECORD_NAME}`, "outputs/zen/Intro_square_30fps.mp4", `outputs/zen/${RECORD_NAME}`,
    ]);
    expect(existsSync(join(from, "brands/acme"))).toBe(false);
    // Nothing looks outdated in its new place.
    const { list, read } = diskFiles(to);
    for (const made of readRecord(join(to, "outputs/acme"))!.values()) expect(await fingerprint(list, read, "", made)).toBe(made.sources);
    // The next brand finds the animation it shares already there: the same file is no conflict.
    expect((await move(from, to, "zen")).copiedAnimations).toEqual([]);
    expect(existsSync(join(from, "animations/intro"))).toBe(false);
  });
  it("adds its entries to the record already there", async () => {
    const [from, to] = [await makeHome(), await makeHome()];
    await move(to, tempFolder(), "zen");
    write(to, { "outputs/acme/old.mp4": "x" });
    await move(from, to, "zen");
    expect([...readRecord(join(to, "outputs/zen"))!.keys()]).toEqual(["Intro_square_30fps.mp4"]);
    expect([...readRecord(join(to, "outputs/acme"))!.keys()]).toHaveLength(2);
  });
});

describe("move everything", () => {
  it("empties the home, briefs included, and leaves what is not its own", async () => {
    const [from, to] = [await makeHome(), tempFolder()];
    write(from, { "briefs/intro.md": "# Intro", "notes.txt": "mine" });
    const before = all(from);
    await move(from, to);
    expect(all(from)).toEqual(["notes.txt"]);
    expect(all(to)).toEqual(before.filter((f) => f !== "notes.txt"));
    expect(readRecord(join(to, "outputs"))!.size).toBe(1);
  });
});

describe("a move that must not happen", () => {
  it("lists every conflict and moves nothing", async () => {
    const [from, to] = [await makeHome(), tempFolder()];
    write(to, { "brands/acme/brand.json": "other", "outputs/acme/Intro_square_30fps.mp4": "other" });
    const [a, b] = [all(from), all(to)];
    await expect(move(from, to, "acme")).rejects.toThrow(/nothing was moved[\s\S]*brands\/acme\/brand\.json[\s\S]*outputs\/acme\/Intro_square_30fps\.mp4/);
    expect([all(from), all(to)]).toEqual([a, b]);
    expect(readFileSync(join(to, "brands/acme/brand.json"), "utf8")).toBe("other");
  });
  it("keeps the source, and cleans the target, when a copy fails", async () => {
    const [from, to] = [await makeHome(), tempFolder()];
    mkdirSync(join(to, "outputs"));
    chmodSync(join(to, "outputs"), 0o555);
    const before = all(from);
    await expect(move(from, to, "acme")).rejects.toThrow(/is untouched/);
    chmodSync(join(to, "outputs"), 0o755);
    expect(all(from)).toEqual(before);
    expect(all(to)).toEqual([]);
  });
  it("refuses the same folder, one inside the source, the Graft, a link and an unknown brand", async () => {
    const from = await makeHome();
    const link = join(tempFolder(), "same");
    symlinkSync(from, link);
    await expect(move(from, link)).rejects.toThrow(/same folder/);
    await expect(move(from, join(from, "outputs/new"))).rejects.toThrow(/is inside/);
    await expect(move(from, join(ROOT, "outputs"))).rejects.toThrow(/inside the Graft/);
    await expect(move(from, tempFolder(), "nope")).rejects.toThrow(/no brand 'nope'/);
    await expect(move(from, tempFolder(), "../acme")).rejects.toThrow(/not a brand folder name/);
    await expect(move(join(from, "gone"), tempFolder())).rejects.toThrow(/not a folder/);
    symlinkSync("/etc/hostname", join(from, "brands/acme/linked"));
    await expect(move(from, tempFolder(), "acme")).rejects.toThrow(/is a link/);
  });
  it("leaves a record that cannot be read in the source", async () => {
    const [from, to] = [await makeHome(), tempFolder()];
    writeFileSync(join(from, "outputs/acme", RECORD_NAME), "{ cut");
    await move(from, to, "acme");
    expect(all(join(from, "outputs/acme"))).toEqual([RECORD_NAME]);
    expect(all(join(to, "outputs/acme"))).toHaveLength(2);
  });
});
