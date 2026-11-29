import { inlineText, sourceKey, type Block, type DocSection, type Inline, type ParsedDoc, type SourceGroup } from "../model";
import { slug, uniqueId } from "./ids";
import { attrs, parseBlocks, parseInline } from "./markdown";
import { DimensionalSyntaxError, checkSyntax, syntaxErrors, type Diagnostic } from "./syntax";
import { buildTree, layerBodies, ownLines, walkTree, type Node } from "./tree";

export { slug };
export { levelsFromLegend } from "./tree";

export interface ParseOptions {
  /** Throw a `DimensionalSyntaxError` if the syntax checks find an error. */
  strict?: boolean;
  /** Called with each syntax diagnostic, errors and warnings, in line order. */
  onDiagnostic?: (d: Diagnostic) => void;
}

/**
 * Reads a dimensional document into the content model, from either form:
 *
 * - The published form: each layer after the first in a `<details>` block
 *   at the top of its section, summarised by the layer's name
 *   (`<summary>Explanation</summary>`), its lines quoted once; facets the
 *   same with a word handle in `<code>` (`code`).
 * - The authoring form: the same blocks as colon fences (`::: explanation`),
 *   facets as `::: code ref`.
 *
 * The older form, with level codes (`L2`) and each layer nested inside the
 * one before, still reads.
 *
 * Lenient by default: what it can't read it reads as prose. With `strict`
 * or `onDiagnostic`, it also runs the syntax checks (`checkSyntax`).
 */
export function parseDimensional(src: string, opts: ParseOptions = {}): ParsedDoc {
  const tree = buildTree(src);
  if (opts.strict || opts.onDiagnostic) {
    const ds = checkSyntax(tree);
    if (opts.onDiagnostic) for (const d of ds) opts.onDiagnostic(d);
    const errors = syntaxErrors(ds);
    if (opts.strict && errors.length) throw new DimensionalSyntaxError(errors);
  }

  const terms: Record<string, Inline[]> = {};
  for (const fn of tree.footnotes) terms[fn.id] = parseInline(fn.text);

  const legend = tree.legend ? tree.legend.text.trim() : null;
  const title = tree.title ? /^#\s+(.*)$/.exec(tree.title.text)![1].trim() : "";
  const sections = tree.sections.map((s) => parseSection(s.id, s.heading, s.body));
  const intro = tree.head.some((n) => n.kind === "fold" || n.text.trim()) ? parseSection("intro", "", tree.head) : null;

  // The layer names, cut to the most layers any section has.
  const meta = tree.meta;
  const model = typeof meta.layers === "string" ? meta.layers : "explain";
  const deepest = Math.max(1, ...[intro, ...sections].map((s) => s?.layers.length ?? 1));
  const levels = tree.levels.slice(0, deepest);
  while (levels.length < deepest) levels.push(`L${levels.length + 1}`);

  const doc: ParsedDoc = {
    meta,
    title,
    legend,
    levels,
    model,
    intro,
    sections,
    terms,
    termHome: {},
    termLabel: {},
    sources: parseSources(tree.trailer.map((l) => l.text)),
  };
  markTerms(doc);
  return doc;
}

// --- Sections ----------------------------------------------------------------

/** A code ref as written on a fence or binding: `path#symbol`, then attributes. */
export function splitRef(args: string): { ref: string; attrs: Record<string, string> } {
  const m = /^(\S+)\s*(.*)$/.exec(args.trim());
  return m ? { ref: m[1], attrs: attrs(m[2]) } : { ref: "", attrs: {} };
}

function parseSection(id: string, heading: string, body: Node[]): DocSection {
  // A repeated layer keeps its first block; lint reports the second.
  const seen = new Set<number>();
  const layers: Block[][] = layerBodies(body)
    .filter((l) => !seen.has(l.level) && seen.add(l.level))
    .map((l) => parseBlocks(ownLines(l.body).map((x) => x.text)));
  const facets: DocSection["facets"] = [];
  for (const { node } of walkTree(body)) {
    if (node.kind !== "fold" || node.level !== null) continue;
    const blocks = parseBlocks(ownLines(node.body).map((l) => l.text));
    // The authoring form names the quoted code on the fence itself.
    if (node.args) blocks.unshift({ t: "snippet", ...splitRef(node.args), fallback: [] });
    facets.push({ name: node.handle, blocks });
  }
  return { id, heading, layers, facets };
}

// --- Sources -----------------------------------------------------------------

/**
 * The trailer after the last section: groups, each a line ending in a colon
 * ("Start here:") over a list. A list with no title of its own is "Sources".
 * An item that starts with a citation (`- [@bloom1970] …`) is cited by
 * that key; the others by the key `sourceKey` works out, unless another
 * item works out the same one or already names it.
 */
function parseSources(lines: string[]): SourceGroup[] {
  const groups = readSources(lines);
  assignKeys(groups);
  return groups;
}

