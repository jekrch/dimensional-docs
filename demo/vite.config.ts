import { join } from "node:path";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { dimensional } from "../src/vite/index";

// The demo site: the package's own source rendering the pages in demo/content/,
// read at build time by the package's own Vite plugin.
// Served from GitHub Pages at /dimensional-docs/, so the base is the repo name.
export default defineConfig({
  root: import.meta.dirname,
  base: process.env.DEMO_BASE ?? "/dimensional-docs/",
  // The page runtime: what a page saved as a web page carries to come up live.
  plugins: [react(), dimensional({ runtime: { figures: "./figures.tsx", framework: "../src/index.ts" } })],
  server: { fs: { allow: [".."] } },
  build: {
    outDir: "../dist-demo",
    emptyOutDir: true,
    // The landing page at the root, the docs, and the playground beside them (which carries the parser and lint).
    rollupOptions: {
      input: {
        landing: join(import.meta.dirname, "index.html"),
        main: join(import.meta.dirname, "docs.html"),
        playground: join(import.meta.dirname, "playground.html"),
      },
    },
  },
});
