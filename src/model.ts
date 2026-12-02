/**
 * The content model: what a dimensional document contains, apart from how
 * it is written down (the published Markdown or the authoring form) and how
 * it is shown (GitHub, this framework, a model's context).
 *
 * A document is a run of sections. Each section has a first layer and may
 * have more, each the same section told another way along the document's
 * axis: in more depth, for another reader, or from another angle, as its
 * layer model says. Facets sit beside the layers whichever one shows (code,
 * for now). Terms are defined once for the whole document; sources trail
 * the last section, and the prose cites them by key (`[@bloom1970]`).
 */

export type Inline =
  | { t: "text"; v: string }
  | { t: "em"; c: Inline[] }
  | { t: "strong"; c: Inline[] }
  | { t: "code"; v: string }
  | { t: "link"; href: string; c: Inline[] }
  | { t: "img"; src: string; alt: string; width?: string }
  /** `<sup>` and `<sub>`, for exponents and indices. */
  | { t: "sup"; c: Inline[] }
  | { t: "sub"; c: Inline[] }
  /**
   * A term in use: `c` is the words it names (taken from the text before a
   * footnote reference), `id` the footnote. `first` marks the occurrence
   * that defines it: the first use in the term's home section's layer.
   */
  | { t: "term"; id: string; c: Inline[]; first?: boolean }
  /**
   * A citation of one of the sources (`[@key]`, `[@key, p. 12]`): `key`
   * names a trailer item, `locator` is where in it. `[@a; @b]` is two.
   */
  | { t: "cite"; key: string; locator?: string }
  /**
   * TeX between dollars (`$e^{i\pi}$`, or GitHub's `` $`…`$ ``). `html`,
   * when present, is it typeset at build time (KaTeX, if it's installed);
   * without it the TeX shows as written.
   */
  | { t: "math"; v: string; html?: string }
  | { t: "br" };

/** What a run of code is, for colouring: each kind is a `--dd-code-*` token. */
export type CodeKind = "keyword" | "string" | "comment" | "function" | "constant" | "punct";

/** A run of code: plain text, or text and its kind. */
export type CodeToken = string | [text: string, kind: CodeKind];

/** One line of a code block, its runs in order (without the newline). */
export type CodeLine = CodeToken[];

export type Block =
  | { t: "p"; c: Inline[] }
  | { t: "h"; level: number; c: Inline[] }
  /**
   * A fenced block. `tokens`, when present, is `v` coloured by kind, line
   * by line (the Vite plugin adds it at build time); without it the block
   * shows plain.
   */
  | {
      t: "code";
      lang: string;
      v: string;
      tokens?: CodeLine[];
      /** A file name or caption over the block (```` ```ts title="retry.ts" ````). */
      title?: string;
      /** Lines to highlight, counted from 1 (```` ```ts {3,5-7} ````). */
      hl?: number[];
    }
  | { t: "list"; ordered: boolean; items: Inline[][] }
  | { t: "table"; head: Inline[][]; align: ("left" | "center" | "right" | null)[]; rows: Inline[][][] }
  | { t: "hr" }
  /**
   * A named slot (`dd:figure` / `::: figure`): a renderer that knows the
   * name replaces the fallback. `wide` lets it run across the margin.
   */
  | { t: "figure"; id: string; fallback: Block[]; wide?: boolean }
  /** A quote of the codebase (`dd:code`): a file and symbol, with the snippet as of the last refresh. */
  | { t: "snippet"; ref: string; attrs: Record<string, string>; fallback: Block[] }
  /** Where a section's numbers come from, and when (`dd:data`). */
  | { t: "data"; ref: string; asOf?: string }
  /**
   * The same code in several languages (`dd:tabs`), shown one at a time
   * with a tab for each. `items` is what the wrapper held: fenced blocks,
   * each in its own language, or other blocks a renderer shows as they are.
   */
  | { t: "tabs"; items: Block[] }
  /** A GitHub alert (`> [!NOTE]`): a note set apart from the prose, of one of five kinds. */
  | { t: "alert"; kind: AlertKind; items: Block[] }
  /** Display maths (`$$ … $$`, or a `math` fence), with `html` when it was typeset at build time. */
  | { t: "math"; v: string; html?: string; display: true }
  /** Blocks that run across the margin on wide screens (`dd:wide`): a table, an image, code. */
  | { t: "wide"; items: Block[] };

/** The kinds of alert GitHub draws, in its order. */
export const ALERT_KINDS = ["note", "tip", "important", "warning", "caution"] as const;
export type AlertKind = (typeof ALERT_KINDS)[number];

/** The blocks a block holds (a figure's fallback, a group's items), or null for one that holds none. */
export function innerBlocks(b: Block): Block[] | null {
  if (b.t === "figure" || b.t === "snippet") return b.fallback;
  if (b.t === "tabs" || b.t === "alert" || b.t === "wide") return b.items;
  return null;
}

/** A copy of a block holding `inner` in place of what it held. */
export function withInner(b: Block, inner: Block[]): Block {
  if (b.t === "figure" || b.t === "snippet") return { ...b, fallback: inner };
  if (b.t === "tabs" || b.t === "alert" || b.t === "wide") return { ...b, items: inner };
  return b;
}

