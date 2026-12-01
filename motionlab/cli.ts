#!/usr/bin/env bun
/** motionlab CLI: `bun run motionlab/cli.ts <command>` (the justfile wraps these). */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { basename, dirname, join, relative, resolve } from "node:path";
import { SFX, renderTrack, stats, wavBytes } from "./audio";
import { closeSession, exportJob, openSession } from "./exporter";
import { BASE_SIZES, DEFAULT_FPS, FPS_CHOICES, makeSpec, parseFormatList, parseFpsList } from "./formats";
import { PALETTES } from "./theme";
import { buildFfmpegArgs, effectiveSpec, listScenes, outputName, parseArgs, toCamel, toSnake } from "./render";
import { findSoundFile, loadTrack, mux } from "./sound";

const ROOT = resolve(import.meta.dir, "..");
const OUT = join(ROOT, "outputs");
const [command = "help", ...rest] = process.argv.slice(2);
const { positionals, flags } = (() => {
  try {
    return parseArgs(rest);
  } catch (e) {
    console.error(`error: ${(e as Error).message}`);
    process.exit(1);
  }
})();

function scenesOf(file: string, wanted?: string): string[] {
  const all = listScenes(readFileSync(file, "utf8"));
  if (!wanted) return all;
  if (!all.includes(wanted)) throw new Error(`${file} has no scene '${wanted}'; found: ${all.join(", ")}`);
  return [wanted];
}

async function cmdRender(): Promise<number> {
  const [file, scene] = positionals;
  if (!file) throw new Error("usage: render <file> [Scene] [--format a,b|all] [--fps 30,60] [--scale n] [--palette p] [--draft] [--still] [--sound] [--dry-run]");
  if (!existsSync(file)) throw new Error(`${file} not found`);
  const rel = relative(ROOT, resolve(file));
  if (rel.startsWith("..")) throw new Error(`${file} is outside the repo (${ROOT}); scenes must live in animations/<name>/`);
  const draft = flags.draft === true, still = flags.still === true, withSound = flags.sound === true;
  if (withSound && still) throw new Error("--sound cannot be used with --still");
  const palette = String(flags.palette ?? "neon");
  if (!(palette in PALETTES)) throw new Error(`unknown palette '${palette}'; choose from ${Object.keys(PALETTES).sort().join(", ")}`);
  const scale = Number(flags.scale ?? 1);
  const formats = parseFormatList(String(flags.format ?? "horizontal"));
  const fpsList = parseFpsList(String(flags.fps ?? DEFAULT_FPS));
  const jobs = scenesOf(file, scene).flatMap((sc) =>
    formats.flatMap((format) =>
      (still ? [fpsList[0]!] : fpsList).map((fps) => {
        const spec = effectiveSpec(makeSpec({ format, fps, scale }), draft);
        const name = outputName(sc, spec, draft);
        return { file: rel, scene: sc, spec, palette, out: join(OUT, `${name}.${still ? "png" : "mp4"}`), still };
      }),
    ),
  );
  if (flags["dry-run"]) {
    for (const j of jobs) console.log(`${j.scene} ${j.spec.width}x${j.spec.height}@${j.spec.fps} -> ${j.out}${still ? "" : `\n  ${buildFfmpegArgs(j.spec.fps, j.out).join(" ")}`}`);
    return 0;
  }
  const session = await openSession(ROOT);
  try {
    for (const j of jobs) {
      console.log(`render ${j.scene} ${j.spec.width}x${j.spec.height}@${j.spec.fps}`);
      const secs = await exportJob(session, j, console.log);
      console.log(`  -> ${j.out}`);
      if (withSound) {
        const soundFile = findSoundFile(file);
        if (!soundFile) throw new Error(`--sound: no sound.ts next to ${file}`);
        const wav = join(OUT, `${basename(j.out, ".mp4")}.wav`);
        writeFileSync(wav, wavBytes(renderTrack(await loadTrack(soundFile, j.scene)).data));
        const final = j.out.replace(/\.mp4$/, "_sound.mp4");
        mux(j.out, wav, final);
        console.log(`  -> ${final} (${secs.toFixed(2)}s video + sound)`);
      }
    }
  } finally {
    await closeSession(session);
  }
  return 0;
}


