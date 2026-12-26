/**
 * Saves a page as one HTML file that looks as it does here and keeps its
 * layers. With a page runtime (the Vite plugin's `runtime` option), the
 * file also carries the framework, the host's figures and the page's
 * document, and comes up as the live page: figures, motion, popovers,
 * search and all. The static copy below is still in the file, shown first
 * and to a reader without scripts.
 *
 * The static copy: `DimDoc` renders the page with every layer open and every figure
 * live (its `exporting` state, behind a veil), and this copies that DOM:
 *
 * - the stylesheets the page has, with their fonts and images written in as
 *   data, so the file needs no network (fonts only in the subsets its text
 *   uses);
 * - every layer of every section, each switch a set of radio buttons with
 *   the stylesheet choosing which layer shows, so switching needs no script;
 * - figures as they were drawn, frozen (a canvas as an image, a control at
 *   its value);
 * - facets in their sections, opened by their buttons (checkboxes), and
 *   terms as sidenotes, brought inline on a narrow screen.
 *
 * Links within the page stay in it; links to other pages, and the masthead,
 * go to the live site. A short script only makes the page switch reset the
 * sections switched one by one, as it does here. The theme is the one shown
 * when it was saved.
 */
import { decodeHash } from "../core/adapters";
import type { ParsedDoc } from "../model";
import { mapInlines } from "../tools/fill";
import type { DocStore } from "./context";
import { scriptText } from "../page/inline";
import type { StandalonePage } from "./standalone";

export interface HtmlExportInput {
  /** The live document's root (`.dd-root`): its theme attributes and tokens. */
  root: HTMLElement;
  /** The page as rendered for the export. */
  article: HTMLElement;
  /** The live masthead, for its inline style (a theme's). */
  masthead: HTMLElement | null;
  page: string;
  /** The `<title>`. */
  title: string;
  /** The masthead's line: the document's name and subtitle, linking to the live page. */
  crumb: { title: string; subtitle?: string };
  levels: string[];
  /** The page switch's level when saved. */
  pageDepth: number;
  /** Sections the reader set one by one: their own level. */
  overrides: Record<string, number>;
  /** A full address for a page of the document and a section in it. */
  href: (page: string, step?: string | null) => string;
  /** The element id of a source the page cites, by key. */
  sourceId: (key: string) => string;
  /** The page runtime and what it brings back: the file comes up as the live page. */
  runtime?: { code: string; data: StandalonePage };
}

const PAGE_RADIO = "dd-x-page";

/** Where the Vite plugin says the page runtime is (`<meta name="dimensional-runtime">`). */
export function runtimeUrl(): string | null {
  if (typeof document === "undefined") return null;
  return document.querySelector<HTMLMetaElement>('meta[name="dimensional-runtime"]')?.content || null;
}

/** The page runtime's code, or null when the host has none or it can't be read. */
export async function pageRuntime(): Promise<string | null> {
  const url = runtimeUrl();
  if (!url) return null;
  try {
    const res = await fetch(url);
    return res.ok ? await res.text() : null;
  } catch {
    return null;
  }
}

/** A document with its images written in as data, so the saved page needs no network. */
export async function inlineDocImages(doc: ParsedDoc): Promise<ParsedDoc> {
  const srcs = new Set<string>();
  mapInlines(doc, (n) => {
    if (n.t === "img") srcs.add(n.src);
    return n;
  });
  const data = new Map<string, string>();
  await Promise.all([...srcs].map(async (s) => data.set(s, await inline(s, document.baseURI))));
  return mapInlines(doc, (n) => (n.t === "img" ? { ...n, src: data.get(n.src) ?? n.src } : n));
}

/** The figures' shared state, keeping what survives being written as JSON. */
export function storeSnapshot(store: DocStore): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of store.entries?.() ?? []) {
    try {
      const json = JSON.stringify(v);
      if (json !== undefined) out[k] = JSON.parse(json);
    } catch {
      /* not data: the figure starts fresh */
    }
  }
  return out;
}

