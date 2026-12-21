import { spawnSync } from "node:child_process";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const CLI = join(__dirname, "..", "motionlab", "cli.ts");
const KIT = ["brand", "example", "animations/brand_showcase/scene.ts", "BrandShowcase"];
const run = (...args: string[]) => spawnSync("bun", ["run", CLI, ...args], { encoding: "utf8" });

describe("brand command", () => {
  it("refuses flags it does not use", () => {
    const r = run(...KIT, "--draft", "--dry-run");
    expect(r.status).not.toBe(0);
    expect(r.stderr).toContain("--draft");
  });
  it("plans the stills before the videos, with the GIF and WebP steps", () => {
    const out = run(...KIT, "--dry-run").stdout;
    expect(out.indexOf(".png")).toBeLessThan(out.indexOf(".mp4"));
    expect(out).toContain("palettegen");
    expect(out).toContain("libwebp_anim");
  });
});
