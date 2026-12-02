import { existsSync, readFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import type { Plugin } from "vite";
import type { Collection } from "../collection";
import type { ParsedDoc } from "../model";
import { fileReader, repoRoot } from "../node/files";
import { parseDimensional } from "../parse/parse";
import type { Diagnostic } from "../parse/syntax";
import { checkManifest, loadCollection } from "../tools/collection";
import { fillSnippets, mapInlines } from "../tools/fill";
import { highlightCode } from "./highlight";
import { typesetMath } from "./math";
import { runtimePlugin, type RuntimeOptions } from "./runtime";

export type { RuntimeOptions } from "./runtime";

export interface DimensionalPluginOptions {
  /**
   * Build a page runtime with the app, so "Save → Web page" (`DimDoc`'s
   * `exportHtml`) writes a page that comes up live: figures, motion,
   * popovers and search, from the file alone. Name the module that
   * exports the figure registry: `{ figures: "./figures.tsx" }`. The runtime
   * holds React, the framework and the figures (a few hundred KB); each
   * saved page carries it. Without it, a saved page is a static copy.
   */
  runtime?: RuntimeOptions;
  /**
   * The repo that code bindings (`dd:code`, `::: code`) are read from:
   * by default the nearest directory above Vite's root with a `.git`.
   */
  root?: string;
  /** Fill code bindings from the repo at build time. Default true. */
  code?: boolean;
  /**
   * Bundle the images a document names by a relative path, so they get
   * hashed URLs like any other asset. Default true.
   */
  assets?: boolean;
  /**
   * Fail on a syntax error or a binding that can't be read, rather than
   * warn. Default false.
   */
  strict?: boolean;
  /**
   * Colour code blocks by language at build time, with Shiki if it is
   * installed (an optional peer: `npm i -D shiki`). Without it, or set
   * false, code shows plain. Default true.
   */
  highlight?: boolean;
  /**
   * Typeset TeX (`$…$`, `$$…$$`) at build time with KaTeX if it is
   * installed (an optional peer: `npm i -D katex`), and import its
   * stylesheet with the document. Without it, or set false, maths shows as
   * written. Default true.
   */
  math?: boolean;
}

const QUERY = "dimensional";
const PREFIX = "\0dimensional:";
const ASSET = (i: number) => `__dimensional_asset_${i}__`;

/**
 * Reads dimensional documents at build time, so the page ships the parsed
 * content model rather than Markdown and a parser:
 *
 * ```ts
 * import doc from "./guide.md?dimensional";           // a ParsedDoc
 * import docs from "./docs/collection.json?dimensional"; // a Collection
 * ```
 *
 * Code facets are filled from the repo as it is now, code blocks are
 * coloured by language (with Shiki, if it's installed), images the documents
 * name by relative path are bundled, and editing a document, or a file one
 * of its bindings quotes, reloads it. Types: add
 * `/// <reference types="@jekrch/dimensional-docs/client" />`.
 */
export function dimensional(options: DimensionalPluginOptions = {}): Plugin {
  let repo = "";
  /** Files each module was built from, so a change to any reloads it. */
  const deps = new Map<string, Set<string>>();

  const build = (file: string, ctx: { warn(m: string): void; error(m: string): never; addWatchFile(f: string): void }) => {
    const watched = new Set<string>([file]);
    const report = (path: string, ds: Diagnostic[]) => {
      for (const d of ds) {
        const msg = `${relative(repo, path)}${d.line ? `:${d.line}` : ""}  ${d.message}  (${d.rule})`;
        if (d.severity === "error" && options.strict) ctx.error(msg);
        else ctx.warn(msg);
      }
    };
    const read = fileReader(repo, (abs) => watched.add(abs));
    /** Fills one document's code and gathers its images. */
    const prepare = (doc: ParsedDoc, path: string): ParsedDoc => {
      let out = doc;
      if (options.code !== false) {
        const r = fillSnippets(out, read);
        report(
          path,
          r.failures.map((f) => ({ rule: "binding", severity: "error", line: 0, section: f.section, message: `\`${f.ref}\`: ${f.reason}.` })),
        );
        out = r.doc;
      }
      if (options.assets !== false) {
        out = mapInlines(out, (n) => {
          if (n.t !== "img" || !isRelative(n.src)) return n;
          const abs = resolve(dirname(path), decodeURI(n.src.split(/[?#]/)[0]));
          if (!existsSync(abs)) {
            ctx.warn(`${relative(repo, path)}  No image at ${n.src}.`);
            return n;
          }
          let i = assets.indexOf(abs);
          if (i < 0) i = assets.push(abs) - 1;
          return { ...n, src: ASSET(i) };
        });
      }
      return out;
    };
    /** Parses a document, reporting its syntax, then fills it. */
    const parse = (src: string, path: string): ParsedDoc => {
      const ds: Diagnostic[] = [];
      const doc = parseDimensional(src, { onDiagnostic: (d) => ds.push(d) });
      report(path, ds);
      return prepare(doc, path);
    };

    const assets: string[] = [];
    let data: ParsedDoc | Collection;
    if (/\.json$/i.test(file)) {
      const { manifest, diagnostics } = checkManifest(readFileSync(file, "utf8"));
      if (!manifest) {
        const msg = diagnostics.map((d) => `${relative(repo, file)}${d.line ? `:${d.line}` : ""}  ${d.message}`).join("\n");
        ctx.error(msg || `${file} isn't a collection manifest.`);
      }
      report(file, diagnostics);
      const base = dirname(file);
      const { collection, diagnostics: loading } = loadCollection(
        manifest!,
        (f) => {
          const abs = resolve(base, f);
          watched.add(abs);
          return existsSync(abs) ? readFileSync(abs, "utf8") : null;
        },
        { parse: (src, p) => parse(src, resolve(base, p.file)) },
      );
      report(file, loading);
      data = collection;
    } else {
      data = parse(readFileSync(file, "utf8"), file);
    }

    for (const f of watched) ctx.addWatchFile(f);
    return { data, assets, watched };
  };

  /** The module for a built document: its data, with its images imported. */
  const emit = (data: ParsedDoc | Collection, assets: string[], katexCss: boolean): string => {
    let code = `${katexCss ? 'import "katex/dist/katex.min.css";\n' : ""}const data = ${JSON.stringify(data)};\nexport default data;\n`;
    assets.forEach((_, i) => {
      code = code.split(JSON.stringify(ASSET(i))).join(`__dimensional_asset_${i}`);
    });
    const imports = assets.map((abs, i) => `import __dimensional_asset_${i} from ${JSON.stringify(abs)};\n`).join("");
    return imports + code;
  };

  // The runtime's hooks ride on this plugin, so `dimensional()` stays one plugin.
  // Its own build gets this plugin without them, for figures that import documents.
  const rt = options.runtime ? runtimePlugin(options.runtime, () => [dimensional({ ...options, runtime: undefined })]) : null;
  const call = (hook: unknown, self: unknown, ...args: unknown[]) =>
    typeof hook === "function" ? (hook as (...a: unknown[]) => unknown).apply(self, args) : undefined;

  return {
    name: "dimensional-docs",
    enforce: "pre",
    configResolved(config) {
      repo = repoRoot(join(config.root, "_"), options.root, config.root);
      call(rt?.configResolved, this, config);
    },
    async buildStart(...args) {
      await call(rt?.buildStart, this, ...args);
    },
    transformIndexHtml(...args) {
      return call(rt?.transformIndexHtml, this, ...args) as ReturnType<Extract<Plugin["transformIndexHtml"], (...a: never[]) => unknown>>;
    },
    configureServer(server) {
      call(rt?.configureServer, this, server);
    },
    async resolveId(source, importer) {
      const q = source.indexOf("?");
      if (q < 0 || !new URLSearchParams(source.slice(q + 1)).has(QUERY)) return null;
      const path = source.slice(0, q);
      if (!/\.(md|markdown|json)$/i.test(path)) return null;
      // Resolved by Vite's own rules (aliases, the root), then given an id
      // of its own, so the JSON and Markdown plugins leave it alone.
      const r = await this.resolve(path, importer, { skipSelf: true });
      const abs = r?.id.split("?")[0] ?? (importer ? resolve(dirname(importer.replace(PREFIX, "")), path) : resolve(path));
      return PREFIX + abs;
    },
    async load(id) {
      if (!id.startsWith(PREFIX)) return null;
      const file = id.slice(PREFIX.length);
      const { data, assets, watched } = build(file, this);
      deps.set(id, watched);
      const coloured = options.highlight === false ? data : await highlightCode(data);
      const typeset = options.math === false ? coloured : await typesetMath(coloured);
      // KaTeX's stylesheet comes with the maths it typeset.
      return { code: emit(typeset, assets, typeset !== coloured), moduleType: "js" };
    },
    handleHotUpdate({ file, server }) {
      const hit = [...deps].filter(([, files]) => files.has(file)).map(([id]) => server.moduleGraph.getModuleById(id));
      const mods = hit.filter((m): m is NonNullable<typeof m> => !!m);
      if (!mods.length) return;
      for (const m of mods) server.moduleGraph.invalidateModule(m);
      return mods;
    },
  };
}

function isRelative(src: string): boolean {
  return !!src && !/^([a-z][a-z0-9+.-]*:|\/|#)/i.test(src);
}

export default dimensional;
