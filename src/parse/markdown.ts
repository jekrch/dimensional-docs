import { ALERT_KINDS, type AlertKind, type Block, type Inline } from "../model";

/**
 * The Markdown a dimensional document's prose uses, and no more: paragraphs,
 * emphasis, code, links, images (as Markdown or `<img>`), `<sup>` and
 * `<sub>`, footnote
 * references, citations (`[@key]`), fenced code (with a title and highlighted lines), pipe
 * tables, lists, rules, GitHub's alerts (`> [!NOTE]`), TeX maths between dollars, and the `dd:`
 * comments. Line-based and dependency-free, like the format itself: every
 * construct that matters starts on its own line.
 *
 * The inline HTML a GitHub README uses reads too: `<a href>`, `<strong>`,
 * `<b>`, `<em>`, `<i>` and `<kbd>` as their Markdown equivalents, wrappers
 * such as `<p align="center">` and `<div>` as if they weren't there, a
 * one-line `<h1>`…`<h6>` as a heading, and common character references
 * (`&nbsp;`, `&middot;`, `&#169;`).
 */

/** Inline tags read as Markdown: `<a href>` a link, `<b>` strong, `<kbd>` code… */
export const HTML_READ = ["a", "strong", "b", "em", "i", "kbd", "code", "sup", "sub", "br", "img"];
/** Tags read as if they weren't there: layout wrappers, and spans whose text is all they carry. */
export const HTML_TRANSPARENT = ["p", "div", "center", "span", "small", "picture"];
/** Tags whose text is kept but whose meaning is lost (strikethrough, underline, highlight…). */
export const HTML_DROPPED = ["u", "mark", "abbr", "del", "ins", "s"];
const HEADING_TAG = /^<h([1-6])\b[^>]*>(.*)<\/h\1>$/i;
const WRAPPER_LINE = /^<\/?(p|div|center|picture|h[1-6])\b[^>]*>$/i;

const ENTITIES: Record<string, string> = {
  nbsp: "\u00a0", amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", middot: "·", bull: "•",
  mdash: "—", ndash: "–", hellip: "…", copy: "©", reg: "®", trade: "™", times: "×", rarr: "→", larr: "←", ensp: "\u2002", emsp: "\u2003", thinsp: "\u2009",
};
const ENTITY = /^&(#\d{1,7}|#x[0-9a-f]{1,6}|[a-z]{2,8});/i;

/** A character reference at `i`, decoded, or null: numeric ones and a few common names. */
function readEntity(s: string, i: number): { v: string; end: number } | null {
  const m = ENTITY.exec(s.slice(i));
  if (!m) return null;
  const name = m[1];
  let v: string | undefined;
  if (name[0] === "#") {
    const code = name[1] === "x" || name[1] === "X" ? parseInt(name.slice(2), 16) : parseInt(name.slice(1), 10);
    if (code > 0 && code <= 0x10ffff && !(code >= 0xd800 && code <= 0xdfff)) v = String.fromCodePoint(code);
  } else v = ENTITIES[name.toLowerCase()];
  return v === undefined ? null : { v, end: i + m[0].length };
}

// --- Inline ------------------------------------------------------------------

/** A footnote reference before it's attached to the words it names. */
type Raw = Inline | { t: "fnref"; id: string };

const ESCAPABLE = /[\\`*_{}[\]()#+\-.!|<>~$]/;
const WORD = /[\p{L}\p{N}]/u;

export function parseInline(src: string): Inline[] {
  return attachTerms(inlineRaw(src.replace(/\s*\n\s*/g, " ")));
}

function inlineRaw(s: string): Raw[] {
  const out: Raw[] = [];
  let text = "";
  const push = (n: Raw) => {
    if (text) out.push({ t: "text", v: text });
    text = "";
    out.push(n);
  };
  let i = 0;
  while (i < s.length) {
    const ch = s[i];
    if (ch === "\\" && i + 1 < s.length && ESCAPABLE.test(s[i + 1])) {
      text += s[i + 1];
      i += 2;
      continue;
    }
    if (ch === "`") {
      let run = 1;
      while (s[i + run] === "`") run++;
      const fence = "`".repeat(run);
      const end = s.indexOf(fence, i + run);
      if (end > 0) {
        let v = s.slice(i + run, end);
        if (v.length > 1 && v.startsWith(" ") && v.endsWith(" ")) v = v.slice(1, -1);
        push({ t: "code", v });
        i = end + run;
        continue;
      }
      text += fence;
      i += run;
      continue;
    }
    if (ch === "[" && s[i + 1] === "^") {
      const end = s.indexOf("]", i + 2);
      if (end > 0 && s[end + 1] !== ":") {
        push({ t: "fnref", id: s.slice(i + 2, end) });
        i = end + 1;
        continue;
      }
    }
    if (ch === "[" && s[i + 1] === "@") {
      const cites = readCites(s, i);
      if (cites) {
        for (const c of cites.nodes) push(c);
        i = cites.end;
        continue;
      }
    }
    if (ch === "!" && s[i + 1] === "[") {
      const link = readLink(s, i + 1);
      if (link) {
        push({ t: "img", src: link.href, alt: link.label });
        i = link.end;
        continue;
      }
    }
    if (ch === "[") {
      const link = readLink(s, i);
      if (link) {
        push({ t: "link", href: link.href, c: inlineRaw(link.label) as Inline[] });
        i = link.end;
        continue;
      }
    }
    if (ch === "&") {
      const ent = readEntity(s, i);
      if (ent) {
        text += ent.v;
        i = ent.end;
        continue;
      }
    }
    if (ch === "<") {
      const tag = readTag(s, i);
      if (tag) {
        if (tag.node) push(tag.node);
        i = tag.end;
        continue;
      }
    }
    if (ch === "$") {
      const m = readMath(s, i);
      if (m) {
        push(m.node);
        i = m.end;
        continue;
      }
    }
    if (ch === "*" || ch === "_") {
      const em = readEmphasis(s, i);
      if (em) {
        push(em.node);
        i = em.end;
        continue;
      }
    }
    text += ch;
    i++;
  }
  if (text) out.push({ t: "text", v: text });
  return out;
}

