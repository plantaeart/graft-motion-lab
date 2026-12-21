#!/usr/bin/env bun
/** motionlab CLI: `bun run motionlab/cli.ts <command>` (the justfile wraps these). */
import { existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { basename, dirname, join, relative, resolve } from "node:path";
import { SFX, renderTrack, stats, wavBytes } from "./audio";
import { brandWarnings, parseBrand, type Brand } from "./brand";
import { closeSession, exportJob, openSession, type Job } from "./exporter";
import { BASE_SIZES, DEFAULT_FPS, FPS_CHOICES, makeSpec, parseFormatList, parseFpsList } from "./formats";
import { PALETTES } from "./theme";
import { GIF_PROFILE, WEBP_PROFILE, buildFfmpegArgs, buildGifArgs, buildWebpArgs, effectiveSpec, listScenes, outputName, parseArgs, shrinkEncoding, toCamel, toSnake, type Encoding } from "./render";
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

/** Read and validate brands/<slug>/brand.json, warn about readability, check the assets exist. */
function loadBrand(slug: string): Brand {
  const dir = join(ROOT, "brands", slug);
  const path = join(dir, "brand.json");
  if (!existsSync(path)) throw new Error(`brand '${slug}' not found: brands/${slug}/brand.json`);
  let json: unknown;
  try { json = JSON.parse(readFileSync(path, "utf8")); }
  catch (e) { throw new Error(`brands/${slug}/brand.json is not valid JSON: ${(e as Error).message}`, { cause: e }); }
  const brand = parseBrand(slug, json);
  for (const w of brandWarnings(brand)) console.warn(`warning: ${w}`);
  for (const [field, p] of [...Object.entries(brand.logos), ...Object.entries(brand.fonts), ...(brand.audio ? [["audio", brand.audio]] : [])])
    if (!existsSync(join(dir, p as string))) throw new Error(`brands/${slug}/brand.json: ${field} points to a missing file: ${p}`);
  return brand;
}

interface RunOptions {
  sceneFile: string;
  sound: boolean;
  gif: boolean;
  webp: boolean;
  maxWidth?: number;
  maxBytes?: number;
  brand?: Brand;
}

const positiveFlag = (key: string): number | undefined => {
  const v = flags[key];
  if (v === undefined) return undefined;
  const n = Number(v);
  if (!Number.isFinite(n) || n <= 0) throw new Error(`--${key} must be a positive number`);
  return n;
};

/** A command that ignores a flag would silently do something else than asked. */
function onlyFlags(name: string, allowed: string[]): void {
  for (const key of Object.keys(flags)) if (!allowed.includes(key)) throw new Error(`${name} does not take --${key}`);
}

type EncodingKind = "gif" | "webp";
const encodeArgs = (kind: EncodingKind, src: string, out: string, enc: Encoding): string[] =>
  kind === "gif" ? buildGifArgs(src, out, enc.fps, enc.maxWidth) : buildWebpArgs(src, out, enc.fps, enc.maxWidth);
const firstEncoding = (kind: EncodingKind, o: RunOptions): Encoding => {
  const profile = kind === "gif" ? GIF_PROFILE : WEBP_PROFILE;
  return { fps: profile.fps, maxWidth: o.maxWidth ?? profile.maxWidth };
};

/** Encode a rendered mp4 as GIF or WebP, dropping fps then width until it fits the byte budget. */
function encode(src: string, out: string, kind: EncodingKind, o: RunOptions): void {
  const maxBytes = o.maxBytes ?? (kind === "gif" ? GIF_PROFILE.maxBytes : WEBP_PROFILE.maxBytes);
  let enc = firstEncoding(kind, o);
  for (;;) {
    const r = Bun.spawnSync(encodeArgs(kind, src, out, enc), { stderr: "pipe" });
    if (r.exitCode !== 0) throw new Error(`ffmpeg failed: ${r.stderr.toString()}`);
    const size = statSync(out).size;
    if (size <= maxBytes) {
      console.log(`  -> ${out} (${(size / 1e6).toFixed(2)} MB, ${enc.fps} fps, max ${enc.maxWidth} px)`);
      return;
    }
    const next = shrinkEncoding(enc);
    if (!next) {
      rmSync(out, { force: true });
      throw new Error(`${out} is ${(size / 1e6).toFixed(2)} MB, over the ${(maxBytes / 1e6).toFixed(2)} MB budget; shorten the scene or pass a smaller --max-width`);
    }
    console.log(`  ${(size / 1e6).toFixed(2)} MB is over ${(maxBytes / 1e6).toFixed(1)} MB: retrying at ${next.fps} fps, ${next.maxWidth} px`);
    enc = next;
  }
}

function printJobs(jobs: Job[], o: RunOptions): void {
  for (const j of jobs) {
    console.log(`${j.scene} ${j.spec.width}x${j.spec.height}@${j.spec.fps} -> ${j.out}`);
    if (j.still) continue;
    console.log(`  ${buildFfmpegArgs(j.spec.fps, j.out).join(" ")}`);
    for (const kind of ["gif", "webp"] as const)
      if (o[kind]) console.log(`  ${encodeArgs(kind, j.out, j.out.replace(/\.mp4$/, `.${kind}`), firstEncoding(kind, o)).join(" ")}`);
  }
}

async function runJobs(jobs: Job[], o: RunOptions): Promise<void> {
  const session = await openSession(ROOT);
  try {
    for (const j of jobs) {
      console.log(`render ${j.scene} ${j.spec.width}x${j.spec.height}@${j.spec.fps}`);
      const secs = await exportJob(session, j, console.log);
      console.log(`  -> ${j.out}`);
      if (j.still) continue;
      if (o.sound) {
        const soundFile = findSoundFile(o.sceneFile);
        const final = j.out.replace(/\.mp4$/, "_sound.mp4");
        if (soundFile) {
          const wav = join(dirname(j.out), `${basename(j.out, ".mp4")}.wav`);
          writeFileSync(wav, wavBytes(renderTrack(await loadTrack(soundFile, j.scene)).data));
          mux(j.out, wav, final);
        } else if (o.brand?.audio) {
          mux(j.out, join(ROOT, "brands", o.brand.slug, o.brand.audio), final);
        } else throw new Error(`--sound: no sound.ts next to ${o.sceneFile}${o.brand ? " and no audio in brand.json" : ""}`);
        console.log(`  -> ${final} (${secs.toFixed(2)}s video + sound)`);
      }
      if (o.gif) encode(j.out, j.out.replace(/\.mp4$/, ".gif"), "gif", o);
      if (o.webp) encode(j.out, j.out.replace(/\.mp4$/, ".webp"), "webp", o);
    }
  } finally {
    await closeSession(session);
  }
}

async function cmdRender(): Promise<number> {
  const [file, scene] = positionals;
  if (!file) throw new Error("usage: render <file> [Scene] [--format a,b|all] [--fps 30,60] [--scale n] [--palette p | --brand slug] [--draft] [--still [--at s]] [--sound] [--gif] [--webp] [--max-width px] [--max-bytes n] [--dry-run]");
  if (!existsSync(file)) throw new Error(`${file} not found`);
  const rel = relative(ROOT, resolve(file));
  if (rel.startsWith("..")) throw new Error(`${file} is outside the repo (${ROOT}); scenes must live in animations/<name>/`);
  const draft = flags.draft === true, still = flags.still === true, withSound = flags.sound === true;
  const gif = flags.gif === true, webp = flags.webp === true;
  if (withSound && still) throw new Error("--sound cannot be used with --still");
  if ((gif || webp) && still) throw new Error("--gif and --webp cannot be used with --still");
  const at = flags.at === undefined ? undefined : Number(flags.at);
  if (at !== undefined && (!still || !(at >= 0))) throw new Error("--at needs --still and a time in seconds");
  const brandSlug = flags.brand === undefined ? undefined : String(flags.brand);
  if (brandSlug && flags.palette !== undefined) throw new Error("--brand and --palette cannot be combined");
  const brand = brandSlug ? loadBrand(brandSlug) : undefined;
  const palette = String(flags.palette ?? "neon");
  if (!brandSlug && !(palette in PALETTES)) throw new Error(`unknown palette '${palette}'; choose from ${Object.keys(PALETTES).sort().join(", ")}`);
  const scale = Number(flags.scale ?? 1);
  const formats = parseFormatList(String(flags.format ?? "horizontal"));
  const fpsList = parseFpsList(String(flags.fps ?? DEFAULT_FPS));
  const outDir = brandSlug ? join(OUT, brandSlug) : OUT;
  const jobs: Job[] = scenesOf(file, scene).flatMap((sc) =>
    formats.flatMap((format) =>
      (still ? [fpsList[0]!] : fpsList).map((fps) => {
        const spec = effectiveSpec(makeSpec({ format, fps, scale }), draft);
        return { file: rel, scene: sc, spec, palette, brand: brandSlug, out: join(outDir, `${outputName(sc, spec, draft)}.${still ? "png" : "mp4"}`), still, at };
      }),
    ),
  );
  const opts: RunOptions = { sceneFile: file, sound: withSound, gif, webp, maxWidth: positiveFlag("max-width"), maxBytes: positiveFlag("max-bytes"), brand };
  if (flags["dry-run"]) { printJobs(jobs, opts); return 0; }
  await runJobs(jobs, opts);
  return 0;
}

/** The whole kit of one brand: mp4 (+ sound), GIF, WebP and a still per format, into outputs/<slug>/. */
async function cmdBrand(): Promise<number> {
  const [slug, file, scene] = positionals;
  if (!slug || !file) throw new Error("usage: brand <slug> <file> [Scene] [--format a,b|all] [--fps n] [--max-width px] [--max-bytes n] [--dry-run]");
  onlyFlags("brand", ["format", "fps", "max-width", "max-bytes", "dry-run"]);
  if (!existsSync(file)) throw new Error(`${file} not found`);
  const rel = relative(ROOT, resolve(file));
  if (rel.startsWith("..")) throw new Error(`${file} is outside the repo (${ROOT}); scenes must live in animations/<name>/`);
  const brand = loadBrand(slug);
  const formats = parseFormatList(String(flags.format ?? "horizontal,vertical,square"));
  const fpsList = parseFpsList(String(flags.fps ?? "30"));
  const job = (sc: string, format: string, fps: number, still: boolean): Job => {
    const spec = makeSpec({ format, fps });
    return { file: rel, scene: sc, spec, palette: brand.palette.name, brand: slug, out: join(OUT, slug, `${outputName(sc, spec, false)}.${still ? "png" : "mp4"}`), still, at: still ? brand.stillAt : undefined };
  };
  const scenes = scenesOf(file, scene);
  // Stills first: a wrong stillAt then fails in seconds instead of after every video.
  const jobs: Job[] = [
    ...scenes.flatMap((sc) => formats.map((format) => job(sc, format, fpsList[0]!, true))),
    ...scenes.flatMap((sc) => formats.flatMap((format) => fpsList.map((fps) => job(sc, format, fps, false)))),
  ];
  const opts: RunOptions = {
    sceneFile: file, sound: findSoundFile(file) !== null || brand.audio !== undefined, gif: true, webp: true,
    maxWidth: positiveFlag("max-width"), maxBytes: positiveFlag("max-bytes"), brand,
  };
  if (flags["dry-run"]) { printJobs(jobs, opts); return 0; }
  await runJobs(jobs, opts);
  return 0;
}


async function main(): Promise<number> {
  switch (command) {
    case "render": return cmdRender();
    case "brand": return cmdBrand();
    case "brand-check": {
      const slug = positionals[0];
      if (!slug) throw new Error("usage: brand-check <slug>");
      onlyFlags("brand-check", []);
      const b = loadBrand(slug);
      const { palette: p } = b;
      console.log(`${b.name} (${slug})\n  background ${p.bgTop} -> ${p.bgBottom}\n  accents   ${p.colors.join(" ")}\n  text      ${p.text}`);
      console.log(`  logos     ${Object.keys(b.logos).join(", ") || "-"}`);
      console.log(`  fonts     ${Object.keys(b.fonts).join(", ") || "-"}`);
      console.log(`  audio     ${b.audio ?? "-"}`);
      return 0;
    }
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
      if (!file || !scene) throw new Error("usage: preview <file> <Scene> [--format f] [--palette p | --brand slug]");
      const { createServer } = await import("vite");
      const server = await createServer({ root: ROOT, server: { open: false } });
      await server.listen();
      const q = new URLSearchParams({ file, scene, format: String(flags.format ?? "horizontal"), palette: String(flags.palette ?? "neon") });
      if (flags.brand !== undefined) q.set("brand", String(flags.brand));
      console.log(`open ${server.resolvedUrls?.local[0]}player.html?${q}`);
      await new Promise(() => {}); // until Ctrl-C
      return 0;
    }
    default:
      console.log("commands: render brand brand-check list formats new preview sfx audio mux doctor");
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
