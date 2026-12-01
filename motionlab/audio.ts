/**
 * Deterministic sound design in pure TypeScript (no Web Audio, no native deps).
 *
 * An `AudioTrack` is a list of timed `Event`s (seconds, like everything else in this project).
 * `renderTrack` mixes them into interleaved stereo floats; the same track always yields the same
 * samples (noise is seeded per event), so sounds can be tested and reviewed without listening.
 *
 * Add a new effect with `SFX.name = (p) => Float64Array`. Every effect takes `sr`, `rng` and its own
 * keyword parameters and returns a mono array with peak <= 1.
 */

export const SR = 48_000;
export const TARGET_PEAK_DB = -3; // headroom before the loudness pass
const TAU = 2 * Math.PI;

export type Rng = () => number; // uniform [0, 1)
export type SfxParams = { sr: number; rng: Rng; [param: string]: any }; // effect parameters are numeric, defaulted in each effect
export type Sfx = (p: SfxParams) => Float64Array;

export const dbToGain = (db: number): number => 10 ** (db / 20);
export const gainToDb = (g: number): number => 20 * Math.log10(Math.max(g, 1e-12));
/** Frequency `steps` semitones above `rootHz`. */
export const semitones = (rootHz: number, steps: number): number => rootHz * 2 ** (steps / 12);

