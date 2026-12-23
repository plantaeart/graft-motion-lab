import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, symlinkSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { parseRecord } from "../core/record";
import { findBrand, findRender, findScene, openHome, ROOT } from "../motionlab/home";
import { graftImport } from "../motionlab/home-imports";
import { makeHome, tempFolder, write } from "./support/home";

const HOW = /--home <folder> \(or MOTION_HOME=<folder>\)/;

const run = (home: string | undefined, args: string[], cwd = ROOT) =>
  spawnSync("bun", ["run", join(ROOT, "motionlab/cli.ts"), ...args], { encoding: "utf8", cwd, env: { ...process.env, MOTION_CWD: "", MOTION_HOME: home ?? "" } });

describe("without a home", () => {
  const none = openHome(undefined, true);
  it("finds the tracked examples only", () => {
    expect(findScene(none, "animations/cube_orbit/scene.ts").rel).toBe("animations/cube_orbit/scene.ts");
    expect(findBrand(none, "example")).toBe(join(ROOT, "brands/example"));
    expect(() => findBrand(none, "acme")).toThrow(HOW);
    expect(() => findScene(none, "animations/mine/scene.ts")).toThrow(HOW);
    expect(() => findScene(none, "motionlab/scene.ts")).toThrow(HOW);
  });
  it("refuses a file of the user's, even one that exists", async () => {
    const home = await makeHome();
    expect(() => findScene(none, join(home, "animations/intro/scene.ts"))).toThrow(HOW);
    expect(() => findRender(none, join(home, "outputs/acme/Intro_square_30fps.mp4"))).toThrow(HOW);
  });
});

describe("a home", () => {
  it("is the real folder behind a link, and gets its missing folders when a command writes", () => {
    const real = tempFolder();
    const link = join(tempFolder(), "link");
    symlinkSync(real, link);
    expect(openHome(link, false).dir).toBe(real);
    expect(existsSync(join(real, "outputs"))).toBe(false);
    openHome(link, true);
    for (const name of ["brands", "animations", "outputs"]) expect(existsSync(join(real, name))).toBe(true);
  });
  it("is made when a command writes, refused when it only reads", () => {
    const dir = join(tempFolder(), "outputs/motion");
    expect(() => openHome(dir, false)).toThrow(/does not exist/);
    expect(existsSync(dir)).toBe(false);
    expect(openHome(dir, true)).toEqual({ dir, own: true });
  });
  it("is never in the Graft, through a link either, nor a file", () => {
    expect(() => openHome(join(ROOT, "outputs"), true)).toThrow(/inside the Graft/);
    const link = join(tempFolder(), "graft");
    symlinkSync(ROOT, link);
    expect(() => openHome(join(link, "work"), true)).toThrow(/inside the Graft/);
    expect(existsSync(join(ROOT, "work"))).toBe(false);
    const dir = tempFolder();
    write(dir, { file: "x" });
    expect(() => openHome(join(dir, "file"), true)).toThrow(/not a folder/);
  });
  it("gives its own scenes and brands first, then the examples, and refuses the rest", async () => {
    const dir = await makeHome();
    const home = openHome(dir, false);
    expect(findScene(home, "animations/intro/scene.ts")).toEqual({ base: dir, rel: "animations/intro/scene.ts", file: join(dir, "animations/intro/scene.ts") });
    expect(findScene(home, join(dir, "animations/intro/scene.ts")).rel).toBe("animations/intro/scene.ts");
    expect(findScene(home, "animations/hello_vibrant/scene.ts").base).toBe(ROOT);
    expect(findBrand(home, "acme")).toBe(join(dir, "brands/acme"));
    expect(findBrand(home, "example")).toBe(join(ROOT, "brands/example"));
    expect(() => findBrand(home, "../acme")).toThrow(/not a brand folder name/);
    expect(() => findBrand(home, "nope")).toThrow(/not found/);
    const other = await makeHome();
    expect(() => findScene(home, join(other, "animations/intro/scene.ts"))).toThrow(/outside the home/);
    write(dir, { "loose.ts": "x" });
    expect(() => findScene(home, "loose.ts")).toThrow(/scenes live in/);
    expect(() => findRender(home, "brands/acme/assets/logo.png")).toThrow(/outside/);
  });
});

describe("imports of a home", () => {
  const home = "/w/my home";
  it("answers the library and the packages from the Graft, and leaves the home's own files alone", () => {
    const scene = `${home}/animations/a/scene.ts`;
    expect(graftImport(home, "../../motionlab/fx", scene)).toBe(`${ROOT}/motionlab/fx`);
    expect(graftImport(home, "pixi.js", scene)).toBe("pixi.js");
    expect(graftImport(home, "./logic", scene)).toBeNull();
    expect(graftImport(home, "../../motionlab/fx", "/elsewhere/animations/a/scene.ts")).toBeNull();
  });
});

describe("the CLI with a home", () => {
  it("scaffolds only in a home, and never over an animation", () => {
    const home = tempFolder();
    expect(run(undefined, ["new", "intro"]).stderr).toMatch(HOW);
    expect(existsSync(join(ROOT, "animations/intro"))).toBe(false);
    expect(run(undefined, ["new", "Logo Pop", "--home", home]).status).toBe(0);
    expect(existsSync(join(home, "animations/logo_pop/scene.ts"))).toBe(true);
    expect(run(home, ["new", "Logo Pop"]).stderr).toMatch(/already exists/);
  });
  it("renders a sound.ts of the home that imports the library through logic.ts, and records it", () => {
    const home = tempFolder();
    write(home, {
      "animations/beep/logic.ts": 'import { beat } from "../../motionlab/timing";\nexport const DURATION = beat(120, 1);\n',
      "animations/beep/sound.ts": 'import { dbToGain, type AudioTrack } from "../../motionlab/audio";\nimport { DURATION } from "./logic";\nexport const TRACKS = { Beep: (): AudioTrack => ({ duration: DURATION, events: [{ sfx: "click", t: 0, gain: dbToGain(-6) }] }) };\n',
    });
    // A relative path is the caller's.
    mkdirSync(join(home, "sub"));
    const r = run(undefined, ["audio", "animations/beep/sound.ts", "Beep", "--home", ".."], join(home, "sub"));
    expect(r.stderr).toBe("");
    expect(existsSync(join(home, "outputs/Beep.wav"))).toBe(true);
    expect(parseRecord(readFileSync(join(home, "outputs/motion-renders.json"), "utf8"))!.get("Beep.wav")).toMatchObject({ kind: "audio", scene: "animations/beep/sound.ts", class: "Beep" });
  });
  it("plans a brand kit into the home and writes nothing on a dry run", async () => {
    const home = await makeHome();
    const r = run(home, ["brand", "acme", "animations/intro/scene.ts", "--dry-run"]);
    expect(r.stdout).toContain(`-> ${home}/outputs/acme/Intro_square_30fps.mp4`);
    const missing = join(tempFolder(), "none");
    expect(run(missing, ["render", "animations/cube_orbit/scene.ts", "--dry-run"]).status).not.toBe(0);
    expect(existsSync(missing)).toBe(false);
  });
});
