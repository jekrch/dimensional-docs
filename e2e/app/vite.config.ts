import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { createServer, defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import { dimensional } from "../../src/vite/index";

const root = import.meta.dirname;
const outDir = join(root, "../../dist-e2e");

/**
 * After the build, renders ssr-entry.tsx in Node (no window, no document)
 * and writes the markup into the built hydrate.html, so the hydration test
 * loads real server HTML, as a docs site that renders ahead of time sends.
 */
function prerender(): Plugin {
  return {
    name: "e2e-prerender",
    apply: "build",
    async closeBundle() {
      const server = await createServer({
        configFile: false,
        root,
        logLevel: "error",
        appType: "custom",
        plugins: [react(), dimensional()],
        server: { middlewareMode: true, hmr: false, fs: { allow: ["../.."] } },
      });
      try {
        const { render } = (await server.ssrLoadModule("/ssr-entry.tsx")) as { render: () => string };
        const file = join(outDir, "hydrate.html");
        const html = readFileSync(file, "utf8");
        if (!html.includes("<!--ssr-->")) throw new Error("hydrate.html has no <!--ssr--> placeholder");
        writeFileSync(file, html.replace("<!--ssr-->", render()));
      } finally {
        await server.close();
      }
    },
  };
}

// The browser tests' host fixture: the demo's pages in overlay and embedded
// mode, inside a stand-in app and a stand-in site, plus a server-rendered
// page to hydrate. Built, never deployed.
export default defineConfig({
  root,
  base: "/",
  // dimensional(): the demo's figures import a document of their own.
  plugins: [react(), dimensional(), prerender()],
  server: { fs: { allow: ["../.."] } },
  build: {
    outDir,
    emptyOutDir: true,
    rollupOptions: { input: { main: join(root, "index.html"), hydrate: join(root, "hydrate.html") } },
  },
});
