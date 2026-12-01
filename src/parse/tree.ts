import { STARTER_MODELS } from "../model";
import { slug, uniqueId } from "./ids";
import { fenceEnd, fenceOf } from "./markdown";

/**
 * A dimensional document's structure, before any Markdown is parsed: which
 * lines belong to which section, layer and facet, with their line numbers.
 * The parser builds the content model from it, and the tools (lint, format,
 * versions) read and rewrite the source through it, so all of them agree
 * on what a document's structure is.
 *
 * Every tag and fence sits on its own line, so this needs no Markdown
 * parser, only an eye on code fences: a code sample can show a `<details>`
 * block without being one.
 */

/** One line of the source. */
export interface SrcLine {
  kind: "line";
  /** The line with its enclosing blocks' quote prefixes taken off. */
  text: string;
  /** The line as written. */
  raw: string;
  /** 1-based. */
  line: number;
  /** How many `>` the published form puts before it: one per enclosing `<details>`. */
  depth: number;
}

/**
 * A folded block, in either form: a layer, named after it (`Explanation`;
 * the older level codes `L2`, `L3` still read), or a facet (`code`).
 */
export interface Fold {
  kind: "fold";
  /** `<details>` (published) or a colon fence (authoring). */
  form: "details" | "colon";
  /** `Explanation`, `L2`, `code`… */
  handle: string;
  /** The summary as written, between the tags (published form). */
  summary: string;
  /** What follows the handle on an authoring fence (`::: code path#symbol`). */
  args: string;
  /** The layer it opens, 1-based (2 for the model's second layer or `L2`), or null for a facet. */
  level: number | null;
  /** The `<details>` or opening fence line. */
  line: number;
  summaryLine: number | null;
  /** The `</details>` or closing fence line; null if it never closes. */
  closeLine: number | null;
  /** The quote depth of its tags. */
  depth: number;
  /**
   * Whether its content lines carry a `>` (published form, `blocks: quoted`,
   * the default) or are written as they are (`blocks: plain`). Always false
   * for a colon fence.
   */
  quoted: boolean;
  /** An authoring fence's colon count. */
  colons: number;
  body: Node[];
}

export type Node = SrcLine | Fold;

export interface SrcSection {
  id: string;
  heading: string;
  /** The `##` line. */
  line: number;
  body: Node[];
}

export interface FootnoteDef {
  id: string;
  /** The definition, continuation lines joined. */
  text: string;
  lines: SrcLine[];
}

export interface SrcDoc {
  /** Every line of the source, as written. */
  lines: string[];
  /** The front matter's lines, `---` included; null without any. */
  front: SrcLine[] | null;
  meta: Record<string, string | string[]>;
  title: SrcLine | null;
  /** The line under the title: draft, date, and the layer legend. */
  legend: SrcLine | null;
  /** The layer names, first layer first: from the legend, a custom model, or the starter model. */
  levels: string[];
  /** What sits between the title and the first `##`: the intro. */
  head: Node[];
  sections: SrcSection[];
  /** The top-level `---` after the last section, if any. */
  rule: SrcLine | null;
  /** What follows the rule: the sources. Footnote definitions aren't in it. */
  trailer: SrcLine[];
  footnotes: FootnoteDef[];
}

export const LEVEL = /^L(\d+)$/i;
/** A legend's layer list: `Layers: overview · explanation`, or the older `Levels: L1 overview · L2 explanation`. */
const LEGEND = /(?:Layers|Levels):\s*(.*)$/i;
const FOOTNOTE = /^\[\^([^\]]+)\]:\s*(.*)$/;
const COLON = /^(:{3,})\s*(\S+)\s*(.*)$/;
const SUMMARY = /^<summary>(.*)<\/summary>$/;

function line(raw: string, n: number): SrcLine {
  return { kind: "line", text: raw, raw, line: n + 1, depth: 0 };
}

export function dequote(text: string): string {
  return text.replace(/^\s*>\s?/, "");
}

/** How many `>` a line starts with. */
export function quoteCount(raw: string): number {
  const m = /^(?:\s*>)*/.exec(raw);
  return m ? (m[0].match(/>/g) ?? []).length : 0;
}

export function isBlank(n: Node): boolean {
  return n.kind === "line" && n.text.trim() === "";
}

