/**
 * Browser entry. URL: /player.html?file=/animations/x/scene.ts&scene=X[&format=&fps=&scale=&palette=&brand=&brandUrl=&mode=export]
 * `file` and `brandUrl` (the brand folder) are URLs of this server: in the Graft, or under /@fs/ for the user's home.
 *
 * Exposes window.motion = { duration, width, height, renderAt(t), frame() } for the exporter.
 * In preview mode (default) the scene loops in real time with a wall clock; the exporter drives
 * renderAt(i / fps) itself, so both paths run the very same `scene.update(t)`.
 */
import { Application, Container, type Texture } from "pixi.js";
import { parseBrand, type Brand } from "./brand";
import { loadBrand } from "./brand-assets";
import { makeSpec } from "./formats";
import { gradientBackground } from "./fx";
import type { SceneClass } from "./scene";
import { getPalette } from "./theme";

declare global {
  interface Window {
    motion?: { duration: number; width: number; height: number; renderAt(t: number): void; frame(): string };
    motionError?: string;
  }
}

async function main(): Promise<void> {
  const q = new URLSearchParams(location.search);
  const file = q.get("file");
  const sceneName = q.get("scene");
  if (!file || !sceneName) throw new Error("player needs ?file=/animations/<name>/scene.ts&scene=<Class>");

  const spec = makeSpec({ format: q.get("format") ?? undefined, fps: q.has("fps") ? Number(q.get("fps")) : undefined, scale: q.has("scale") ? Number(q.get("scale")) : undefined });
  const brandSlug = q.get("brand");
  let brand: Brand | undefined;
  let logos: Record<string, Texture> = {};
  if (brandSlug) {
    const brandUrl = q.get("brandUrl") ?? "";
    const res = await fetch(`${brandUrl}/brand.json`);
    if (!res.ok) throw new Error(`brand '${brandSlug}' not found: ${brandUrl}/brand.json`);
    brand = parseBrand(brandSlug, await res.json());
    logos = await loadBrand(brand, brandUrl);
  }
  const palette = brand ? brand.palette : getPalette(q.get("palette"));

  const app = new Application();
  await app.init({
    width: spec.width, height: spec.height, resolution: 1, antialias: true, autoStart: false,
    preference: "webgl", preserveDrawingBuffer: true, background: palette.bgBottom,
  });
  document.body.appendChild(app.canvas);
  app.stage.addChild(gradientBackground(spec.width, spec.height, palette.bgTop, palette.bgBottom));

  const world = new Container();
  world.position.set(spec.width / 2, spec.height / 2);
  world.scale.set(spec.height / spec.frameHeight);
  app.stage.addChild(world);

  const mod = (await import(/* @vite-ignore */ file)) as Record<string, SceneClass>;
  const Scene = mod[sceneName];
  if (!Scene) throw new Error(`${file} has no export '${sceneName}'; found: ${Object.keys(mod).join(", ")}`);
  const scene = new Scene({ app, world, spec, palette, brand, logos });
  await scene.build();

  const renderAt = (t: number): void => {
    scene.update(t);
    app.render();
  };
  renderAt(0);
  window.motion = {
    duration: scene.duration, width: spec.width, height: spec.height, renderAt,
    frame: () => app.canvas.toDataURL("image/png").slice("data:image/png;base64,".length),
  };

  if (q.get("mode") !== "export") {
    const hud = document.getElementById("hud")!;
    const t0 = performance.now();
    const tick = (now: number): void => {
      const t = ((now - t0) / 1000) % scene.duration;
      renderAt(t);
      hud.textContent = `${sceneName} ${spec.format} t=${t.toFixed(2)}/${scene.duration.toFixed(2)}s`;
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }
}

main().catch((e) => {
  window.motionError = String(e?.stack ?? e);
  console.error(e);
});