/** mulberry32 seeded from a list of integers. */
export function makeRng(...seed: number[]): Rng {
  let a = 0x9e3779b9;
  for (const s of seed) a = Math.imul(a ^ (s | 0), 0x85ebca6b) + 0x7f4a7c15 | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const gauss = (rng: Rng): number => Math.sqrt(-2 * Math.log(1 - rng())) * Math.cos(TAU * rng());

// --- helpers --------------------------------------------------------------------------------

const nOf = (dur: number, sr: number): number => Math.max(1, Math.round(dur * sr));
const arange = (n: number, f: (i: number) => number): Float64Array => Float64Array.from({ length: n }, (_, i) => f(i));

function peakOf(x: ArrayLike<number>): number {
  let m = 0;
  for (let i = 0; i < x.length; i++) m = Math.max(m, Math.abs(x[i]!));
  return m;
}

function normalize(x: Float64Array, peak = 1): Float64Array {
  const m = peakOf(x);
  if (m === 0) return x;
  const k = peak / m;
  for (let i = 0; i < x.length; i++) x[i]! *= k;
  return x;
}

function tailFade(x: Float64Array, sr: number, seconds = 0.005): Float64Array {
  const k = Math.min(x.length, Math.max(1, Math.round(seconds * sr)));
  for (let i = 0; i < k; i++) x[x.length - k + i]! *= k === 1 ? 0 : 1 - i / (k - 1);
  return x;
}

/** Band-pass biquad (RBJ cookbook, constant 0 dB peak) with persistent state, applied twice for a steeper skirt. */
function sweptNoise(n: number, sr: number, rng: Rng, f0: number, f1: number, bw: number, chunks = 48): Float64Array {
  const out = new Float64Array(n);
  const z = [0, 0, 0, 0]; // two cascaded transposed direct-form II sections
  const nyq = sr / 2;
  for (let k = 0; k < chunks; k++) {
    const centre = f0 * (f1 / f0) ** ((k + 0.5) / chunks);
    const lo = Math.max(20, centre * 2 ** (-bw / 2));
    const hi = Math.min(nyq * 0.95, centre * 2 ** (bw / 2));
    const fc = Math.sqrt(lo * hi);
    const w0 = (TAU * fc) / sr;
    const alpha = Math.sin(w0) / (2 * (fc / (hi - lo)));
    const a0 = 1 + alpha;
    const b0 = alpha / a0, b2 = -alpha / a0;
    const a1 = (-2 * Math.cos(w0)) / a0, a2 = (1 - alpha) / a0;
    const a = Math.floor((k * n) / chunks), b = Math.floor(((k + 1) * n) / chunks);
    for (let i = a; i < b; i++) {
      let x = gauss(rng);
      for (let s = 0; s < 2; s++) {
        const y = b0 * x + z[2 * s]!;
        z[2 * s] = z[2 * s + 1]! - a1 * y;
        z[2 * s + 1] = b2 * x - a2 * y;
        x = y;
      }
      out[i] = x;
    }
  }
  return out;
}

// --- effects --------------------------------------------------------------------------------

export const SFX: Record<string, Sfx> = {
  /** Swept noise with a bell envelope (silent at both ends, so it loops cleanly). */
  whoosh({ sr, rng, dur = 1, f0 = 300, f1 = 3000, bw = 1.5 }) {
    const n = nOf(dur, sr);
    const x = sweptNoise(n, sr, rng, f0, f1, bw);
    for (let i = 0; i < n; i++) x[i]! *= Math.sin((Math.PI * i) / n) ** 2;
    return normalize(x);
  },

  /** Tension build: rising noise and an exponential chirp, growing in level. */
  riser({ sr, rng, dur = 2, f0 = 200, f1 = 4000 }) {
    const n = nOf(dur, sr);
    const ratio = f1 / f0;
    const noise = normalize(sweptNoise(n, sr, rng, f0, f1, 2));
    const body = arange(n, (i) => {
      const t = i / sr;
      const phase = (TAU * f0 * (ratio ** (t / dur) - 1) * dur) / Math.log(ratio);
      return (0.6 * noise[i]! + 0.4 * Math.sin(phase)) * (t / dur) ** 2;
    });
    return tailFade(normalize(body), sr);
  },

  /** Impact: pitch-dropping sine plus a short noise click. */
  hit({ sr, rng, dur = 0.5, f0 = 140, f1 = 45, decay = 0.12, click = 0.25 }) {
    const n = nOf(dur, sr);
    let phase = 0;
    const x = arange(n, (i) => {
      const t = i / sr;
      phase += TAU * (f1 + (f0 - f1) * Math.exp(-t / 0.04)) / sr;
      return Math.sin(phase) * Math.exp(-t / decay) + gauss(rng) * Math.exp(-t / 0.004) * click;
    });
    return tailFade(normalize(x), sr);
  },

  /** Plucked tone: decaying harmonics, higher ones fade faster. */
  pluck({ sr, dur = 0.5, freq = 220, brightness = 0.6, decay = 0.25 }) {
    const n = nOf(dur, sr);
    const x = arange(n, (i) => {
      const t = i / sr;
      let s = 0;
      for (let h = 1; h * freq < (sr / 2) * 0.9 && h <= 8; h++)
        s += brightness ** (h - 1) * Math.sin(TAU * h * freq * t) * Math.exp((-t * h ** 0.7) / decay);
      return s * Math.min(t / 0.003, 1);
    });
    return tailFade(normalize(x), sr);
  },

  /** Cluster of short high blips at random pitches and times. */
  sparkle({ sr, rng, dur = 0.8, count = 14, fmin = 2500, fmax = 9000 }) {
    const n = nOf(dur, sr);
    const out = new Float64Array(n);
    const blip = nOf(0.08, sr);
    for (let c = 0; c < count; c++) {
      const start = Math.floor(rng() * Math.max(1, n - blip) * 0.9);
      const freq = Math.exp(Math.log(fmin) + rng() * (Math.log(fmax) - Math.log(fmin)));
      const amp = 0.3 + rng() * 0.7;
      for (let i = 0; i < blip && start + i < n; i++) {
        const t = i / sr;
        out[start + i]! += amp * Math.sin(TAU * freq * t) * Math.exp(-t / 0.02);
      }
    }
    return tailFade(normalize(out), sr);
  },

  /** Very short noise tick, for UI-style accents. */
  click({ sr, rng, dur = 0.02 }) {
    const n = nOf(dur, sr);
    return tailFade(normalize(arange(n, (i) => gauss(rng) * Math.exp(-i / sr / 0.004))), sr, 0.002);
  },

  /** Soft sustained tone that fades in and out slowly; layer several notes for a chord. */
  pad({ sr, dur = 4, freq = 220, attack = 1.5, release = 1.5, detune = 0.002, warmth = 0.3 }) {
    const n = nOf(dur, sr);
    const na = nOf(Math.min(attack, dur / 2), sr);
    const nr = nOf(Math.min(release, dur / 2), sr);
    const x = arange(n, (i) => {
      const t = i / sr;
      let s = 0;
      for (const spread of [-detune, 0, detune]) { // three slightly detuned copies: gentle chorus
        const f = freq * (1 + spread);
        s += Math.sin(TAU * f * t) + warmth * Math.sin(TAU * 2 * f * t) + warmth * 0.4 * Math.sin(TAU * 3 * f * t);
      }
      let env = 1;
      if (i < na) env = 0.5 - 0.5 * Math.cos((Math.PI * i) / na);
      if (i >= n - nr) env = Math.min(env, 0.5 + 0.5 * Math.cos((Math.PI * (i - (n - nr))) / nr));
      return s * env;
    });
    return normalize(x);
  },

  /** Soft bell: inharmonic partials with a long exponential decay, for calm accents. */
  chime({ sr, dur = 2, freq = 880, decay = 0.6, brightness = 0.5 }) {
    const n = nOf(dur, sr);
    // [frequency ratio, amplitude, decay factor]: upper partials are quieter and die sooner
    const partials = [[1, 1, 1], [2.76, 0.5, 0.6], [5.4, 0.25, 0.35], [8.93, 0.12, 0.2]] as const;
    const x = arange(n, (i) => {
      const t = i / sr;
      let s = 0;
      partials.forEach(([ratio, amp, shorter], idx) => {
        const f = freq * ratio;
        if (f < (sr / 2) * 0.9) s += amp * brightness ** idx * Math.sin(TAU * f * t) * Math.exp(-t / (decay * shorter));
      });
      return s * Math.min(t / 0.004, 1); // 4 ms attack: no click
    });
    return tailFade(normalize(x), sr);
  },

  /**
   * Sustained pad that loops seamlessly when played for the full track duration. All frequencies are
   * whole numbers of cycles over `dur`, so the sound is periodic. Set `repeat` to the number of
   * identical cycles in the track (e.g. a video made of 2 loops).
   */
  drone({ sr, dur = 4, freq = 55, harmonics = 3, swell = 2, repeat = 1, fade = 0 }) {
    const n = nOf(dur, sr);
    const cycles = Math.max(repeat, Math.round((freq * dur) / repeat) * repeat);
    const x = arange(n, (i) => {
      const k = i / n;
      let s = 0;
      for (let h = 1; h <= harmonics; h++) s += Math.sin(TAU * cycles * h * k) / h;
      s += 0.8 * Math.sin(TAU * (cycles + repeat) * k); // slow beating against the root
      return s * (1 + 0.25 * Math.sin(TAU * swell * repeat * k)); // slow swell, whole cycles
    });
    if (fade > 0) {
      const f = Math.min(n >> 1, Math.round(fade * sr));
      for (let i = 0; i < f; i++) { x[i]! *= i / (f - 1 || 1); x[n - 1 - i]! *= i / (f - 1 || 1); }
    }
    return normalize(x);
  },
};

// --- tracks ---------------------------------------------------------------------------------

export interface Event {
  sfx: string;
  t: number; // seconds from the start
  gain?: number; // linear
  pan?: number; // -1 left .. +1 right
  params?: Record<string, number>;
  seed?: number; // same seed = identical noise, e.g. for repeated loop cycles
}

export interface AudioTrack {
  duration: number;
  events: readonly Event[];
  loop?: boolean; // wrap sounds that run past the end back to the start
  seed?: number;
  sr?: number;
}

/** Interleaved stereo samples. */
export interface Rendered { data: Float64Array; sr: number }

/** Scale to a fixed peak. Silence stays silence. */
export const master = (x: Float64Array, peakDb = TARGET_PEAK_DB): Float64Array => normalize(x, dbToGain(peakDb));

export function renderTrack(track: AudioTrack): Rendered {
  const sr = track.sr ?? SR;
  if (!(track.duration > 0)) throw new Error("duration must be positive");
  const n = nOf(track.duration, sr);
  const out = new Float64Array(n * 2);
  track.events.forEach((ev, i) => {
    const fn = SFX[ev.sfx];
    if (!fn) throw new Error(`unknown sfx '${ev.sfx}'; choose from ${Object.keys(SFX).sort().join(", ")}`);
    if (!(ev.t >= 0 && ev.t < track.duration)) throw new Error(`event '${ev.sfx}' at t=${ev.t} is outside 0..${track.duration}`);
    // Seeded per event (by position unless Event.seed is set), never by global state.
    const rng = makeRng(track.seed ?? 0, ev.seed ?? i);
    const mono = fn({ sr, rng, ...ev.params });
    const gain = ev.gain ?? 1;
    const angle = ((Math.max(-1, Math.min(1, ev.pan ?? 0)) + 1) * Math.PI) / 4; // equal power
    const gl = Math.cos(angle) * gain, gr = Math.sin(angle) * gain;
    const start = Math.round(ev.t * sr);
    for (let j = 0; j < mono.length; j++) {
      let idx = start + j;
      if (idx >= n) { if (!track.loop) break; idx %= n; }
      out[2 * idx]! += mono[j]! * gl;
      out[2 * idx + 1]! += mono[j]! * gr;
    }
  });
  return { data: master(out), sr };
}

// --- files & stats --------------------------------------------------------------------------

/** 16-bit PCM stereo WAV from interleaved floats. */
export function wavBytes(data: Float64Array, sr = SR): Uint8Array {
  const bytes = new Uint8Array(44 + data.length * 2);
  const v = new DataView(bytes.buffer);
  const str = (o: number, s: string) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  str(0, "RIFF"); v.setUint32(4, 36 + data.length * 2, true); str(8, "WAVEfmt ");
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 2, true);
  v.setUint32(24, sr, true); v.setUint32(28, sr * 4, true); v.setUint16(32, 4, true); v.setUint16(34, 16, true);
  str(36, "data"); v.setUint32(40, data.length * 2, true);
  for (let i = 0; i < data.length; i++) v.setInt16(44 + 2 * i, Math.round(Math.max(-1, Math.min(1, data[i]!)) * 32767), true);
  return bytes;
}

export function stats(data: Float64Array, sr = SR): { duration: number; peakDb: number; rmsDb: number } {
  let sq = 0;
  for (const s of data) sq += s * s;
  const rms = data.length ? Math.sqrt(sq / data.length) : 0;
  return { duration: data.length / 2 / sr, peakDb: gainToDb(peakOf(data)), rmsDb: gainToDb(rms) };
}
