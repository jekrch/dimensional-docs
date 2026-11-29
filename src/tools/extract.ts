/**
 * Cuts code out of a source file for a `dd:code` binding, so a document
 * quotes the real code rather than a copy that can drift. Ported from the
 * comic-snaps Guide's extractor, which quotes its Python and TypeScript the
 * same way.
 *
 * A ref is `path#symbol`, `path#L10-L20` (or `path#L10`), or a bare path
 * for the whole file. A symbol's quote runs from its first line, plus the
 * comments and decorators directly above it, to the line before the next
 * top-level statement, with brackets tracked so a multi-line signature or
 * literal doesn't end it early. Attributes narrow or widen it:
 *
 * - `through=other`: on through the end of a later top-level symbol.
 * - `from="text"`: start at the first line of the quote containing this.
 * - `to="text"`: end at the first line (at or after `from`) containing this.
 */

export interface CodeRef {
  /** Repo-relative path. */
  file: string;
  symbol?: string;
  /** 1-based, inclusive. */
  lines?: [number, number];
  through?: string;
  from?: string;
  to?: string;
}

export interface Snippet {
  file: string;
  /** 1-based, inclusive. */
  startLine: number;
  endLine: number;
  code: string;
  /** The fence's language, from the file's extension. */
  lang: string;
}

/** Reads a repo-relative path; null if there's no such file. */
export type SourceReader = (path: string) => string | null;

export function parseCodeRef(ref: string, attrs: Record<string, string> = {}): CodeRef {
  const hash = ref.indexOf("#");
  const file = hash < 0 ? ref : ref.slice(0, hash);
  const anchor = hash < 0 ? "" : ref.slice(hash + 1);
  const out: CodeRef = { file };
  const range = /^L(\d+)(?:-L?(\d+))?$/.exec(anchor);
  if (range) out.lines = [Number(range[1]), Number(range[2] ?? range[1])];
  else if (anchor) out.symbol = anchor;
  if (attrs.through) out.through = attrs.through;
  if (attrs.from) out.from = attrs.from;
  if (attrs.to) out.to = attrs.to;
  return out;
}

const LANGS: Record<string, string> = {
  ts: "ts", tsx: "tsx", mts: "ts", cts: "ts", js: "js", jsx: "jsx", mjs: "js", cjs: "js",
  py: "python", rs: "rust", go: "go", rb: "ruby", java: "java", kt: "kotlin", swift: "swift",
  c: "c", h: "c", cpp: "cpp", cc: "cpp", hpp: "cpp", cs: "csharp", php: "php",
  sh: "sh", bash: "bash", zsh: "zsh", css: "css", scss: "scss", html: "html", vue: "vue", svelte: "svelte",
  json: "json", yaml: "yaml", yml: "yaml", toml: "toml", sql: "sql", md: "markdown", graphql: "graphql",
};

export function languageOf(path: string): string {
  const ext = /\.([\w]+)$/.exec(path)?.[1]?.toLowerCase() ?? "";
  return LANGS[ext] ?? ext;
}

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

function definitionLine(lines: string[], symbol: string): number {
  const name = escape(symbol);
  const patterns = [
    new RegExp(`^(async\\s+)?def\\s+${name}\\b`),
    new RegExp(`^class\\s+${name}\\b`),
    new RegExp(`^${name}\\s*(:[^=]*)?=`),
    new RegExp(`^(export\\s+)?(default\\s+)?(async\\s+)?function\\*?\\s+${name}\\b`),
    new RegExp(`^(export\\s+)?(declare\\s+)?(abstract\\s+)?(const|let|var|interface|type|class|enum)\\s+${name}\\b`),
    new RegExp(`^(pub(\\([^)]*\\))?\\s+)?(async\\s+)?(fn|struct|enum|trait|type|const|static)\\s+${name}\\b`),
    new RegExp(`^func\\s+(\\([^)]*\\)\\s*)?${name}\\b`),
  ];
  return lines.findIndex((l) => patterns.some((p) => p.test(l)));
}

const isComment = (l: string) => /^\s*(#(?!!)|\/\/|\/\*|\*)/.test(l);
const isDecorator = (l: string) => /^@/.test(l) || /^#\[/.test(l);

/** Bracket depth change on a line, ignoring comments and string contents. */
function depthDelta(line: string): number {
  let d = 0;
  let quote: string | null = null;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (quote) {
      if (ch === "\\") i++;
      else if (ch === quote) quote = null;
      continue;
    }
    if (ch === "#" || (ch === "/" && line[i + 1] === "/")) break;
    if (ch === '"' || ch === "'" || ch === "`") quote = ch;
    else if ("([{".includes(ch)) d++;
    else if (")]}".includes(ch)) d--;
  }
  return d;
}

