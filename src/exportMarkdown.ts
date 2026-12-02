import { sectionLevel, type Block, type DocSection, type Inline, type ParsedDoc } from "./model";

/**
 * A parsed document written out as plain Markdown, for a reader to take
 * away: what the page says, with nothing folded and none of the framework's
 * own syntax (no `<details>`, no `dd:` comments, no `[@key]`). It reads in
 * any Markdown viewer and pastes into a model's context as it is.
 *
 * It is the content as read, not the published source: a figure is its
 * fallback, a code binding its snippet, a citation a number into the
 * sources, and a term a footnote. Formatting it back does not give the
 * published form.
 */
export interface MarkdownExportOptions {
  /**
   * Which layers to write. `"all"` (the default): every layer of every
   * section, each after the first under its name. A number: every section
   * at that layer (or its deepest, if it has fewer). A function: each
   * section at the layer it returns, by section id, as a reader left it.
   */
  depth?: "all" | number | ((sectionId: string) => number);
  /**
   * Where a link points in the file: the address to write, or null to keep
   * only its words. Links are written as they are by default.
   */
  link?: (href: string) => string | null;
  /** An image's address in the file; as written by default. */
  image?: (src: string) => string;
  /** The line under the title, in place of the one saying which layers this is. Empty for none. */
  note?: string;
}

/** The document as Markdown. See `MarkdownExportOptions`. */
export function exportMarkdown(doc: ParsedDoc, opts: MarkdownExportOptions = {}): string {
  const all = opts.depth === undefined || opts.depth === "all";
  const fixed = typeof opts.depth === "number" ? opts.depth : null;
  const at = (s: DocSection) =>
    Math.max(0, Math.min(s.layers.length - 1, typeof opts.depth === "function" ? opts.depth(s.id) : (fixed ?? 0)));
  const levels = doc.levels;
  const name = (d: number) => levels[d] ?? `Layer ${d + 1}`;
  const sections = [doc.intro, ...doc.sections].filter((s): s is DocSection => !!s);
  const layered = sections.filter((s) => s.layers.length > 1);
  const shown = new Set(layered.map(at));
  const mixed = !all && shown.size > 1;

  const w = new Writer(doc, opts);
  const out: string[] = [];
  if (doc.title) out.push(`# ${w.text(doc.title)}`);
  const list = levels.slice(0, Math.max(1, ...sections.map((s) => s.layers.length))).join(" · ");
  const note =
    opts.note ??
    (!layered.length
      ? ""
      : all
        ? `Every layer: ${list}.`
        : mixed
          ? "As shown: each section at the layer it was open to."
          : `At the ${name([...shown][0] ?? 0)} layer, of ${list}.`);
  if (note) out.push(`*${w.text(note)}*`);

  for (const s of sections) {
    const body: string[] = [];
    if (s.heading) body.push(`## ${w.text(s.heading)}`);
    if (all) {
      body.push(...w.blocks(s.layers[0], 4));
      for (let d = 1; d < s.layers.length; d++) {
        if (!s.layers[d].length) continue;
        body.push(`### ${w.text(name(d))}`, ...w.blocks(s.layers[d], 4));
      }
    } else {
      const d = at(s);
      if (mixed && s.layers.length > 1) body.push(`*${w.text(name(d))}*`);
      const blocks = d === 0 ? s.layers[0] : [...s.layers[d], ...s.layers[0].filter(sectionLevel)];
      body.push(...w.blocks(blocks, 3));
    }
    for (const f of s.facets) {
      if (!f.blocks.length) continue;
      body.push(`### ${w.text(f.name[0].toUpperCase() + f.name.slice(1))}`, ...w.blocks(f.blocks, 4));
    }
    out.push(...body);
  }

  // Sources come before the footnotes so a definition that cites one numbers it the same.
  const sources = w.sources();
  const notes = w.footnotes();
  out.push(...sources, ...notes);
  return out.filter((b) => b !== "").join("\n\n") + "\n";
}