export function buildTree(src: string): SrcDoc {
  const lines = src.replace(/\r\n?/g, "\n").split("\n");
  const all = lines.map(line);

  // Front matter.
  const meta: Record<string, string | string[]> = {};
  let front: SrcLine[] | null = null;
  let start = 0;
  if (lines[0]?.trim() === "---") {
    const end = lines.indexOf("---", 1);
    if (end > 0) {
      for (const l of lines.slice(1, end)) {
        const m = /^([\w-]+):\s*(.*)$/.exec(l);
        if (!m) continue;
        const v = m[2].trim();
        meta[m[1]] = v.startsWith("[") && v.endsWith("]") ? v.slice(1, -1).split(",").map((s) => s.trim()).filter(Boolean) : v;
      }
      front = all.slice(0, end + 1);
      start = end + 1;
    }
  }

  // Footnote definitions, the sources trailer, the title and the sections,
  // all at the top level: outside code fences, and unquoted (anything inside
  // a block is quoted, so it can't be mistaken for one of these).
  const footnotes: FootnoteDef[] = [];
  const body: SrcLine[] = [];
  const texts = lines;
  let ruleAt = -1;
  let seenSection = false;
  // Inside a block whose lines aren't quoted (`blocks: plain`, or an
  // authoring-form colon fence), a `---` is the block's rule and a
  // footnote-like line its text. A `##` ends it either way, so a block that
  // never closes can't swallow the sections after it.
  let inBlock = false;
  /** The open colon fences' colon counts. */
  const colons: number[] = [];
  for (let i = start; i < lines.length; i++) {
    const l = lines[i];
    const fence = fenceOf(l);
    if (fence) {
      const end = fenceEnd(texts, i + 1, fence);
      body.push(...all.slice(i, end + 1));
      i = end;
      continue;
    }
    const t = l.trim();
    const close = /^:{3,}$/.test(t);
    const colon = close ? null : COLON.exec(t);
    if (/^##\s/.test(l)) {
      inBlock = false;
      colons.length = 0;
    } else if (t === "<details>") inBlock = plainBlockAt(lines, i);
    else if (t === "</details>") inBlock = false;
    else if (colon) colons.push(colon[1].length);
    else if (close && colons[colons.length - 1] === t.length) colons.pop();
    if (inBlock || colons.length) {
      body.push(all[i]);
      continue;
    }
    const fn = FOOTNOTE.exec(l);
    if (fn) {
      const def: FootnoteDef = { id: fn[1], text: fn[2], lines: [all[i]] };
      while (i + 1 < lines.length && /^( {2,}|\t)\S/.test(lines[i + 1])) {
        def.lines.push(all[++i]);
        def.text += "\n" + lines[i].trim();
      }
      footnotes.push(def);
      continue;
    }
    if (/^##\s/.test(l)) seenSection = true;
    if (seenSection && l.trim() === "---") ruleAt = body.length;
    body.push(all[i]);
  }
  const rule = ruleAt >= 0 ? body[ruleAt] : null;
  const trailer = ruleAt >= 0 ? body.slice(ruleAt + 1) : [];
  const main = ruleAt >= 0 ? body.slice(0, ruleAt) : body;

  // Title, legend, intro, then a section per `##`.
  let title: SrcLine | null = null;
  const pre: SrcLine[] = [];
  const raw: { heading: string; line: number; lines: SrcLine[] }[] = [];
  let inFence: string | null = null;
  for (const l of main) {
    const f = fenceOf(l.text);
    if (f && !inFence) inFence = f;
    else if (f && inFence && l.text.trim().startsWith(inFence)) inFence = null;
    if (!inFence) {
      if (!title && raw.length === 0 && /^#\s+(.*)$/.test(l.text)) {
        title = l;
        continue;
      }
      const h2 = /^##\s+(.*?)\s*#*$/.exec(l.text);
      if (h2) {
        raw.push({ heading: h2[1], line: l.line, lines: [] });
        continue;
      }
    }
    (raw.length ? raw[raw.length - 1].lines : pre).push(l);
  }
  let legend: SrcLine | null = null;
  const firstText = pre.findIndex((l) => l.text.trim() !== "");
  if (firstText >= 0 && /Layers:|Levels:|\s·\s/.test(pre[firstText].text)) {
    legend = pre[firstText];
    pre.splice(firstText, 1);
  }

  const levels = layerNames(meta, legend?.text ?? null, front);
  const ids = new Set<string>(["intro"]);
  const sections = raw.map((r) => ({
    id: uniqueId(slug(r.heading), ids),
    heading: r.heading,
    line: r.line,
    body: region(r.lines, 0, levels),
  }));

  return { lines, front, meta, title, legend, levels, head: region(pre, 0, levels), sections, rule, trailer, footnotes };
}

/** Whether the `<details>` at `i` opens a block whose lines aren't quoted: its first line after the summary has no `>`. */
function plainBlockAt(lines: string[], i: number): boolean {
  let j = i + 1;
  while (j < lines.length && !lines[j].trim()) j++;
  if (!SUMMARY.test(lines[j]?.trim() ?? "")) return false;
  j++;
  while (j < lines.length && !lines[j].trim()) j++;
  const t = lines[j]?.trim() ?? "";
  return t !== "</details>" && !t.startsWith(">");
}

/** The layer names a legend line declares (`Layers: overview · explanation`), capitalised. */
export function levelsFromLegend(legend: string): string[] | null {
  const m = LEGEND.exec(legend);
  if (!m) return null;
  const names = m[1]
    .split("·")
    .map((p) => p.trim().replace(/^L\d+\s+/i, ""))
    .filter(Boolean)
    .map((p) => p[0].toUpperCase() + p.slice(1));
  return names.length ? names : null;
}

/** The layer names: the legend's, else a custom model's (`- name:` under `layers:`), else the starter model's. */
export function layerNames(meta: Record<string, string | string[]>, legend: string | null, front: SrcLine[] | null): string[] {
  const fromLegend = legend ? levelsFromLegend(legend) : null;
  if (fromLegend) return fromLegend;
  const custom = front?.flatMap((l) => /^\s*-\s*name\s*:\s*(.+)$/.exec(l.text)?.[1].trim() ?? []) ?? [];
  if (custom.length) return custom;
  const model = typeof meta.layers === "string" ? meta.layers : "explain";
  return [...(STARTER_MODELS[model] ?? STARTER_MODELS.explain)];
}

/** A layer name as compared: case, spacing and hyphens don't count. */
export function nameKey(s: string): string {
  return s.toLowerCase().replace(/[\s_-]+/g, " ").trim();
}

/** Splits lines into prose and the blocks folded among it, recursively. */
function region(lines: SrcLine[], depth: number, levels: string[]): Node[] {
  const out: Node[] = [];
  const texts = lines.map((l) => l.text);
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    const t = l.text.trim();

    const fence = fenceOf(l.text);
    if (fence) {
      const end = fenceEnd(texts, i + 1, fence);
      out.push(...lines.slice(i, end + 1));
      i = end;
      continue;
    }

    if (t === "<details>") {
      let j = i + 1;
      while (j < lines.length && !texts[j].trim()) j++;
      const sum = SUMMARY.exec(texts[j]?.trim() ?? "");
      if (sum) {
        const handle = sum[1].replace(/<\/?code>/g, "").trim();
        // The first bare close outside a code fence is ours: a quoted block's
        // own lines (and any block nested in it) all start with `>`, and a
        // plain block holds no other block.
        let end = j + 1;
        while (end < lines.length && texts[end].trim() !== "</details>") {
          const f = fenceOf(texts[end]);
          end = f ? fenceEnd(texts, end + 1, f) + 1 : end + 1;
        }
        end = Math.min(end, lines.length);
        const first = lines.slice(j + 1, end).find((x) => x.text.trim());
        const quoted = !first || /^\s*>/.test(first.text);
        const inner = lines
          .slice(j + 1, end)
          .map((x) => (quoted ? { ...x, text: dequote(x.text), depth: depth + 1 } : { ...x, depth }));
        out.push({
          kind: "fold",
          form: "details",
          handle,
          summary: sum[1],
          args: "",
          level: levelOf(handle, levels),
          line: l.line,
          summaryLine: lines[j].line,
          closeLine: end < lines.length ? lines[end].line : null,
          depth,
          quoted,
          colons: 0,
          body: region(inner, quoted ? depth + 1 : depth, levels),
        });
        i = end;
        continue;
      }
    }

    const colon = COLON.exec(t);
    // A figure isn't a fold: its body is the fallback, read as prose. Keep its lines, close
    // included, so a bare closing fence (`::::`) isn't taken for an opening one.
    if (colon && colon[2] === "figure") {
      const close = new RegExp(`^${colon[1]}\\s*$`);
      let end = i + 1;
      while (end < lines.length && !close.test(texts[end].trim())) end++;
      out.push(...lines.slice(i, Math.min(end, lines.length - 1) + 1));
      i = end;
      continue;
    }
    if (colon) {
      const close = new RegExp(`^${colon[1]}\\s*$`);
      let end = i + 1;
      while (end < lines.length && !close.test(texts[end].trim())) end++;
      // A layer's name can be several words (`::: with reasons`); a facet's
      // handle is one word, and what follows it is its ref.
      const whole = `${colon[2]} ${colon[3]}`.trim();
      const named = levelOf(whole, levels);
      out.push({
        kind: "fold",
        form: "colon",
        handle: named !== null ? whole : colon[2],
        summary: "",
        args: named !== null ? "" : colon[3].trim(),
        level: named ?? levelOf(colon[2], levels),
        line: l.line,
        summaryLine: null,
        closeLine: end < lines.length ? lines[end].line : null,
        depth,
        quoted: false,
        colons: colon[1].length,
        body: region(lines.slice(i + 1, end), depth, levels),
      });
      i = end;
      continue;
    }

    out.push(l);
  }
  return out;
}

