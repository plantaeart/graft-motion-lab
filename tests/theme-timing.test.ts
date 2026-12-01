import { describe, expect, it } from "vitest";
import { getPalette, PALETTES } from "../motionlab/theme";
import { bar, beat, clamp, easeInOutCubic, easeOutBack, frameCount, frameTime, lagged, progress } from "../motionlab/timing";

describe("theme", () => {
  it("has the five palettes with hex colors", () => {
    expect(Object.keys(PALETTES).sort()).toEqual(["aurora", "calm", "electric", "neon", "sunset"]);
    for (const p of Object.values(PALETTES)) for (const c of p.colors) expect(c).toMatch(/^#[0-9A-F]{6}$/);
  });
  it("defaults to neon and rejects unknown", () => {
    expect(getPalette().name).toBe("neon");
    expect(() => getPalette("nope")).toThrow(/unknown palette/);
  });
});

describe("timing", () => {
  it("beats and bars", () => {
    expect(beat(120)).toBe(0.5);
    expect(bar(120)).toBe(2);
    expect(() => beat(0)).toThrow();
  });
  it("frame times are i/fps and counts are exact", () => {
    expect(frameCount(7.25, 60)).toBe(435);
    expect(frameCount(1 / 3, 30)).toBe(10);
    expect(frameTime(3, 30)).toBeCloseTo(0.1, 12);
    expect(frameTime(frameCount(2, 120) - 1, 120)).toBeLessThan(2);
  });
  it("progress clamps to 0..1", () => {
    expect(progress(0.5, 1, 2)).toBe(0);
    expect(progress(2, 1, 2)).toBe(0.5);
    expect(progress(9, 1, 2)).toBe(1);
    expect(clamp(5, 0, 1)).toBe(1);
  });
  it("easings hit their endpoints", () => {
    expect(easeInOutCubic(0)).toBe(0);
    expect(easeInOutCubic(1)).toBe(1);
    expect(easeOutBack(0)).toBeCloseTo(0, 12);
    expect(easeOutBack(1)).toBeCloseTo(1, 12);
  });
  it("lagged staggers items so the last finishes at the end", () => {
    expect(lagged(0, 4, 0.5)(0)).toBe(0);
    expect(lagged(3, 4, 0.5)(1)).toBe(1);
    expect(lagged(3, 4, 0.5)(0.5)).toBeLessThan(lagged(0, 4, 0.5)(0.5));
  });
});
