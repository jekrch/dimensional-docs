import { fenceEnd, fenceOf } from "../parse/markdown";
import { splitRef } from "../parse/parse";
import type { Diagnostic } from "../parse/syntax";
import { buildTree, type Fold, type Node, type SrcLine } from "../parse/tree";
import { fenceSnippet, quote, type SourceReader } from "./extract";
import { quoted } from "./refresh";

export interface FormatOptions {
  /** Reads a repo-relative path, to fill authoring-form code facets with their snippet. */
  read?: SourceReader;
  /**
   * How to write each block's lines: `quoted`, each with a `>` and the
   * content between `<br>` spacers, or `plain`, as they are. Defaults to the
   * front matter's `blocks:`, else `quoted`. A style other than the
   * document's own rewrites its front matter to match.
   */
  blocks?: "quoted" | "plain";
}

export interface FormatResult {
  text: string;
  diagnostics: Diagnostic[];
}

/**
 * Writes a document in the published form, from either form. Colon fences
 * become `<details>` blocks with their quote prefixes, blank lines and
 * `<br>` spacers; `::: figure` fences become `dd:figure` bindings; a code
 * facet's `::: code path#symbol` becomes a `dd:code` binding, filled from
 * the repo when `read` is given. Footnote definitions move to the end.
 *
 * Each layer's block is summarised by the layer's name and sits at the top
 * of its section, beside the others. The older form is brought up to
 * date: level codes (`L2`) become names, layers nested one inside the next
 * move out side by side, and a `Levels: L1 x · L2 y` legend becomes
 * `Layers: x · y`.
 *
 * A published document comes back with its blocks' spacing normalised and
 * nothing else changed, so formatting twice changes nothing, and the result
 * parses to the same content model as the input.
 */
export function formatDimensional(src: string, opts: FormatOptions = {}): FormatResult {
  const crlf = /\r\n/.test(src);
  const tree = buildTree(src);
  const diagnostics: Diagnostic[] = [];
  const out: Out = [];
  const declared = tree.meta.blocks === "plain" ? "plain" : "quoted";
  const blocks = opts.blocks ?? declared;
  const ctx: Ctx = { opts, diagnostics, levels: tree.levels, plain: blocks === "plain" };

  for (const text of frontMatter(tree.front?.map((l) => l.text) ?? null, opts.blocks && opts.blocks !== tree.meta.blocks ? opts.blocks : null))
    out.push({ text, q: 0 });
  const head: Out = [];
  if (tree.title) head.push({ text: tree.title.text, q: 0 });
  if (tree.legend) pushBlock(head, [{ text: modernLegend(tree.legend.text), q: 0 }]);
  pushBlock(head, region(tree.head, 0, ctx));
  pushBlock(out, head);

  for (const s of tree.sections) {
    const body: Out = [{ text: tree.lines[s.line - 1], q: 0 }];
    pushBlock(body, region(s.body, 0, ctx));
    pushBlock(out, body);
  }
  if (tree.rule) {
    const tail: Out = [{ text: tree.rule.text, q: 0 }];
    pushBlock(tail, trim(tree.trailer.map((l) => ({ text: l.text, q: 0 }))));
    pushBlock(out, tail);
  }
  if (tree.footnotes.length) pushBlock(out, tree.footnotes.flatMap((f) => f.lines.map((l) => ({ text: l.text, q: 0 }))));

  const text = out.map((l) => quoted(l.text, l.q)).join("\n") + "\n";
  return { text: crlf ? text.replace(/\n/g, "\r\n") : text, diagnostics };
}

type Out = { text: string; q: number }[];
interface Ctx {
  opts: FormatOptions;
  diagnostics: Diagnostic[];
  levels: string[];
  /** Write blocks unquoted, without spacers. */
  plain: boolean;
}

/**
 * The front matter's lines, with `blocks:` set to `style` when one is given:
 * `blocks: plain` before the closing `---`, or no `blocks:` line for
 * `quoted`, the default.
 */
function frontMatter(lines: string[] | null, style: "quoted" | "plain" | null): string[] {
  if (!style || (style === "quoted" && !lines)) return lines ?? [];
  const own = (lines ?? ["---", "---"]).filter((l) => !/^blocks\s*:/.test(l));
  return style === "plain" ? [...own.slice(0, -1), "blocks: plain", own[own.length - 1]] : own;
}

/** An older legend's `Levels: L1 overview · L2 explanation` as `Layers: overview · explanation`. */
function modernLegend(legend: string): string {
  return legend.replace(/Levels:\s*(.*)$/i, (_, list: string) =>
    "Layers: " + list.split("·").map((p) => p.trim().replace(/^L\d+\s+/i, "")).filter(Boolean).join(" · "),
  );
}

const blank = (l: { text: string }) => l.text.trim() === "";
const spacer = (l: { text: string }) => /^<br\s*\/?>$/i.test(l.text.trim());

