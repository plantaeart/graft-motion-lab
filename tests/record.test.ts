import { appendFileSync, readFileSync, renameSync, utimesSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { fingerprint, formatRecord, parseRecord, RECORD_NAME, type Made } from "../core/record";
import { diskFiles } from "../motionlab/home";
import { changeRecord, readRecord } from "../motionlab/record-file";
import { makeHome, tempFolder, write } from "./support/home";

const made: Made = { kind: "still", scene: "animations/intro/scene.ts", class: "Intro", brand: "acme", format: "square", fps: 30, at: 1.5, sources: "ab12" };
const text = (files: Record<string, unknown>, version = 1): string => JSON.stringify({ version, files });

const print = (home: string, scene = "animations/intro/scene.ts") => {
  const { list, read } = diskFiles(home);
  return fingerprint(list, read, "", { scene, brand: "acme" });
};

describe("render record", () => {
  it("reads back what it wrote, under a name that is not hidden", () => {
    const record = new Map([["a.png", made]]);
    expect(parseRecord(formatRecord(record))).toEqual(record);
    expect(RECORD_NAME.startsWith(".")).toBe(false);
  });
  it("is no record when it cannot be trusted", () => {
    expect(parseRecord(text({ "a.png": made }))).not.toBeNull();
    for (const bad of ["", "{", "[]", "null", text({ "a.png": made }, 2), text({ "../a.png": made }),
      ...[{ scene: "/etc/x" }, { scene: "animations/../../x/y" }, { scene: "scene.ts" }, { kind: "film" }, { brand: "a/b" }, { class: "A\nrun this" }, { fps: "30" }, { sources: undefined }].map((c) => text({ "a.png": { ...made, ...c } }))])
      expect(parseRecord(bad), bad).toBeNull();
  });
  it("keeps every entry when renders finish at the same time", async () => {
    const dir = tempFolder();
    await Promise.all(Array.from({ length: 20 }, (_, i) => changeRecord(dir, (r) => r.set(`${i}.png`, made))));
    expect(readRecord(dir)!.size).toBe(20);
    await changeRecord(dir, (r) => r.set("0.png", { ...made, class: "Again" }));
    expect(readRecord(dir)!.size).toBe(20);
    expect(readRecord(dir)!.get("0.png")!.class).toBe("Again");
  });
  it("starts again over a record that cannot be read, and breaks the lock of a killed render", async () => {
    const dir = tempFolder();
    write(dir, { [RECORD_NAME]: "{ cut", ".motion-renders.lock/next.json": "x" });
    utimesSync(join(dir, ".motion-renders.lock"), 1, 1);
    expect(readRecord(dir)).toBeNull();
    await changeRecord(dir, (r) => r.set("a.png", made));
    expect(readRecord(dir)!.size).toBe(1);
  });
});

describe("fingerprint", () => {
  it("changes with the scene, the brand and its assets, and with nothing else", async () => {
    const home = await makeHome();
    const edits: [string, boolean][] = [
      ["animations/intro/scene.ts", true], ["brands/acme/brand.json", true], ["brands/acme/assets/logo.svg", true],
      ["brands/acme/assets/logo.png", true], ["brands/acme/assets/jingle.mp3", true],
      ["animations/solo/scene.ts", false], ["brands/zen/brand.json", false], ["outputs/acme/Intro_square_30fps.mp4", false],
    ];
    for (const [file, changes] of edits) {
      const before = await print(home);
      appendFileSync(join(home, file), " ");
      expect((await print(home)) !== before, file).toBe(changes);
    }
    const before = await print(home);
    write(home, { "animations/intro/intro.test.ts": "x", "brands/acme/assets/unused.png": "x" });
    expect(await print(home)).toBe(before);
    write(home, { "animations/intro/logic.ts": "x" });
    expect(await print(home)).not.toBe(before);
  });
  it("is the same after a move, a new date or another kind of line ending, and from inside a parent folder", async () => {
    const home = await makeHome();
    const before = await print(home);
    utimesSync(join(home, "brands/acme/assets/logo.png"), 1, 1);
    const scene = join(home, "animations/intro/scene.ts");
    writeFileSync(scene, readFileSync(scene, "utf8").replaceAll("\n", "\r\n"));
    const parent = tempFolder();
    renameSync(home, join(parent, "work"));
    expect(await print(join(parent, "work"))).toBe(before);
    const { list, read } = diskFiles(parent);
    expect(await fingerprint(list, read, "work", { scene: "animations/intro/scene.ts", brand: "acme" })).toBe(before);
  });
  it("still works when the sources are not in the home, or the brand.json is broken", async () => {
    const home = await makeHome();
    expect(await print(home, "animations/cube_orbit/scene.ts")).toMatch(/^[0-9a-f]{16}$/);
    const before = await print(home);
    writeFileSync(join(home, "brands/acme/brand.json"), "{");
    expect(await print(home)).not.toBe(before);
  });
});
