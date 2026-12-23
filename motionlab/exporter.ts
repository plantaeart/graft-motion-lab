/**
 * Deterministic video export: headless Chromium loads the player, the exporter owns the clock
 * (t = i / fps), grabs each frame as PNG and pipes it to ffmpeg. No realtime recording, no drops.
 */
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { chromium, type Browser } from "playwright-core";
import { createServer, type ViteDevServer } from "vite";
import type { RenderSpec } from "./formats";
import { buildFfmpegArgs } from "./render";
import { frameCount, frameTime } from "./timing";

export interface Session { server: ViteDevServer; browser: Browser; url: string }

export async function openSession(root: string): Promise<Session> {
  const server = await createServer({ root, logLevel: "error", server: { port: 5173, strictPort: false, host: "127.0.0.1" } });
  await server.listen();
  const url = server.resolvedUrls?.local[0]?.replace(/\/$/, "");
  if (!url) throw new Error("vite did not report a url");
  const browser = await chromium.launch({
    headless: true,
    executablePath: process.env.MOTIONLAB_CHROMIUM || undefined,
    chromiumSandbox: process.env.MOTIONLAB_NO_SANDBOX ? false : undefined, // containers (Dockerfile sets it)
    // SwiftShader: software WebGL, so headless export works without a GPU (and is deterministic).
    args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist", "--force-color-profile=srgb"],
  });
  return { server, browser, url };
}

export async function closeSession(s: Session): Promise<void> {
  await s.browser.close();
  await s.server.close();
}

/** `file`, `brandUrl`: URLs of the scene file and of the brand folder on the Vite server. */
export interface Job { file: string; scene: string; spec: RenderSpec; draft: boolean; palette: string; brand?: string; brandUrl?: string; out: string; still: boolean; at?: number }

/** Render one job. Returns the seconds of video written (0 for a still). */
export async function exportJob(s: Session, job: Job, log: (m: string) => void = () => {}): Promise<number> {
  const page = await s.browser.newPage({ viewport: { width: 640, height: 360 }, deviceScaleFactor: 1 });
  try {
    const q = new URLSearchParams({
      file: job.file, scene: job.scene, format: job.spec.format, fps: String(job.spec.fps),
      scale: String(job.spec.scale), palette: job.palette, mode: "export",
      ...(job.brand && job.brandUrl ? { brand: job.brand, brandUrl: job.brandUrl } : {}),
    });
    await page.goto(`${s.url}/player.html?${q}`);
    await page.waitForFunction(() => window.motion || window.motionError, undefined, { timeout: 60_000 });
    const err = await page.evaluate(() => window.motionError);
    if (err) throw new Error(`scene failed to load:\n${err}`);
    const duration = await page.evaluate(() => window.motion!.duration);
    const frames = frameCount(duration, job.spec.fps);
    const grab = (t: number) => page.evaluate((tt) => { window.motion!.renderAt(tt); return window.motion!.frame(); }, t);

    mkdirSync(dirname(job.out), { recursive: true });
    if (job.still) {
      if (job.at !== undefined && job.at > duration) throw new Error(`still time ${job.at}s is past the end of ${job.scene} (${duration.toFixed(2)}s)`);
      writeFileSync(job.out, Buffer.from(await grab(job.at ?? frameTime(frames - 1, job.spec.fps)), "base64"));
      return 0;
    }
    const ff = Bun.spawn(buildFfmpegArgs(job.spec.fps, job.out), { stdin: "pipe", stdout: "inherit", stderr: "inherit" });
    let next = grab(frameTime(0, job.spec.fps)); // the browser renders frame i+1 while ffmpeg takes frame i
    try {
      for (let i = 0; i < frames; i++) {
        const png = await next;
        if (i + 1 < frames) next = grab(frameTime(i + 1, job.spec.fps));
        ff.stdin.write(Buffer.from(png, "base64"));
        if (i % 30 === 0) await ff.stdin.flush();
        if (i % 120 === 0) log(`  frame ${i}/${frames}`);
      }
      await ff.stdin.end();
      if ((await ff.exited) !== 0) throw new Error("ffmpeg failed");
    } catch (e) {
      next.catch(() => {});
      ff.kill();
      rmSync(job.out, { force: true }); // never leave a truncated video that looks finished
      throw e;
    }
    return frames / job.spec.fps;
  } finally {
    await page.close();
  }
}
