import { describe, expect, it } from "vitest";
import { DURATION, cubeRotation, cameraOrbit, introScale } from "./logic";

describe("cube_orbit logic", () => {
  it("is deterministic", () => {
    expect(cubeRotation(1.3)).toEqual(cubeRotation(1.3));
  });
  it("loops: state at 0 equals state at DURATION", () => {
    const a = cubeRotation(0), b = cubeRotation(DURATION);
    expect(Math.sin(a.x)).toBeCloseTo(Math.sin(b.x), 9);
    expect(Math.sin(a.y)).toBeCloseTo(Math.sin(b.y), 9);
    const c0 = cameraOrbit(0), c1 = cameraOrbit(DURATION);
    expect(c0.x).toBeCloseTo(c1.x, 9);
    expect(c0.z).toBeCloseTo(c1.z, 9);
  });
  it("camera stays at constant distance", () => {
    for (const t of [0, 1, 2.5, 4]) {
      const c = cameraOrbit(t);
      expect(Math.hypot(c.x, c.z)).toBeCloseTo(Math.hypot(cameraOrbit(0).x, cameraOrbit(0).z), 9);
    }
  });
  it("cube grows in from 0 to 1 during the intro", () => {
    expect(introScale(0)).toBeCloseTo(0, 9);
    expect(introScale(10)).toBe(1);
  });
});
