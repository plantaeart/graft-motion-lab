import { describe, expect, it } from "vitest";
import { AudioTrack, SFX, gainToDb, renderTrack, stats, wavBytes } from "../motionlab/audio";
import { buildMuxCommand, loudnormFilter, parseLoudnormJson } from "../motionlab/sound";

const track = (events: AudioTrack["events"], extra: Partial<AudioTrack> = {}): AudioTrack => ({
  duration: 1, events, loop: false, seed: 3, sr: 8000, ...extra,
});

describe("sfx", () => {
  it("registers every effect of the old library", () => {
    expect(Object.keys(SFX).sort()).toEqual(
      ["chime", "click", "drone", "hit", "pad", "pluck", "riser", "sparkle", "whoosh"],
    );
  });
  it("every effect is finite with peak <= 1", () => {
    for (const [name, fn] of Object.entries(SFX)) {
      const x = fn({ sr: 8000, rng: (() => { let s = 1; return () => ((s = (s * 16807) % 2147483647) / 2147483647); })(), dur: 0.3 });
      expect(x.length, name).toBeGreaterThan(0);
      let peak = 0;
      for (const v of x) { expect(Number.isFinite(v), name).toBe(true); peak = Math.max(peak, Math.abs(v)); }
      expect(peak, name).toBeLessThanOrEqual(1 + 1e-9);
    }
  });
});

describe("renderTrack", () => {
  const t = track([{ sfx: "hit", t: 0.1, gain: 1, pan: 0, params: {} }, { sfx: "pluck", t: 0.5, gain: 0.5, pan: -1, params: { freq: 330 } }]);
  it("is deterministic and masters to -3 dB peak", () => {
    const a = renderTrack(t);
    const b = renderTrack(t);
    expect(Array.from(a.data)).toEqual(Array.from(b.data));
    expect(a.data.length).toBe(8000 * 2);
    expect(stats(a.data, 8000).peakDb).toBeCloseTo(-3, 1);
  });
  it("seed changes noise", () => {
    const n = track([{ sfx: "click", t: 0, gain: 1, pan: 0, params: {} }]);
    const a = renderTrack(n).data;
    const b = renderTrack({ ...n, seed: 99 }).data;
    expect(Array.from(a)).not.toEqual(Array.from(b));
  });
  it("pans hard left", () => {
    const l = renderTrack(track([{ sfx: "pluck", t: 0, gain: 1, pan: -1, params: {} }])).data;
    let right = 0;
    for (let i = 1; i < l.length; i += 2) right = Math.max(right, Math.abs(l[i]!));
    expect(right).toBeLessThan(1e-6);
  });
  it("rejects unknown sfx and out-of-range events", () => {
    expect(() => renderTrack(track([{ sfx: "zzz", t: 0, gain: 1, pan: 0, params: {} }]))).toThrow(/unknown sfx/);
    expect(() => renderTrack(track([{ sfx: "hit", t: 2, gain: 1, pan: 0, params: {} }]))).toThrow(/outside/);
  });
  it("wraps events past the end when looping", () => {
    const loop = track([{ sfx: "hit", t: 0.95, gain: 1, pan: 0, params: { dur: 0.3 } }], { loop: true });
    const x = renderTrack(loop).data;
    let head = 0;
    for (let i = 0; i < 200; i++) head = Math.max(head, Math.abs(x[i]!));
    expect(head).toBeGreaterThan(0.01);
  });
  it("drone is seamless: first and last sample are close", () => {
    const d = renderTrack(track([{ sfx: "drone", t: 0, gain: 1, pan: 0, params: { dur: 1, freq: 55 } }])).data;
    let step = 0;
    for (let i = 2; i < d.length; i += 2) step = Math.max(step, Math.abs(d[i]! - d[i - 2]!));
    expect(Math.abs(d[0]! - d[d.length - 2]!)).toBeLessThanOrEqual(step * 1.01); // wrap is no bigger than any normal step
  });
  it("wav is 16-bit stereo with a correct header", () => {
    const wav = wavBytes(renderTrack(t).data, 8000);
    expect(Buffer.from(wav.subarray(0, 4)).toString()).toBe("RIFF");
    expect(new DataView(wav.buffer, wav.byteOffset).getUint32(24, true)).toBe(8000);
    expect(wav.length).toBe(44 + 8000 * 2 * 2);
  });
  it("gainToDb", () => expect(gainToDb(0.5)).toBeCloseTo(-6.02, 2));
});

describe("mux helpers", () => {
  it("parses the last loudnorm json block", () => {
    const j = parseLoudnormJson('noise {"input_i":"-20"} more\n{\n "input_i" : "-18.0"\n}\n');
    expect(j.input_i).toBe("-18.0");
    expect(() => parseLoudnormJson("nothing")).toThrow();
  });
  it("two-pass loudnorm is linear", () => {
    expect(loudnormFilter()).toBe("loudnorm=I=-14:TP=-1.5:LRA=11");
    const f = loudnormFilter({ input_i: "-20", input_tp: "-3", input_lra: "2", input_thresh: "-30", target_offset: "0.5" });
    expect(f).toContain("linear=true");
    expect(f).toContain("measured_I=-20");
  });
  it("copies video, encodes aac", () => {
    const c = buildMuxCommand("v.mp4", "a.wav", "o.mp4", "loudnorm");
    expect(c).toContain("copy");
    expect(c.slice(-1)[0]).toBe("o.mp4");
  });
});
