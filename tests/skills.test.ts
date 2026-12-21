import { readFileSync, readdirSync, statSync, existsSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const SKILLS = join(__dirname, "..", ".agents", "skills");
const dirs = readdirSync(SKILLS).filter((d) => statSync(join(SKILLS, d)).isDirectory());
const CUSTOM = ["motion-brief", "motion-scene-authoring", "motion-design", "motion-render", "motion-review", "motion-sound", "motion-verify", "brand-media", "app-context"];

function frontmatter(path: string): Record<string, string> {
  const m = readFileSync(path, "utf8").match(/^---\n([\s\S]*?)\n---\n/);
  expect(m, `${path} has no frontmatter`).toBeTruthy();
  const out: Record<string, string> = {};
  for (const line of m![1]!.split("\n")) {
    const i = line.indexOf(":");
    if (i > 0) out[line.slice(0, i).trim()] = line.slice(i + 1).trim();
  }
  return out;
}

describe("agent skills", () => {
  it("has the expected skills", () => {
    for (const s of [...CUSTOM, "grill-me", "grilling"]) expect(dirs).toContain(s);
  });
  for (const d of dirs) {
    it(`${d} is loadable`, () => {
      const f = frontmatter(join(SKILLS, d, "SKILL.md"));
      expect(f.name).toBe(d);
      expect((f.description ?? "").length).toBeGreaterThanOrEqual(20);
      const scripts = join(SKILLS, d, "scripts");
      if (existsSync(scripts))
        for (const s of readdirSync(scripts).filter((x) => x.endsWith(".sh"))) {
          expect(readFileSync(join(scripts, s), "utf8")).toMatch(/^#!(\/usr\/bin\/env bash|\/bin\/sh)\n/);
          expect(statSync(join(scripts, s)).mode & 0o111).not.toBe(0);
        }
    });
  }
  for (const c of CUSTOM)
    it(`${c} description says when to use`, () => {
      expect(frontmatter(join(SKILLS, c, "SKILL.md")).description!.toLowerCase()).toContain("use");
    });
  for (const c of CUSTOM)
    it(`${c} references only existing just recipes`, () => {
      const justfile = readFileSync(join(__dirname, "..", "justfile"), "utf8");
      const recipes = new Set([...justfile.matchAll(/^([a-z][\w-]*)\b.*:/gm)].map((m) => m[1]));
      const body = readFileSync(join(SKILLS, c, "SKILL.md"), "utf8");
      for (const m of body.matchAll(/`just ([a-z][\w-]*)/g)) expect(recipes.has(m[1]), `just ${m[1]}`).toBe(true);
    });
  it("no skill still mentions Manim tooling commands", () => {
    for (const d of dirs) {
      if (d.startsWith("afe") || d.startsWith("grill")) continue;
      const t = readFileSync(join(SKILLS, d, "SKILL.md"), "utf8");
      expect(t, d).not.toMatch(/from manim|python -m|pytest|ruff|MotionScene\(|\buv run\b/);
    }
  });
});