class Writer {
  /** Each cited source's number, by key, counted across groups in order as the page numbers them. */
  private numbers = new Map<string, number>();
  private cites = false;
  /** Terms in the order they're first used, for the footnotes. */
  private used: string[] = [];

  constructor(
    private doc: ParsedDoc,
    private opts: MarkdownExportOptions,
  ) {
    let n = 0;
    for (const g of doc.sources)
      for (const k of g.keys) {
        n++;
        if (k && !this.numbers.has(k)) this.numbers.set(k, n);
      }
  }

  text(s: string, cell = false): string {
    let t = s
      .replace(/\\/g, "\\\\")
      .replace(/([`*[\]<])/g, "\\$1")
      .replace(/(^|[^\p{L}\p{N}])_|_(?=$|[^\p{L}\p{N}])/gu, (m) => m.replace("_", "\\_"));
    if (cell) t = t.replace(/\|/g, "\\|");
    return t;
  }

  inlines(c: Inline[], cell = false): string {
    let s = "";
    for (const n of c) {
      switch (n.t) {
        case "text":
          s += this.text(n.v, cell);
          break;
        case "em":
          s += `*${this.inlines(n.c, cell)}*`;
          break;
        case "strong":
          s += `**${this.inlines(n.c, cell)}**`;
          break;
        case "code": {
          const run = Math.max(0, ...(n.v.match(/`+/g) ?? []).map((r) => r.length));
          const tick = "`".repeat(run + 1);
          const pad = n.v.startsWith("`") || n.v.endsWith("`") ? " " : "";
          s += `${tick}${pad}${cell ? n.v.replace(/\|/g, "\\|") : n.v}${pad}${tick}`;
          break;
        }
        case "link": {
          const words = this.inlines(n.c, cell);
          const href = this.opts.link ? this.opts.link(n.href) : n.href;
          s += href ? `[${words}](${href.replace(/[ ()]/g, encodeURIComponent)})` : words;
          break;
        }
        case "img": {
          const src = this.opts.image ? this.opts.image(n.src) : n.src;
          s += n.width
            ? `<img src="${attr(src)}" alt="${attr(n.alt)}" width="${attr(n.width)}">`
            : `![${this.text(n.alt)}](${src.replace(/[ ()]/g, encodeURIComponent)})`;
          break;
        }
        case "sup":
        case "sub":
          s += `<${n.t}>${this.inlines(n.c, cell)}</${n.t}>`;
          break;
        case "term":
          if (!this.used.includes(n.id) && this.doc.terms[n.id]) this.used.push(n.id);
          s += `${this.inlines(n.c, cell)}${this.doc.terms[n.id] ? `[^${n.id}]` : ""}`;
          break;
        case "cite": {
          const num = this.numbers.get(n.key);
          if (num !== undefined) this.cites = true;
          const loc = n.locator ? `, ${this.text(n.locator, cell)}` : "";
          // Bare brackets: with no reference definition to match, they stay as written.
          s += num !== undefined ? `[${num}${loc}]` : `[@${this.text(n.key, cell)}${loc}]`;
          break;
        }
        case "math":
          // The backtick form when plain dollars would misread it.
          s += !n.v || /^\s|\s$|\$|^\d/.test(n.v) ? `$\`${n.v}\`$` : `$${n.v}$`;
          break;
        case "br":
          s += cell ? "<br>" : "\\\n";
          break;
      }
    }
    return s;
  }

  /** Blocks, one string each; headings in the prose start at `level`. */
  blocks(blocks: Block[], level: number): string[] {
    const out: string[] = [];
    for (const b of blocks) {
      switch (b.t) {
        case "p":
          out.push(this.inlines(b.c));
          break;
        case "h":
          out.push(`${"#".repeat(Math.min(6, Math.max(level, b.level)))} ${this.inlines(b.c)}`);
          break;
        case "code": {
          const run = Math.max(2, ...(b.v.match(/`{3,}/g) ?? []).map((r) => r.length));
          const fence = "`".repeat(run + 1);
          const title = b.title ? ` title="${b.title.replace(/"/g, "'")}"` : "";
          const hl = b.hl?.length ? ` {${lineRanges(b.hl)}}` : "";
          out.push(`${fence}${b.lang}${title}${hl}\n${b.v.replace(/\n$/, "")}\n${fence}`);
          break;
        }
        case "list":
          out.push(
            b.items
              .map((it, i) => {
                const mark = b.ordered ? `${i + 1}. ` : "- ";
                return mark + this.inlines(it).replace(/\n/g, "\n" + " ".repeat(mark.length));
              })
              .join("\n"),
          );
          break;
        case "table": {
          const row = (cells: Inline[][]) => `| ${cells.map((c) => this.inlines(c, true)).join(" | ")} |`;
          const rule = `| ${b.align.map((a) => (a === "center" ? ":---:" : a === "right" ? "---:" : a === "left" ? ":---" : "---")).join(" | ")} |`;
          out.push([row(b.head), rule, ...b.rows.map(row)].join("\n"));
          break;
        }
        case "hr":
          out.push("---");
          break;
        case "figure":
        case "tabs":
        case "wide":
          out.push(...this.blocks(b.t === "figure" ? b.fallback : b.items, level));
          break;
        case "alert":
          out.push(
            [`[!${b.kind.toUpperCase()}]`, ...this.blocks(b.items, level).join("\n\n").split("\n")]
              .map((l) => (l ? `> ${l}` : ">"))
              .join("\n"),
          );
          break;
        case "math":
          out.push(`$$\n${b.v}\n$$`);
          break;
        case "snippet": {
          const [file, symbol] = b.ref.split("#");
          out.push(`*From \`${file}\`${symbol ? `, \`${symbol}\`` : ""}:*`, ...this.blocks(b.fallback, level));
          break;
        }
        case "data":
          out.push(`*Numbers as of ${this.text(b.asOf ?? "the last refresh")}, from \`${b.ref.split("#")[0]}\`.*`);
          break;
      }
    }
    return out;
  }

  /** The sources, numbered when anything cites them. */
  sources(): string[] {
    const groups = this.doc.sources.filter((g) => g.items.length);
    if (!groups.length) return [];
    // A source item may itself cite, or use a term; write them first so `cites` is settled.
    const items = groups.map((g) => g.items.map((it) => this.inlines(it)));
    const out: string[] = ["## Sources"];
    let n = 0;
    groups.forEach((g, gi) => {
      if (groups.length > 1 || (g.title && g.title !== "Sources")) out.push(`### ${this.text(g.title)}`);
      out.push(items[gi].map((t) => (this.cites ? `${++n}. ${t}` : `- ${t}`)).join("\n"));
    });
    return out;
  }

  /** The definitions of the terms used, in the order they were first used. */
  footnotes(): string[] {
    const lines: string[] = [];
    // A definition may use another term; that one is added to `used` as it's written.
    for (let i = 0; i < this.used.length; i++) {
      const id = this.used[i];
      lines.push(`[^${id}]: ${this.inlines(this.doc.terms[id]).replace(/\n/g, "\n    ")}`);
    }
    return lines.length ? [lines.join("\n")] : [];
  }
}

/** Line numbers as a fence names them: 1, 3, 4, 5 is `1,3-5`. */
function lineRanges(ns: number[]): string {
  const out: string[] = [];
  for (let i = 0; i < ns.length; i++) {
    let j = i;
    while (j + 1 < ns.length && ns[j + 1] === ns[j] + 1) j++;
    out.push(j > i ? `${ns[i]}-${ns[j]}` : `${ns[i]}`);
    i = j;
  }
  return out.join(",");
}

function attr(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
}
