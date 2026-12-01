import { attrs as parseAttrs, fenceEnd, fenceOf } from "../parse/markdown";
import { quoteCount } from "../parse/tree";
import type { Diagnostic } from "../parse/syntax";
import { fenceSnippet, quote, type SourceReader } from "./extract";

const OPEN = /^<!--\s*dd:code\s+(\S+)(.*?)\s*-->$/;
const CLOSE = /^<!--\s*\/dd:code\s*-->$/;

/** What happened to one `dd:code` binding. */
export interface BindingResult {
  /** The opening comment's line, 1-based. */
  line: number;
  ref: string;
  status: "current" | "updated" | "failed";
  /** Why it failed. */
  reason?: string;
  /** An updated binding's snippet as it was, and as the repo has it now: fence lines, unquoted. */
  before?: string[];
  after?: string[];
}

export interface RefreshResult {
  text: string;
  bindings: BindingResult[];
  diagnostics: Diagnostic[];
}

/** Takes off every quote level: the line as Markdown sees it at its own depth. */
function bare(raw: string): string {
  return raw.replace(/^(\s*>\s?)+/, "");
}

/** A line with `q` quote levels taken off. */
function unquote(raw: string, q: number): string {
  let s = raw;
  for (let k = 0; k < q; k++) s = s.replace(/^\s*>\s?/, "");
  return s;
}

/** The prefix that puts a line at quote depth `q`. */
export function quoted(text: string, q: number): string {
  if (q === 0) return text;
  return text.trim() === "" ? Array(q).fill(">").join(" ") : "> ".repeat(q) + text;
}

/**
 * Re-quotes every `<!-- dd:code path#symbol -->` binding in a published
 * document from the repo, at whatever quote depth it sits. Bindings shown
 * inside a code fence, as an example, are left alone, and so is a binding
 * that can't be read: its old snippet stays, with a diagnostic.
 */
export function refreshSnippets(src: string, read: SourceReader): RefreshResult {
  const crlf = /\r\n/.test(src);
  const lines = src.replace(/\r\n?/g, "\n").split("\n");
  const bares = lines.map(bare);
  const out: string[] = [];
  const bindings: BindingResult[] = [];
  const diagnostics: Diagnostic[] = [];

  for (let i = 0; i < lines.length; i++) {
    const t = bares[i].trim();
    const fence = fenceOf(bares[i]);
    if (fence) {
      const end = Math.min(fenceEnd(bares, i + 1, fence), lines.length - 1);
      out.push(...lines.slice(i, end + 1));
      i = end;
      continue;
    }
    const open = OPEN.exec(t);
    if (!open) {
      out.push(lines[i]);
      continue;
    }
    let close = i + 1;
    while (close < lines.length && !CLOSE.test(bares[close].trim())) close++;
    const ref = open[1];
    if (close >= lines.length) {
      diagnostics.push({ rule: "unclosed", severity: "error", line: i + 1, message: `The \`dd:code ${ref}\` binding has no \`<!-- /dd:code -->\`.` });
      bindings.push({ line: i + 1, ref, status: "failed", reason: "unclosed" });
      out.push(lines[i]);
      continue;
    }
    const q = quoteCount(lines[i]);
    const r = quote(read, ref, parseAttrs(open[2]));
    if (!r.ok) {
      diagnostics.push({ rule: "binding", severity: "error", line: i + 1, message: `\`${ref}\`: ${r.reason}.` });
      bindings.push({ line: i + 1, ref, status: "failed", reason: r.reason });
      out.push(...lines.slice(i, close + 1));
      i = close;
      continue;
    }
    const fresh = fenceSnippet(r.snippet);
    // Only the binding's own quote levels come off: a snippet can have `>` of its own (Markdown, a shell prompt).
    const old = lines.slice(i + 1, close).map((l) => unquote(l, q));
    const same = old.length === fresh.length && old.every((l, k) => l.trimEnd() === fresh[k].trimEnd());
    bindings.push(same ? { line: i + 1, ref, status: "current" } : { line: i + 1, ref, status: "updated", before: old, after: fresh });
    out.push(lines[i], ...(same ? lines.slice(i + 1, close) : fresh.map((l) => quoted(l, q))), lines[close]);
    i = close;
  }
  const text = out.join("\n");
  return { text: crlf ? text.replace(/\n/g, "\r\n") : text, bindings, diagnostics };
}