/**
 * Inline maths, as GitHub reads it: `` $`…`$ ``, or `$…$` whose opening
 * dollar has text right after it and whose closing one has text right
 * before it and no digit after (Pandoc's rule), so "$5 to $10" stays prose.
 * It never runs into a code span.
 */
function readMath(s: string, i: number): { node: Inline; end: number } | null {
  if (s[i + 1] === "`") {
    const end = s.indexOf("`$", i + 2);
    if (end > i + 2) return { node: { t: "math", v: s.slice(i + 2, end) }, end: end + 2 };
    return null;
  }
  if (!s[i + 1] || /[\s$]/.test(s[i + 1])) return null;
  for (let j = i + 1; j < s.length; j++) {
    if (s[j] === "\\") {
      j++;
      continue;
    }
    if (s[j] === "`") return null;
    if (s[j] === "$") {
      if (j === i + 1 || /\s/.test(s[j - 1]) || /\d/.test(s[j + 1] ?? "")) return null;
      return { node: { t: "math", v: s.slice(i + 1, j) }, end: j + 1 };
    }
  }
  return null;
}

const CITE_KEY = /^@([\p{L}\p{N}_](?:[\p{L}\p{N}_:.#$%&+?<>~/-]*[\p{L}\p{N}_])?)(?:\s*,\s*(.*\S))?\s*$/u;

/**
 * A bracketed citation, Pandoc's way: `[@key]`, `[@key, p. 12]`, or several
 * keys `[@a; @b]`. Brackets that hold anything else, or that open a link,
 * stay text.
 */
function readCites(s: string, open: number): { nodes: Inline[]; end: number } | null {
  const close = s.indexOf("]", open);
  // A colon after it only marks a definition at the start of a line.
  if (close < 0 || s[close + 1] === "(" || (open === 0 && s[close + 1] === ":")) return null;
  const nodes: Inline[] = [];
  for (const part of s.slice(open + 1, close).split(";")) {
    const m = CITE_KEY.exec(part.trim());
    if (!m) return null;
    nodes.push(m[2] ? { t: "cite", key: m[1], locator: m[2] } : { t: "cite", key: m[1] });
  }
  return { nodes, end: close + 1 };
}

function readLink(s: string, open: number): { label: string; href: string; end: number } | null {
  let depth = 0;
  let close = -1;
  for (let j = open; j < s.length; j++) {
    if (s[j] === "\\") {
      j++;
      continue;
    }
    if (s[j] === "`") {
      const end = s.indexOf("`", j + 1);
      if (end > 0) j = end;
      continue;
    }
    if (s[j] === "[") depth++;
    else if (s[j] === "]" && --depth === 0) {
      close = j;
      break;
    }
  }
  if (close < 0 || s[close + 1] !== "(") return null;
  const end = s.indexOf(")", close + 2);
  if (end < 0) return null;
  const href = s.slice(close + 2, end).trim().split(/\s+/)[0] ?? "";
  return { label: s.slice(open + 1, close), href, end: end + 1 };
}

export function attrs(src: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const m of src.matchAll(/([\w-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))/g)) {
    out[m[1].toLowerCase()] = m[2] ?? m[3] ?? m[4] ?? "";
  }
  return out;
}

function readTag(s: string, i: number): { node: Inline | null; end: number } | null {
  const m = /^<(\/?)([a-zA-Z][\w-]*)([^>]*)>/.exec(s.slice(i));
  if (!m) return null;
  const [whole, closing, name] = m;
  const tag = name.toLowerCase();
  const end = i + whole.length;
  if (tag === "img" && !closing) {
    const a = attrs(m[3]);
    return { node: { t: "img", src: a.src ?? "", alt: a.alt ?? "", width: a.width }, end };
  }
  if (tag === "br") return { node: { t: "br" }, end };
  if (tag === "code" && !closing) {
    const stop = s.indexOf("</code>", end);
    if (stop > 0) return { node: { t: "code", v: decodeEntities(s.slice(end, stop)) }, end: stop + 7 };
  }
  if ((tag === "sup" || tag === "sub") && !closing) {
    const stop = closeOf(s, end, tag);
    if (stop > 0) return { node: { t: tag, c: inlineRaw(s.slice(end, stop)) as Inline[] }, end: stop + tag.length + 3 };
  }
  if (tag === "kbd" && !closing) {
    const stop = closeOf(s, end, tag);
    if (stop > 0) return { node: { t: "code", v: decodeEntities(s.slice(end, stop).replace(/<[^>]*>/g, "")) }, end: stop + 6 };
  }
  const as = tag === "b" ? "strong" : tag === "i" ? "em" : tag;
  if ((as === "strong" || as === "em") && !closing) {
    const stop = closeOf(s, end, tag);
    if (stop > 0) return { node: { t: as, c: inlineRaw(s.slice(end, stop)) as Inline[] }, end: stop + tag.length + 3 };
  }
  if (tag === "a" && !closing) {
    const stop = closeOf(s, end, tag);
    const href = attrs(m[3]).href;
    if (stop > 0 && href) return { node: { t: "link", href: decodeEntities(href), c: inlineRaw(s.slice(end, stop)) as Inline[] }, end: stop + 4 };
  }
  // Wrappers, a stray close, and tags whose meaning is lost: the text is kept. Lint reports the last.
  if ([...HTML_READ, ...HTML_TRANSPARENT, ...HTML_DROPPED].includes(tag) || /^h[1-6]$/.test(tag)) return { node: null, end };
  return null;
}

/** Where `</tag>` closes the element opened just before `from`, counting any of the same tag opened inside it; -1 if it doesn't. */
function closeOf(s: string, from: number, tag: string): number {
  const re = new RegExp(`<(/?)${tag}\\b[^>]*>`, "gi");
  re.lastIndex = from;
  let depth = 1;
  for (let m = re.exec(s); m; m = re.exec(s)) {
    depth += m[1] ? -1 : 1;
    if (depth === 0) return m.index;
  }
  return -1;
}

function decodeEntities(s: string): string {
  return s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, "&");
}

function readEmphasis(s: string, i: number): { node: Inline; end: number } | null {
  const ch = s[i];
  const strong = s[i + 1] === ch;
  const delim = strong ? ch + ch : ch;
  const start = i + delim.length;
  // Opening: not followed by a space; `_` only at a word's edge.
  if (!s[start] || /\s/.test(s[start])) return null;
  if (ch === "_" && i > 0 && WORD.test(s[i - 1])) return null;
  // From the first character: one that opens a code span must be seen as
  // one, or its closing backtick reads as an opening and the scan jumps
  // past the closing delimiter (**`name`** stayed literal).
  for (let j = start; j <= s.length - delim.length; j++) {
    if (s[j] === "`") {
      const end = s.indexOf("`", j + 1);
      if (end > 0) j = end;
      continue;
    }
    if (s[j] === "\\") {
      j++;
      continue;
    }
    if (j > start && s.startsWith(delim, j) && !/\s/.test(s[j - 1])) {
      // A single `*` must not be half of a `**`.
      if (!strong && s[j + 1] === ch) {
        j++;
        continue;
      }
      if (ch === "_" && j + delim.length < s.length && WORD.test(s[j + delim.length])) continue;
      const inner = inlineRaw(s.slice(start, j)) as Inline[];
      return { node: strong ? { t: "strong", c: inner } : { t: "em", c: inner }, end: j + delim.length };
    }
  }
  return null;
}

/**
 * Footnote references become terms around the words they follow. The
 * format marks only where a term's footnote is, not where its words start,
 * so the words are chosen by the id: the longest run of up to four words
 * before the reference that starts with the id's first letters ("hex
 * digits" for `hex`), spells it in initials ("discrete cosine transform"
 * for `dct`), or in initials and a last word ("perceptual hash" for
 * `phash`). Otherwise the one word before it. A reference after emphasis or
 * code takes that whole span.
 */
function attachTerms(raw: Raw[]): Inline[] {
  const out: Inline[] = [];
  for (const n of raw) {
    if (n.t !== "fnref") {
      if (n.t === "em" || n.t === "strong" || n.t === "link" || n.t === "sup" || n.t === "sub") out.push({ ...n, c: attachTerms(n.c as Raw[]) });
      else out.push(n);
      continue;
    }
    const prev = out[out.length - 1];
    if (!prev) {
      out.push({ t: "term", id: n.id, c: [] });
      continue;
    }
    if (prev.t !== "text") {
      out[out.length - 1] = { t: "term", id: n.id, c: [prev] };
      continue;
    }
    const { before, words } = splitTermWords(prev.v, n.id);
    if (!words) {
      out.push({ t: "term", id: n.id, c: [] });
      continue;
    }
    if (before) out[out.length - 1] = { t: "text", v: before };
    else out.pop();
    out.push({ t: "term", id: n.id, c: [{ t: "text", v: words }] });
  }
  return out;
}

export function splitTermWords(text: string, id: string): { before: string; words: string } {
  const m = /((?:[\p{L}\p{N}][\p{L}\p{N}'’-]*\s+){0,3}[\p{L}\p{N}][\p{L}\p{N}'’-]*)$/u.exec(text);
  if (!m) return { before: text, words: "" };
  const words = m[1].split(/\s+/);
  const key = id.toLowerCase().replace(/[^a-z0-9]/g, "");
  const matches = (ws: string[]) => {
    const lower = ws.map((w) => w.toLowerCase());
    if (key.length >= 3 && lower[0].startsWith(key.slice(0, 3))) return true;
    if (lower.map((w) => w[0]).join("") === key) return true;
    return lower.slice(0, -1).map((w) => w[0]).join("") + lower[lower.length - 1] === key;
  };
  let take = 1;
  for (let n = words.length; n >= 1; n--) {
    if (matches(words.slice(-n))) {
      take = n;
      break;
    }
  }
  // Re-find the chosen words in the original, keeping its spacing.
  const tail = new RegExp(`(${words.slice(-take).map(escapeRe).join("\\s+")})$`, "u").exec(text);
  const chosen = tail ? tail[1] : words[words.length - 1];
  return { before: text.slice(0, text.length - chosen.length), words: chosen };
}

function escapeRe(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

// --- Blocks ------------------------------------------------------------------

const FENCE = /^(\s*)(`{3,}|~{3,})(.*)$/;
const LIST_ITEM = /^(\s*)([-*+]|\d+[.)])\s+(.*)$/;
const TABLE_RULE = /^\s*\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)*\|?\s*$/;
const DD_OPEN = /^<!--\s*dd:(figure|code)\s+(\S+)(.*?)\s*-->$/;
const DD_DATA = /^<!--\s*dd:data\s+(\S+)(.*?)\s*-->$/;
const COLON_FENCE = /^(:{3,})\s*(\S+)\s*(.*)$/;
const DD_TABS = /^<!--\s*dd:tabs\s*-->$/;
const DD_TABS_END = /^<!--\s*\/dd:tabs\s*-->$/;
const DD_WIDE = /^<!--\s*dd:wide\s*-->$/;
const DD_WIDE_END = /^<!--\s*\/dd:wide\s*-->$/;
/** A GitHub alert's first line: `> [!NOTE]`, the kind alone on it. */
export const ALERT_OPEN = /^>\s?\[!([A-Za-z]+)\]\s*$/;

/** The kind an alert's first line names, or null for a line that isn't one or a kind GitHub doesn't draw. */
export function alertKind(line: string): AlertKind | null {
  const m = ALERT_OPEN.exec(line.trim());
  const k = m?.[1].toLowerCase();
  return k && (ALERT_KINDS as readonly string[]).includes(k) ? (k as AlertKind) : null;
}

/**
 * A fence's info string: the language, then `title="…"` and line ranges in
 * braces, in either order (```` ```ts title="retry.ts" {3,5-7} ````).
 */
export function fenceInfo(info: string): { lang: string; title?: string; hl?: number[] } {
  const t = info.trim();
  const lang = /^[^\s{]+/.exec(t)?.[0] ?? "";
  const rest = t.slice(lang.length);
  const title = /\btitle\s*=\s*(?:"([^"]*)"|'([^']*)')/.exec(rest);
  const out: { lang: string; title?: string; hl?: number[] } = { lang };
  if (title) out.title = title[1] ?? title[2];
  const ranges = /\{([\d\s,-]+)\}/.exec(rest.replace(/\btitle\s*=\s*(?:"[^"]*"|'[^']*')/, ""));
  if (ranges) {
    const hl = new Set<number>();
    for (const part of ranges[1].split(",")) {
      const m = /^\s*(\d+)\s*(?:-\s*(\d+))?\s*$/.exec(part);
      if (!m) continue;
      const a = Number(m[1]);
      const b = m[2] ? Number(m[2]) : a;
      for (let n = Math.min(a, b); n <= Math.max(a, b) && n - a < 10000; n++) hl.add(n);
    }
    if (hl.size) out.hl = [...hl].sort((x, y) => x - y);
  }
  return out;
}

/** The line that closes a `dd:tabs` group opened just before `from`, skipping over code fences, or the end. */
export function tabsEnd(lines: string[], from: number): number {
  let j = from;
  while (j < lines.length && !DD_TABS_END.test(lines[j].trim())) {
    const f = FENCE.exec(lines[j]);
    j = f ? fenceEnd(lines, j + 1, f[2]) + 1 : j + 1;
  }
  return j;
}

/** Whether a line opens or closes a code fence, and with what. */
export function fenceOf(line: string): string | null {
  const m = FENCE.exec(line);
  return m ? m[2] : null;
}

/** The index of the line that closes a fence opened with `fence`, or the end. */
export function fenceEnd(lines: string[], from: number, fence: string): number {
  for (let j = from; j < lines.length; j++) {
    const t = lines[j].trim();
    if (t.startsWith(fence[0].repeat(fence.length)) && /^[`~]+$/.test(t)) return j;
  }
  return lines.length;
}

export function parseBlocks(lines: string[]): Block[] {
  const out: Block[] = [];
  let para: string[] = [];
  const flush = () => {
    // Up to three spaces before a paragraph aren't part of it (`<p>` wrappers indent their text).
    if (para.length) out.push({ t: "p", c: parseInline(para.join("\n").replace(/^ {1,3}/, "")) });
    para = [];
  };

  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    const t = line.trim();

    // A layout wrapper on a line of its own (`<p align="center">`, `</div>`) only separates what's around it.
    if (!t || /^<br\s*\/?>$/i.test(t) || WRAPPER_LINE.test(t)) {
      flush();
      i++;
      continue;
    }

    const hTag = HEADING_TAG.exec(t);
    if (hTag) {
      flush();
      out.push({ t: "h", level: Number(hTag[1]), c: parseInline(hTag[2]) });
      i++;
      continue;
    }

    const fence = FENCE.exec(line);
    if (fence) {
      flush();
      const end = fenceEnd(lines, i + 1, fence[2]);
      const indent = fence[1].length;
      const body = lines.slice(i + 1, end).map((l) => l.slice(Math.min(indent, l.length - l.trimStart().length)));
      const info = fenceInfo(fence[3]);
      if (info.lang.toLowerCase() === "math") out.push({ t: "math", v: body.join("\n"), display: true });
      else out.push({ t: "code", ...info, v: body.join("\n") });
      i = end + 1;
      continue;
    }

    if (DD_TABS.test(t)) {
      flush();
      const end = tabsEnd(lines, i + 1);
      out.push({ t: "tabs", items: parseBlocks(lines.slice(i + 1, end)) });
      i = end + 1;
      continue;
    }

    if (DD_WIDE.test(t)) {
      flush();
      let end = i + 1;
      while (end < lines.length && !DD_WIDE_END.test(lines[end].trim())) {
        const f = FENCE.exec(lines[end]);
        end = f ? fenceEnd(lines, end + 1, f[2]) + 1 : end + 1;
      }
      out.push({ t: "wide", items: parseBlocks(lines.slice(i + 1, end)) });
      i = end + 1;
      continue;
    }

    // Display maths: `$$` on its own line to the next, or `$$ … $$` on one.
    if (t.startsWith("$$")) {
      const one = /^\$\$(.+)\$\$$/.exec(t);
      if (one) {
        flush();
        out.push({ t: "math", v: one[1].trim(), display: true });
        i++;
        continue;
      }
      if (t === "$$") {
        let end = i + 1;
        while (end < lines.length && lines[end].trim() !== "$$") end++;
        if (end < lines.length) {
          flush();
          out.push({ t: "math", v: lines.slice(i + 1, end).join("\n").trim(), display: true });
          i = end + 1;
          continue;
        }
      }
    }

    // A GitHub alert: `> [!NOTE]`, then its quoted lines.
    const kind = alertKind(t);
    if (kind) {
      flush();
      let end = i + 1;
      while (end < lines.length && /^\s*>/.test(lines[end])) end++;
      const inner = lines.slice(i + 1, end).map((l) => l.replace(/^\s*>\s?/, ""));
      out.push({ t: "alert", kind, items: parseBlocks(inner) });
      i = end;
      continue;
    }

    const dd = DD_OPEN.exec(t);
    if (dd) {
      flush();
      const close = new RegExp(`^<!--\\s*/dd:${dd[1]}\\s*-->$`);
      let end = i + 1;
      while (end < lines.length && !close.test(lines[end].trim())) end++;
      const fallback = parseBlocks(lines.slice(i + 1, end));
      if (dd[1] === "figure") out.push({ t: "figure", id: dd[2], fallback, ...(/(^|\s)wide(\s|$)/.test(dd[3]) ? { wide: true } : {}) });
      else out.push({ t: "snippet", ref: dd[2], attrs: attrs(dd[3]), fallback });
      i = end + 1;
      continue;
    }

    const data = DD_DATA.exec(t);
    if (data) {
      flush();
      const a = attrs(data[2]);
      out.push({ t: "data", ref: data[1], asOf: a["as-of"] });
      i++;
      continue;
    }

    if (t.startsWith("<!--")) {
      flush();
      let end = i;
      while (end < lines.length && !lines[end].includes("-->")) end++;
      i = end + 1;
      continue;
    }

    const colon = COLON_FENCE.exec(t);
    if (colon && colon[2] === "figure") {
      flush();
      const close = new RegExp(`^${colon[1]}\\s*$`);
      let end = i + 1;
      while (end < lines.length && !close.test(lines[end].trim())) end++;
      const [fid, ...flags] = colon[3].trim().split(/\s+/);
      out.push({ t: "figure", id: fid, fallback: parseBlocks(lines.slice(i + 1, end)), ...(flags.includes("wide") ? { wide: true } : {}) });
      i = end + 1;
      continue;
    }

    const h = /^(#{1,6})\s+(.*?)\s*#*$/.exec(t);
    if (h) {
      flush();
      out.push({ t: "h", level: h[1].length, c: parseInline(h[2]) });
      i++;
      continue;
    }

    if (/^(-{3,}|\*{3,}|_{3,})$/.test(t) && para.length === 0) {
      out.push({ t: "hr" });
      i++;
      continue;
    }

    if (t.startsWith("|") && i + 1 < lines.length && TABLE_RULE.test(lines[i + 1]) && lines[i + 1].includes("-")) {
      flush();
      const head = cells(t);
      const align = cells(lines[i + 1].trim()).map((c) => {
        const l = c.startsWith(":");
        const r = c.endsWith(":");
        return l && r ? "center" : r ? "right" : l ? "left" : null;
      });
      const rows: string[][] = [];
      let j = i + 2;
      while (j < lines.length && lines[j].trim().startsWith("|")) rows.push(cells(lines[j].trim())), j++;
      out.push({
        t: "table",
        head: head.map(parseInline),
        align,
        rows: rows.map((r) => head.map((_, k) => parseInline(r[k] ?? ""))),
      });
      i = j;
      continue;
    }

    const item = LIST_ITEM.exec(line);
    // Bullets can interrupt a paragraph; numbers only from 1, so a line
    // that happens to start "1999." stays prose.
    if (item && (para.length === 0 || !/\d/.test(item[2]) || /^1[.)]$/.test(item[2]))) {
      flush();
      const ordered = /\d/.test(item[2]);
      const items: string[] = [];
      let j = i;
      while (j < lines.length) {
        const m = LIST_ITEM.exec(lines[j]);
        if (m && /\d/.test(m[2]) === ordered) {
          items.push(m[3]);
          j++;
          continue;
        }
        const lt = lines[j].trim();
        // A continuation line, indented or lazy; a blank ends the list
        // unless another item follows straight after.
        if (lt && !FENCE.test(lines[j]) && !lt.startsWith("<!--")) {
          items[items.length - 1] += "\n" + lt;
          j++;
          continue;
        }
        if (!lt && LIST_ITEM.test(lines[j + 1] ?? "") && /\d/.test(LIST_ITEM.exec(lines[j + 1])![2]) === ordered) {
          j++;
          continue;
        }
        break;
      }
      out.push({ t: "list", ordered, items: items.map(parseInline) });
      i = j;
      continue;
    }

    para.push(line);
    i++;
  }
  flush();
  return out;
}

function cells(row: string): string[] {
  let r = row.trim();
  if (r.startsWith("|")) r = r.slice(1);
  if (r.endsWith("|") && !r.endsWith("\\|")) r = r.slice(0, -1);
  const out: string[] = [];
  let cur = "";
  let code = false;
  for (let i = 0; i < r.length; i++) {
    const ch = r[i];
    if (ch === "\\" && r[i + 1] === "|") {
      cur += "|";
      i++;
      continue;
    }
    if (ch === "`") code = !code;
    if (ch === "|" && !code) {
      out.push(cur.trim());
      cur = "";
      continue;
    }
    cur += ch;
  }
  out.push(cur.trim());
  return out;
}
