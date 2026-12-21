import { describe, expect, it } from "vitest";
import { makeSpec } from "../motionlab/formats";
import { buildFfmpegArgs, buildGifArgs, buildWebpArgs, effectiveSpec, listScenes, outputName, parseArgs, shrinkEncoding, toSnake, toCamel } from "../motionlab/render";

describe("render planning", () => {
  it("draft halves resolution and caps fps at 30", () => {
    const s = effectiveSpec(makeSpec({ format: "horizontal", fps: 120 }), true);
    expect([s.width, s.height, s.fps]).toEqual([960, 540, 30]);
    const keep = effectiveSpec(makeSpec({ fps: 24 }), true);
    expect(keep.fps).toBe(24);
    expect(effectiveSpec(makeSpec({ fps: 120 }), false).fps).toBe(120);
  });
  it("names outputs", () => {
    expect(outputName("Hello", makeSpec({ format: "vertical", fps: 60 }), false)).toBe("Hello_vertical_60fps");
    expect(outputName("Hello", makeSpec({ format: "vertical", fps: 30 }), true)).toBe("Hello_vertical_30fps_draft");
  });
  it("ffmpeg reads png frames from stdin at the right fps", () => {
    const a = buildFfmpegArgs(60, "out.mp4");
    expect(a.join(" ")).toContain("-f image2pipe -framerate 60");
    expect(a).toContain("yuv420p");
    expect(a.slice(-1)[0]).toBe("out.mp4");
  });
  it("lists exported scene classes", () => {
    const src = "export class A extends X {}\nclass Hidden {}\nexport class B_2 implements Scene {}";
    expect(listScenes(src)).toEqual(["A", "B_2"]);
  });
  it("names", () => {
    expect(toSnake("CubeOrbit")).toBe("cube_orbit");
    expect(toCamel("cube_orbit")).toBe("CubeOrbit");
  });
  it("rejects unknown flags (typos must not silently render defaults)", () => {
    expect(() => parseArgs(["f.ts", "--fsp", "120"])).toThrow(/unknown flag --fsp/);
    expect(() => parseArgs(["--fps"])).toThrow(/needs a value/);
  });
  it("parses cli flags", () => {
    const a = parseArgs(["animations/x/scene.ts", "X", "--format", "all", "--fps", "30,60", "--draft", "--still"]);
    expect(a.positionals).toEqual(["animations/x/scene.ts", "X"]);
    expect(a.flags).toMatchObject({ format: "all", fps: "30,60", draft: true, still: true });
  });
  it("parses the brand and encoding flags", () => {
    const a = parseArgs(["f.ts", "--brand", "acme", "--gif", "--webp", "--max-width", "480", "--max-bytes", "2000000", "--at", "1.5"]);
    expect(a.flags).toMatchObject({ brand: "acme", gif: true, webp: true, "max-width": "480", "max-bytes": "2000000", at: "1.5" });
  });
});

describe("animated encodings", () => {
  it("builds a palette-optimised looping GIF", () => {
    const a = buildGifArgs("in.mp4", "out.gif").join(" ");
    expect(a).toContain("fps=20");
    expect(a).toContain("min(720,iw)");
    expect(a).toContain("palettegen");
    expect(a).toContain("paletteuse");
    expect(a).toContain("-loop 0");
    expect(a.endsWith("out.gif")).toBe(true);
  });
  it("builds a looping WebP", () => {
    const a = buildWebpArgs("in.mp4", "out.webp").join(" ");
    expect(a).toContain("fps=30");
    expect(a).toContain("libwebp_anim");
    expect(a).toContain("-loop 0");
    expect(a.endsWith("out.webp")).toBe(true);
  });
  it("honours fps and width overrides", () => {
    const a = buildGifArgs("in.mp4", "out.gif", 12, 480).join(" ");
    expect(a).toContain("fps=12");
    expect(a).toContain("min(480,iw)");
  });
  it("shrinks an over-budget encoding: fewer frames first, then fewer pixels, then gives up", () => {
    expect(shrinkEncoding({ fps: 20, maxWidth: 720 })).toEqual({ fps: 15, maxWidth: 720 });
    expect(shrinkEncoding({ fps: 10, maxWidth: 720 })).toEqual({ fps: 10, maxWidth: 540 });
    expect(shrinkEncoding({ fps: 10, maxWidth: 200 })).toBeNull();
  });
});
