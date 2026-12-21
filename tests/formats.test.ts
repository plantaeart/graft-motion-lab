import { describe, expect, it } from "vitest";
import { makeSpec, parseFormatList, parseFpsList } from "../motionlab/formats";

describe("makeSpec", () => {
  it("gives full-HD sizes per orientation", () => {
    expect([makeSpec({ format: "horizontal" }).width, makeSpec({ format: "horizontal" }).height]).toEqual([1920, 1080]);
    expect([makeSpec({ format: "vertical" }).width, makeSpec({ format: "vertical" }).height]).toEqual([1080, 1920]);
    expect([makeSpec({ format: "square" }).width, makeSpec({ format: "square" }).height]).toEqual([1080, 1080]);
  });
  it("keeps the short side at 8 units", () => {
    const h = makeSpec({ format: "horizontal" });
    expect(h.frameHeight).toBe(8);
    expect(h.frameWidth).toBeCloseTo(14.2222, 3);
    const v = makeSpec({ format: "vertical" });
    expect(v.frameWidth).toBe(8);
    expect(v.frameHeight).toBeCloseTo(14.2222, 3);
    expect(v.isVertical).toBe(true);
  });
  it("adds the social ratios", () => {
    expect([makeSpec({ format: "feed45" }).width, makeSpec({ format: "feed45" }).height]).toEqual([1080, 1350]);
    expect([makeSpec({ format: "link" }).width, makeSpec({ format: "link" }).height]).toEqual([1200, 630]);
    expect([makeSpec({ format: "banner" }).width, makeSpec({ format: "banner" }).height]).toEqual([2560, 1440]);
  });
  it("keeps the banner inside the platform safe band (1546x423 of 2560x1440)", () => {
    const b = makeSpec({ format: "banner" });
    expect(b.safeWidth).toBeCloseTo(1546 / 180, 3); // 180 px per scene unit at 1440 px = 8 units
    expect(b.safeHeight).toBeCloseTo(423 / 180, 3);
    const h = makeSpec({ format: "horizontal" });
    expect([h.safeWidth, h.safeHeight]).toEqual([h.frameWidth, h.frameHeight]);
  });
  it("rounds scaled sizes to even pixels (H.264)", () => {
    const s = makeSpec({ format: "horizontal", scale: 0.333 });
    expect(s.width % 2).toBe(0);
    expect(s.height % 2).toBe(0);
  });
  it("rejects bad input", () => {
    expect(() => makeSpec({ format: "wide" })).toThrow(/unknown format/);
    expect(() => makeSpec({ fps: 0 })).toThrow(/fps/);
    expect(() => makeSpec({ fps: 241 })).toThrow(/fps/);
    expect(() => makeSpec({ scale: 5 })).toThrow(/scale/);
  });
  it("labels", () => {
    expect(makeSpec({ format: "vertical", fps: 30 }).label).toBe("vertical_30fps");
  });
});

describe("lists", () => {
  it("expands all and dedupes", () => {
    expect(parseFormatList("all")).toEqual(["horizontal", "vertical"]);
    expect(parseFormatList("vertical,vertical,square")).toEqual(["vertical", "square"]);
  });
  it("parses fps", () => {
    expect(parseFpsList("30,60,30")).toEqual([30, 60]);
    expect(() => parseFpsList("abc")).toThrow(/invalid fps/);
    expect(() => parseFpsList("")).toThrow(/empty/);
  });
});
