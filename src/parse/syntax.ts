import { ALERT_OPEN, HTML_DROPPED, HTML_READ, HTML_TRANSPARENT, alertKind } from "./markdown";
import { LEVEL, folds, isBlank, layerBodies, markFences, ownLines, quoteCount, type Fold, type Node, type SrcDoc, type SrcLine } from "./tree";

/** Something a check found, at a line of the source. */
export interface Diagnostic {
  /** The check's name, such as `quote-depth` or `word-budget`. */
  rule: string;
  /** An error breaks the document somewhere (GitHub, the parser); a warning breaks a writing rule. */
  severity: "error" | "warning";
  message: string;
  /** 1-based; 0 for the document as a whole. */
  line: number;
  /** The section's id, when it's in one. */
  section?: string;
}

/** A document `parseDimensional` was asked to read strictly and couldn't. */
export class DimensionalSyntaxError extends Error {
  readonly diagnostics: Diagnostic[];
  constructor(diagnostics: Diagnostic[]) {
    const first = diagnostics[0];
    const more = diagnostics.length > 1 ? ` (and ${diagnostics.length - 1} more)` : "";
    super(first ? `line ${first.line}: ${first.message}${more}` : "invalid dimensional document");
    this.name = "DimensionalSyntaxError";
    this.diagnostics = diagnostics;
  }
}

/** Inline HTML the prose parser drops, keeping only its text: what the tag meant is lost. */
const DROPPED_TAG = new RegExp(`<(${HTML_DROPPED.join("|")})\\b[^>]*>`, "i");
/** A line that opens with HTML the prose parser doesn't read: it would show as text. */
const HTML_BLOCK = new RegExp(
  `^<(?!/?(${["details", "summary", "h[1-6]", ...HTML_READ, ...HTML_TRANSPARENT, ...HTML_DROPPED].join("|")})\\b|!--)[a-z][\\w-]*\\b[^>]*>`,
  "i",
);
const STRUCTURE_TAG = /<\/?(details|summary)\b/i;

/**
 * What a script can tell is wrong with a document's syntax: blocks that
 * don't close, tags and quotes GitHub won't fold, handles that name no
 * layer or facet, layers out of order, skipped or repeated, and Markdown
 * the parser would drop or misread. The older form (level codes, layers
 * nested one inside the next) still reads, with a warning that `format`
 * rewrites it.
 * The writing rules (word budgets, heading length, footnotes) are lint's.
 */
