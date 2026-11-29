import { createHash } from "node:crypto";
import { resolve } from "node:path";
import type { Plugin, ResolvedConfig } from "vite";

/**
 * The page runtime: what a page saved as a web page (`DimDoc`'s
 * `exportHtml`) carries so it comes up as the live page. It holds React, the
 * framework and the host's figure registry, and nothing else of the app; the
 * page's own document travels in the file as data.
 */
export interface RuntimeOptions {
  /**
   * The module that exports the figure registry `DimDoc` is given, relative
   * to Vite's root. Without it, a saved page's figures show their fallbacks.
   */
  figures?: string;
  /** The registry's export: `FIGURES` by default; `"default"` for the module's default export. */
  export?: string;
  /**
   * How the figures import the framework, so the runtime uses the very same
   * module and their `useDocState` reaches its documents:
   * `@jekrch/dimensional-docs` by default, or a path relative to Vite's root.
   */
  framework?: string;
}

const ENTRY = "virtual:dimensional-runtime";
const RESOLVED = `\0${ENTRY}`;
/** Where the dev server serves it, under the base. */
const DEV_PATH = "@dimensional/runtime.js";

/**
 * Builds the runtime as one classic script (an IIFE setting `DimensionalRuntime`).
 * `plugins` join the build, so figures can import what the app's plugins
 * load, such as a document as `./doc.md?dimensional`.
 */
export async function buildRuntime(config: ResolvedConfig, opts: RuntimeOptions, plugins: Plugin[] = []): Promise<string> {
  const { build, version } = await import("vite");
  const major = Number(version.split(".")[0]);
  const at = (s: string) => (s.startsWith(".") ? resolve(config.root, s) : s);
  const name = opts.export ?? "FIGURES";
  const entry = [
    `import { mountPage } from ${JSON.stringify(at(opts.framework ?? "@jekrch/dimensional-docs"))};`,
    !opts.figures
      ? "const registry = {};"
      : name === "default"
        ? `import registry from ${JSON.stringify(at(opts.figures))};`
        : `import { ${name} as registry } from ${JSON.stringify(at(opts.figures))};`,
    "export function mount(el, data) { return mountPage(el, data, registry); }",
  ].join("\n");
  const out = await build({
    configFile: false,
    root: config.root,
    mode: "production",
    logLevel: "warn",
    publicDir: false,
    resolve: { alias: config.resolve.alias, conditions: config.resolve.conditions, dedupe: ["react", "react-dom"] },
    define: { "process.env.NODE_ENV": JSON.stringify("production") },
    // Production JSX, by whichever compiler this Vite uses: Oxc from Vite 8, esbuild before.
    ...(major >= 8 ? ({ oxc: { jsx: { runtime: "automatic", development: false } } } as object) : { esbuild: { jsx: "automatic", jsxDev: false } }),
    plugins: [
      {
        name: "dimensional-runtime-entry",
        resolveId: (id) => (id === ENTRY ? RESOLVED : null),
        load: (id) => (id === RESOLVED ? entry : null),
      },
      ...plugins,
    ],
    build: {
      write: false,
      minify: true,
      sourcemap: false,
      copyPublicDir: false,
      emptyOutDir: false,
      modulePreload: false,
      cssCodeSplit: false,
      rollupOptions: {
        input: ENTRY,
        // An app build drops its entry's exports; the runtime is its exports.
        preserveEntrySignatures: "exports-only",
        output: {
          format: "iife",
          name: "DimensionalRuntime",
          entryFileNames: "runtime.js",
          // One file: Vite 8 makes an IIFE one already, and warns at being told.
          ...(major < 8 ? { inlineDynamicImports: true } : {}),
        },
      },
    },
  });
  for (const o of Array.isArray(out) ? out : [out]) {
    if (!("output" in o)) continue;
    for (const c of o.output) if (c.type === "chunk" && c.isEntry) return c.code;
  }
  throw new Error("dimensional-docs: the page runtime's build gave no script.");
}

/**
 * Builds the runtime with the app and names it in the page
 * (`<meta name="dimensional-runtime">`), where `DimDoc` looks for it. The
 * dev server builds it on request, again after any file changes.
 */
export function runtimePlugin(opts: RuntimeOptions, plugins: () => Plugin[] = () => []): Plugin {
  let config: ResolvedConfig;
  let file: string | null = null;
  return {
    name: "dimensional-docs:runtime",
    configResolved(c) {
      config = c;
    },
    async buildStart() {
      if (config.command !== "build" || config.build.ssr || config.build.lib) return;
      const code = await buildRuntime(config, opts, plugins());
      const hash = createHash("sha256").update(code).digest("hex").slice(0, 8);
      file = `${config.build.assetsDir}/dimensional-runtime-${hash}.js`;
      this.emitFile({ type: "asset", fileName: file, source: code });
    },
    transformIndexHtml() {
      const href = config.command === "serve" ? config.base + DEV_PATH : file ? config.base + file : null;
      return href ? [{ tag: "meta", attrs: { name: "dimensional-runtime", content: href }, injectTo: "head" }] : undefined;
    },
    configureServer(server) {
      let cached: Promise<string> | null = null;
      server.watcher.on("change", () => {
        cached = null;
      });
      server.middlewares.use((req, res, next) => {
        if (!req.url?.split("?")[0].endsWith(`/${DEV_PATH}`)) return next();
        cached ??= buildRuntime(config, opts, plugins());
        cached.then(
          (code) => {
            res.setHeader("Content-Type", "text/javascript; charset=utf-8");
            res.setHeader("Cache-Control", "no-store");
            res.end(code);
          },
          (e: unknown) => {
            cached = null;
            next(e);
          },
        );
      });
    },
  };
}
