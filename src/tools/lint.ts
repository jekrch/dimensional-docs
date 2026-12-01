import { STARTER_MODELS, blockWords, sectionLevel, type Block, type DocSection, type Inline } from "../model";
import { parseBlocks, tabsEnd } from "../parse/markdown";
import { levelsFromLegend, parseDimensional, readSources, sourceKeyTable, splitRef } from "../parse/parse";
import { checkSyntax, type Diagnostic } from "../parse/syntax";
import { buildTree, isBlank, walkTree, type SrcDoc } from "../parse/tree";
import { quote, type SourceReader } from "./extract";
import { isDimensional } from "./init";
import { refreshSnippets } from "./refresh";

export interface LintOptions {
  /**
   * Reads a repo-relative path, for checking that every code binding names
   * a file and symbol that exist and that its snippet is current. Without
   * it, bindings aren't checked.
   */
  read?: SourceReader;
}

/** Word budgets per layer, from the spec: 80 for the first, 400 for the second, none after. */
export const DEFAULT_BUDGETS = [80, 400];
const HEADING_WORDS = 10;

/**
 * Everything a script can check about a dimensional document: the syntax
 * (`checkSyntax`), then the rules that need the whole document. Front
 * matter names a model and the legend declares its layers (R8); headings
 * state their point in ten words or fewer (R4); layers stay within their
 * word budgets and the model's layers; every footnote is defined once and
 * used; every citation names one source; every figure carries a fallback; every code binding resolves.
 *
 * Whether the first layer reads through (R1), each layer keeps to what the
 * model says it holds (R2) and stands on its own without repeating the
 * others (R3) is for a judge.
 */
