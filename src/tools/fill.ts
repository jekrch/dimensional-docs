import type { Block, DocSection, Inline, ParsedDoc } from "../model";
import { quote, type SourceReader } from "./extract";

/** A code binding that couldn't be filled: its old snippet, if any, stays. */
export interface FillFailure {
  ref: string;
  /** The section it sits in. */
  section: string;
  reason: string;
}

export interface FillResult {
  /** A copy of the document with every binding it could read re-quoted. */
  doc: ParsedDoc;
  /** Bindings re-quoted from the repo. */
  filled: number;
  failures: FillFailure[];
}

/**
 * Fills every code binding in a parsed document from the repo: a published
 * `dd:code` comment's snippet, or the authoring form's `::: code path#symbol`,
 * which has none until this runs. What a build plugin does so the code a
 * reader sees is the code as it is now, not as of the last `refresh`.
 */
export function fillSnippets(doc: ParsedDoc, read: SourceReader): FillResult {
  const failures: FillFailure[] = [];
  let filled = 0;
  const out = mapBlocks(doc, (b, section) => {
    if (b.t !== "snippet") return b;
    const r = quote(read, b.ref, b.attrs);
    if (!r.ok) {
      failures.push({ ref: b.ref, section, reason: r.reason });
      return b;
    }
    filled++;
    return { ...b, fallback: [{ t: "code", lang: r.snippet.lang, v: r.snippet.code }] };
  });
  return { doc: out, filled, failures };
}

/**
 * A copy of a document with `fn` applied to every block, depth first (a
 * figure's or snippet's fallback before the block itself), in every layer
 * and facet of every section. `section` is the block's section id.
 */
export function mapBlocks(doc: ParsedDoc, fn: (b: Block, section: string) => Block): ParsedDoc {
  const blocks = (bs: Block[], section: string): Block[] =>
    bs.map((b) =>
      fn(
        b.t === "figure" || b.t === "snippet" ? { ...b, fallback: blocks(b.fallback, section) } : b.t === "tabs" ? { ...b, items: blocks(b.items, section) } : b,
        section,
      ),
    );
  const sec = (s: DocSection): DocSection => ({
    ...s,
    layers: s.layers.map((l) => blocks(l, s.id)),
    facets: s.facets.map((f) => ({ ...f, blocks: blocks(f.blocks, s.id) })),
  });
  return { ...doc, intro: doc.intro && sec(doc.intro), sections: doc.sections.map(sec) };
}

/**
 * A copy of a document with `fn` applied to every inline node, innermost
 * first: in the prose, the terms' definitions and the sources.
 */
export function mapInlines(doc: ParsedDoc, fn: (n: Inline) => Inline): ParsedDoc {
  const inl = (c: Inline[]): Inline[] => c.map((n) => fn("c" in n ? ({ ...n, c: inl(n.c) } as Inline) : n));
  const withInlines = mapBlocks(doc, (b) => {
    switch (b.t) {
      case "p":
      case "h":
        return { ...b, c: inl(b.c) };
      case "list":
        return { ...b, items: b.items.map(inl) };
      case "table":
        return { ...b, head: b.head.map(inl), rows: b.rows.map((r) => r.map(inl)) };
      default:
        return b;
    }
  });
  return {
    ...withInlines,
    terms: Object.fromEntries(Object.entries(doc.terms).map(([k, v]) => [k, inl(v)])),
    sources: doc.sources.map((g) => ({ ...g, items: g.items.map(inl) })),
  };
}
