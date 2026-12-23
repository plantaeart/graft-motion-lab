/**
 * Lets the files of a home import what the examples of the Graft import (`../../motionlab/...`, `pixi.js`, `three`)
 * with nothing installed or linked in the home: those imports are answered with the Graft's own files and packages.
 */
import { dirname, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import type { Plugin } from "vite";
import { isInside, ROOT } from "./home.ts";

/** Where an import of a file of the home really is: a path of the Graft or a package name; null: in the home itself. */
export function graftImport(home: string, source: string, importer: string): string | null {
  if (!isInside(home, importer) || source.startsWith("/") || source.startsWith("\0")) return null;
  if (!source.startsWith(".")) return source;
  const target = resolve(dirname(importer), source);
  return isInside(resolve(home, "motionlab"), target) ? ROOT + target.slice(home.length) : null;
}

/** For the browser (scenes) and the tests. `home`: a real path. */
export const homeImports = (home: string): Plugin => ({
  name: "motion-home",
  enforce: "pre",
  resolveId(source, importer) {
    const target = importer && graftImport(home, source, importer.replace(/\?.*$/, ""));
    // Asked again as if a file of the library had it, so a scene gets the very same Pixi as the player.
    return target ? this.resolve(target, resolve(ROOT, "motionlab/player.ts"), { skipSelf: true }) : null;
  },
});

/** Imports a module of the home in Bun, whose own resolver cannot be told where the library is: bundled in memory first. */
export async function importFromHome(home: string, file: string): Promise<Record<string, unknown>> {
  if (!isInside(home, file)) return import(pathToFileURL(file).href);
  const built = await Bun.build({
    entrypoints: [file],
    target: "bun",
    throw: false,
    plugins: [{
      name: "motion-home",
      setup(build) {
        build.onResolve({ filter: /.*/ }, ({ path, importer }) => {
          const target = importer && graftImport(home, path, importer);
          return target ? { path: Bun.resolveSync(target, ROOT) } : undefined;
        });
      },
    }],
  });
  if (!built.success) throw new Error(`${file} could not be loaded:\n${built.logs.map(String).join("\n")}`);
  const url = URL.createObjectURL(built.outputs[0]!);
  try {
    return await import(url);
  } finally {
    URL.revokeObjectURL(url);
  }
}
