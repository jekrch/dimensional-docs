import { createSearchIndex, parsedDocRecords, type SearchKind } from "../core/search";
import { parseDimensional } from "../parse/parse";

/**
 * Finds which sections of some documents mention a query, so a reader can
 * open the right one with `versions --path`.
 * grep finds the line; this says which section and layer it is in.
 *
 * Matching is the find bar's (`core/search`): every word of the query in
 * one block, case and accents folded, "quoted phrases" kept together. Hits
 * are grouped by section, the section's best hit first. A section shows the
 * best hit from each of its layers and facets before a second from any, so
 * a match in its code isn't crowded out by two in its prose.
 */

export interface FindHit {
  /** The layer's name, or `heading`, or the facet's name (`code`). */
  where: string;
  kind: SearchKind;
  /** For a hit in bound code, where the code comes from: `src/file.ts#symbol`. */
  ref?: string;
  /** A window of the block around the match, with `…` where it was cut. */
  text: string;
}

export interface FindSection {
  file: string;
  /** What `versions --path` takes: 1-based; 0 for the untitled intro. */
  section: number;
  /** The section's id, or null for the intro. */
  id: string | null;
  heading: string;
  /** The best hit's score; sections come best first. */
  score: number;
  hits: FindHit[];
}

export interface FindOptions {
  /** At most this many sections; all by default. */
  limit?: number;
  /** At most this many hits shown per section; 3 by default. */
  perSection?: number;
}

export function findInDocs(docs: { file: string; src: string }[], query: string, opts: FindOptions = {}): FindSection[] {
  const perSection = opts.perSection ?? 3;
  const out = new Map<string, FindSection>();
  const all = new Map<FindSection, FindHit[]>();
  docs.forEach(({ file, src }) => {
    const doc = parseDimensional(src);
    const number = new Map(doc.sections.map((s, i) => [s.id, i + 1]));
    const index = createSearchIndex(parsedDocRecords(doc, file));
    for (const h of index.search(query, { snippetLength: 160 })) {
      const r = h.record;
      const n = r.section ? (number.get(r.section) ?? 0) : 0;
      const key = `${file}\u0000${n}`;
      let s = out.get(key);
      if (!s) {
        s = { file, section: n, id: n ? r.section : null, heading: n ? (r.sectionTitle ?? "") : "(intro)", score: h.score, hits: [] };
        out.set(key, s);
        all.set(s, []);
      }
      const where =
        r.kind === "heading" ? "heading"
        : r.kind === "facet" ? (r.label ?? "facet")
        : r.layer >= 0 ? (doc.levels[r.layer] ?? `L${r.layer + 1}`)
        : (doc.levels[0] ?? "L1");
      const { text, before, after } = h.snippet;
      all.get(s)!.push({
        where,
        kind: r.kind,
        ...(r.ref ? { ref: r.ref } : {}),
        text: `${before ? "…" : ""}${text.replace(/\s+/g, " ")}${after ? "…" : ""}`,
      });
    }
  });
  for (const [s, hits] of all) {
    const firsts = hits.filter((h, i) => hits.findIndex((o) => o.where === h.where) === i);
    const picked = new Set([...firsts, ...hits].slice(0, perSection));
    s.hits = hits.filter((h) => picked.has(h));
  }
  const sections = [...out.values()].sort((a, b) => b.score - a.score);
  return opts.limit ? sections.slice(0, opts.limit) : sections;
}

/** The hits as plain text, one block per section. */
export function formatFind(sections: FindSection[]): string {
  return sections
    .map((s) => {
      const head = `${s.file}  §${s.section} ${s.heading}`;
      return [head, ...s.hits.map((h) => `  ${hitPlace(h)}: ${h.text}`)].join("\n");
    })
    .join("\n\n");
}

/** Where a hit is, as `formatFind` prints it: the layer or facet, and a code binding's source. */
export function hitPlace(h: FindHit): string {
  return h.ref ? `${h.where} (${h.ref})` : h.where;
}
