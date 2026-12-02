/**
 * Search over a whole document: every page, every layer of every section,
 * the facets beside them, terms and sources. React-free: the index is a list
 * of records, one per block of text (a paragraph, a list item, a table row,
 * a code block), each knowing where it lives so a hit can take the reader
 * there and open its section to the right layer.
 *
 * Matching folds case and accents (`cafe` finds `Café`), takes every word of
 * the query (all must appear in the block, in any order), and keeps a
 * "quoted phrase" together. Ranking favours headings over prose over code,
 * whole words over word starts over the middle of a word, and the query's
 * words side by side.
 */
import { inlineText, sectionLevel, type Block, type Inline, type ParsedDoc } from "../model";

export type SearchKind = "page" | "heading" | "text" | "code" | "term" | "source" | "facet";

/** One block of searchable text and where it lives. */
export interface SearchRecord {
  page: string;
  /**
   * What to scroll to: a section's id, a sources group's, a glossary entry's
   * (`term-…`). Null for the page's own head (its title and lede).
   */
  section: string | null;
  /** The section's heading, for the result's breadcrumb. */
  sectionTitle?: string;
  /** The section's number, as the rail counts them; 0 or absent when it has none. */
  num?: number;
  /**
   * The layer the text is in, by index into the page's levels; -1 when it
   * shows at every layer (a heading, a section-level figure, a facet, a source).
   */
  layer: number;
  kind: SearchKind;
  /** The facet's name, for a facet hit; a code block's language, for code. */
  label?: string;
  /** For text inside a code binding, where it comes from: `src/file.ts#symbol`. */
  ref?: string;
  text: string;
}

/** A record that matched, with what to show for it. */
export interface SearchHit {
  record: SearchRecord;
  /** Its place in the index, which is reading order. */
  index: number;
  score: number;
  /** Where the query's words are in `record.text`: [start, end) pairs, in order. */
  ranges: [number, number][];
  snippet: Snippet;
}

/** A window of a record's text around its first match, with the matches in it. */
export interface Snippet {
  text: string;
  ranges: [number, number][];
  /** Text was cut before and after the window. */
  before: boolean;
  after: boolean;
}

export interface SearchOptions {
  /** Only these records (a page, a layer). */
  filter?: (r: SearchRecord) => boolean;
  /** At most this many hits; all by default. */
  limit?: number;
  /** About how many characters a snippet runs to; 140 by default. */
  snippetLength?: number;
}

export interface SearchIndex {
  records: readonly SearchRecord[];
  /** The hits for a query, best first. */
  search(query: string, opts?: SearchOptions): SearchHit[];
}

// --- Folding ---------------------------------------------------------------------

/** Text folded for matching, with each folded character's place in the original. */
export interface Folded {
  text: string;
  /** `map[i]` is where folded character `i` starts in the original; one past the end at `map[text.length]`. */
  map: number[];
}

const MARKS = /[̀-ͯ]/g;

/** Lower case, accents off, curly quotes and dashes made plain. */
export function fold(s: string): Folded {
  let text = "";
  const map: number[] = [];
  let i = 0;
  for (const ch of s) {
    let f = ch.normalize("NFD").replace(MARKS, "").toLowerCase();
    if (/[‘’‚′]/.test(f)) f = "'";
    else if (/[“”„″]/.test(f)) f = '"';
    else if (/[‐‑‒–—]/.test(f)) f = "-";
    else if (/\s/.test(f)) f = " ";
    for (let k = 0; k < f.length; k++) map.push(i);
    text += f;
    i += ch.length;
  }
  map.push(i);
  return { text, map };
}

/** A folded string on its own, without the map. */
export function foldText(s: string): string {
  return fold(s).text;
}

// --- Queries ------------------------------------------------------------------------

/**
 * A query's terms, folded: its words, and each "quoted phrase" as one term.
 * Words repeated or contained in another term are dropped.
 */
export function queryTerms(query: string): string[] {
  const out: string[] = [];
  const re = /"([^"]+)"?|(\S+)/g;
  const q = foldText(query);
  for (let m = re.exec(q); m; m = re.exec(q)) {
    const t = (m[1] ?? m[2]).trim().replace(/\s+/g, " ");
    if (t) out.push(t);
  }
  // Longest first, so a word inside a phrase already matched adds nothing.
  out.sort((a, b) => b.length - a.length);
  return out.filter((t, i) => !out.slice(0, i).some((o) => o.includes(t)));
}

