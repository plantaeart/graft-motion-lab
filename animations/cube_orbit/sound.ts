/** Sound for scene.ts: a soft root + fifth pad across the whole loop (silent at both ends, so the wrap
 * cannot click) and a hit when the cube lands. Pacing comes from logic.ts. */
import type { AudioTrack } from "../../motionlab/audio";
import { DURATION, INTRO_SECONDS } from "./logic";

// --- Easy-to-tweak parameters -------------------------------------------------
const ROOT_HZ = 220; // A3
const FIFTH_HZ = 330; // E4
const PAD_GAIN = 0.3;

export function cubeOrbit(): AudioTrack {
  return {
    duration: DURATION,
    loop: true,
    seed: 11,
    events: [
      { sfx: "pad", t: 0, gain: PAD_GAIN, pan: -0.2, params: { freq: ROOT_HZ, dur: DURATION } },
      { sfx: "pad", t: 0, gain: PAD_GAIN, pan: 0.2, params: { freq: FIFTH_HZ, dur: DURATION } },
      { sfx: "whoosh", t: 0, gain: 0.5, params: { dur: INTRO_SECONDS } },
      { sfx: "hit", t: INTRO_SECONDS * 0.6, gain: 0.8 },
    ],
  };
}

export const TRACKS = { CubeOrbit: cubeOrbit };