export function lintDimensional(src: string, opts: LintOptions = {}): Diagnostic[] {
  // A plain Markdown file gets one message, not a diagnostic for every way it isn't a dimensional document yet.
  if (!isDimensional(src))
    return [
      {
        rule: "not-dimensional",
        severity: "error",
        line: 1,
        message: "This isn't a dimensional document yet: no front matter names a layer model, and no block names a layer. `dmdoc init <file> --write` adds the front matter and a legend; lint it again after.",
      },
    ];
  const tree = buildTree(src);
  const doc = parseDimensional(src);
  const out: Diagnostic[] = [...checkSyntax(tree)];
  const add = (severity: Diagnostic["severity"], rule: string, line: number, message: string, section?: string) =>
    out.push({ rule, severity, message, line, ...(section ? { section } : {}) });

  // R8: the model, the legend, the layers.
  const custom = customLevels(tree);
  const model = tree.meta.layers;
  const legendLevels = tree.legend ? levelsFromLegend(tree.legend.text) : null;
  if (!tree.front) add("error", "front-matter", 1, "No front matter. It names the layer model: `layers: explain`, or another starter model.");
  else if (model === undefined) add("error", "front-matter", 1, "The front matter doesn't name a layer model (`layers: explain`).");
  else if (typeof model === "string" && model && !STARTER_MODELS[model] && !legendLevels)
    add("error", "model", tree.front[0].line, `\`${model}\` isn't a starter model (${Object.keys(STARTER_MODELS).join(", ")}), and the legend doesn't declare its layers.`);
  if (!tree.title) add("error", "title", tree.front ? tree.front[tree.front.length - 1].line + 1 : 1, "No `# Title`.");
  if (!tree.legend || !legendLevels)
    add("error", "legend", tree.legend?.line ?? tree.title?.line ?? 1, "The line under the title declares the layers: `Layers: overview · explanation · reference`.");

  // The front matter's block style, against each block at the top of its section (one inside another is the older form, always quoted).
  const style = tree.meta.blocks;
  if (style !== undefined && style !== "plain" && style !== "quoted")
    add("error", "block-style", tree.front?.find((l) => /^blocks\s*:/.test(l.text))?.line ?? 1, `\`blocks: ${String(style)}\` isn't a block style; it's \`quoted\` (the default) or \`plain\`.`);
  else {
    for (const r of [{ id: undefined as string | undefined, body: tree.head }, ...tree.sections.map((s) => ({ id: s.id, body: s.body }))]) {
      for (const { node: f, parent } of walkTree(r.body)) {
        if (f.kind !== "fold" || f.form !== "details" || parent || f.closeLine === null || f.body.every(isBlank)) continue;
        if (style === "plain" && f.quoted)
          add("warning", "block-style", f.line, "This block's lines are quoted, but the front matter says `blocks: plain`. `dmdoc format` takes the quotes off.", r.id);
        else if (style !== "plain" && !f.quoted)
          add("warning", "block-style", f.line, "This block's lines aren't quoted. Quote each with `>`, or add `blocks: plain` to the front matter to write every block unquoted; `dmdoc format` does either.", r.id);
      }
    }
  }

  const declared = legendLevels?.length ?? custom ?? (typeof model === "string" ? STARTER_MODELS[model]?.length : undefined) ?? 3;
  const regions = [{ id: undefined as string | undefined, body: tree.head }, ...tree.sections.map((s) => ({ id: s.id, body: s.body }))];
  let deepest = 1;
  for (const r of regions) {
    for (const { node } of walkTree(r.body)) {
      if (node.kind !== "fold" || node.level === null) continue;
      deepest = Math.max(deepest, node.level);
      if (node.level > declared)
        add("error", "max-depth", node.line, `A block for layer ${node.level}, but the ${legendLevels ? "legend" : "model"} declares ${declared} layer${declared === 1 ? "" : "s"}.`, r.id);
    }
  }
  // The spec doesn't define \`depth\`; older documents used it for how many layers they have.
  const depthMeta = Number(tree.meta.depth);
  if (tree.front && tree.meta.depth !== undefined && Number.isInteger(depthMeta) && depthMeta !== deepest)
    add("warning", "depth", tree.front[0].line, `The front matter says \`depth: ${depthMeta}\`, but the document has ${deepest} layer${deepest === 1 ? "" : "s"}. The spec doesn't use \`depth\`; it can go.`);

  // R4: headings state their point, briefly.
  for (const s of tree.sections) {
    const words = s.heading.replace(/[`*_[\]()]/g, "").split(/\s+/).filter(Boolean).length;
    if (words > HEADING_WORDS) add("warning", "heading-length", s.line, `The heading is ${words} words; a heading states its point in ${HEADING_WORDS} or fewer.`, s.id);
    if (!words) add("error", "heading-length", s.line, "An empty heading.", s.id);
  }

  // Word budgets, per layer.
  const budgets = readBudgets(tree);
  const sections: { s: DocSection; line: number }[] = [
    ...(doc.intro ? [{ s: doc.intro, line: tree.title?.line ?? 1 }] : []),
    ...doc.sections.map((s, i) => ({ s, line: tree.sections[i].line })),
  ];
  for (const { s, line } of sections) {
    s.layers.forEach((blocks, d) => {
      const budget = budgets[d];
      if (!budget) return;
      const words = Math.round(blockWords(blocks.filter((b) => !sectionLevel(b))));
      if (words > budget)
        add("warning", "word-budget", line, `${s.id === "intro" ? "The intro's" : "This section's"} ${tree.levels[d] ?? `layer ${d + 1}`} layer is ${words} words; the budget is ${budget}.${d === 0 ? " A first layer that needs more is usually two sections." : ""}`, s.id === "intro" ? undefined : s.id);
    });
  }

  // R7: terms are footnotes, defined once and used.
  const used = new Set<string>();
  const figures: { id: string; section: string }[] = [];
  for (const { s } of sections) {
    for (const blocks of [...s.layers, ...s.facets.map((f) => f.blocks)]) {
      eachBlock(blocks, (b) => {
        if (b.t === "figure" && !b.fallback.length) figures.push({ id: b.id, section: s.id });
      });
      eachInline(blocks, (n) => n.t === "term" && used.add(n.id));
    }
  }
  for (const g of doc.sources) for (const it of g.items) walkInlines(it, (n) => n.t === "term" && used.add(n.id));
  for (const fn of tree.footnotes) walkInlines(doc.terms[fn.id] ?? [], (n) => n.t === "term" && used.add(n.id));

  const seen = new Set<string>();
  const lastHeading = tree.sections[tree.sections.length - 1]?.line ?? 0;
  for (const fn of tree.footnotes) {
    const at = fn.lines[0].line;
    if (seen.has(fn.id)) add("error", "footnote-duplicate", at, `\`[^${fn.id}]\` is defined twice; the first definition is lost.`);
    seen.add(fn.id);
    if (!used.has(fn.id)) add("warning", "footnote-unused", at, `\`[^${fn.id}]\` is defined but never used.`);
    if (at < lastHeading) add("warning", "footnote-position", at, "Footnote definitions go at the end of the file.");
  }
  for (const id of used) {
    if (seen.has(id)) continue;
    const at = tree.lines.findIndex((l) => l.includes(`[^${id}]`) && !/^\s*\[\^/.test(l));
    add("error", "footnote-undefined", at + 1, `\`[^${id}]\` is used but never defined; it shows as literal text.`);
  }

  // Citations name a source in the trailer, and each key names one.
  const cited = new Map<string, string | undefined>();
  for (const { s } of sections)
    for (const blocks of [...s.layers, ...s.facets.map((f) => f.blocks)])
      eachInline(blocks, (n) => n.t === "cite" && !cited.has(n.key) && cited.set(n.key, s.id === "intro" ? undefined : s.id));
  for (const fn of tree.footnotes) walkInlines(doc.terms[fn.id] ?? [], (n) => n.t === "cite" && !cited.has(n.key) && cited.set(n.key, undefined));
  if (cited.size) {
    const table = sourceKeyTable(readSources(tree.trailer.map((l) => l.text)));
    const keys = new Set(doc.sources.flatMap((g) => g.keys).filter((k): k is string => !!k));
    for (const k of table.twice) add("error", "source-key", lineOf(tree, new RegExp(`^[-*+]\\s+\\[@${escapeRe(k)}\\]`)), `Two sources are both named \`[@${k}]\`; citations of it go to the first.`);
    for (const [k, section] of cited) {
      if (keys.has(k)) continue;
      const at = lineOf(tree, new RegExp(`\\[[^\\]]*@${escapeRe(k)}\\b`));
      if (table.ambiguous.has(k))
        add("error", "cite-ambiguous", at, `\`[@${k}]\` could be any of several sources. Name the one you mean: start its line in the sources with \`[@${k}]\` and the others with keys of their own.`, section);
      else {
        const near = [...keys].filter((x) => x.startsWith(k.replace(/\d+$/, "").slice(0, 4))).slice(0, 4);
        add("error", "cite-undefined", at, `\`[@${k}]\` names no source.${near.length ? ` Sources with near keys: ${near.map((x) => `\`${x}\``).join(", ")}.` : keys.size ? "" : " The document has no sources trailer."}`, section);
      }
    }
  }

  for (const f of figures)
    add("warning", "figure-fallback", lineOf(tree, new RegExp(`dd:figure\\s+${escapeRe(f.id)}\\b|^:{3,}\\s*figure\\s+${escapeRe(f.id)}\\b`)), `The \`${f.id}\` figure has no fallback. Give it an image or a caption, so the page reads without it.`, f.section);

  checkTabs(tree.lines, add);

  // Bindings resolve and are current.
  if (opts.read) {
    for (const b of refreshSnippets(src, opts.read).bindings) {
      if (b.status === "failed" && b.reason !== "unclosed") add("error", "binding", b.line, `\`${b.ref}\`: ${b.reason}.`);
      if (b.status === "updated") add("warning", "stale-snippet", b.line, `The snippet for \`${b.ref}\` no longer matches the code. Run \`dmdoc refresh\`.`);
    }
    for (const r of regions) {
      for (const { node } of walkTree(r.body)) {
        if (node.kind !== "fold" || node.level !== null || !node.args) continue;
        const { ref, attrs } = splitRef(node.args);
        const q = quote(opts.read, ref, attrs);
        if (!q.ok) add("error", "binding", node.line, `\`${ref}\`: ${q.reason}.`, r.id);
      }
    }
  }

  return dedupe(out).sort((a, b) => a.line - b.line || severityRank(a) - severityRank(b));
}

/** The level count of a custom model written as a YAML list under `layers:`. */
function customLevels(tree: SrcDoc): number | null {
  if (!tree.front || tree.meta.layers !== "") return null;
  const names = tree.front.filter((l) => /^\s*-\s*name\s*:/.test(l.text)).length;
  return names || null;
}

function readBudgets(tree: SrcDoc): number[] {
  const b = tree.meta.budgets;
  if (Array.isArray(b)) return b.map(Number).map((n) => (Number.isFinite(n) && n > 0 ? n : 0));
  return DEFAULT_BUDGETS;
}

function severityRank(d: Diagnostic): number {
  return d.severity === "error" ? 0 : 1;
}

function dedupe(ds: Diagnostic[]): Diagnostic[] {
  const keys = new Set<string>();
  return ds.filter((d) => {
    const k = `${d.line}|${d.rule}|${d.message}`;
    if (keys.has(k)) return false;
    keys.add(k);
    return true;
  });
}

function lineOf(tree: SrcDoc, re: RegExp): number {
  const i = tree.lines.findIndex((l) => re.test(l.replace(/^(\s*>\s?)+/, "").trim()));
  return i + 1;
}

function escapeRe(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function walkInlines(c: Inline[], fn: (n: Inline) => void) {
  for (const n of c) {
    fn(n);
    if ("c" in n) walkInlines(n.c, fn);
  }
}

/**
 * Code tabs (`dd:tabs`) hold two or more fenced blocks, each in its own
 * language, and nothing else; a group that doesn't shows its blocks stacked.
 */
function checkTabs(lines: string[], add: (severity: Diagnostic["severity"], rule: string, line: number, message: string) => void) {
  const plain = lines.map((l) => l.replace(/^\s*>\s?/, ""));
  let fence: string | null = null;
  for (let i = 0; i < plain.length; i++) {
    const t = plain[i].trim();
    const f = /^(`{3,}|~{3,})/.exec(t);
    if (fence) {
      if (f && t.startsWith(fence) && /^[`~]+$/.test(t)) fence = null;
      continue;
    }
    if (f) {
      fence = f[1];
      continue;
    }
    if (/^<!--\s*\/dd:tabs\s*-->$/.test(t)) add("warning", "tabs", i + 1, "A `<!-- /dd:tabs -->` with no `<!-- dd:tabs -->` before it.");
    if (!/^<!--\s*dd:tabs\s*-->$/.test(t)) continue;
    const end = tabsEnd(plain, i + 1);
    if (end >= plain.length) {
      add("error", "tabs", i + 1, "This `<!-- dd:tabs -->` is never closed; close it with `<!-- /dd:tabs -->` after its last code block.");
      return;
    }
    const items = parseBlocks(plain.slice(i + 1, end));
    const code = items.filter((b) => b.t === "code");
    const langs = code.map((b) => (b.t === "code" ? b.lang.toLowerCase() : ""));
    const twice = langs.find((l, j) => l && langs.indexOf(l) !== j);
    if (code.length < items.length) add("warning", "tabs", i + 1, "Code tabs hold only fenced code blocks; with anything else in the group, its blocks show stacked.");
    else if (code.length < 2) add("warning", "tabs", i + 1, "Code tabs need two or more code blocks; one shows as a plain block.");
    else if (langs.includes("")) add("warning", "tabs", i + 1, "Every block in code tabs names its language (```go), which is its tab's name.");
    else if (twice) add("warning", "tabs", i + 1, `Two blocks in these code tabs are \`${twice}\`; each tab needs its own language.`);
    i = end;
  }
}

function eachBlock(blocks: Block[], fn: (b: Block) => void) {
  for (const b of blocks) {
    fn(b);
    if (b.t === "figure" || b.t === "snippet") eachBlock(b.fallback, fn);
    else if (b.t === "tabs") eachBlock(b.items, fn);
  }
}

function eachInline(blocks: Block[], fn: (n: Inline) => void) {
  eachBlock(blocks, (b) => {
    if (b.t === "p" || b.t === "h") walkInlines(b.c, fn);
    else if (b.t === "list") b.items.forEach((it) => walkInlines(it, fn));
    else if (b.t === "table") [b.head, ...b.rows].forEach((r) => r.forEach((c) => walkInlines(c, fn)));
  });
}