const WORD = /[\p{L}\p{N}_]/u;
const isWord = (c: string | undefined) => c !== undefined && WORD.test(c);

/** Every place `term` occurs in `text`. */
function occurrences(text: string, term: string): number[] {
  const at: number[] = [];
  for (let i = text.indexOf(term); i >= 0; i = text.indexOf(term, i + 1)) at.push(i);
  return at;
}

/** 3 for a whole word, 2 for a word's start, 1 for anywhere else. */
function quality(text: string, at: number, len: number): number {
  const start = !isWord(text[at - 1]);
  const end = !isWord(text[at + len]);
  return start && end ? 3 : start ? 2 : 1;
}

const KIND_WEIGHT: Record<SearchKind, number> = {
  page: 2.2,
  heading: 1.9,
  term: 1.5,
  text: 1,
  facet: 0.85,
  source: 0.7,
  code: 0.65,
};

/** Merges overlapping ranges, in order. */
function merge(ranges: [number, number][]): [number, number][] {
  const sorted = [...ranges].sort((a, b) => a[0] - b[0]);
  const out: [number, number][] = [];
  for (const r of sorted) {
    const last = out[out.length - 1];
    if (last && r[0] <= last[1]) last[1] = Math.max(last[1], r[1]);
    else out.push([r[0], r[1]]);
  }
  return out;
}

/**
 * Where the terms are in `text` (as folded by `fold`), as ranges of the
 * original; null when any term is missing. Also the match's quality.
 */
export function matchText(
  folded: Folded,
  terms: string[],
): { ranges: [number, number][]; quality: number; first: number } | null {
  if (!terms.length) return null;
  const ranges: [number, number][] = [];
  let q = 0;
  let first = Infinity;
  for (const term of terms) {
    const at = occurrences(folded.text, term);
    if (!at.length) return null;
    let best = 0;
    for (const a of at) {
      best = Math.max(best, quality(folded.text, a, term.length));
      ranges.push([folded.map[a], folded.map[a + term.length]]);
    }
    first = Math.min(first, at[0]);
    // More uses count, a little.
    q += best + Math.min(1, Math.log2(at.length) * 0.25);
  }
  return { ranges: merge(ranges), quality: q, first: folded.map[first] };
}

// --- Snippets ------------------------------------------------------------------------

/** A window of about `length` characters around the first range, cut at word breaks. */
export function snippet(text: string, ranges: [number, number][], length = 140): Snippet {
  const flat = text.replace(/\s+/g, " ");
  // Collapsing whitespace moves the ranges: recount them on the flat text.
  const shift: number[] = [];
  let j = 0;
  for (let i = 0; i <= text.length; i++) {
    shift.push(j);
    if (i < text.length && !(/\s/.test(text[i]) && i > 0 && /\s/.test(text[i - 1]))) j++;
  }
  const rs = ranges.map(([a, b]) => [shift[a], shift[b]] as [number, number]);
  if (flat.length <= length) return { text: flat, ranges: rs, before: false, after: false };
  const [a, b] = rs[0] ?? [0, 0];
  // A third of the window before the match, the rest after.
  let start = Math.max(0, Math.min(a - Math.floor((length - (b - a)) / 3), flat.length - length));
  let end = Math.min(flat.length, start + length);
  if (start > 0) {
    const sp = flat.indexOf(" ", start);
    if (sp >= 0 && sp < a) start = sp + 1;
  }
  if (end < flat.length) {
    const sp = flat.lastIndexOf(" ", end);
    if (sp > b) end = sp;
  }
  return {
    text: flat.slice(start, end),
    ranges: rs.filter(([x, y]) => x >= start && y <= end).map(([x, y]) => [x - start, y - start]),
    before: start > 0,
    after: end < flat.length,
  };
}

// --- The index ---------------------------------------------------------------------------