export async function exportHtml(input: HtmlExportInput): Promise<string> {
  const { article, page, levels, href } = input;
  const L = Math.max(1, levels.length);
  const live = article;
  const clone = live.cloneNode(true) as HTMLElement;

  freezeFigures(live, clone);
  tidy(clone);
  const facetCss = facets(clone);
  switches(clone, levels, input.pageDepth, input.overrides);
  footLinks(clone, input.sourceId);
  links(clone, page, href);
  await images(clone);

  const pageUrl = href(page);
  const text = clone.textContent + input.crumb.title + (input.crumb.subtitle ?? "") + levels.join("");
  const css = await collectCss({ chars: codePoints(text), families: families(live, input.masthead) });

  const html = document.documentElement;
  const rootClass = [...input.root.classList].filter((c) => !/^is-(framed|embedded|overlay|snug)$/.test(c)).concat("is-page", "dd-x");
  const saved = new Date().toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
  const mastStyle = input.masthead?.getAttribute("style");

  return [
    "<!doctype html>",
    `<html${attrs(html, ["lang"])} lang="${esc(html.lang || "en")}">`,
    "<head>",
    '<meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width, initial-scale=1">',
    `<title>${esc(input.title)}</title>`,
    `<link rel="canonical" href="${esc(pageUrl)}">`,
    `<style>\n${css}\n</style>`,
    `<style>\n${exportCss(L)}\n${facetCss}\n</style>`,
    "</head>",
    `<body${attrs(document.body)}>`,
    input.runtime ? '<div id="dd-page">' : "",
    `<div${attrs(input.root, ["class"])} class="${esc([...new Set(rootClass)].join(" "))}">`,
    `<header class="dd-masthead"${mastStyle ? ` style="${esc(mastStyle)}"` : ""}>`,
    `<p class="dd-crumb"><a class="dd-crumb-home" href="${esc(pageUrl)}">${esc(input.crumb.title)}</a>${
      input.crumb.subtitle ? `<span aria-hidden="true"> / </span><span>${esc(input.crumb.subtitle)}</span>` : ""
    }</p>`,
    `<p class="dd-x-saved">Saved ${esc(saved)}</p>`,
    "</header>",
    '<div class="dd-grid is-desktop no-rail">',
    clone.outerHTML,
    "</div>",
    "</div>",
    ...(input.runtime
      ? [
          "</div>",
          // `<` written as \u003c, so no string in the page can close the script.
          `<script type="application/json" id="dd-page-data">${JSON.stringify(input.runtime.data).replace(/</g, "\\u003c")}</script>`,
          `<script>${scriptText(input.runtime.code)}</script>`,
          `<script>${BOOT}</script>`,
        ]
      : []),
    `<script>${SCRIPT}</script>`,
    "</body>",
    "</html>",
    "",
  ].join("\n");
}

// --- The page ----------------------------------------------------------------------

/** A canvas as an image, each control at its value, and the figure no longer taking input. */
function freezeFigures(live: HTMLElement, clone: HTMLElement) {
  const liveCanvas = live.querySelectorAll("canvas");
  clone.querySelectorAll("canvas").forEach((c, i) => {
    const src = liveCanvas[i];
    if (!src) return;
    const img = document.createElement("img");
    try {
      img.src = src.toDataURL("image/png");
    } catch {
      return; // A tainted canvas stays blank rather than failing the export.
    }
    for (const a of ["class", "style", "width", "height", "aria-label"]) {
      const v = c.getAttribute(a);
      if (v !== null) img.setAttribute(a, v);
    }
    if (!img.style.width) img.style.width = `${src.getBoundingClientRect().width}px`;
    c.replaceWith(img);
  });
  const liveFields = live.querySelectorAll<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>("input, select, textarea");
  clone.querySelectorAll<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>("input, select, textarea").forEach((f, i) => {
    const src = liveFields[i];
    if (!src) return;
    if (f instanceof HTMLInputElement && (f.type === "checkbox" || f.type === "radio")) {
      f.toggleAttribute("checked", (src as HTMLInputElement).checked);
    } else if (f instanceof HTMLSelectElement) {
      [...f.options].forEach((o, j) => o.toggleAttribute("selected", j === (src as HTMLSelectElement).selectedIndex));
    } else if (f instanceof HTMLTextAreaElement) {
      f.textContent = src.value;
    } else {
      f.setAttribute("value", src.value);
    }
  });
  // Still a picture of the figure, but nothing in it answers any more.
  for (const fig of clone.querySelectorAll("figure[data-live]")) fig.setAttribute("inert", "");
}