export function checkSyntax(doc: SrcDoc): Diagnostic[] {
  const out: Diagnostic[] = [];
  let section: string | undefined;
  const report = (severity: Diagnostic["severity"], rule: string, line: number, message: string) =>
    out.push({ rule, severity, message, line, ...(section ? { section } : {}) });
  const plain = doc.meta.blocks === "plain";

  /** A region: a section's own text (layer 1), or a block's body, inside `fold`. */
  const checkRegion = (nodes: Node[], layer: number, fold: Fold | null) => {
    const lines = ownLines(nodes);
    let quoteRun = false;
    /** The line of the last blockquote line reported, so a run of them is reported once. */
    let lastQuote = -2;
    /** The line of the last line of an alert, so the alert's own quoted lines aren't taken for a blockquote. */
    let lastAlert = -2;
    // Open \`::: figure\` fences, by colon count: their closes are prose lines too.
    const figures: number[] = [];
    for (const { l, code } of markFences(lines, (open) =>
      report("error", "unclosed", open.line, "This code fence never closes, so everything after it is code."),
    )) {
      // Quote depth, published form: a content line carries one more `>` than its block's tags.
      const frame = fold?.form === "details" && (l.line === fold.summaryLine! + 1 || l.line === (fold.closeLine ?? 0) - 1);
      if (!frame && l.depth > 0) {
        // More \`>\` than the depth is the line's own: a blockquote, or code showing one.
        const q = quoteCount(l.raw);
        const blank = l.raw.replace(/[\s>]/g, "") === "";
        if (q < l.depth && !blank) {
          if (!quoteRun) report("error", "quote-depth", l.line, `Expected ${l.depth} \`>\` before this line, found ${q}. Every line inside a block carries one \`>\` per block around it.`);
          quoteRun = true;
        } else {
          if (q < l.depth && blank)
            report("warning", "quote-depth", l.line, `This blank line has ${q} \`>\`; at this depth it needs ${l.depth}, or the quote breaks in two.`);
          quoteRun = false;
        }
      }
      if (code) continue;
      const t = l.text.trim();
      if (!t) continue;
      // Code spans can show any tag without being one.
      const prose = t.replace(/(`+)[\s\S]*?\1/g, "``");

      // A blockquote's lines show as text, tags and all: its own warning covers them.
      if (/^>/.test(t)) {
        /* reported as a blockquote below */
      } else if (STRUCTURE_TAG.test(prose) && !/^<details>$|^<\/details>$/.test(t))
        report("error", "tags", l.line, "`<details>`, `<summary>…</summary>` and `</details>` each go on a line of their own, and a `<details>` needs its summary on the next line.");
      else if (t === "</details>") report("error", "tags", l.line, "This `</details>` closes nothing.");
      else if (t === "<details>") report("error", "tags", l.line, "This `<details>` has no `<summary>` after it, so it isn't read as a block.");
      const fig = /^(:{3,})\s*figure\b/.exec(t);
      if (fig) figures.push(fig[1].length);
      else if (/^:{3,}\s*$/.test(t) && figures[figures.length - 1] === t.trim().length) figures.pop();
      else if (/^:{3,}\s*$/.test(t)) report("error", "unclosed", l.line, "This fence closes nothing. A fence nested in another needs fewer colons than the one around it.");

      // Indented four or more, a `#` line is code (a YAML or shell comment), as CommonMark reads it.
      if (layer > 1 && /^ {0,3}#{1,6}(\s|$)/.test(l.text)) report("error", "heading-in-block", l.line, "No headings inside a block; headings belong to the section's first layer.");
      // A GitHub alert (`> [!NOTE]`) is read, quoted lines and all.
      const alert = ALERT_OPEN.exec(t);
      if (alert) {
        if (!alertKind(t))
          report("warning", "alert", l.line, `\`[!${alert[1]}]\` isn't an alert GitHub draws; use NOTE, TIP, IMPORTANT, WARNING or CAUTION.`);
        lastAlert = l.line;
      } else if (/^>/.test(t) && l.line === lastAlert + 1) {
        lastAlert = l.line;
      } else if (/^>/.test(t)) {
        if (l.line !== lastQuote + 1)
          report(
            "warning",
            "blockquote",
            l.line,
            plain
              ? "A blockquote isn't read; its `>` shows as text. Quote in running text instead."
              : layer > 1
                ? "A blockquote inside a block reads as another block. Quote in running text instead."
                : "A blockquote reads as a layer; quote in running text instead.",
          );
        lastQuote = l.line;
      }
      const block = HTML_BLOCK.exec(prose);
      const dropped = DROPPED_TAG.exec(prose);
      if (block) report("warning", "unsupported", l.line, `\`${block[0]}\` isn't read; it shows as text.`);
      else if (dropped) report("warning", "unsupported", l.line, `\`<${dropped[1]}>\` is dropped and only its text kept. Use Markdown emphasis, links or code instead.`);
      if (/^( {2,}|\t)([-*+]|\d+[.)])\s/.test(l.text)) report("warning", "unsupported", l.line, "Nested lists are flattened into their parent list.");
    }

    // The blocks among this region's prose.
    const kids = folds(nodes);
    for (const [i, f] of kids.entries()) {
      checkFold(f, layer, fold);
      if (f.level === null && layer > 1) report("warning", "facet-placement", f.line, `The \`${f.handle}\` facet is inside a layer; facets belong to the section, after its layers.`);
      if (f.level === null && layer === 1 && kids.slice(i + 1).some((k) => k.level !== null))
        report("warning", "facet-placement", f.line, `The \`${f.handle}\` facet comes before the section's layers; facets go after them.`);
    }
    // A section's layers, wherever their blocks sit: in the model's order,
    // none skipped, none twice.
    if (!fold) {
      const ls = layerBodies(nodes).slice(1);
      const order = folds(nodes).filter((f) => f.level !== null && f.level > 1);
      let prev = 1;
      for (const f of order) {
        if (f.level! < prev) report("error", "level-order", f.line, `${cap(name(f))} comes after ${name(order.find((o) => o.level === prev)!)}; layers go in the model's order.`);
        prev = Math.max(prev, f.level!);
      }
      const seen = new Set<number>();
      let want = 2;
      for (const l of ls) {
        if (seen.has(l.level)) {
          report("error", "one-block", l.fold!.line, `A second block for ${name(l.fold!)}. A section has at most one block per layer.`);
          continue;
        }
        seen.add(l.level);
        if (l.level > want) report("error", "level-order", l.fold!.line, `${cap(name(l.fold!))} without ${levelName(want)} before it. Layers don't skip, though a section may stop early.`);
        want = l.level + 1;
      }
    }
  };

  const levelName = (n: number) => (doc.levels[n - 1] ? `the ${doc.levels[n - 1]} layer` : `layer ${n}`);
  /** "the Reference layer", or "an L3" for a level code. */
  const name = (f: Fold) => (LEVEL.test(f.handle) ? `an ${f.handle.toUpperCase()}` : `the ${doc.levels[f.level! - 1] ?? f.handle} layer`);
  const cap = (s: string) => s[0].toUpperCase() + s.slice(1);

  const checkFold = (f: Fold, layer: number, parent: Fold | null) => {
    if (f.closeLine === null)
      report("error", "unclosed", f.line, f.form === "details" ? "This `<details>` never closes." : `This \`${":".repeat(f.colons)} ${f.handle}\` fence never closes.`);

    const named = doc.levels[(f.level ?? 0) - 1];
    if (f.form === "details") {
      const code = /^<code>([^<]*)<\/code>$/.exec(f.summary.trim());
      if (f.level === null && !code)
        report("error", "handle", f.summaryLine!, `\`${f.summary.trim()}\` names no layer (${doc.levels.slice(1).join(", ")}). A layer's summary is its name, \`<summary>${doc.levels[1] ?? "Explanation"}</summary>\`; a facet's is a word in \`<code>\`, \`<summary><code>code</code></summary>\`.`);
      checkFrame(f);
    }
    if (f.level === null && !/^[a-z][a-z0-9-]*$/.test(f.handle) && (f.form === "colon" || /^<code>/.test(f.summary.trim())))
      report("error", "handle", f.summaryLine ?? f.line, `\`${f.handle}\` names no layer, and a facet's handle is one lowercase word (\`code\`).`);
    if (f.level !== null && LEVEL.test(f.handle))
      report("warning", "level-code", f.summaryLine ?? f.line, `Name the layer instead of its code: ${f.form === "details" ? `\`<summary>${named ?? f.handle}</summary>\`` : `\`::: ${(named ?? f.handle).toLowerCase()}\``}. \`dmdoc format\` rewrites it.`);
    if (f.level === 1)
      report("error", "level-order", f.line, `${named ?? "The first layer"} is the section's own text, not a block.`);
    if (f.level !== null && parent?.level != null) {
      if (f.level <= parent.level) report("error", "level-order", f.line, `${cap(name(f))} block inside ${name(parent)} block. Layers sit side by side at the top of their section.`);
      else report("warning", "nested-layer", f.line, `${cap(name(f))} block inside another layer's block. Layers sit side by side at the top of their section; \`dmdoc format\` moves it out.`);
    }
    if (f.body.every(isBlank)) report("warning", "empty-block", f.line, `This ${f.level ? (named ?? `L${f.level}`) : f.handle} block is empty.`);
    checkRegion(f.body, f.level ?? layer + 1, f);
  };

  /** The blank lines and `<br>` spacers just inside a published block. */
  const checkFrame = (f: Fold) => {
    if (f.closeLine === null || f.summaryLine === null) return;
    const after = doc.lines[f.summaryLine];
    const before = doc.lines[f.closeLine - 2];
    const atDepth = (s: string | undefined) => s !== undefined && s.replace(/[\s>]/g, "") === "" && quoteCount(s) === f.depth;
    const bare = f.depth ? `a bare \`${Array(f.depth).fill(">").join(" ")}\`` : "empty";
    if (!atDepth(after))
      report("error", "blank-lines", f.summaryLine + 1, `The line after \`</summary>\` must be ${bare}, or the content is swallowed into the HTML.`);
    if (!atDepth(before))
      report("error", "blank-lines", f.closeLine - 1, `The line before \`</details>\` must be ${bare}.`);

    const content = ownLines(f.body).filter((l) => l.line > f.summaryLine! + 1 && l.line < f.closeLine! - 1);
    const firstLine = content.find((l) => l.text.trim());
    const lastLine = [...content].reverse().find((l) => l.text.trim());
    const spacer = (l?: SrcLine) => !!l && /^<br\s*\/?>$/i.test(l.text.trim());
    // A plain block has no quote bar to keep its text off its name, so no spacers.
    if (f.quoted && firstLine && (!spacer(firstLine) || !spacer(lastLine) || content.filter((l) => l.text.trim()).length < 2))
      report("warning", "spacer", f.summaryLine + 1, "A block's content opens and closes with a quoted `<br>`, apart from the text by a quoted blank line.");
  };

  checkRegion(doc.head, 1, null);
  for (const s of doc.sections) {
    section = s.id;
    checkRegion(s.body, 1, null);
  }
  section = undefined;
  return out.sort((a, b) => a.line - b.line);
}

/** The syntax diagnostics that make a strict parse fail. */
export function syntaxErrors(ds: Diagnostic[]): Diagnostic[] {
  return ds.filter((d) => d.severity === "error");
}

export type { Node };
