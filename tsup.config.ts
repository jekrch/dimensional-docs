import { cpSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { resolve as resolvePath } from "node:path";
import { inlineFontCss } from "./src/node/fonts";
import { readStarter } from "./src/node/starter";
import { defineConfig } from "tsup";

export default defineConfig([
  {
    entry: {
      index: "src/index.ts",
      core: "src/core/index.ts",
      figures: "src/figures/index.ts",
      styles: "src/styles/dimensional.css",
    },
    format: ["esm", "cjs"],
    dts: { entry: { index: "src/index.ts", core: "src/core/index.ts", figures: "src/figures/index.ts" } },
    // One copy of each module across index and core: the overlay stack is
    // module state, and a host's overlays must share DimDoc's.
    splitting: true,
    sourcemap: true,
    // No clean here: tsup runs the configs side by side, and this one's
    // clean would land after the others had written their types. The
    // build script empties dist/ first instead.
    clean: false,
    minify: true,
    // Every component touches hooks or the DOM, so the entry is client-only.
    banner: { js: '"use client";' },
    external: ["react", "react-dom", "react/jsx-runtime"],
  },
  {
    // The figure kit's styles, apart from the main stylesheet so pages
    // without live figures don't carry them. (An entry of its own: the key
    // `figures` is taken by the kit's script above.)
    entry: { figures: "src/styles/figures.css" },
    minify: true,
    // The bundled web fonts: fonts.css and its files for a site, and
    // fonts.inline.css, the same faces written in as data, for `dmdoc html`.
    async onSuccess() {
      mkdirSync("dist/fonts", { recursive: true });
      cpSync("src/styles/fonts", "dist/fonts", { recursive: true });
      const css = readFileSync("src/styles/fonts.css", "utf8");
      writeFileSync("dist/fonts.css", css);
      writeFileSync("dist/fonts.inline.css", inlineFontCss(css, "src/styles/fonts"));
    },
  },
  {
    // The toolchain as functions, and the editor palettes as plain data: no
    // React, no DOM, no file system, so they run in a build script or a
    // server and aren't marked client-only.
    entry: { tools: "src/tools/index.ts", themes: "src/themes/index.ts" },
    format: ["esm", "cjs"],
    dts: true,
    sourcemap: true,
    minify: true,
  },
  {
    // The Vite plugin: Node, with the parser and tools bundled in.
    entry: { vite: "src/vite/index.ts" },
    format: ["esm", "cjs"],
    platform: "node",
    target: "node20",
    dts: true,
    sourcemap: true,
    // Shiki is an optional peer, loaded only if it's there.
    external: ["vite", "shiki"],
  },
  {
    // The page runtime `dmdoc html` writes into a page: React and the
    // framework in one classic script (`DimensionalRuntime`), read by the
    // CLI from beside itself. Not an export of the package.
    entry: { runtime: "src/page/runtime.ts" },
    format: ["iife"],
    globalName: "DimensionalRuntime",
    platform: "browser",
    target: "es2020",
    outExtension: () => ({ js: ".js" }),
    noExternal: [/.*/],
    define: { "process.env.NODE_ENV": '"production"' },
    minify: true,
  },
  {
    // The same runtime for `dmdoc html --artifact`, for hosts that never let
    // a page save a file (a Claude artifact): `saveFile` becomes a no-op, so
    // the page carries no download code for the host to flag. The page
    // shows no save control either way.
    entry: { "runtime-artifact": "src/page/runtime.ts" },
    format: ["iife"],
    globalName: "DimensionalRuntime",
    platform: "browser",
    target: "es2020",
    outExtension: () => ({ js: ".js" }),
    noExternal: [/.*/],
    define: { "process.env.NODE_ENV": '"production"' },
    minify: true,
    esbuildPlugins: [
      {
        name: "no-save",
        setup(b) {
          b.onResolve({ filter: /(^|\/)saveFile$/ }, (args) => ({
            path: resolvePath(args.resolveDir, args.path.replace(/saveFile$/, "saveFile.none.ts")),
          }));
        },
      },
    ],
  },
  {
    // The static copy `dmdoc html` writes into a page, rendered in Node:
    // React's server renderer and the framework in one module, read by the
    // CLI from beside itself. Not an export of the package.
    entry: { prerender: "src/page/prerender.ts" },
    format: ["esm"],
    platform: "node",
    target: "node20",
    noExternal: [/.*/],
    // renderToString alone: the legacy server build, not the streaming
    // renderers `react-dom/server` brings with it (a third of the size).
    esbuildPlugins: [
      {
        name: "react-dom-server-legacy",
        setup(b) {
          b.onResolve({ filter: /^react-dom\/server$/ }, () => ({
            path: createRequire(import.meta.url).resolve("react-dom/package.json").replace(/package\.json$/, "cjs/react-dom-server-legacy.node.production.js"),
          }));
        },
      },
    ],
    define: { "process.env.NODE_ENV": '"production"' },
    minify: true,
  },
  {
    entry: { cli: "src/cli/bin.ts" },
    format: ["esm"],
    platform: "node",
    target: "node20",
    sourcemap: true,
    banner: { js: "#!/usr/bin/env node" },
    define: {
      __DMDOC_VERSION__: JSON.stringify(createRequire(import.meta.url)("./package.json").version),
      // `dmdoc new`'s starter site, so the command needs no files beside it.
      __DMDOC_STARTER__: JSON.stringify(JSON.stringify(readStarter("starter"))),
    },
  },
]);
