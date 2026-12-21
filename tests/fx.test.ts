import { describe, expect, it } from "vitest";
import { makeSpec } from "../motionlab/formats";
import { safeFrame } from "../motionlab/fx";

describe("safeFrame", () => {
  it("keeps the banner inside the platform band", () => {
    const b = safeFrame(makeSpec({ format: "banner" }));
    expect(b.width).toBeCloseTo(1546 / 180 - 1.2, 3); // 180 px per unit, 0.6 margin each side
    expect(b.height).toBeCloseTo(423 / 180 - 1.2, 3);
  });
  it("reserves the platform UI bands only in the 9:16 format", () => {
    const v = makeSpec({ format: "vertical" });
    expect(safeFrame(v).height).toBeCloseTo(v.frameHeight * 0.7 - 1.2, 3);
    expect(safeFrame(makeSpec({ format: "feed45" })).height).toBeCloseTo(10 - 1.2, 3);
  });
});
