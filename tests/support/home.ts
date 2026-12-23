import { mkdirSync, mkdtempSync, realpathSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fingerprint, type Made } from "../../core/record";
import { diskFiles } from "../../motionlab/home";
import { changeRecord } from "../../motionlab/record-file";

/** An empty folder whose path has a space and an accent. */
export const tempFolder = (): string => realpathSync(mkdtempSync(join(tmpdir(), "motion é ")));

export function write(root: string, files: Record<string, string>): void {
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), text);
  }
}

export const brandJson = (name: string, more: object = {}): string =>
  JSON.stringify({ name, colors: { bgTop: "#101014", bgBottom: "#050507", accents: ["#FF4D2E"], text: "#FFFFFF" }, ...more });

/** A render as the CLI leaves it: the file and its entry in the record of its folder. */
export async function render(home: string, path: string, made: Partial<Made> & Pick<Made, "scene">): Promise<void> {
  write(home, { [path]: `bytes of ${path}` });
  const { list, read } = diskFiles(home);
  const entry: Made = { kind: "video", class: "Intro", format: "square", fps: 30, ...made, sources: await fingerprint(list, read, "", made) };
  await changeRecord(join(home, dirname(path)), (record) => record.set(path.slice(path.lastIndexOf("/") + 1), entry));
}

/** Two brands that share `intro`; `solo` is acme's alone; one render without a brand. */
export async function makeHome(root = tempFolder()): Promise<string> {
  write(root, {
    "brands/acme/brand.json": brandJson("Acme", {
      copy: { tagline: "We build things" }, logos: { primary: "assets/logo.svg", photo: "assets/logo.png" }, audio: "assets/jingle.mp3",
    }),
    "brands/acme/assets/logo.svg": "<svg xmlns='http://www.w3.org/2000/svg' width='8' height='8'/>",
    "brands/acme/assets/logo.png": "png",
    "brands/acme/assets/jingle.mp3": "mp3",
    "brands/zen/brand.json": brandJson("Zen"),
    "animations/intro/scene.ts": "export class Intro {}\n",
    "animations/solo/scene.ts": "export class Solo {}\n",
    "animations/plain/scene.ts": "export class Plain {}\n",
  });
  await render(root, "outputs/acme/Intro_square_30fps.mp4", { scene: "animations/intro/scene.ts", brand: "acme" });
  await render(root, "outputs/acme/Solo_square_30fps.gif", { scene: "animations/solo/scene.ts", class: "Solo", brand: "acme", kind: "gif" });
  await render(root, "outputs/zen/Intro_square_30fps.mp4", { scene: "animations/intro/scene.ts", brand: "zen" });
  await render(root, "outputs/Plain_square_30fps_draft.mp4", { scene: "animations/plain/scene.ts", class: "Plain", palette: "neon", draft: true });
  return root;
}
