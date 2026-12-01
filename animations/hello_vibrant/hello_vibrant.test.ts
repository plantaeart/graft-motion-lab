import { describe, expect, it } from "vitest";
import { DURATION, ORBIT_START, ORBIT_SECONDS, ringState, titleProgress, orbitAngle, burstState } from "./logic";

describe("hello_vibrant timeline", () => {
  it("total duration matches the choreography", () => {
    expect(DURATION).toBeCloseTo(7.25, 9);
  });
  it("rings pop in with a lag and are fully in by 1.5s", () => {
    expect(ringState(0, 0).alpha).toBe(0);
    expect(ringState(0, 0.2).alpha).toBeGreaterThan(ringState(5, 0.2).alpha);
    for (let i = 0; i < 6; i++) expect(ringState(i, 1.5).alpha).toBe(1);
  });
  it("rings only pulse once the orbit starts, and loop over its length", () => {
    expect(ringState(2, 1.5).pulse).toBe(ringState(2, ORBIT_START).pulse);
    const a = ringState(2, ORBIT_START).pulse;
    const b = ringState(2, ORBIT_START + ORBIT_SECONDS).pulse;
    expect(a).toBeCloseTo(b, 9);
  });
  it("title writes between 1.5s and 2.5s", () => {
    expect(titleProgress(1.5)).toBe(0);
    expect(titleProgress(2.0)).toBeCloseTo(0.5, 9);
    expect(titleProgress(2.5)).toBe(1);
  });
  it("orbit advances one full turn", () => {
    expect(orbitAngle(0, ORBIT_START)).toBe(0);
    expect(orbitAngle(0, ORBIT_START + ORBIT_SECONDS)).toBeCloseTo(2 * Math.PI, 9);
  });
  it("burst is only visible between 5.5s and 6.25s", () => {
    expect(burstState(5.4).alpha).toBe(0);
    expect(burstState(5.6).alpha).toBeGreaterThan(0);
    expect(burstState(6.3).alpha).toBe(0);
  });
});