/** [first, last] 0-based line indices of the definition starting at `start`. */
function definitionRange(lines: string[], start: number): [number, number] {
  let first = start;
  while (first > 0 && (isComment(lines[first - 1]) || isDecorator(lines[first - 1]))) first--;

  let depth = 0;
  let last = start;
  let inDocstring = false;
  for (let i = start; i < lines.length; i++) {
    const line = lines[i];
    if (i > start && depth <= 0 && !inDocstring && line.trim() !== "" && !/^\s/.test(line)) {
      // A top-level line. In brace languages a lone closing bracket still belongs to us.
      if (!/^[)\]}]/.test(line)) break;
    }
    // Python triple-quoted strings can hold anything; skip their contents.
    const triples = (line.match(/"""|'''/g) ?? []).length;
    if (inDocstring) {
      if (triples % 2 === 1) inDocstring = false;
    } else {
      if (triples % 2 === 1) inDocstring = true;
      else depth += depthDelta(line);
    }
    if (line.trim() !== "") last = i;
  }
  return [first, last];
}

/** Takes off the indent every non-blank line shares. */
function dedent(lines: string[]): string[] {
  const indents = lines.filter((l) => l.trim()).map((l) => /^[ \t]*/.exec(l)![0].length);
  const cut = indents.length ? Math.min(...indents) : 0;
  return lines.map((l) => l.slice(Math.min(cut, l.length)));
}

/** Why a ref couldn't be quoted, or the quote. */
export type ExtractResult = { ok: true; snippet: Snippet } | { ok: false; reason: string };

/** The code a ref names in a file's text. */
export function extractSnippet(source: string, ref: CodeRef): ExtractResult {
  const lines = source.replace(/\r\n?/g, "\n").replace(/\n$/, "").split("\n");
  let first: number;
  let last: number;
  if (ref.lines) {
    [first, last] = [ref.lines[0] - 1, ref.lines[1] - 1];
    if (first < 0 || last < first || last >= lines.length)
      return { ok: false, reason: `${ref.file} has ${lines.length} lines; L${ref.lines[0]}-L${ref.lines[1]} is outside them` };
  } else if (ref.symbol) {
    const start = definitionLine(lines, ref.symbol);
    if (start < 0) return { ok: false, reason: `no top-level \`${ref.symbol}\` in ${ref.file}` };
    [first, last] = definitionRange(lines, start);
  } else {
    [first, last] = [0, lines.length - 1];
  }

  if (ref.through) {
    const end = definitionLine(lines, ref.through);
    if (end < first) return { ok: false, reason: `no top-level \`${ref.through}\` after the quote's start in ${ref.file}` };
    last = definitionRange(lines, end)[1];
  }
  if (ref.from) {
    const i = lines.findIndex((l, n) => n >= first && n <= last && l.includes(ref.from!));
    if (i < 0) return { ok: false, reason: `\`from="${ref.from}"\` isn't in the quote` };
    first = i;
  }
  if (ref.to) {
    const i = lines.findIndex((l, n) => n >= first && n <= last && l.includes(ref.to!));
    if (i < 0) return { ok: false, reason: `\`to="${ref.to}"\` isn't in the quote` };
    last = i;
  }
  while (last > first && !lines[last].trim()) last--;

  return {
    ok: true,
    snippet: {
      file: ref.file,
      startLine: first + 1,
      endLine: last + 1,
      code: dedent(lines.slice(first, last + 1)).join("\n"),
      lang: languageOf(ref.file),
    },
  };
}

/** A fenced code block for a snippet, with a fence longer than any backtick run in it. */
export function fenceSnippet(s: Snippet): string[] {
  const longest = Math.max(0, ...(s.code.match(/`+/g) ?? []).map((r) => r.length));
  const fence = "`".repeat(Math.max(3, longest + 1));
  return [fence + s.lang, ...s.code.split("\n"), fence];
}

/** Reads a ref from the repo; the reason it can't, otherwise. */
export function quote(read: SourceReader, ref: string, attrs: Record<string, string> = {}): ExtractResult {
  const r = parseCodeRef(ref, attrs);
  if (!r.file) return { ok: false, reason: "the binding names no file" };
  const text = read(r.file);
  if (text === null) return { ok: false, reason: `no file ${r.file}` };
  return extractSnippet(text, r);
}
