import { realpathSync } from "node:fs";
import { configDefaults, defineConfig } from "vitest/config";
import { ROOT } from "./motionlab/home.ts";
import { homeImports } from "./motionlab/home-imports.ts";

/** The user's folder of brands, animations and outputs, set by the CLI; served besides the Graft, at /@fs/<path>. */
const home = process.env.MOTION_HOME ? realpathSync(process.env.MOTION_HOME) : undefined;

// Root = repo root: player.html and the example scenes are served as-is.
export default defineConfig({
  root: ROOT,
  plugins: home ? [homeImports(home)] : [],
  server: { port: 5173, strictPort: false, fs: { allow: [ROOT, ...(home ? [home] : [])] } },
  // Known before the first scene asks for them: finding one later reloads the page in the middle of a render.
  optimizeDeps: { include: ["pixi.js", "three"] },
  build: { rollupOptions: { input: "player.html" } },
  // The tests of the home's animations run too. tests/cmp needs an AFE checkout: `just test-ui`.
  test: { include: ["tests/**/*.test.ts", "animations/**/*.test.ts", ...(home ? [`${home.replace(/[()[\]{}*?!+@|]/g, "\\$&")}/animations/**/*.test.ts`] : [])], exclude: [...configDefaults.exclude, "tests/cmp/**"] },
});
