import { describe, expect, it } from "vitest";
import { makeSpec } from "../motionlab/formats";
import { buildFfmpegArgs, effectiveSpec, listScenes, outputName, parseArgs, toSnake, toCamel } from "../motionlab/render";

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
});