/** Appends a run of lines, one blank line after what's already there. */
function pushBlock(out: Out, lines: Out) {
  if (!lines.length) return;
  if (out.length && !blank(out[out.length - 1])) out.push({ text: "", q: lines[0].q });
  out.push(...lines);
}

/** Without the blank lines (and, for a block's content, the `<br>` spacers) at either end. */
function trim(lines: Out, spacers = false): Out {
  let a = 0;
  let b = lines.length;
  const edge = (l: Out[number]) => blank(l) || (spacers && spacer(l));
  while (a < b && edge(lines[a])) a++;
  while (b > a && edge(lines[b - 1])) b--;
  return lines.slice(a, b);
}

/** A region's lines and blocks at quote depth `q`, in the published form. */
function region(nodes: Node[], q: number, ctx: Ctx, spacers = false): Out {
  const out: Out = [];
  let run: SrcLine[] = [];
  const flush = () => {
    const lines = figures(run).map((text) => ({ text, q }));
    // One blank line after a block, however many the source had.
    let a = 0;
    if (out.length && blank(out[out.length - 1])) while (a < lines.length && blank(lines[a])) a++;
    out.push(...lines.slice(a));
    run = [];
  };
  for (const n of nodes) {
    if (n.kind === "line") {
      run.push(n);
      continue;
    }
    flush();
    const trimmed = trim(out);
    out.length = 0;
    out.push(...trimmed);
    // A layer nested in another's block (the older form) moves out after it.
    for (const f of n.level !== null ? hoist(n) : [n]) {
      pushBlock(out, fold(f, q, ctx));
      out.push({ text: "", q });
    }
  }
  flush();
  return trim(out, spacers);
}

/** Authoring `::: figure id` fences as `dd:figure` bindings; code fences untouched. */
function figures(lines: SrcLine[]): string[] {
  const texts = lines.map((l) => l.text);
  const out: string[] = [];
  const open: number[] = [];
  for (let i = 0; i < texts.length; i++) {
    const f = fenceOf(texts[i]);
    if (f) {
      const end = Math.min(fenceEnd(texts, i + 1, f), texts.length - 1);
      out.push(...texts.slice(i, end + 1));
      i = end;
      continue;
    }
    const t = texts[i].trim();
    const fig = /^(:{3,})\s*figure\s+(\S+)\s*$/.exec(t);
    if (fig) {
      open.push(fig[1].length);
      out.push(`<!-- dd:figure ${fig[2]} -->`);
      continue;
    }
    if (open.length && new RegExp(`^:{${open[open.length - 1]}}\\s*$`).test(t)) {
      open.pop();
      out.push("<!-- /dd:figure -->");
      continue;
    }
    out.push(texts[i]);
  }
  return out;
}

/** A layer's block without the layers nested in it, then each of those, in order. */
function hoist(f: Fold): Fold[] {
  const nested = f.body.filter((n): n is Fold => n.kind === "fold" && n.level !== null);
  if (!nested.length) return [f];
  return [{ ...f, body: f.body.filter((n) => !nested.includes(n as Fold)) }, ...nested.flatMap(hoist)];
}

function fold(f: Fold, q: number, ctx: Ctx): Out {
  const { opts, diagnostics } = ctx;
  // A plain block's content sits at the block's own depth, with no spacers.
  const cq = ctx.plain ? q : q + 1;
  const summary = f.level !== null ? `<summary>${ctx.levels[f.level - 1] ?? `L${f.level}`}</summary>` : `<summary><code>${f.handle}</code></summary>`;
  const inner: Out = [];
  if (f.level === null && f.args) {
    const { ref, attrs } = splitRef(f.args);
    const rest = f.args.trim().slice(ref.length).trim();
    inner.push({ text: `<!-- dd:code ${ref}${rest ? " " + rest : ""} -->`, q: cq });
    if (opts.read) {
      const r = quote(opts.read, ref, attrs);
      if (r.ok) inner.push(...fenceSnippet(r.snippet).map((text) => ({ text, q: cq })));
      else diagnostics.push({ rule: "binding", severity: "error", line: f.line, message: `\`${ref}\`: ${r.reason}.` });
    } else {
      diagnostics.push({ rule: "binding", severity: "warning", line: f.line, message: `\`${ref}\` was left empty; give a repo root to fill it.` });
    }
    inner.push({ text: "<!-- /dd:code -->", q: cq });
  }
  pushBlock(inner, region(f.body, cq, ctx, true));
  let content: Out;
  if (ctx.plain) content = inner;
  else {
    content = [{ text: "<br>", q: cq }];
    if (inner.length) content.push({ text: "", q: cq }, ...inner, { text: "", q: cq }, { text: "<br>", q: cq });
  }
  return [
    { text: "<details>", q },
    { text: summary, q },
    { text: "", q },
    ...(content.length ? [...content, { text: "", q }] : []),
    { text: "</details>", q },
  ];
}
