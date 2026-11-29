/**
 * Finding a search's words in the rendered page and marking them, without
 * touching the DOM React owns: the marks are CSS custom highlights
 * (`::highlight(dd-find)`, `::highlight(dd-find-current)`), ranges painted
 * over the text rather than elements wrapped round it. Where the browser
 * has no highlight registry, nothing is marked, and the block holding the
 * current match still flashes.
 */
import { fold, matchText, foldText } from "./search";

/** Elements whose text isn't the document's: controls, decorations, hidden layers. */
const SKIP =
  "button, [role='button'], .dd-depth, .dd-section-tools, .dd-section-link, .dd-section-num, .dd-section-mark, [aria-hidden='true'], [hidden], .dd-section-layer[data-folded], .dd-end, .dd-meta, .dd-sidenote, .dd-inline-note, .dd-term-pop, [inert], script, style, noscript, svg";

const BLOCK = "p, li, pre, td, th, dt, dd, h1, h2, h3, h4, h5, h6, blockquote, figcaption, caption, div, section";

interface Run {
  node: Text;
  start: number;
}

/** The text under `root` that a reader sees, as one string, with a break between blocks. */
function collect(root: Element): { text: string; runs: Run[] } {
  const runs: Run[] = [];
  let text = "";
  let lastBlock: Element | null = null;
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
    acceptNode: (n) => (n.parentElement?.closest(SKIP) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT),
  });
  for (let n = walker.nextNode() as Text | null; n; n = walker.nextNode() as Text | null) {
    const block = n.parentElement?.closest(BLOCK) ?? null;
    if (lastBlock && block !== lastBlock) text += "\n";
    lastBlock = block;
    runs.push({ node: n, start: text.length });
    text += n.data;
  }
  return { text, runs };
}

function locate(runs: Run[], at: number, end: boolean): { node: Text; offset: number } | null {
  let lo = 0;
  let hi = runs.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (runs[mid].start <= at - (end ? 1 : 0)) lo = mid;
    else hi = mid - 1;
  }
  const r = runs[lo];
  if (!r) return null;
  return { node: r.node, offset: Math.max(0, Math.min(r.node.data.length, at - r.start)) };
}

/** Every place the terms occur under the roots, in reading order. A block must hold every term to count. */
export function findRanges(roots: Iterable<Element>, terms: string[]): Range[] {
  if (typeof document === "undefined" || !terms.length) return [];
  const out: Range[] = [];
  for (const root of roots) {
    const { text, runs } = collect(root);
    if (!runs.length) continue;
    // Block by block, so the words must share one, as they do in the index.
    let from = 0;
    for (const part of text.split("\n")) {
      const folded = fold(part);
      const m = matchText(folded, terms);
      if (m) {
        for (const [a, b] of m.ranges) {
          const s = locate(runs, from + a, false);
          const e = locate(runs, from + b, true);
          if (!s || !e) continue;
          const range = document.createRange();
          range.setStart(s.node, s.offset);
          range.setEnd(e.node, e.offset);
          out.push(range);
        }
      }
      from += part.length + 1;
    }
  }
  return out;
}

/**
 * Of `ranges`, the one in the block whose text is most like `text` (a
 * record's): the block that starts the same way, else the first.
 */
export function pickRange(ranges: Range[], text: string): Range | null {
  if (!ranges.length) return null;
  const want = foldText(text).replace(/\s+/g, " ").trim().slice(0, 48);
  for (const r of ranges) {
    const block = blockOf(r);
    const have = block ? foldText(collect(block).text).replace(/\s+/g, " ").trim() : "";
    if (want && have.includes(want)) return r;
  }
  return ranges[0];
}

/** The block element a range sits in. */
export function blockOf(r: Range): HTMLElement | null {
  const n = r.startContainer;
  const el = n.nodeType === Node.ELEMENT_NODE ? (n as Element) : n.parentElement;
  return (el?.closest("p, li, pre, td, th, dt, dd, h1, h2, h3, h4, blockquote, figcaption") as HTMLElement | null) ?? (el as HTMLElement | null);
}

type HighlightCtor = new (...ranges: Range[]) => unknown;
interface HighlightRegistry {
  set(name: string, h: unknown): void;
  delete(name: string): void;
}

function registry(): { reg: HighlightRegistry; H: HighlightCtor } | null {
  const reg = (globalThis.CSS as unknown as { highlights?: HighlightRegistry } | undefined)?.highlights;
  const H = (globalThis as unknown as { Highlight?: HighlightCtor }).Highlight;
  return reg && H ? { reg, H } : null;
}

/** Whether matches can be marked in place. */
export function canHighlight(): boolean {
  return registry() !== null;
}

/** The ranges among `all` that share `one`'s block: the whole of one match, every word of it. */
export function sameBlock(all: Range[], one: Range | null): Range[] {
  if (!one) return [];
  const b = blockOf(one);
  const out = all.filter((r) => blockOf(r) === b);
  return out.length ? out : [one];
}

/** Marks `all` and, apart, `current`, replacing what was marked. */
export function paintHighlights(all: Range[], current: Range[]): void {
  const r = registry();
  if (!r) return;
  r.reg.set("dd-find", new r.H(...all));
  if (current.length) r.reg.set("dd-find-current", new r.H(...current));
  else r.reg.delete("dd-find-current");
}

export function clearHighlights(): void {
  const r = registry();
  if (!r) return;
  r.reg.delete("dd-find");
  r.reg.delete("dd-find-current");
}

/** A brief flash on the block a match is in, where the reader lands. */
export function flashBlock(el: HTMLElement | null): void {
  if (!el) return;
  el.classList.remove("dd-find-flash");
  // Restart the animation if it's already running.
  void el.offsetWidth;
  el.classList.add("dd-find-flash");
  const done = () => el.classList.remove("dd-find-flash");
  el.addEventListener("animationend", done, { once: true });
  window.setTimeout(done, 1600);
}