/** The trailer's groups with only the keys their items name; `parseSources` fills in the rest. */
export function readSources(lines: string[]): SourceGroup[] {
  const groups: SourceGroup[] = [];
  let title: string | null = null;
  let chunk: string[] = [];
  const ids = new Set<string>();
  const flush = () => {
    const items: Inline[][] = [];
    for (const b of parseBlocks(chunk)) if (b.t === "list") items.push(...b.items);
    if (items.length) {
      const t = title ?? "Sources";
      const named = items.map(namedKey);
      groups.push({ id: uniqueId(`sources-${slug(t)}`, ids), title: t, items: named.map((n) => n.item), keys: named.map((n) => n.key) });
    }
    chunk = [];
  };
  for (const line of lines) {
    const t = line.trim();
    if (t.endsWith(":") && !/^([-*+]|\d+[.)])\s/.test(t)) {
      flush();
      title = t.slice(0, -1).replace(/^\*+|\*+$/g, "").trim();
      continue;
    }
    chunk.push(line);
  }
  flush();
  return groups;
}

/** An item's own key, written as a citation at its start, taken off the item. */
function namedKey(item: Inline[]): { item: Inline[]; key: string | null } {
  const [first, next, ...rest] = item;
  if (first?.t !== "cite") return { item, key: null };
  if (!next) return { item: [], key: first.key };
  const tail = next.t === "text" ? [{ ...next, v: next.v.replace(/^[\s:]+/, "") }, ...rest] : [next, ...rest];
  return { item: tail.filter((n) => !(n.t === "text" && !n.v)), key: first.key };
}

/** Worked-out keys for the items that don't name one; a key two items share goes to neither. */
function assignKeys(groups: SourceGroup[]) {
  const { derived } = sourceKeyTable(groups);
  for (const g of groups) g.keys = g.keys.map((k, i) => k ?? derived.get(g.items[i]) ?? null);
}

/**
 * How a document's sources are keyed, from `readSources`: each item's worked-out key when it
 * has one to itself, the keys two or more items work out (`ambiguous`, so
 * none of them gets it), and the keys more than one item names (`twice`).
 */
export function sourceKeyTable(groups: SourceGroup[]): {
  derived: Map<Inline[], string>;
  ambiguous: Set<string>;
  twice: Set<string>;
} {
  const named = new Set<string>();
  const twice = new Set<string>();
  for (const g of groups) for (const k of g.keys) if (k) (named.has(k) ? twice : named).add(k);
  const count = new Map<string, number>();
  const guess = new Map<Inline[], string>();
  for (const g of groups)
    g.items.forEach((it, i) => {
      if (g.keys[i]) return;
      const k = sourceKey(it);
      if (!k) return;
      guess.set(it, k);
      count.set(k, (count.get(k) ?? 0) + 1);
    });
  const derived = new Map<Inline[], string>();
  const ambiguous = new Set<string>();
  for (const [it, k] of guess) {
    if ((count.get(k) ?? 0) > 1) ambiguous.add(k);
    else if (!named.has(k)) derived.set(it, k);
  }
  return { derived, ambiguous, twice };
}

// --- Terms -------------------------------------------------------------------

function eachInline(blocks: Block[], fn: (n: Inline) => void) {
  const walk = (c: Inline[]) => {
    for (const n of c) {
      fn(n);
      if ("c" in n) walk(n.c);
    }
  };
  for (const b of blocks) {
    if (b.t === "p" || b.t === "h") walk(b.c);
    else if (b.t === "list") b.items.forEach(walk);
    else if (b.t === "table") [b.head, ...b.rows].forEach((r) => r.forEach(walk));
    else if (b.t === "figure" || b.t === "snippet") eachInline(b.fallback, fn);
    else if (b.t === "tabs") eachInline(b.items, fn);
  }
}

/**
 * Where each term is introduced, and which uses define it: a term's home is
 * the first section that uses it, and in that section the first use in each
 * layer defines it, since each layer stands on its own and only one shows
 * at a time.
 */
function markTerms(doc: ParsedDoc) {
  const all = [doc.intro, ...doc.sections].filter((s): s is DocSection => s !== null);
  for (const s of all) {
    for (const layer of s.layers) {
      eachInline(layer, (n) => {
        if (n.t !== "term" || doc.termHome[n.id]) return;
        doc.termHome[n.id] = s.id;
        const label = inlineText(n.c).trim();
        if (label) doc.termLabel[n.id] = label[0].toUpperCase() + label.slice(1);
      });
    }
  }
  for (const s of all) {
    for (const layer of s.layers) {
      const seen = new Set<string>();
      eachInline(layer, (n) => {
        if (n.t !== "term" || doc.termHome[n.id] !== s.id || seen.has(n.id)) return;
        seen.add(n.id);
        n.first = true;
      });
    }
  }
  for (const id of Object.keys(doc.terms)) doc.termLabel[id] ??= id;
}
