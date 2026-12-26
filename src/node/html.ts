import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { homedir } from "node:os";
import { basename, dirname, extname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { COBALT, DEFAULT_THEME, DRAFT, EMBER, RFC, TEAL, type ThemeChoice } from "../core/theme";
import { PALETTES } from "../themes";
import type { Collection } from "../collection";
import { innerBlocks, type ParsedDoc } from "../model";
import { parseDimensional, slug } from "../parse/parse";
import type { Diagnostic } from "../parse/syntax";
import type { StandalonePage } from "../react/standalone";
import { checkManifest, loadCollection } from "../tools/collection";
import { fillSnippets, mapInlines } from "../tools/fill";
import { cutVersion } from "../tools/versions";
import { highlightCode } from "../vite/highlight";
import { typesetMath } from "../vite/math";
import { THEME_FONTS, facesFor, themeFonts } from "./fonts";
import { scriptText } from "../page/inline";
import { fileReader } from "./files";

/**
 * `dmdoc html`: one document as one web page that needs nothing else. The
 * page carries the stylesheet, the prebuilt page runtime (React and the
 * framework, `src/page/runtime.ts`), the document as data, and, with
 * `figures`, the document's live figures built for that runtime. It is the
 * file the reader's "Save → Web page" writes, made from the source instead
 * of a running site, so it can be opened from disk or published as is.
 */
export interface HtmlOptions {
  /** The document, a published or authoring-form `.md`. */
  file: string;
  /** The repo its code bindings are read against. */
  repo: string;
  /**
   * A module exporting the figure registry (`FIGURES`, else its default
   * export), as a site gives `DimDoc`. Built with esbuild against the
   * runtime's React and framework.
   */
  figures?: string;
  /**
   * The module the figures import the framework by, when it isn't
   * `@jekrch/dimensional-docs` (a path, as in the demo's `../src/index`).
   */
  framework?: string;
  /** Stylesheets of the host's own, after the framework's: figure styles kept outside the figures module. */
  css?: string[];
  /** `cobalt` (the default), `ember` or `teal` on the reader's colour scheme, or one theme by name. */
  theme?: string;
  /**
   * For a host that never lets a page hand over a file (a Claude artifact):
   * no download control, and a runtime with no download code behind it.
   */
  artifact?: boolean;
  /** Where the project's packages are looked for (Shiki, esbuild): the document's directory by default. */
  project?: string;
  /** Where `runtime.js`, `styles.css` and `figures.css` are; beside the CLI by default. */
  assets?: string;
  /** Progress lines (installing esbuild). */
  log?: (s: string) => void;
}

export interface HtmlResult {
  html: string;
  diagnostics: Diagnostic[];
  /** Figure names the document asks for that the figures module doesn't register (only with `figures`). */
  missingFigures: string[];
  /** Figure names the document asks for, in order, once each. */
  figureIds: string[];
}

const PAIRS: Record<string, ThemeChoice> = { ember: EMBER, teal: TEAL, cobalt: COBALT, rfc: RFC, draft: DRAFT, ...PALETTES };

/** The esbuild a figures build uses when the project has none: pinned, installed once into the cache. */
const ESBUILD = "0.25.12";

/** What the figures' imports of React and the framework become: the runtime's own modules. */
const GLOBALS: Record<string, string> = {
  react: "React",
  "react-dom": "ReactDOM",
  "react-dom/client": "ReactDOMClient",
  "react/jsx-runtime": "jsxRuntime",
  "react/jsx-dev-runtime": "jsxRuntime",
  "@jekrch/dimensional-docs": "dd",
  "@jekrch/dimensional-docs/core": "core",
  "@jekrch/dimensional-docs/figures": "figures",
};

export async function buildHtml(o: HtmlOptions): Promise<HtmlResult> {
  const path = resolve(o.file);
  const src = readFileSync(path, "utf8");
  const diagnostics: Diagnostic[] = [];
  const project = o.project ?? dirname(path);
  const shiki = () => importFrom<typeof import("shiki")>("shiki", [project, process.cwd()]);
  const katex = () => importFrom<unknown>("katex", [project, process.cwd()]);
  const coloured = await highlightCode(prepareDoc(src, path, o.repo, diagnostics), shiki);
  const doc = await typesetMath(coloured, katex);
  // KaTeX's stylesheet, its fonts written in, when it typeset anything.
  const mathCss = doc !== coloured ? katexCss(project, JSON.stringify(doc)) : "";

  const figureIds = figuresIn(doc);
  const { runtime, css: framework, kit, fonts, dir: assetsDir } = readAssets(o.assets, o.artifact);
  const css = [framework, ...(o.css ?? []).map((f) => readFileSync(resolve(f), "utf8"))].join("\n");
  let figures: { js: string; css: string } | null = null;
  if (o.figures) {
    figures = await buildFigures(resolve(o.figures), {
      framework: o.framework ? resolve(o.framework) : undefined,
      project,
      log: o.log,
      // A figure may import a document as the Vite plugin gives it (`./x.md?dimensional`).
      loadDoc: async (file) => {
        const ds: Diagnostic[] = [];
        const data = await typesetMath(await highlightCode(loadDimensional(file, o.repo, ds), shiki), katex);
        for (const d of ds) diagnostics.push({ ...d, message: `${basename(file)}: ${d.message}` });
        return data;
      },
    });
    // The kit's styles go only to a page whose figures use the kit.
    if (kit && figures.js.includes("DimensionalRuntime.figures")) figures = { ...figures, css: `${kit}\n${figures.css}` };
  }
  // A registry's keys survive minifying as strings, so a name nowhere in the
  // bundle is a name it can't register (a typo, or a figure not written yet).
  const missingFigures = figures ? figureIds.filter((id) => !figures!.js.includes(JSON.stringify(id)) && !new RegExp(`[{,]${id.replace(/[$]/g, "\\$")}:`).test(figures!.js)) : [];

  const id = slug(basename(path, extname(path))) || "doc";
  const theme = !o.theme ? DEFAULT_THEME : (PAIRS[o.theme] ?? o.theme);
  const data: StandalonePage = {
    version: 1,
    id,
    title: doc.title || basename(path),
    levels: doc.levels,
    doc,
    theme,
    colorModeSwitch: typeof theme === "object",
    allLayers: true,
    search: true,
    exportMarkdown: !o.artifact,
    depth: 0,
    depths: {},
    store: {},
    hostScheme: true,
  };

  const html = page({
    title: data.title,
    data,
    css,
    runtime,
    figures,
    staticCopy: await prerender(assetsDir, data),
    fallback: cutVersion(src, "short"),
    fonts: [facesFor(fonts, pageFonts(theme)), mathCss].filter(Boolean).join("\n"),
  });
  return { html, diagnostics, missingFigures, figureIds };
}

// --- The page ----------------------------------------------------------------------

function page(p: {
  title: string;
  data: StandalonePage;
  css: string;
  runtime: string;
  figures: { js: string; css: string } | null;
  /** The page rendered in Node, every layer in it; null without the prerenderer. */
  staticCopy: string | null;
  fallback: string;
  /** `@font-face` rules with their files written in: the theme's fonts, and KaTeX's. */
  fonts: string;
}): string {
  const script = (code: string) => `<script>${scriptText(code)}</script>`;
  return [
    "<!doctype html>",
    '<html lang="en">',
    "<head>",
    '<meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width, initial-scale=1">',
    `<title>${esc(p.title)}</title>`,
    '<meta name="generator" content="dmdoc html">',
    p.fonts ? `<style>\n${p.fonts}\n</style>` : "",
    `<style>\n${BASE}\n${p.css}\n</style>`,
    p.figures?.css ? `<style>\n${p.figures.css}\n</style>` : "",
    "</head>",
    "<body>",
    '<div id="dd-page">',
    // What a reader without scripts gets: the page with every layer, or failing that its first layers as text.
    p.staticCopy ?? `<noscript><pre class="dd-x-plain">${esc(p.fallback)}</pre></noscript>`,
    "</div>",
    p.staticCopy && typeof p.data.theme === "object" && "light" in p.data.theme ? script(schemeScript(p.data.theme)) : "",
    // `<` written as \u003c, so no string in the document can close the script.
    `<script type="application/json" id="dd-page-data">${JSON.stringify(p.data).replace(/</g, "\\u003c")}</script>`,
    script(p.runtime),
    p.figures ? script(p.figures.js) : "",
    script(BOOT),
    "</body>",
    "</html>",
    "",
  ]
    .filter((l) => l !== "")
    .join("\n");
}

/** The page's own few rules: its ground before the reader paints, and a reading measure for the static copy, which is rendered in the narrow layout. */
const BASE = `html,body{margin:0}body{background:#0a0a0a}@media (prefers-color-scheme: light){body{background:#fbfaf8}}:root[data-theme=dark] body{background:#0a0a0a}:root[data-theme=light] body{background:#fbfaf8}@media (min-width: 900px){#dd-page>.dd-root>.dd-grid:not(.is-desktop)>.dd-prose{max-width:46rem;margin-inline:auto}}.dd-x-plain{white-space:pre-wrap;font:15px/1.6 system-ui,sans-serif;max-width:42rem;margin:2rem auto;padding:0 16px}`;

const BOOT = `(function(){var el=document.getElementById("dd-page");try{var d=JSON.parse(document.getElementById("dd-page-data").textContent);DimensionalRuntime.mount(el,d)}catch(e){console.error("The page couldn't start.",e);el.textContent="This page needs JavaScript to show its document."}})();`;

/**
 * The static copy is rendered without knowing the reader's colour scheme, so
 * it comes out light; this puts it on the side the page will come up on
 * before it's shown, so a dark reader sees no flash of light.
 */
function schemeScript(pair: { light: unknown; dark: unknown }): string {
  if (typeof pair.light !== "string" || typeof pair.dark !== "string") return "";
  return `(function(){var t=document.documentElement.getAttribute("data-theme"),d=t==="dark"||(t!=="light"&&matchMedia("(prefers-color-scheme: dark)").matches),r=document.querySelector("#dd-page > .dd-root");if(d&&r)r.setAttribute("data-dd-theme",${JSON.stringify(pair.dark)})})();`;
}

/** The static copy, from the prerenderer beside the runtime; null when it isn't there. */
async function prerender(dir: string, data: StandalonePage): Promise<string | null> {
  const file = join(dir, "prerender.js");
  if (!existsSync(file)) return null;
  const m = (await import(pathToFileURL(file).href)) as { renderPage(d: StandalonePage): string };
  return m.renderPage(data);
}

/**
 * The bundled families a page's theme uses: by the theme's name, both sides
 * of a light/dark pair, or, for a theme object, any bundled family its
 * tokens name.
 */
function pageFonts(t: ThemeChoice): string[] {
  const names: string[] = [];
  const add = (x: unknown) => {
    if (typeof x === "string") names.push(...themeFonts(x));
    else if (x && typeof x === "object") {
      const tokens = (x as { tokens?: Record<string, string> }).tokens ?? {};
      const fams = Object.entries(tokens).filter(([k]) => /^(--dd-)?font/i.test(k)).map(([, v]) => String(v)).join(",");
      for (const f of new Set(Object.values(THEME_FONTS).flat())) if (fams.includes(f)) names.push(f);
      // A theme object built on another takes that one's fonts too.
      add((x as { extends?: unknown }).extends);
    }
  };
  if (typeof t === "object" && t && "light" in t) {
    add(t.light);
    add((t as { dark?: unknown }).dark);
  } else add(t);
  return [...new Set(names)];
}

/**
 * KaTeX's stylesheet from the project, with the woff2 files of the faces
 * `html` (the typeset maths) uses written in, and every other face left out:
 * a page of plain algebra needs four or five of KaTeX's twenty.
 */
function katexCss(project: string, html: string): string {
  let dir: string;
  try {
    dir = dirname(createRequire(join(resolve(project), "_.js")).resolve("katex/package.json"));
  } catch {
    try {
      dir = dirname(createRequire(join(process.cwd(), "_.js")).resolve("katex/package.json"));
    } catch {
      return "";
    }
  }
  const css = readFileSync(join(dir, "dist/katex.min.css"), "utf8");
  const used = katexFamilies(html);
  return css.replace(/@font-face\{[^}]*\}/g, (face) => {
    const family = /font-family:\s*["']?(KaTeX_[A-Za-z0-9]+)/.exec(face)?.[1];
    if (!family || !used.has(family)) return "";
    return face.replace(/src:([^;}]*)/, (_, list: string) => {
      const woff2 = /url\(([^)]+\.woff2)\)/.exec(list);
      if (!woff2) return `src:${list}`;
      const file = join(dir, "dist", woff2[1].replace(/^["']|["']$/g, ""));
      return existsSync(file) ? `src:url(data:font/woff2;base64,${readFileSync(file).toString("base64")}) format("woff2")` : `src:${list}`;
    });
  });
}

/** The KaTeX families typeset maths draws with, read from the classes KaTeX gives its spans. */
export function katexFamilies(html: string): Set<string> {
  const used = new Set(["KaTeX_Main", "KaTeX_Math"]);
  const by: [RegExp, string][] = [
    [/\bsize[1-4]\b|delimsizing|op-symbol large-op/, "KaTeX_Size1"],
    [/delimsizing size2|large-op/, "KaTeX_Size2"],
    [/delimsizing size3/, "KaTeX_Size3"],
    [/delimsizing size4|delim-size4/, "KaTeX_Size4"],
    [/\bamsrm\b|\bmathbb\b|\btextbb\b/, "KaTeX_AMS"],
    [/\bmathcal\b|\bcal\b/, "KaTeX_Caligraphic"],
    [/\bmathfrak\b|\btextfrak\b/, "KaTeX_Fraktur"],
    [/\bmathsf\b|\btextsf\b|\bmathsfit\b/, "KaTeX_SansSerif"],
    [/\bmathscr\b|\btextscr\b/, "KaTeX_Script"],
    [/\bmathtt\b|\btexttt\b/, "KaTeX_Typewriter"],
  ];
  for (const [re, family] of by) if (re.test(html)) used.add(family);
  // A large operator in display maths takes the second size; the first is needed alongside.
  if (used.has("KaTeX_Size2")) used.add("KaTeX_Size1");
  return used;
}

function esc(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

// --- The document ------------------------------------------------------------------

const MIME: Record<string, string> = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".webp": "image/webp",
  ".avif": "image/avif",
  ".svg": "image/svg+xml",
};

/** A document parsed, its code bindings filled from the repo, its images written in. */
function prepareDoc(src: string, path: string, repo: string, diagnostics: Diagnostic[]): ParsedDoc {
  const doc = parseDimensional(src, { onDiagnostic: (d) => diagnostics.push(d) });
  const filled = fillSnippets(doc, fileReader(repo));
  for (const f of filled.failures) diagnostics.push({ rule: "binding", severity: "error", line: 0, section: f.section, message: `\`${f.ref}\`: ${f.reason}.` });
  return inlineImages(filled.doc, dirname(path), diagnostics);
}

/** A document, or a collection by its manifest, as `x.md?dimensional` / `x.json?dimensional` give it. */
function loadDimensional(file: string, repo: string, diagnostics: Diagnostic[]): ParsedDoc | Collection {
  if (!/\.json$/i.test(file)) return prepareDoc(readFileSync(file, "utf8"), file, repo, diagnostics);
  const { manifest, diagnostics: ds } = checkManifest(readFileSync(file, "utf8"));
  diagnostics.push(...ds);
  if (!manifest) throw new Error(`${file} isn't a collection manifest.`);
  const base = dirname(file);
  const { collection, diagnostics: loading } = loadCollection(
    manifest,
    (f) => {
      const abs = resolve(base, f);
      return existsSync(abs) ? readFileSync(abs, "utf8") : null;
    },
    { parse: (src, p) => prepareDoc(src, resolve(base, p.file), repo, diagnostics) },
  );
  diagnostics.push(...loading);
  return collection;
}

/** Images the document names by relative path, written in as data. */
function inlineImages(doc: ParsedDoc, dir: string, diagnostics: Diagnostic[]): ParsedDoc {
  return mapInlines(doc, (n) => {
    if (n.t !== "img" || /^([a-z][a-z0-9+.-]*:|\/\/|#)/i.test(n.src)) return n;
    const abs = resolve(dir, decodeURI(n.src.split(/[?#]/)[0]));
    const mime = MIME[extname(abs).toLowerCase()];
    if (!existsSync(abs) || !mime) {
      diagnostics.push({ rule: "image", severity: "warning", line: 0, message: `No image at ${n.src}.` });
      return n;
    }
    return { ...n, src: `data:${mime};base64,${readFileSync(abs).toString("base64")}` };
  });
}

/** The figure names a document asks for, once each, in order. */
export function figuresIn(doc: ParsedDoc): string[] {
  const ids: string[] = [];
  const walk = (bs: ParsedDoc["sections"][number]["layers"][number]) => {
    for (const b of bs) {
      if (b.t === "figure" && !ids.includes(b.id)) ids.push(b.id);
      const inner = innerBlocks(b);
      if (inner) walk(inner);
    }
  };
  for (const s of [doc.intro, ...doc.sections]) {
    if (!s) continue;
    s.layers.forEach(walk);
    s.facets.forEach((f) => walk(f.blocks));
  }
  return ids;
}

/**
 * The prebuilt runtime and stylesheet, beside the CLI (or the library's
 * dist/, when run from source). With `artifact`, the runtime built with no
 * download code (`runtime-artifact.js`), where the folder has one; an older
 * folder without it gets the usual runtime, whose save control is hidden.
 */
function readAssets(dir?: string, artifact = false): { runtime: string; css: string; kit: string; fonts: string; dir: string } {
  const here = dirname(fileURLToPath(import.meta.url));
  const dirs = dir ? [resolve(dir)] : [here, resolve(here, "../../dist")];
  for (const d of dirs) {
    const plain = join(d, "runtime.js");
    const js = artifact && existsSync(join(d, "runtime-artifact.js")) ? join(d, "runtime-artifact.js") : plain;
    const css = join(d, "styles.css");
    // The figure kit's styles: optional, so an older asset folder still works.
    const kit = join(d, "figures.css");
    // The bundled fonts, written in as data: optional too.
    const fonts = join(d, "fonts.inline.css");
    if (existsSync(js) && existsSync(css))
      return {
        runtime: readFileSync(js, "utf8"),
        css: readFileSync(css, "utf8"),
        kit: existsSync(kit) ? readFileSync(kit, "utf8") : "",
        fonts: existsSync(fonts) ? readFileSync(fonts, "utf8") : "",
        dir: d,
      };
  }
  throw new Error(`html: no runtime.js and styles.css in ${dirs.join(" or ")}. They ship beside dmdoc; from the repo, run \`bun run build\` first.`);
}

// --- Figures -----------------------------------------------------------------------

type Esbuild = typeof import("esbuild");

/**
 * The figures module as a classic script that registers its figures with
 * the runtime. Its imports of React and the framework become the runtime's
 * modules; anything else it imports is bundled from the project.
 */
async function buildFigures(
  file: string,
  o: { framework?: string; project: string; log?: (s: string) => void; loadDoc: (file: string) => Promise<ParsedDoc | Collection> },
) {
  const { framework, project, log } = o;
  if (!existsSync(file)) throw new Error(`html: no figures module at ${file}.`);
  const esbuild = await loadEsbuild([dirname(file), project, process.cwd()], log);
  const frameworkBase = framework?.replace(/\.(tsx?|jsx?|mjs)$/, "");
  const entry = [
    `import * as m from ${JSON.stringify(file)};`,
    "const r = m.FIGURES || m.default || {};",
    "DimensionalRuntime.addFigures(r);",
  ].join("\n");
  const out = await esbuild.build({
    stdin: { contents: entry, resolveDir: dirname(file), sourcefile: "dmdoc-figures.js", loader: "js" },
    bundle: true,
    write: false,
    outdir: "dmdoc-figures",
    format: "iife",
    platform: "browser",
    target: "es2020",
    minify: true,
    jsx: "automatic",
    legalComments: "none",
    logLevel: "silent",
    define: { "process.env.NODE_ENV": '"production"' },
    loader: { ".png": "dataurl", ".jpg": "dataurl", ".jpeg": "dataurl", ".gif": "dataurl", ".webp": "dataurl", ".svg": "dataurl" },
    plugins: [
      {
        name: "dmdoc-runtime-globals",
        setup(b) {
          // Vite's raw import, which figures written for a site may use.
          b.onResolve({ filter: /\?raw$/ }, (a) => ({ path: resolve(a.resolveDir, a.path.slice(0, -"?raw".length)), namespace: "dd-raw" }));
          b.onLoad({ filter: /.*/, namespace: "dd-raw" }, (a) => ({ contents: readFileSync(a.path, "utf8"), loader: "text" }));
          b.onResolve({ filter: /\?dimensional$/ }, (a) => ({ path: resolve(a.resolveDir, a.path.slice(0, -"?dimensional".length)), namespace: "dd-doc" }));
          b.onLoad({ filter: /.*/, namespace: "dd-doc" }, async (a) => ({ contents: JSON.stringify(await o.loadDoc(a.path)), loader: "json" }));
          b.onResolve({ filter: /.*/ }, (a) => {
            if (GLOBALS[a.path]) return { path: a.path, namespace: "dd-global" };
            // The page carries the framework's styles, and the kit's when a figure uses it.
            if (a.path === "@jekrch/dimensional-docs/styles.css" || a.path === "@jekrch/dimensional-docs/figures.css") return { path: a.path, namespace: "dd-empty" };
            if (frameworkBase && a.path.startsWith(".")) {
              const abs = resolve(a.resolveDir, a.path).replace(/\.(tsx?|jsx?|mjs)$/, "");
              if (abs === frameworkBase || abs === join(frameworkBase, "index")) return { path: "@jekrch/dimensional-docs", namespace: "dd-global" };
            }
            return undefined;
          });
          b.onLoad({ filter: /.*/, namespace: "dd-global" }, (a) => ({ contents: `module.exports = DimensionalRuntime.${GLOBALS[a.path]};`, loader: "js" }));
          b.onLoad({ filter: /.*/, namespace: "dd-empty" }, () => ({ contents: "", loader: "css" }));
        },
      },
    ],
  }).catch((e: { errors?: { text: string; location?: { file: string; line: number } | null }[] }) => {
    const first = e.errors?.[0];
    const where = first?.location ? ` (${first.location.file}:${first.location.line})` : "";
    throw new Error(`html: the figures didn't build: ${first?.text ?? String(e)}${where}`);
  });
  let js = "";
  let css = "";
  for (const f of out.outputFiles ?? []) {
    if (f.path.endsWith(".js")) js += f.text;
    else if (f.path.endsWith(".css")) css += f.text;
  }
  return { js, css };
}

/** esbuild from the project, else a pinned copy installed once into the user's cache. */
async function loadEsbuild(dirs: string[], log?: (s: string) => void): Promise<Esbuild> {
  try {
    return await importFrom<Esbuild>("esbuild", dirs);
  } catch {
    /* not in the project */
  }
  const cache = join(process.env.XDG_CACHE_HOME || join(homedir(), ".cache"), "dmdoc", `esbuild-${ESBUILD}`);
  if (!existsSync(join(cache, "node_modules/esbuild/package.json"))) {
    log?.(`dmdoc: the figures need esbuild; installing esbuild@${ESBUILD} into ${cache} (once).\n`);
    mkdirSync(cache, { recursive: true });
    try {
      execFileSync(process.platform === "win32" ? "npm.cmd" : "npm", ["install", "--prefix", cache, "--no-save", "--no-audit", "--no-fund", "--silent", `esbuild@${ESBUILD}`], {
        stdio: ["ignore", "ignore", "inherit"],
        shell: process.platform === "win32",
      });
    } catch {
      throw new Error(`html: couldn't install esbuild. Add it to the project (npm i -D esbuild) and run again.`);
    }
  }
  return importFrom<Esbuild>("esbuild", [cache]);
}

/** A package as the first of `dirs` that has it would import it. */
async function importFrom<T>(name: string, dirs: string[]): Promise<T> {
  for (const d of dirs) {
    let at: string;
    try {
      at = createRequire(join(resolve(d), "_.js")).resolve(name);
    } catch {
      continue;
    }
    const m = (await import(pathToFileURL(at).href)) as T & { default?: T };
    // A CommonJS package (esbuild) comes back as its exports under default.
    return (m.default && typeof m.default === "object" ? m.default : m) as T;
  }
  throw new Error(`${name} isn't installed in ${dirs.join(" or ")}.`);
}