export interface DocSection {
  id: string;
  /** A statement, ten words or fewer (R4). Empty for the untitled intro. */
  heading: string;
  /**
   * The first layer, then each other layer in the model's order. The first
   * also holds the section-level figures, which show at every layer (see
   * `sectionLevel`).
   */
  layers: Block[][];
  /** Beside the layers, whichever one shows: `code` and any other word handle. */
  facets: { name: string; blocks: Block[] }[];
}

export interface SourceGroup {
  id: string;
  title: string;
  items: Inline[][];
  /**
   * Each item's citation key, in step with `items`: written before it
   * (`- [@key] …`) or worked out from it (`sourceKey`), or null when it has
   * none or shares its worked-out key with another item.
   */
  keys: (string | null)[];
}

export interface ParsedDoc {
  /** Front matter, as written. */
  meta: Record<string, string | string[]>;
  title: string;
  /** The line under the title: draft, date, and the layer legend. */
  legend: string | null;
  /** The layer names, from the legend or the named model. */
  levels: string[];
  model: string;
  /** What sits between the title and the first heading, with its own layers. */
  intro: DocSection | null;
  sections: DocSection[];
  /** Footnote definitions, by id. */
  terms: Record<string, Inline[]>;
  /** Where each term is introduced: the first section that uses it. */
  termHome: Record<string, string>;
  /** Each term's name, as first used. */
  termLabel: Record<string, string>;
  sources: SourceGroup[];
  /**
   * When the file last changed, as an ISO date: from git, filled at build
   * time by the Vite plugin, or from `updated:` in the front matter.
   */
  updated?: string;
}

/** The starter layer models, each layer's name in order. */
export const STARTER_MODELS: Record<string, string[]> = {
  explain: ["Overview", "Explanation", "Reference"],
  procedure: ["Steps", "With reasons", "Troubleshooting"],
  decision: ["Decision", "The case", "Evidence"],
  report: ["Findings", "Reasoning", "Data and method"],
  audience: ["For everyone", "For practitioners", "For specialists"],
  scope: ["System", "Components", "Implementation"],
  teach: ["The idea", "How it works", "Why it works"],
};

/** Blocks that belong to the whole section and show at every layer. */
export function sectionLevel(b: Block): boolean {
  return b.t === "figure" || b.t === "data";
}

/**
 * The key a source is cited by when it doesn't name one: its first author's
 * surname and its year (`Burton H. Bloom, "…", 1970` is `bloom1970`), or,
 * for an item that starts with a link, the link's words (`[GiST
 * Indexes](…)` is `gist-indexes`). Null when the item starts with a title
 * or has no year.
 */
export function sourceKey(item: Inline[]): string | null {
  const first = item.find((n) => !(n.t === "text" && !n.v.trim()));
  if (!first) return null;
  if (first.t === "link") {
    const k = fold(inlineText(first.c))
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "");
    return k || null;
  }
  if (first.t !== "text" || /^\s*["“'‘]/.test(first.v)) return null;
  const comma = first.v.indexOf(",");
  if (comma < 0) return null;
  const author = first.v.slice(0, comma).split(/\s+and\s+|\s*&\s*|\s+et al\b/)[0].trim();
  const surname = fold(author.split(/\s+/).pop() ?? "").replace(/[^a-z0-9]/g, "");
  const years = inlineText(item).match(/\b(?:1[5-9]\d\d|20\d\d)\b/g);
  return surname && years ? surname + years[years.length - 1] : null;
}

function fold(s: string): string {
  return s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
}

/** Plain text of some inlines, for labels, word counts and ids. Citations have none. */
export function inlineText(c: Inline[]): string {
  let s = "";
  for (const n of c) {
    if (n.t === "text") s += n.v;
    else if (n.t === "code") s += n.v;
    else if (n.t === "br") s += " ";
    else if (n.t === "img") s += n.alt;
    else if (n.t === "math") s += n.v;
    else if ("c" in n) s += inlineText(n.c);
  }
  return s;
}

/** Words in some blocks, for reading times. Code counts at a third. */
export function blockWords(blocks: Block[]): number {
  const words = (s: string) => (s.match(/\S+/g) ?? []).length;
  let n = 0;
  for (const b of blocks) {
    if (b.t === "p" || b.t === "h") n += words(inlineText(b.c));
    else if (b.t === "list") for (const it of b.items) n += words(inlineText(it));
    else if (b.t === "table") for (const r of [b.head, ...b.rows]) for (const c of r) n += words(inlineText(c));
    else if (b.t === "code" || b.t === "math") n += words(b.v) / 3;
    else if (b.t === "figure" || b.t === "snippet" || b.t === "alert" || b.t === "wide") n += blockWords(innerBlocks(b)!);
    // A reader sees one tab at a time, so a group counts as its longest.
    else if (b.t === "tabs") n += Math.max(0, ...b.items.map((it) => blockWords([it])));
  }
  return n;
}
