import type { Collection } from "../collection";
import type { Block, Inline, ParsedDoc } from "../model";
import { mapBlocks, mapInlines } from "../tools/fill";

/**
 * Typesetting TeX at build time, with KaTeX (an optional peer): each `$…$`
 * and `$$…$$` gets its HTML, so the page ships the typeset maths and no
 * typesetter, and it reads the same before scripts run. The page needs
 * KaTeX's stylesheet beside it; the Vite plugin imports it into the module
 * and `dmdoc html` writes it into the page. Without KaTeX, maths shows as
 * written.
 */

type Katex = { renderToString(tex: string, options?: Record<string, unknown>): string };

let katex: Promise<Katex | null> | null = null;

function load(importKatex: () => Promise<unknown> = () => import("katex")): Promise<Katex | null> {
  katex ??= importKatex().then(
    (m) => {
      const k = (m as { default?: Katex }).default ?? (m as Katex);
      return typeof k?.renderToString === "function" ? k : null;
    },
    () => null,
  );
  return katex;
}

/** Whether a document (or any page of a collection) has maths in it. */
export function hasMath(data: ParsedDoc | Collection): boolean {
  const docs = "pages" in data ? data.pages.map((p) => p.doc) : [data];
  let found = false;
  for (const d of docs) {
    mapBlocks(d, (b) => {
      if (b.t === "math") found = true;
      return b;
    });
    if (found) return true;
    mapInlines(d, (n) => {
      if (n.t === "math") found = true;
      return n;
    });
    if (found) return true;
  }
  return false;
}

/**
 * A copy of a document (or every page of a collection) with its maths
 * typeset. TeX KaTeX can't read is shown as KaTeX shows an error, in place,
 * rather than failing the build. Leaves it as it is when KaTeX isn't
 * installed. `importKatex` loads it from elsewhere (the CLI looks in the
 * document's project).
 */
export async function typesetMath<T extends ParsedDoc | Collection>(data: T, importKatex?: () => Promise<unknown>): Promise<T> {
  if (!hasMath(data)) return data;
  const k = await load(importKatex);
  if (!k) return data;
  const render = (v: string, display: boolean) => k.renderToString(v, { displayMode: display, throwOnError: false, output: "htmlAndMathml" });
  const one = (d: ParsedDoc): ParsedDoc => {
    const blocks = mapBlocks(d, (b): Block => (b.t === "math" && b.html === undefined ? { ...b, html: render(b.v, true) } : b));
    return mapInlines(blocks, (n): Inline => (n.t === "math" && n.html === undefined ? { ...n, html: render(n.v, false) } : n));
  };
  if ("pages" in data) return { ...data, pages: data.pages.map((p) => ({ ...p, doc: one(p.doc) })) };
  return one(data as ParsedDoc) as T;
}