/** An index over records, folded once. Records keep their order: reading order. */
export function createSearchIndex(records: readonly SearchRecord[]): SearchIndex {
  const folded = records.map((r) => fold(r.text));
  const titles = new Map<string, string>();
  for (const r of records) if (r.section && r.sectionTitle) titles.set(`${r.page}\u0000${r.section}`, foldText(r.sectionTitle));
  return {
    records,
    search(query, opts = {}) {
      const terms = queryTerms(query);
      if (!terms.length) return [];
      const whole = foldText(query).replace(/"/g, "").trim().replace(/\s+/g, " ");
      const hits: SearchHit[] = [];
      records.forEach((record, index) => {
        if (opts.filter && !opts.filter(record)) return;
        const m = matchText(folded[index], terms);
        if (!m) return;
        let score = m.quality * KIND_WEIGHT[record.kind];
        // The words side by side, as typed.
        if (terms.length > 1 && folded[index].text.includes(whole)) score += 4;
        // A block in a section whose heading is about the query.
        const title = record.section ? titles.get(`${record.page}\u0000${record.section}`) : undefined;
        if (title && record.kind !== "heading" && terms.every((t) => title.includes(t))) score += 1.5;
        // Short blocks that are mostly the query beat long ones that mention it.
        score += Math.min(1, 24 / Math.max(24, record.text.length)) * 0.8;
        // Near the start of the block, and in a first layer, a little.
        score += m.first < 40 ? 0.3 : 0;
        score += record.layer <= 0 ? 0.2 : 0;
        hits.push({ record, index, score, ranges: m.ranges, snippet: snippet(record.text, m.ranges, opts.snippetLength) });
      });
      hits.sort((a, b) => b.score - a.score || a.index - b.index);
      return opts.limit ? hits.slice(0, opts.limit) : hits;
    },
  };
}

// --- Records from a parsed document -----------------------------------------------------------

function blockRecords(blocks: Block[], base: Omit<SearchRecord, "kind" | "text">, kind: "text" | "facet" = "text"): SearchRecord[] {
  const out: SearchRecord[] = [];
  const push = (text: string, k: SearchKind, label?: string) => {
    const t = text.trim();
    if (t) out.push({ ...base, kind: k, text: t, ...(label ? { label } : base.label ? { label: base.label } : {}) });
  };
  const inl = (c: Inline[]) => inlineText(c);
  for (const b of blocks) {
    switch (b.t) {
      case "p":
      case "h":
        push(inl(b.c), kind);
        break;
      case "list":
        for (const it of b.items) push(inl(it), kind);
        break;
      case "table":
        push(b.head.map(inl).join(" · "), kind);
        for (const row of b.rows) push(row.map(inl).join(" · "), kind);
        break;
      case "code":
        push(b.v, kind === "facet" ? "facet" : "code", kind === "facet" ? undefined : b.lang || undefined);
        break;
      case "figure":
        out.push(...blockRecords(b.fallback, base, kind));
        break;
      case "snippet":
        out.push(...blockRecords(b.fallback, { ...base, ref: b.ref }, kind));
        break;
      case "tabs":
      case "alert":
      case "wide":
        out.push(...blockRecords(b.items, base, kind));
        break;
      case "math":
        push(b.v, kind === "facet" ? "facet" : "code", kind === "facet" ? undefined : "tex");
        break;
    }
  }
  return out;
}

/**
 * A parsed document's records, as `markdownPage` renders it: an intro with
 * one layer is the page's lede, one with more an untitled first section;
 * figures that show at every layer count once, at every layer. Terms and
 * sources are left to the document, which indexes them for every page.
 */
export function parsedDocRecords(doc: ParsedDoc, page: string): SearchRecord[] {
  const out: SearchRecord[] = [];
  const sections = doc.intro ? (doc.intro.layers.length === 1 ? doc.sections : [doc.intro, ...doc.sections]) : doc.sections;
  if (doc.intro && doc.intro.layers.length === 1) out.push(...blockRecords(doc.intro.layers[0], { page, section: null, layer: -1 }));
  let num = 0;
  for (const s of sections) {
    const titled = !!s.heading;
    if (titled) num++;
    const base = { page, section: s.id, sectionTitle: s.heading || undefined, num: titled ? num : undefined };
    if (titled) out.push({ ...base, layer: -1, kind: "heading", text: s.heading });
    s.layers.forEach((blocks, layer) => {
      const shared = layer === 0 ? blocks.filter(sectionLevel) : [];
      const own = layer === 0 ? blocks.filter((b) => !sectionLevel(b)) : blocks;
      out.push(...blockRecords(shared, { ...base, layer: -1 }));
      out.push(...blockRecords(own, { ...base, layer: s.layers.length > 1 ? layer : -1 }));
    });
    for (const f of s.facets) out.push(...blockRecords(f.blocks, { ...base, layer: -1, label: f.name }, "facet"));
  }
  return out;
}