async function main(): Promise<number> {
  switch (command) {
    case "render": return cmdRender();
    case "doctor": {
      const { chromium } = await import("playwright-core");
      const b = await chromium.launch({ executablePath: process.env.MOTIONLAB_CHROMIUM || undefined });
      console.log(`chromium ${b.version()}`);
      await b.close();
      return 0;
    }
    case "formats":
      for (const [k, [w, h]] of Object.entries(BASE_SIZES)) console.log(`${k.padEnd(11)} ${w}x${h}`);
      console.log(`fps         ${FPS_CHOICES.join(", ")} (default ${DEFAULT_FPS})`);
      console.log(`palettes    ${Object.keys(PALETTES).join(" ")}`);
      return 0;
    case "list": {
      const files = positionals[0] ? [positionals[0]] : [...new Bun.Glob("animations/*/scene.ts").scanSync(ROOT)].sort();
      for (const f of files) console.log(`${dirname(f)}: ${listScenes(readFileSync(join(ROOT, f), "utf8")).join(" ")}`);
      return 0;
    }
    case "sfx":
      console.log(Object.keys(SFX).sort().join("\n"));
      return 0;
    case "audio": {
      const [soundFile, scene] = positionals;
      if (!soundFile || !scene) throw new Error("usage: audio <sound.ts> <Scene>");
      const r = renderTrack(await loadTrack(soundFile, scene));
      mkdirSync(OUT, { recursive: true });
      const out = join(OUT, `${scene}.wav`);
      writeFileSync(out, wavBytes(r.data, r.sr));
      const s = stats(r.data, r.sr);
      console.log(`${out}\nduration ${s.duration.toFixed(2)}s  peak ${s.peakDb.toFixed(1)} dB  rms ${s.rmsDb.toFixed(1)} dB`);
      return 0;
    }
    case "mux": {
      const [video, audio] = positionals;
      if (!video || !audio) throw new Error("usage: mux <video> <audio>");
      console.log(mux(video, audio, video.replace(/\.[^.]+$/, "_sound.mp4")));
      return 0;
    }
    case "new": {
      const name = toSnake(positionals[0] ?? "");
      if (!name) throw new Error("usage: new <name>");
      const dir = join(ROOT, "animations", name);
      if (existsSync(dir)) throw new Error(`${dir} already exists`);
      mkdirSync(dir, { recursive: true });
      writeFileSync(join(dir, "scene.ts"), template(toCamel(name)));
      console.log(join(dir, "scene.ts"));
      return 0;
    }
    case "preview": {
      const [file, scene] = positionals;
      if (!file || !scene) throw new Error("usage: preview <file> <Scene> [--format f] [--palette p]");
      const { createServer } = await import("vite");
      const server = await createServer({ root: ROOT, server: { open: false } });
      await server.listen();
      const q = new URLSearchParams({ file, scene, format: String(flags.format ?? "horizontal"), palette: String(flags.palette ?? "neon") });
      console.log(`open ${server.resolvedUrls?.local[0]}player.html?${q}`);
      await new Promise(() => {}); // until Ctrl-C
      return 0;
    }
    default:
      console.log("commands: render list formats new preview sfx audio mux doctor");
      return command === "help" ? 0 : 2;
  }
}

function template(cls: string): string {
  return `import { Graphics } from "pixi.js";
import * as fx from "../../motionlab/fx";
import { MotionScene } from "../../motionlab/scene";
import { progress } from "../../motionlab/timing";

// --- Easy-to-tweak parameters -------------------------------------------------
const DURATION = 4;
const RADIUS = 1.5;

export class ${cls} extends MotionScene {
  readonly duration = DURATION;
  private ring = new Graphics();

  build(): void {
    this.world.addChild(this.ring);
  }

  update(t: number): void {
    // Pure function of t: no clocks, no randomness.
    fx.drawGlowCircle(this.ring, RADIUS * progress(t, 0, 1), this.palette.colors[0]!);
  }
}
`;
}

main().then((c) => process.exit(c), (e) => { console.error(`error: ${e.message}`); process.exit(1); });