/** What only the live page needs: motion state, its own controls, the end of page. */
function tidy(clone: HTMLElement) {
  clone.querySelectorAll(".dd-end, .dd-export, noscript, script").forEach((el) => {
    // The " · " before the export control goes with it.
    const prev = el.previousSibling;
    if (el.classList.contains("dd-export") && prev?.nodeType === Node.TEXT_NODE && prev.textContent?.trim() === "·") prev.remove();
    el.remove();
  });
  clone.removeAttribute("data-enter");
  for (const el of clone.querySelectorAll("[data-reveal]")) el.removeAttribute("data-reveal");
  for (const el of clone.querySelectorAll("[data-swap]")) el.removeAttribute("data-swap");
  for (const el of clone.querySelectorAll(".is-swapped, .is-arriving")) el.classList.remove("is-swapped", "is-arriving");
  for (const el of clone.querySelectorAll("[data-layer][hidden]")) el.removeAttribute("hidden");
  for (const el of clone.querySelectorAll("img[loading]")) el.removeAttribute("loading");
  for (const el of clone.querySelectorAll(".dd-depth[data-mixed]")) el.removeAttribute("data-mixed");
  // Ids React made (`:r1:`) for popovers stay; they're unique in the copy too.
}

/**
 * Each facet's button opens it in the section, by a checkbox before the
 * heading: the facets were rendered there (`.dd-x-facets`) for the export.
 * Returns the rules that open each one.
 */
function facets(clone: HTMLElement): string {
  const rules: string[] = [];
  let n = 0;
  for (const section of clone.querySelectorAll<HTMLElement>(".dd-section")) {
    const panes = [...section.querySelectorAll<HTMLElement>(":scope > .dd-x-facets > .dd-x-facet")];
    const buttons = [...section.querySelectorAll<HTMLButtonElement>(":scope > :is(h2, .dd-section-bar) .dd-facet-btn")];
    buttons.forEach((b, i) => {
      const pane = panes[i];
      if (!pane) {
        b.remove();
        return;
      }
      const id = `dd-x-facet-${++n}`;
      const box = document.createElement("input");
      box.type = "checkbox";
      box.id = id;
      box.className = "dd-x-toggle";
      box.setAttribute("aria-label", b.title || b.textContent || "Facet");
      section.prepend(box);
      const label = document.createElement("label");
      label.className = b.className;
      label.htmlFor = id;
      label.title = b.title;
      label.textContent = b.textContent;
      b.replaceWith(label);
      pane.id = `${id}-pane`;
      rules.push(
        `#${id}:checked ~ .dd-x-facets > #${id}-pane { display: flex; }`,
        `#${id}:checked ~ * label[for="${id}"] { opacity: 1; background: color-mix(in srgb, var(--dd-accent) 14%, transparent); }`,
        `#${id}:focus-visible ~ * label[for="${id}"] { outline: 1px solid var(--dd-accent); outline-offset: 1px; }`,
      );
    });
  }
  return rules.join("\n");
}

