import { defineConfig } from "vitest/config";

// Root = repo root: player.html and animations/<name>/scene.ts are served as-is.
export default defineConfig({
  server: { port: 5173, strictPort: false },
  build: { rollupOptions: { input: "player.html" } },
  test: { include: ["tests/**/*.test.ts", "animations/**/*.test.ts"] },
});
