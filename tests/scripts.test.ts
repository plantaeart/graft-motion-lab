import { spawnSync } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const PROBE = join(__dirname, "..", ".agents/skills/motion-review/scripts/probe.sh");
const hasFfmpeg = spawnSync("ffmpeg", ["-version"]).status === 0;

describe.skipIf(!hasFfmpeg)("probe.sh", () => {
  for (const [size, fps, orientation] of [["320x180", 30, "horizontal"], ["180x320", 60, "vertical"], ["240x240", 120, "square"]] as const)
    it(`reports ${orientation} ${fps}fps`, () => {
      const video = join(mkdtempSync(join(tmpdir(), "probe-")), "v.mp4");
      const mk = spawnSync("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", `testsrc=size=${size}:rate=${fps}:duration=2`, "-pix_fmt", "yuv420p", video]);
      expect(mk.status).toBe(0);
      const out = spawnSync("bash", [PROBE, video], { encoding: "utf8" }).stdout;
      expect(out).toContain(`resolution:  ${size}`);
      expect(out).toContain(`orientation: ${orientation}`);
      expect(out).toContain(`fps:         ${fps}`);
      expect(out).toContain(`frames:      ${fps * 2}`);
    });
});