/**
 * The page's switch and each section's become radio buttons and labels, and
 * each layer says at which of the page's levels it shows (`data-x-on`), so
 * the stylesheet can pick it: a section follows the page until one of its
 * own buttons is checked.
 */
function switches(clone: HTMLElement, levels: string[], pageDepth: number, overrides: Record<string, number>) {
  const L = Math.max(1, levels.length);
  const on = (count: number, i: number) =>
    Array.from({ length: L }, (_, d) => d)
      .filter((d) => Math.min(d, count - 1) === i)
      .join(" ");
  const toRadios = (sw: HTMLElement, name: string, idOf: (i: number) => string, cls: string, checked: number, count: number | null) => {
    sw.style.removeProperty("--at");
    sw.removeAttribute("data-mixed");
    if (count !== null) sw.style.setProperty("--x-max", String(count - 1));
    [...sw.querySelectorAll<HTMLButtonElement>(":scope > button")].forEach((b, i) => {
      const input = document.createElement("input");
      input.type = "radio";
      input.name = name;
      input.id = idOf(i);
      input.value = String(i);
      input.className = cls;
      if (i === checked) input.setAttribute("checked", "");
      const label = document.createElement("label");
      label.htmlFor = input.id;
      label.title = b.title;
      label.textContent = b.textContent;
      if (count !== null) label.dataset.xOn = on(count, i);
      b.replaceWith(input, label);
    });
  };

  const pageSwitch = clone.querySelector<HTMLElement>(".dd-page-head .dd-depth");
  const start = Math.min(pageDepth, L - 1);
  if (pageSwitch) toRadios(pageSwitch, PAGE_RADIO, (i) => `${PAGE_RADIO}-${i}`, "dd-x-radio", start, null);

  let n = 0;
  for (const section of clone.querySelectorAll<HTMLElement>(".dd-section")) {
    const layers = [...section.querySelectorAll<HTMLElement>(":scope > [data-layer]")];
    const count = layers.length;
    if (count < 2) continue;
    for (const layer of layers) {
      layer.classList.add("dd-x-layer");
      layer.dataset.xOn = on(count, Number(layer.dataset.layer));
      layer.dataset.level = levels[Number(layer.dataset.layer)] ?? "";
    }
    const sw = section.querySelector<HTMLElement>(":scope > :is(h2, .dd-section-bar) .dd-depth");
    const own = overrides[section.id];
    // Checked only where the reader left it apart from the page.
    const checked = own !== undefined && Math.min(own, count - 1) !== Math.min(start, count - 1) ? Math.min(own, count - 1) : -1;
    const k = ++n;
    if (sw) toRadios(sw, `dd-x-s${k}`, (i) => `dd-x-s${k}-${i}`, "dd-x-own", checked, count);
  }
}

/** A popover's "where it's introduced" and "in the sources" go there in the page, or go. */
function footLinks(clone: HTMLElement, sourceId: (key: string) => string) {
  const toLink = (b: HTMLElement, target: string | null) => {
    if (!target) {
      b.remove();
      return;
    }
    const a = document.createElement("a");
    a.className = b.className;
    a.href = `#${target}`;
    a.append(...b.childNodes);
    b.replaceWith(a);
  };
  for (const ref of clone.querySelectorAll<HTMLElement>(".dd-term-ref[data-term]")) {
    const foot = ref.querySelector<HTMLElement>(".dd-pop-foot");
    if (!foot) continue;
    const def = clone.querySelector(`[data-term-define="${CSS.escape(ref.dataset.term!)}"]`);
    toLink(foot, def?.closest(".dd-section")?.id || null);
  }
  for (const ref of clone.querySelectorAll<HTMLElement>(".dd-cite-ref[data-cite]")) {
    const foot = ref.querySelector<HTMLElement>(".dd-pop-foot");
    if (!foot) continue;
    const id = sourceId(ref.dataset.cite!);
    toLink(foot, clone.querySelector(`#${CSS.escape(id)}`) ? id : null);
  }
  // Anything else that only worked with the live page's script.
  for (const b of clone.querySelectorAll("button:not(figure button)")) b.remove();
}