/** The layer a handle names: a level code (`L2`) or one of the model's names. */
function levelOf(handle: string, levels: string[]): number | null {
  const m = LEVEL.exec(handle);
  if (m) return Number(m[1]);
  const at = levels.findIndex((n) => nameKey(n) === nameKey(handle));
  return at >= 0 ? at + 1 : null;
}

/**
 * A region's layers, first layer first: its own lines, then each layer
 * block's body. Blocks are read wherever they sit, side by side (the form
 * written now) or nested one inside the next (the older form), and placed
 * in the model's order; a skipped layer closes up rather than leaving a gap.
 */
export function layerBodies(nodes: Node[]): { level: number; fold: Fold | null; body: Node[] }[] {
  const out: { level: number; fold: Fold | null; body: Node[] }[] = [{ level: 1, fold: null, body: nodes }];
  const walk = (ns: Node[]) => {
    for (const f of folds(ns)) {
      if (f.level === null) continue;
      out.push({ level: f.level, fold: f, body: f.body });
      walk(f.body);
    }
  };
  walk(nodes);
  const [first, ...rest] = out;
  return [first, ...rest.filter((l) => l.level > 1).sort((a, b) => a.level - b.level)];
}

/** The lines of a region that aren't in a folded block. */
export function ownLines(nodes: Node[]): SrcLine[] {
  return nodes.filter((n): n is SrcLine => n.kind === "line");
}

