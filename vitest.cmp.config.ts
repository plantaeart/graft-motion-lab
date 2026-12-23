import { resolve } from "node:path";
import { svelte } from "@sveltejs/vite-plugin-svelte";
import { svelteTesting } from "@testing-library/svelte/vite";
import { defineConfig } from "vitest/config";

const here = import.meta.dirname;
/** An AFE checkout: its own small components are rendered for real. */
const afe = resolve(here, process.env.AFE_DIR || "../../agent-for-everyone");

export default defineConfig({
  root: here,
  plugins: [svelte({ configFile: false, compilerOptions: { runes: true } }), svelteTesting()],
  resolve: { alias: { $afe: `${here}/tests/cmp/afe.ts`, "@afe-lib": `${afe}/src/lib` }, dedupe: ["svelte"] },
  test: { environment: "jsdom", include: ["tests/cmp/**/*.test.ts"], setupFiles: ["tests/cmp/setup.ts"] },
});