/** Links within the page stay in it; the rest go to the live site, as full addresses. */
function links(clone: HTMLElement, page: string, href: (page: string, step?: string | null) => string) {
  const has = (id: string) => !!clone.querySelector(`#${CSS.escape(id)}`);
  for (const a of clone.querySelectorAll<HTMLAnchorElement>("a[data-x-page]")) {
    const p = a.dataset.xPage!;
    const step = a.dataset.xStep || null;
    a.setAttribute("href", p === page && (!step || has(step)) ? `#${step ?? ""}` : href(p, step));
    a.removeAttribute("data-x-page");
    a.removeAttribute("data-x-step");
  }
  for (const a of clone.querySelectorAll<HTMLAnchorElement>("a[href]")) {
    const h = a.getAttribute("href")!;
    if (h.startsWith("#") && (h === "#" || has(decodeHash(h.slice(1))))) continue;
    try {
      a.setAttribute("href", new URL(h, location.href).href);
    } catch {
      /* left as it is */
    }
  }
}

async function images(clone: HTMLElement) {
  await Promise.all(
    [...clone.querySelectorAll<HTMLImageElement>("img[src]")].map(async (img) => {
      img.removeAttribute("srcset");
      img.setAttribute("src", await inline(img.getAttribute("src")!, document.baseURI));
    }),
  );
  await Promise.all(
    [...clone.querySelectorAll("image[href]")].map(async (img) => {
      img.setAttribute("href", await inline(img.getAttribute("href")!, document.baseURI));
    }),
  );
}

// --- Styles ------------------------------------------------------------------------

/** Every stylesheet the page has, in order, with its fonts and images as data. */
interface Used {
  /** The page's characters, to keep only the font subsets that cover them. */
  chars: Set<number>;
  /** The font families its elements are set in, lowercased, to keep only those faces. */
  families: Set<string>;
}

async function collectCss(used: Used): Promise<string> {
  const sheets = [...document.styleSheets, ...((document as Document & { adoptedStyleSheets?: CSSStyleSheet[] }).adoptedStyleSheets ?? [])];
  const parts = await Promise.all(sheets.filter((s) => !s.disabled).map((s) => sheetText(s, used)));
  return parts.filter(Boolean).join("\n");
}

async function sheetText(sheet: CSSStyleSheet, used: Used): Promise<string> {
  const base = sheet.href ?? document.baseURI;
  let text: string;
  try {
    const rules = [...sheet.cssRules];
    const out: string[] = [];
    for (const r of rules) {
      if (r instanceof CSSImportRule && r.styleSheet) {
        const inner = await sheetText(r.styleSheet, used);
        const media = r.media.mediaText;
        out.push(media && media !== "all" ? `@media ${media} {\n${inner}\n}` : inner);
      } else out.push(r.cssText);
    }
    text = out.join("\n");
  } catch {
    // Another origin's sheet (a font service's): read it again, as text.
    if (!sheet.href) return "";
    try {
      const res = await fetch(sheet.href);
      text = res.ok ? await res.text() : "";
    } catch {
      text = "";
    }
    if (!text) return `@import url("${sheet.href}");`;
  }
  text = text.replace(/@font-face\s*\{[^}]*\}/g, (face) => (fontUsed(face, used) ? face : ""));
  text = await inlineUrls(text, base);
  const media = sheet.media?.mediaText;
  return media && media !== "all" ? `@media ${media} {\n${text}\n}` : text;
}

/**
 * Whether the page uses a font face: its family is one the page is set in,
 * and its range covers some of the page's characters (no range covers all).
 */