export function folds(nodes: Node[]): Fold[] {
  return nodes.filter((n): n is Fold => n.kind === "fold");
}

/** Every line and fold under some nodes, depth first, with the fold each sits in. */
export function* walkTree(nodes: Node[], parent: Fold | null = null): Generator<{ node: Node; parent: Fold | null }> {
  for (const n of nodes) {
    yield { node: n, parent };
    if (n.kind === "fold") yield* walkTree(n.body, n);
  }
}

/**
 * A region's lines that are prose, not code: each with whether it sits in
 * a code fence. Calls `unclosed` with a fence that never closes.
 */
export function markFences(lines: SrcLine[], unclosed?: (open: SrcLine) => void): { l: SrcLine; code: boolean }[] {
  const out: { l: SrcLine; code: boolean }[] = [];
  const texts = lines.map((l) => l.text);
  for (let i = 0; i < lines.length; i++) {
    const fence = fenceOf(texts[i]);
    if (!fence) {
      out.push({ l: lines[i], code: false });
      continue;
    }
    const end = fenceEnd(texts, i + 1, fence);
    if (end >= lines.length) unclosed?.(lines[i]);
    for (let j = i; j <= Math.min(end, lines.length - 1); j++) out.push({ l: lines[j], code: true });
    i = end;
  }
  return out;
}
