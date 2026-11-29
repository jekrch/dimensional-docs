import react from "@vitejs/plugin-react";
import { dimensional } from "@jekrch/dimensional-docs/vite";
import { defineConfig } from "vite";

// `dimensional()` reads docs/*.md and docs/collection.json at build time,
// so the browser gets parsed pages, not a Markdown parser. BASE is set by
// the Pages workflow to the repo's path (/<repo>/).
export default defineConfig({
  base: process.env.BASE ?? "/",
  plugins: [react(), dimensional()],
});
