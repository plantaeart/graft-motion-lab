import { appendFileSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { findHomes, grouped, isDraft, loadCreation, loadHome } from "../core/creations";
import { findPlaces, sourcesOfPath } from "../core/places";
import { actionMessage, moveMessage } from "../core/prompts";
import { diskFiles } from "../motionlab/home";
import en from "../ui/locales/en.json";
import fr from "../ui/locales/fr.json";
import { fakeAfe, fetchChatFile, text } from "./support/afe";
import { makeHome, render, tempFolder, write } from "./support/home";

beforeEach(() => void vi.stubGlobal("fetch", fetchChatFile));
afterEach(() => void vi.unstubAllGlobals());

const homesIn = (dir: string) => findHomes(diskFiles(dir).list);
const load = (dir: string) => {
  const { list, read } = diskFiles(dir);
  return loadHome(list, read, "");
};

describe("finding homes", () => {
  it("finds the folder itself, and homes up to three folders down, as AFE leaves them when it moves a chat's files", async () => {
    expect(await homesIn(await makeHome())).toEqual([""]);
    const parent = tempFolder();
    await makeHome(join(parent, "My chat/motion"));
    await render(join(parent, "Other/x/motion"), "outputs/Plain.mp4", { scene: "animations/cube_orbit/scene.ts" });
    write(parent, { "a/b/c/d/brands/acme/brand.json": "{}", ".hidden/brands/a/brand.json": "{}", "node_modules/m/animations/a/scene.ts": "" });
    expect(await homesIn(parent)).toEqual(["My chat/motion", "Other/x/motion"]);
  });
  it("knows an empty home by its three folders, and does not take another project for one", async () => {
    const dir = tempFolder();
    for (const name of ["new/brands", "new/animations", "new/outputs"]) mkdirSync(join(dir, name), { recursive: true });
    write(dir, { "site/outputs/report.pdf": "x", "site/animations/fade.css": "x", "game/brands/readme.md": "x" });
    expect(await homesIn(dir)).toEqual(["new"]);
  });
});

describe("loading a home", () => {
  it("lists brands by name and renders with their brand, record and state", async () => {
    const home = await makeHome();
    write(home, { "outputs/acme/notes.txt": "x", "brands/bad/brand.json": "{" });
    const before = await load(home);
    expect(before.brands.map((b) => [b.name, b.broken])).toEqual([["Acme", false], ["bad", true], ["Zen", false]]);
    expect(before.creations.map((c) => [c.name, c.brand, c.group, c.outdated]).sort()).toEqual([
      ["Intro_square_30fps.mp4", "acme", "videos", false], ["Intro_square_30fps.mp4", "zen", "videos", false],
      ["Plain_square_30fps_draft.mp4", null, "videos", false], ["Solo_square_30fps.gif", "acme", "animated", false],
    ]);
    appendFileSync(join(home, "brands/acme/brand.json"), " ");
    expect((await load(home)).creations.filter((c) => c.outdated).map((c) => c.brand)).toEqual(["acme", "acme"]);
  });
  it("shows files with no record, or one that cannot be read, and never calls them outdated", async () => {
    const home = await makeHome();
    writeFileSync(join(home, "outputs/acme/motion-renders.json"), "{ cut");
    appendFileSync(join(home, "animations/intro/scene.ts"), "//");
    const { creations } = await load(home);
    expect(creations.filter((c) => c.brand === "acme").map((c) => [c.made, c.outdated])).toEqual([[null, false], [null, false]]);
    expect(creations.find((c) => c.brand === "zen")!.outdated).toBe(true);
  });
  it("loads one render by its path inside a parent folder", async () => {
    const parent = tempFolder();
    await makeHome(join(parent, "outputs/motion"));
    const { list, read } = diskFiles(parent);
    const found = await loadCreation(list, read, "outputs/motion/outputs/acme/Solo_square_30fps.gif");
    expect(found).toMatchObject({ home: "outputs/motion", creation: { brand: "acme", outdated: false, made: { class: "Solo" } } });
    expect(await loadCreation(list, read, "outputs/motion/outputs/acme/none.gif")).toBeNull();
  });
});

describe("grouping and filters", () => {
  it("tells drafts and review pictures from finished files", () => {
    for (const name of ["A_square_30fps_draft.mp4", "A_vertical_60fps_contact.png", "A_vertical_60fps_1.0s.png", "A_vertical_60fps_2s.png", "A_spectrogram.png"]) expect(isDraft(name), name).toBe(true);
    for (const name of ["A_vertical_60fps.png", "Draft_square_30fps.mp4", "A_vertical_60fps_sound.mp4", "A.wav"]) expect(isDraft(name), name).toBe(false);
  });
  it("groups by type and filters by brand, no brand and drafts", async () => {
    const { creations } = await load(await makeHome());
    const names = (...args: [Parameters<typeof grouped>[1], boolean]) => grouped(creations, ...args).map((g) => [g.id, g.creations.length]);
    expect(names("all", false)).toEqual([["videos", 2], ["animated", 1]]);
    expect(names("all", true)).toEqual([["videos", 3], ["animated", 1]]);
    expect(names({ brand: "zen" }, false)).toEqual([["videos", 1]]);
    expect(names({ brand: null }, false)).toEqual([]);
    expect(names({ brand: null }, true)).toEqual([["videos", 1]]);
  });
});

describe("places", () => {
  it("lists granted folders then the private creations of every chat, named by brand and day", async () => {
    const [folder, chat, other] = [tempFolder(), tempFolder(), tempFolder()];
    await makeHome(join(folder, "Launch/motion"));
    await makeHome(join(chat, "outputs/motion"));
    write(other, { "outputs/report.txt": "x" });
    const { afe } = fakeAfe({ roots: { chat: { path: folder }, work: { path: folder } }, chats: { c1: chat, c2: other } });
    const { places } = await findPlaces(afe, { tool: false });
    expect(places.map((p) => [p.kind, p.home])).toEqual([["folder", "Launch/motion"], ["private", "outputs/motion"]]);
    expect(places[0]!.label).toBe("work / Launch / motion");
    expect(places[1]!.label).toMatch(/^Private to a chat: acme, zen \(.*20\d\d\)$/);
    expect(places[1]!.root).toBeUndefined();
    expect(places[1]!.full("outputs/motion")).toBe(join(chat, "outputs/motion"));
    const { creations } = await loadHome(places[1]!.list, places[1]!.read, places[1]!.home);
    expect(creations).toHaveLength(4);
    expect(creations.every((c) => c.made && !c.outdated)).toBe(true);
  });
  it("gives a chat's tool its project first, then its own private creations only, then the folders", async () => {
    const [project, folder, chat, other] = [await makeHome(), await makeHome(), tempFolder(), tempFolder()];
    await makeHome(join(chat, "outputs/motion"));
    await makeHome(join(other, "outputs/motion"));
    const { afe } = fakeAfe({ roots: { chat: { path: project }, work: { path: folder, mode: "read" } }, chats: { c1: chat, c2: other } });
    const { places } = await findPlaces(afe, { tool: true, chatId: "c1" });
    expect(places.map((p) => [p.kind, p.label, p.root])).toEqual([["project", "This project", undefined], ["private", "This chat (private)", undefined], ["folder", "work", undefined]]);
    expect((await findPlaces(afe, { tool: true })).places.map((p) => p.kind)).toEqual(["project", "folder"]);
  });
  it("keeps the others when a folder is offline or gone, and names the ones with no creations", async () => {
    const home = await makeHome();
    const { afe } = fakeAfe({ roots: { ok: { path: home }, far: { path: home, fail: 503 }, gone: { path: "/none", fail: 404 }, empty: { path: tempFolder() } } });
    const found = await findPlaces(afe, { tool: false });
    expect(found.places.map((p) => [p.label, p.root])).toEqual([["ok", "ok"]]);
    expect(found.problems.join("\n")).toMatch(/far: .*offline[\s\S]*The folder gone is not there/);
    expect(found.without).toEqual(["empty"]);
  });
  it("finds the file a chat path means: the chat's own, the project's, or a linked folder's", async () => {
    const [project, folder, chat] = [await makeHome(), await makeHome(), tempFolder()];
    await makeHome(join(chat, "outputs/motion"));
    const { afe } = fakeAfe({ roots: { chat: { path: project }, zed: { path: tempFolder() }, work: { path: folder, folder: "My Work" } }, chats: { c1: chat } });
    const urlOf = async (path: string) => {
      const at = await sourcesOfPath(afe, path, "c1");
      return at && [at.path, at.sources[0]?.url(at.path)];
    };
    expect(await urlOf("workspace/outputs/a.mp4")).toEqual(["outputs/a.mp4", "/files/chat/outputs/a.mp4"]);
    expect(await urlOf("afe-context/my-work/outputs/a.mp4")).toEqual(["outputs/a.mp4", "/files/work/outputs/a.mp4"]);
    const own = "outputs/motion/outputs/acme/Solo_square_30fps.gif";
    expect(await urlOf(own)).toEqual([own, `/chat-file?path=${encodeURIComponent(join(chat, own))}`]);
    for (const bad of ["../x.mp4", "/etc/passwd", "a//b", "", 7, null, "a\nb"]) expect(await sourcesOfPath(afe, bad, "c1")).toBeNull();
  });
});

describe("messages", () => {
  const where = { full: (path: string) => `/w/${path}` };
  it("asks in a clean sentence, with the home, the scene and the options in the note", async () => {
    const parent = tempFolder();
    await makeHome(join(parent, "motion"));
    const { list, read } = diskFiles(parent);
    const { creation } = (await loadCreation(list, read, "motion/outputs/acme/Solo_square_30fps.gif"))!;
    const { text: sentence, note } = actionMessage(text, "again", creation, where, "motion");
    expect(sentence).toBe("Render Solo_square_30fps.gif again.");
    for (const part of ["Home: /w/motion", "File: outputs/acme/Solo_square_30fps.gif", "Scene: animations/solo/scene.ts, class Solo", "kind gif, --brand acme, --format square, --fps 30"]) expect(note).toContain(part);
    expect(actionMessage(text, "change", { ...creation, made: null }, where, "motion").note).toContain("No render record");
  });
  it("asks to move one brand or everything with just move, and for a folder when none is linked", () => {
    const brand = moveMessage(text, { slug: "acme", name: "Acme" }, where, "outputs/motion");
    expect(brand.text).not.toMatch(/\/|just/);
    expect(brand.note).toMatch(/Home: \/w\/outputs\/motion[\s\S]*just move <this home> <new home> acme[\s\S]*ask me to link one/);
    expect(moveMessage(text, null, where, "outputs/motion").note).toMatch(/<new home>\n/);
  });
  it("never makes a note AFE refuses", () => {
    expect(moveMessage(text, null, { full: () => "x".repeat(4000) }, "").note.length).toBe(2000);
  });
});

describe("texts", () => {
  const keys = (o: object, at = ""): string[] => Object.entries(o).flatMap(([k, v]) => (typeof v === "string" ? [`${at}${k} ${(v.match(/\{\w+/g) ?? []).sort().join()}`] : keys(v as object, `${at}${k}.`)));
  it("are the same in every language, with the same values", () => expect(keys(fr)).toEqual(keys(en)));
});

it("a home whose folder vanished while it was open is empty, not an exception", async () => {
  const home = await makeHome();
  rmSync(home, { recursive: true });
  expect(await load(home)).toEqual({ brands: [], creations: [], truncated: false });
});