function fontUsed(face: string, used: Used): boolean {
  const fam = /font-family\s*:\s*([^;}]+)/i.exec(face);
  if (fam && !used.families.has(familyName(fam[1]))) return false;
  const m = /unicode-range\s*:\s*([^;}]+)/i.exec(face);
  if (!m) return true;
  const ranges = m[1].split(",").map((r) => {
    const s = r.trim().replace(/^u\+/i, "");
    if (s.includes("?")) return [parseInt(s.replace(/\?/g, "0"), 16), parseInt(s.replace(/\?/g, "f"), 16)];
    const [a, b] = s.split("-");
    return [parseInt(a, 16), parseInt(b ?? a, 16)];
  });
  for (const cp of used.chars) for (const [a, b] of ranges) if (cp >= a && cp <= b) return true;
  return false;
}

function familyName(s: string): string {
  return s.trim().replace(/^["']|["']$/g, "").toLowerCase();
}

/** Every family named in the computed fonts of the page's elements (and their ::before and ::after). */
function families(...roots: (HTMLElement | null)[]): Set<string> {
  const out = new Set<string>();
  const add = (list: string) => {
    for (const f of list.split(",")) out.add(familyName(f));
  };
  for (const root of roots) {
    if (!root) continue;
    for (const el of [root, ...root.querySelectorAll("*")]) {
      add(getComputedStyle(el).fontFamily);
      add(getComputedStyle(el, "::before").fontFamily);
      add(getComputedStyle(el, "::after").fontFamily);
    }
  }
  return out;
}

function codePoints(text: string): Set<number> {
  const out = new Set<number>();
  for (const ch of text) out.add(ch.codePointAt(0)!);
  return out;
}

async function inlineUrls(css: string, base: string): Promise<string> {
  const re = /url\(\s*(['"]?)([^'")]+)\1\s*\)/g;
  const found = new Set<string>();
  for (const m of css.matchAll(re)) if (!/^(data:|#)/i.test(m[2].trim())) found.add(m[2].trim());
  const done = new Map<string, string>();
  await Promise.all([...found].map(async (u) => done.set(u, await inline(u, base))));
  return css.replace(re, (all, _q, u: string) => {
    const v = done.get(u.trim());
    return v ? `url("${v}")` : all;
  });
}

const fetched = new Map<string, Promise<string>>();

/** An address as data, or as a full address if it can't be read. */
function inline(url: string, base: string): Promise<string> {
  if (/^data:/i.test(url)) return Promise.resolve(url);
  let abs: string;
  try {
    abs = new URL(url, base).href;
  } catch {
    return Promise.resolve(url);
  }
  if (!fetched.has(abs)) {
    fetched.set(
      abs,
      fetch(abs)
        .then((r) => (r.ok ? r.blob() : Promise.reject(new Error(String(r.status)))))
        .then(
          (blob) =>
            new Promise<string>((resolve, reject) => {
              const fr = new FileReader();
              fr.onload = () => resolve(fr.result as string);
              fr.onerror = () => reject(fr.error);
              fr.readAsDataURL(blob);
            }),
        )
        .catch(() => abs),
    );
  }
  return fetched.get(abs)!;
}

/**
 * The export's own rules: which layer shows for which checked button, the
 * switches' pressed look and thumb, the facets in their sections, and the
 * desktop layout brought down to one column on a narrow screen.
 */
function exportCss(L: number): string {
  const follow = (d: number) => `.dd-x:has(#${PAGE_RADIO}-${d}:checked) .dd-section:not(:has(.dd-x-own:checked))`;
  const pressed = "color: var(--dd-thumb-ink, var(--dd-ink)); cursor: default;";
  const rules: string[] = [
    // Radios sit under their labels, out of the grid's columns.
    `.dd-depth > input { position: absolute; width: 1px; height: 1px; margin: 0; padding: 0; opacity: 0; pointer-events: none; }`,
    `.dd-depth > input:checked + label { ${pressed} }`,
    `.dd-depth > input:focus-visible + label { outline: 1px solid var(--dd-accent); outline-offset: 1px; }`,
    `.dd-x-toggle { position: absolute; width: 1px; height: 1px; margin: 0; opacity: 0; pointer-events: none; }`,
    `.dd-x-facet { display: none; margin: 4px 0 20px; }`,
    `.dd-x .dd-x-facet .dd-facet-body { flex: none; max-height: 70vh; animation: none; }`,
    `.dd-x .dd-pop-foot { text-decoration: none; }`,
    `.dd-x-saved { margin: 0 0 0 auto; font-family: var(--dd-font-mono); font-size: 11px; color: var(--dd-ink-faint); white-space: nowrap; }`,
    `.dd-x .dd-grid.is-desktop { min-height: 0; }`,
  ];
  for (let k = 1; k <= L; k++) rules.push(`.dd-depth:has(> input:nth-of-type(${k}):checked) { --at: ${k - 1}; }`);
  for (let d = 0; d < L; d++) {
    rules.push(
      `${follow(d)} > .dd-x-layer:not([data-x-on~="${d}"]) { display: none; }`,
      `${follow(d)} .dd-depth > label[data-x-on~="${d}"] { ${pressed} }`,
      `${follow(d)} .dd-depth { --at: min(${d}, var(--x-max, ${d})); }`,
      `.dd-x:has(#${PAGE_RADIO}-${d}:checked) .dd-page-head [data-x-on]:not([data-x-on~="${d}"]) { display: none; }`,
    );
  }
  for (let i = 0; i < L; i++) rules.push(`.dd-section:has(.dd-x-own[value="${i}"]:checked) > .dd-x-layer:not([data-layer="${i}"]) { display: none; }`);
  rules.push(
    // Without :has(), every layer shows in order under its name, as without scripts.
    `@supports not selector(:has(a)) {
  .dd-x .dd-depth { display: none; }
  .dd-x .dd-x-layer + .dd-x-layer::before { content: attr(data-level); display: block; margin: 1.4em 0 .4em; font: 600 11px/1.4 var(--dd-font-mono, monospace); letter-spacing: .08em; text-transform: uppercase; color: var(--dd-ink-faint); }
  .dd-x .dd-page-head [data-x-on]:not([data-x-on~="0"]) { display: none; }
}`,
    // The live page lays out for the screen it's on; a saved one has only CSS for that.
    `@media (max-width: 1099px) {
  .dd-x .dd-grid.is-desktop { display: block; padding: 20px 20px 80px; }
  .dd-x .dd-grid.is-desktop .dd-prose { font-size: var(--dd-text-size); }
  .dd-x .dd-grid.is-desktop .dd-title { font-size: var(--dd-title-size); }
  .dd-x .dd-grid.is-desktop :is(.dd-wide, .dd-figure.is-wide) { margin-right: 0; }
  .dd-x .dd-sidenote { float: none; display: block; width: auto; margin: 0.5em 0 1em; }
  .dd-x .dd-masthead { padding: 0 16px; }
}`,
  );
  return rules.join("\n");
}

/** Brings the saved page back to life, leaving the static copy if the runtime can't. */
const BOOT = `(function(){try{var d=JSON.parse(document.getElementById("dd-page-data").textContent);DimensionalRuntime.mount(document.getElementById("dd-page"),d)}catch(e){console.error("The saved page couldn't start; showing its static copy.",e)}})();`;

/** The page switch resets the sections switched one by one, as it does on the live page. */
const SCRIPT = `document.addEventListener("change",function(e){var t=e.target;if(t&&t.name==="${PAGE_RADIO}"){document.querySelectorAll(".dd-x-own:checked").forEach(function(r){r.checked=false})}});`;

function attrs(el: Element, skip: string[] = []): string {
  let s = "";
  for (const a of el.attributes) if (!skip.includes(a.name) && a.name !== "id") s += ` ${a.name}="${esc(a.value)}"`;
  return s;
}

function esc(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}
