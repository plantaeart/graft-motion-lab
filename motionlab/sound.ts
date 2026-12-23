/**
 * Sound pipeline around audio.ts: load tracks, measure loudness, mux onto a video.
 * Audio is rendered and muxed AFTER the video, so changing a sound never re-renders frames.
 */
import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import type { AudioTrack } from "./audio";
import { importFromHome } from "./home-imports";

export const TARGET_LUFS = -14; // common loudness target for social platforms
export const TARGET_TP = -1.5;
export const TARGET_LRA = 11;
export const DURATION_TOLERANCE = 0.1; // seconds

/** sound.ts next to the scene file (animations/<name>/sound.ts), if it exists. */
export function findSoundFile(sceneFile: string): string | null {
  const c = join(dirname(sceneFile), "sound.ts");
  return existsSync(c) ? c : null;
}

/** Import a sounds module (of the home, or an example of the Graft) and build the track registered for `scene` in its TRACKS record. */
export async function loadTrack(home: string, soundFile: string, scene: string): Promise<AudioTrack> {
  const mod = await importFromHome(home, soundFile);
  const tracks = mod.TRACKS as Record<string, () => AudioTrack> | undefined;
  if (!tracks || typeof tracks !== "object")
    throw new Error(`${soundFile} must export TRACKS: { [scene name]: () => AudioTrack }`);
  const make = tracks[scene];
  if (!make) throw new Error(`${soundFile} has no track for '${scene}'; available: ${Object.keys(tracks).sort().join(", ")}`);
  return make();
}

const run = (cmd: string[]) => Bun.spawnSync(cmd, { stdout: "pipe", stderr: "pipe" });

export function probeDuration(path: string): number {
  const r = run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", path]);
  if (r.exitCode !== 0) throw new Error(`ffprobe failed: ${r.stderr.toString()}`);
  return Number(r.stdout.toString().trim());
}

/** Extract the JSON block that ffmpeg's loudnorm prints to stderr. */
export function parseLoudnormJson(text: string): Record<string, string> {
  const blocks = text.match(/\{[^{}]*\}/g);
  if (!blocks) throw new Error("no loudnorm measurement found in ffmpeg output");
  return JSON.parse(blocks[blocks.length - 1]!);
}

export function measureLoudness(audio: string): Record<string, string> {
  const r = run([
    "ffmpeg", "-hide_banner", "-nostats", "-i", audio,
    "-af", `loudnorm=I=${TARGET_LUFS}:TP=${TARGET_TP}:LRA=${TARGET_LRA}:print_format=json`, "-f", "null", "-",
  ]);
  if (r.exitCode !== 0) throw new Error(`ffmpeg failed: ${r.stderr.toString()}`);
  return parseLoudnormJson(r.stderr.toString());
}

/** Two-pass linear loudnorm when measurements are given (constant gain, loop-safe). */
export function loudnormFilter(m?: Record<string, string>, lufs = TARGET_LUFS): string {
  const base = `loudnorm=I=${lufs}:TP=${TARGET_TP}:LRA=${TARGET_LRA}`;
  if (!m) return base;
  return `${base}:measured_I=${m.input_i}:measured_TP=${m.input_tp}:measured_LRA=${m.input_lra}` +
    `:measured_thresh=${m.input_thresh}:offset=${m.target_offset}:linear=true`;
}

export const buildMuxCommand = (video: string, audio: string, out: string, audioFilter: string): string[] => [
  "ffmpeg", "-v", "error", "-y", "-i", video, "-i", audio,
  "-map", "0:v:0", "-map", "1:a:0", "-c:v", "copy", "-af", audioFilter,
  "-c:a", "aac", "-b:a", "192k", "-ar", "48000", "-shortest", out,
];

/** Copy the video stream, add the loudness-normalised audio, write `out`. */
export function mux(video: string, audio: string, out: string, lufs = TARGET_LUFS): string {
  const gap = Math.abs(probeDuration(video) - probeDuration(audio));
  if (gap > DURATION_TOLERANCE) console.warn(`warning: video and audio durations differ by ${gap.toFixed(2)}s; output is trimmed`);
  const r = run(buildMuxCommand(video, audio, out, loudnormFilter(measureLoudness(audio), lufs)));
  if (r.exitCode !== 0) throw new Error(`mux failed: ${r.stderr.toString()}`);
  return out;
}
