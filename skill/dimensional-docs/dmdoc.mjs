#!/usr/bin/env node

// src/cli/main.ts
import { existsSync as existsSync5, readFileSync as readFileSync6, writeFileSync as writeFileSync2 } from "fs";
import { basename as basename3, dirname as dirname5, join as join6, relative as relative5, resolve as resolve6 } from "path";
import { parseArgs } from "util";

// src/node/files.ts
import { existsSync, readFileSync } from "fs";
import { dirname, join, relative, resolve } from "path";
function repoRoot(file, root, cwd) {
  if (root) return resolve(cwd, root);
  for (let dir = dirname(resolve(cwd, file)); ; dir = dirname(dir)) {
    if (existsSync(join(dir, ".git"))) return dir;
    if (dirname(dir) === dir) return cwd;
  }
}
function fileReader(root, onRead) {
  return (path) => {
    const full = resolve(root, path);
    if (relative(root, full).startsWith("..")) return null;
    onRead?.(full);
    return existsSync(full) ? readFileSync(full, "utf8") : null;
  };
}

// src/model.ts
var ALERT_KINDS = ["note", "tip", "important", "warning", "caution"];
function innerBlocks(b) {
  if (b.t === "figure" || b.t === "snippet") return b.fallback;
  if (b.t === "tabs" || b.t === "alert" || b.t === "wide") return b.items;
  return null;
}
function withInner(b, inner) {
  if (b.t === "figure" || b.t === "snippet") return { ...b, fallback: inner };
  if (b.t === "tabs" || b.t === "alert" || b.t === "wide") return { ...b, items: inner };
  return b;
}
var STARTER_MODELS = {
  explain: ["Overview", "Explanation", "Reference"],
  procedure: ["Steps", "With reasons", "Troubleshooting"],
  decision: ["Decision", "The case", "Evidence"],
  report: ["Findings", "Reasoning", "Data and method"],
  audience: ["For everyone", "For practitioners", "For specialists"],
  scope: ["System", "Components", "Implementation"],
  teach: ["The idea", "How it works", "Why it works"]
};
function sectionLevel(b) {
  return b.t === "figure" || b.t === "data";
}
function sourceKey(item) {
  const first = item.find((n) => !(n.t === "text" && !n.v.trim()));
  if (!first) return null;
  if (first.t === "link") {
    const k = fold(inlineText(first.c)).replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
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
function fold(s) {
  return s.normalize("NFD").replace(new RegExp("\\p{M}", "gu"), "").toLowerCase();
}
function inlineText(c) {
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
function blockWords(blocks) {
  const words = (s) => (s.match(/\S+/g) ?? []).length;
  let n = 0;
  for (const b of blocks) {
    if (b.t === "p" || b.t === "h") n += words(inlineText(b.c));
    else if (b.t === "list") for (const it of b.items) n += words(inlineText(it));
    else if (b.t === "table") for (const r of [b.head, ...b.rows]) for (const c of r) n += words(inlineText(c));
    else if (b.t === "code" || b.t === "math") n += words(b.v) / 3;
    else if (b.t === "figure" || b.t === "snippet" || b.t === "alert" || b.t === "wide") n += blockWords(innerBlocks(b));
    else if (b.t === "tabs") n += Math.max(0, ...b.items.map((it) => blockWords([it])));
  }
  return n;
}

// src/parse/markdown.ts
var HTML_READ = ["a", "strong", "b", "em", "i", "kbd", "code", "sup", "sub", "br", "img"];
var HTML_TRANSPARENT = ["p", "div", "center", "span", "small", "picture"];
var HTML_DROPPED = ["u", "mark", "abbr", "del", "ins", "s"];
var HEADING_TAG = /^<h([1-6])\b[^>]*>(.*)<\/h\1>$/i;
var WRAPPER_LINE = /^<\/?(p|div|center|picture|h[1-6])\b[^>]*>$/i;
var ENTITIES = {
  nbsp: "\xA0",
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  middot: "\xB7",
  bull: "\u2022",
  mdash: "\u2014",
  ndash: "\u2013",
  hellip: "\u2026",
  copy: "\xA9",
  reg: "\xAE",
  trade: "\u2122",
  times: "\xD7",
  rarr: "\u2192",
  larr: "\u2190",
  ensp: "\u2002",
  emsp: "\u2003",
  thinsp: "\u2009"
};
var ENTITY = /^&(#\d{1,7}|#x[0-9a-f]{1,6}|[a-z]{2,8});/i;
function readEntity(s, i) {
  const m = ENTITY.exec(s.slice(i));
  if (!m) return null;
  const name = m[1];
  let v;
  if (name[0] === "#") {
    const code2 = name[1] === "x" || name[1] === "X" ? parseInt(name.slice(2), 16) : parseInt(name.slice(1), 10);
    if (code2 > 0 && code2 <= 1114111 && !(code2 >= 55296 && code2 <= 57343)) v = String.fromCodePoint(code2);
  } else v = ENTITIES[name.toLowerCase()];
  return v === void 0 ? null : { v, end: i + m[0].length };
}
var ESCAPABLE = /[\\`*_{}[\]()#+\-.!|<>~$]/;
var WORD = /[\p{L}\p{N}]/u;
function parseInline(src) {
  return attachTerms(inlineRaw(src.replace(/\s*\n\s*/g, " ")));
}
function inlineRaw(s) {
  const out = [];
  let text = "";
  const push = (n) => {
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
      let run2 = 1;
      while (s[i + run2] === "`") run2++;
      const fence = "`".repeat(run2);
      const end = s.indexOf(fence, i + run2);
      if (end > 0) {
        let v = s.slice(i + run2, end);
        if (v.length > 1 && v.startsWith(" ") && v.endsWith(" ")) v = v.slice(1, -1);
        push({ t: "code", v });
        i = end + run2;
        continue;
      }
      text += fence;
      i += run2;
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
        push({ t: "link", href: link.href, c: inlineRaw(link.label) });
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
function readMath(s, i) {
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
var CITE_KEY = /^@([\p{L}\p{N}_](?:[\p{L}\p{N}_:.#$%&+?<>~/-]*[\p{L}\p{N}_])?)(?:\s*,\s*(.*\S))?\s*$/u;
function readCites(s, open) {
  const close = s.indexOf("]", open);
  if (close < 0 || s[close + 1] === "(" || open === 0 && s[close + 1] === ":") return null;
  const nodes = [];
  for (const part of s.slice(open + 1, close).split(";")) {
    const m = CITE_KEY.exec(part.trim());
    if (!m) return null;
    nodes.push(m[2] ? { t: "cite", key: m[1], locator: m[2] } : { t: "cite", key: m[1] });
  }
  return { nodes, end: close + 1 };
}
function readLink(s, open) {
  let depth = 0;
  let close = -1;
  for (let j = open; j < s.length; j++) {
    if (s[j] === "\\") {
      j++;
      continue;
    }
    if (s[j] === "`") {
      const end2 = s.indexOf("`", j + 1);
      if (end2 > 0) j = end2;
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
function attrs(src) {
  const out = {};
  for (const m of src.matchAll(/([\w-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))/g)) {
    out[m[1].toLowerCase()] = m[2] ?? m[3] ?? m[4] ?? "";
  }
  return out;
}
function readTag(s, i) {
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
    if (stop > 0) return { node: { t: tag, c: inlineRaw(s.slice(end, stop)) }, end: stop + tag.length + 3 };
  }
  if (tag === "kbd" && !closing) {
    const stop = closeOf(s, end, tag);
    if (stop > 0) return { node: { t: "code", v: decodeEntities(s.slice(end, stop).replace(/<[^>]*>/g, "")) }, end: stop + 6 };
  }
  const as = tag === "b" ? "strong" : tag === "i" ? "em" : tag;
  if ((as === "strong" || as === "em") && !closing) {
    const stop = closeOf(s, end, tag);
    if (stop > 0) return { node: { t: as, c: inlineRaw(s.slice(end, stop)) }, end: stop + tag.length + 3 };
  }
  if (tag === "a" && !closing) {
    const stop = closeOf(s, end, tag);
    const href = attrs(m[3]).href;
    if (stop > 0 && href) return { node: { t: "link", href: decodeEntities(href), c: inlineRaw(s.slice(end, stop)) }, end: stop + 4 };
  }
  if ([...HTML_READ, ...HTML_TRANSPARENT, ...HTML_DROPPED].includes(tag) || /^h[1-6]$/.test(tag)) return { node: null, end };
  return null;
}
function closeOf(s, from, tag) {
  const re = new RegExp(`<(/?)${tag}\\b[^>]*>`, "gi");
  re.lastIndex = from;
  let depth = 1;
  for (let m = re.exec(s); m; m = re.exec(s)) {
    depth += m[1] ? -1 : 1;
    if (depth === 0) return m.index;
  }
  return -1;
}
function decodeEntities(s) {
  return s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, "&");
}
function readEmphasis(s, i) {
  const ch = s[i];
  const strong = s[i + 1] === ch;
  const delim = strong ? ch + ch : ch;
  const start = i + delim.length;
  if (!s[start] || /\s/.test(s[start])) return null;
  if (ch === "_" && i > 0 && WORD.test(s[i - 1])) return null;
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
      if (!strong && s[j + 1] === ch) {
        j++;
        continue;
      }
      if (ch === "_" && j + delim.length < s.length && WORD.test(s[j + delim.length])) continue;
      const inner = inlineRaw(s.slice(start, j));
      return { node: strong ? { t: "strong", c: inner } : { t: "em", c: inner }, end: j + delim.length };
    }
  }
  return null;
}
function attachTerms(raw) {
  const out = [];
  for (const n of raw) {
    if (n.t !== "fnref") {
      if (n.t === "em" || n.t === "strong" || n.t === "link" || n.t === "sup" || n.t === "sub") out.push({ ...n, c: attachTerms(n.c) });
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
function splitTermWords(text, id) {
  const m = /((?:[\p{L}\p{N}][\p{L}\p{N}'’-]*\s+){0,3}[\p{L}\p{N}][\p{L}\p{N}'’-]*)$/u.exec(text);
  if (!m) return { before: text, words: "" };
  const words = m[1].split(/\s+/);
  const key = id.toLowerCase().replace(/[^a-z0-9]/g, "");
  const matches = (ws) => {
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
  const tail = new RegExp(`(${words.slice(-take).map(escapeRe).join("\\s+")})$`, "u").exec(text);
  const chosen = tail ? tail[1] : words[words.length - 1];
  return { before: text.slice(0, text.length - chosen.length), words: chosen };
}
function escapeRe(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
var FENCE = /^(\s*)(`{3,}|~{3,})(.*)$/;
var LIST_ITEM = /^(\s*)([-*+]|\d+[.)])\s+(.*)$/;
var TABLE_RULE = /^\s*\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)*\|?\s*$/;
var DD_OPEN = /^<!--\s*dd:(figure|code)\s+(\S+)(.*?)\s*-->$/;
var DD_DATA = /^<!--\s*dd:data\s+(\S+)(.*?)\s*-->$/;
var COLON_FENCE = /^(:{3,})\s*(\S+)\s*(.*)$/;
var DD_TABS = /^<!--\s*dd:tabs\s*-->$/;
var DD_TABS_END = /^<!--\s*\/dd:tabs\s*-->$/;
var DD_WIDE = /^<!--\s*dd:wide\s*-->$/;
var DD_WIDE_END = /^<!--\s*\/dd:wide\s*-->$/;
var ALERT_OPEN = /^>\s?\[!([A-Za-z]+)\]\s*$/;
function alertKind(line2) {
  const m = ALERT_OPEN.exec(line2.trim());
  const k = m?.[1].toLowerCase();
  return k && ALERT_KINDS.includes(k) ? k : null;
}
function fenceInfo(info) {
  const t = info.trim();
  const lang = /^[^\s{]+/.exec(t)?.[0] ?? "";
  const rest = t.slice(lang.length);
  const title = /\btitle\s*=\s*(?:"([^"]*)"|'([^']*)')/.exec(rest);
  const out = { lang };
  if (title) out.title = title[1] ?? title[2];
  const ranges = /\{([\d\s,-]+)\}/.exec(rest.replace(/\btitle\s*=\s*(?:"[^"]*"|'[^']*')/, ""));
  if (ranges) {
    const hl = /* @__PURE__ */ new Set();
    for (const part of ranges[1].split(",")) {
      const m = /^\s*(\d+)\s*(?:-\s*(\d+))?\s*$/.exec(part);
      if (!m) continue;
      const a = Number(m[1]);
      const b = m[2] ? Number(m[2]) : a;
      for (let n = Math.min(a, b); n <= Math.max(a, b) && n - a < 1e4; n++) hl.add(n);
    }
    if (hl.size) out.hl = [...hl].sort((x, y) => x - y);
  }
  return out;
}
function tabsEnd(lines, from) {
  let j = from;
  while (j < lines.length && !DD_TABS_END.test(lines[j].trim())) {
    const f = FENCE.exec(lines[j]);
    j = f ? fenceEnd(lines, j + 1, f[2]) + 1 : j + 1;
  }
  return j;
}
function fenceOf(line2) {
  const m = FENCE.exec(line2);
  return m ? m[2] : null;
}
function fenceEnd(lines, from, fence) {
  for (let j = from; j < lines.length; j++) {
    const t = lines[j].trim();
    if (t.startsWith(fence[0].repeat(fence.length)) && /^[`~]+$/.test(t)) return j;
  }
  return lines.length;
}
function parseBlocks(lines) {
  const out = [];
  let para = [];
  const flush = () => {
    if (para.length) out.push({ t: "p", c: parseInline(para.join("\n").replace(/^ {1,3}/, "")) });
    para = [];
  };
  let i = 0;
  while (i < lines.length) {
    const line2 = lines[i];
    const t = line2.trim();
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
    const fence = FENCE.exec(line2);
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
      if (dd[1] === "figure") out.push({ t: "figure", id: dd[2], fallback, .../(^|\s)wide(\s|$)/.test(dd[3]) ? { wide: true } : {} });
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
      out.push({ t: "figure", id: fid, fallback: parseBlocks(lines.slice(i + 1, end)), ...flags.includes("wide") ? { wide: true } : {} });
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
      const rows = [];
      let j = i + 2;
      while (j < lines.length && lines[j].trim().startsWith("|")) rows.push(cells(lines[j].trim())), j++;
      out.push({
        t: "table",
        head: head.map(parseInline),
        align,
        rows: rows.map((r) => head.map((_, k) => parseInline(r[k] ?? "")))
      });
      i = j;
      continue;
    }
    const item = LIST_ITEM.exec(line2);
    if (item && (para.length === 0 || !/\d/.test(item[2]) || /^1[.)]$/.test(item[2]))) {
      flush();
      const ordered = /\d/.test(item[2]);
      const items = [];
      let j = i;
      while (j < lines.length) {
        const m = LIST_ITEM.exec(lines[j]);
        if (m && /\d/.test(m[2]) === ordered) {
          items.push(m[3]);
          j++;
          continue;
        }
        const lt = lines[j].trim();
        if (lt && !FENCE.test(lines[j]) && !lt.startsWith("<!--")) {
          items[items.length - 1] += "\n" + lt;
          j++;
          continue;
        }
        if (!lt && LIST_ITEM.test(lines[j + 1] ?? "") && /\d/.test(LIST_ITEM.exec(lines[j + 1])[2]) === ordered) {
          j++;
          continue;
        }
        break;
      }
      out.push({ t: "list", ordered, items: items.map(parseInline) });
      i = j;
      continue;
    }
    para.push(line2);
    i++;
  }
  flush();
  return out;
}
function cells(row) {
  let r = row.trim();
  if (r.startsWith("|")) r = r.slice(1);
  if (r.endsWith("|") && !r.endsWith("\\|")) r = r.slice(0, -1);
  const out = [];
  let cur = "";
  let code2 = false;
  for (let i = 0; i < r.length; i++) {
    const ch = r[i];
    if (ch === "\\" && r[i + 1] === "|") {
      cur += "|";
      i++;
      continue;
    }
    if (ch === "`") code2 = !code2;
    if (ch === "|" && !code2) {
      out.push(cur.trim());
      cur = "";
      continue;
    }
    cur += ch;
  }
  out.push(cur.trim());
  return out;
}

// src/parse/ids.ts
function slug(s) {
  const base = s.toLowerCase().replace(/[`*_[\]()]/g, "").replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-+|-+$/g, "");
  if (base.length <= 48) return base || "section";
  const cut = base.slice(0, 48);
  return cut.slice(0, cut.lastIndexOf("-") > 24 ? cut.lastIndexOf("-") : 48);
}
function uniqueId(id, taken) {
  let out = id;
  for (let n = 2; taken.has(out); n++) out = `${id}-${n}`;
  taken.add(out);
  return out;
}

// src/parse/tree.ts
var LEVEL = /^L(\d+)$/i;
var LEGEND = /(?:Layers|Levels):\s*(.*)$/i;
var FOOTNOTE = /^\[\^([^\]]+)\]:\s*(.*)$/;
var COLON = /^(:{3,})\s*(\S+)\s*(.*)$/;
var SUMMARY = /^<summary>(.*)<\/summary>$/;
function line(raw, n) {
  return { kind: "line", text: raw, raw, line: n + 1, depth: 0 };
}
function dequote(text) {
  return text.replace(/^\s*>\s?/, "");
}
function quoteCount(raw) {
  const m = /^(?:\s*>)*/.exec(raw);
  return m ? (m[0].match(/>/g) ?? []).length : 0;
}
function isBlank(n) {
  return n.kind === "line" && n.text.trim() === "";
}
function buildTree(src) {
  const lines = src.replace(/\r\n?/g, "\n").split("\n");
  const all = lines.map(line);
  const meta = {};
  let front = null;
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
  const footnotes = [];
  const body = [];
  const texts = lines;
  let ruleAt = -1;
  let seenSection = false;
  let inBlock = false;
  const colons = [];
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
      const def = { id: fn[1], text: fn[2], lines: [all[i]] };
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
  let title = null;
  const pre = [];
  const raw = [];
  let inFence = null;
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
  let legend = null;
  const firstText = pre.findIndex((l) => l.text.trim() !== "");
  if (firstText >= 0 && /Layers:|Levels:|\s·\s/.test(pre[firstText].text)) {
    legend = pre[firstText];
    pre.splice(firstText, 1);
  }
  const levels = layerNames(meta, legend?.text ?? null, front);
  const ids = /* @__PURE__ */ new Set(["intro"]);
  const sections = raw.map((r) => ({
    id: uniqueId(slug(r.heading), ids),
    heading: r.heading,
    line: r.line,
    body: region(r.lines, 0, levels)
  }));
  return { lines, front, meta, title, legend, levels, head: region(pre, 0, levels), sections, rule, trailer, footnotes };
}
function plainBlockAt(lines, i) {
  let j = i + 1;
  while (j < lines.length && !lines[j].trim()) j++;
  if (!SUMMARY.test(lines[j]?.trim() ?? "")) return false;
  j++;
  while (j < lines.length && !lines[j].trim()) j++;
  const t = lines[j]?.trim() ?? "";
  return t !== "</details>" && !t.startsWith(">");
}
function levelsFromLegend(legend) {
  const m = LEGEND.exec(legend);
  if (!m) return null;
  const names = m[1].split("\xB7").map((p) => p.trim().replace(/^L\d+\s+/i, "")).filter(Boolean).map((p) => p[0].toUpperCase() + p.slice(1));
  return names.length ? names : null;
}
function layerNames(meta, legend, front) {
  const fromLegend = legend ? levelsFromLegend(legend) : null;
  if (fromLegend) return fromLegend;
  const custom = front?.flatMap((l) => /^\s*-\s*name\s*:\s*(.+)$/.exec(l.text)?.[1].trim() ?? []) ?? [];
  if (custom.length) return custom;
  const model = typeof meta.layers === "string" ? meta.layers : "explain";
  return [...STARTER_MODELS[model] ?? STARTER_MODELS.explain];
}
function nameKey(s) {
  return s.toLowerCase().replace(/[\s_-]+/g, " ").trim();
}
function region(lines, depth, levels) {
  const out = [];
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
        let end = j + 1;
        while (end < lines.length && texts[end].trim() !== "</details>") {
          const f = fenceOf(texts[end]);
          end = f ? fenceEnd(texts, end + 1, f) + 1 : end + 1;
        }
        end = Math.min(end, lines.length);
        const first = lines.slice(j + 1, end).find((x) => x.text.trim());
        const quoted2 = !first || /^\s*>/.test(first.text);
        const inner = lines.slice(j + 1, end).map((x) => quoted2 ? { ...x, text: dequote(x.text), depth: depth + 1 } : { ...x, depth });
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
          quoted: quoted2,
          colons: 0,
          body: region(inner, quoted2 ? depth + 1 : depth, levels)
        });
        i = end;
        continue;
      }
    }
    const colon = COLON.exec(t);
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
        body: region(lines.slice(i + 1, end), depth, levels)
      });
      i = end;
      continue;
    }
    out.push(l);
  }
  return out;
}
function levelOf(handle, levels) {
  const m = LEVEL.exec(handle);
  if (m) return Number(m[1]);
  const at = levels.findIndex((n) => nameKey(n) === nameKey(handle));
  return at >= 0 ? at + 1 : null;
}
function layerBodies(nodes) {
  const out = [{ level: 1, fold: null, body: nodes }];
  const walk = (ns) => {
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
function ownLines(nodes) {
  return nodes.filter((n) => n.kind === "line");
}
function folds(nodes) {
  return nodes.filter((n) => n.kind === "fold");
}
function* walkTree(nodes, parent = null) {
  for (const n of nodes) {
    yield { node: n, parent };
    if (n.kind === "fold") yield* walkTree(n.body, n);
  }
}
function markFences(lines, unclosed) {
  const out = [];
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

// src/parse/syntax.ts
var DimensionalSyntaxError = class extends Error {
  constructor(diagnostics) {
    const first = diagnostics[0];
    const more = diagnostics.length > 1 ? ` (and ${diagnostics.length - 1} more)` : "";
    super(first ? `line ${first.line}: ${first.message}${more}` : "invalid dimensional document");
    this.name = "DimensionalSyntaxError";
    this.diagnostics = diagnostics;
  }
};
var DROPPED_TAG = new RegExp(`<(${HTML_DROPPED.join("|")})\\b[^>]*>`, "i");
var HTML_BLOCK = new RegExp(
  `^<(?!/?(${["details", "summary", "h[1-6]", ...HTML_READ, ...HTML_TRANSPARENT, ...HTML_DROPPED].join("|")})\\b|!--)[a-z][\\w-]*\\b[^>]*>`,
  "i"
);
var STRUCTURE_TAG = /<\/?(details|summary)\b/i;
function checkSyntax(doc) {
  const out = [];
  let section;
  const report = (severity, rule, line2, message) => out.push({ rule, severity, message, line: line2, ...section ? { section } : {} });
  const plain = doc.meta.blocks === "plain";
  const checkRegion = (nodes, layer, fold4) => {
    const lines = ownLines(nodes);
    let quoteRun = false;
    let lastQuote = -2;
    let lastAlert = -2;
    const figures2 = [];
    for (const { l, code: code2 } of markFences(
      lines,
      (open) => report("error", "unclosed", open.line, "This code fence never closes, so everything after it is code.")
    )) {
      const frame = fold4?.form === "details" && (l.line === fold4.summaryLine + 1 || l.line === (fold4.closeLine ?? 0) - 1);
      if (!frame && l.depth > 0) {
        const q = quoteCount(l.raw);
        const blank2 = l.raw.replace(/[\s>]/g, "") === "";
        if (q < l.depth && !blank2) {
          if (!quoteRun) report("error", "quote-depth", l.line, `Expected ${l.depth} \`>\` before this line, found ${q}. Every line inside a block carries one \`>\` per block around it.`);
          quoteRun = true;
        } else {
          if (q < l.depth && blank2)
            report("warning", "quote-depth", l.line, `This blank line has ${q} \`>\`; at this depth it needs ${l.depth}, or the quote breaks in two.`);
          quoteRun = false;
        }
      }
      if (code2) continue;
      const t = l.text.trim();
      if (!t) continue;
      const prose = t.replace(/(`+)[\s\S]*?\1/g, "``");
      if (/^>/.test(t)) {
      } else if (STRUCTURE_TAG.test(prose) && !/^<details>$|^<\/details>$/.test(t))
        report("error", "tags", l.line, "`<details>`, `<summary>\u2026</summary>` and `</details>` each go on a line of their own, and a `<details>` needs its summary on the next line.");
      else if (t === "</details>") report("error", "tags", l.line, "This `</details>` closes nothing.");
      else if (t === "<details>") report("error", "tags", l.line, "This `<details>` has no `<summary>` after it, so it isn't read as a block.");
      const fig = /^(:{3,})\s*figure\b/.exec(t);
      if (fig) figures2.push(fig[1].length);
      else if (/^:{3,}\s*$/.test(t) && figures2[figures2.length - 1] === t.trim().length) figures2.pop();
      else if (/^:{3,}\s*$/.test(t)) report("error", "unclosed", l.line, "This fence closes nothing. A fence nested in another needs fewer colons than the one around it.");
      if (layer > 1 && /^ {0,3}#{1,6}(\s|$)/.test(l.text)) report("error", "heading-in-block", l.line, "No headings inside a block; headings belong to the section's first layer.");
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
            plain ? "A blockquote isn't read; its `>` shows as text. Quote in running text instead." : layer > 1 ? "A blockquote inside a block reads as another block. Quote in running text instead." : "A blockquote reads as a layer; quote in running text instead."
          );
        lastQuote = l.line;
      }
      const block = HTML_BLOCK.exec(prose);
      const dropped = DROPPED_TAG.exec(prose);
      if (block) report("warning", "unsupported", l.line, `\`${block[0]}\` isn't read; it shows as text.`);
      else if (dropped) report("warning", "unsupported", l.line, `\`<${dropped[1]}>\` is dropped and only its text kept. Use Markdown emphasis, links or code instead.`);
      if (/^( {2,}|\t)([-*+]|\d+[.)])\s/.test(l.text)) report("warning", "unsupported", l.line, "Nested lists are flattened into their parent list.");
    }
    const kids = folds(nodes);
    for (const [i, f] of kids.entries()) {
      checkFold(f, layer, fold4);
      if (f.level === null && layer > 1) report("warning", "facet-placement", f.line, `The \`${f.handle}\` facet is inside a layer; facets belong to the section, after its layers.`);
      if (f.level === null && layer === 1 && kids.slice(i + 1).some((k) => k.level !== null))
        report("warning", "facet-placement", f.line, `The \`${f.handle}\` facet comes before the section's layers; facets go after them.`);
    }
    if (!fold4) {
      const ls = layerBodies(nodes).slice(1);
      const order = folds(nodes).filter((f) => f.level !== null && f.level > 1);
      let prev = 1;
      for (const f of order) {
        if (f.level < prev) report("error", "level-order", f.line, `${cap(name(f))} comes after ${name(order.find((o) => o.level === prev))}; layers go in the model's order.`);
        prev = Math.max(prev, f.level);
      }
      const seen = /* @__PURE__ */ new Set();
      let want = 2;
      for (const l of ls) {
        if (seen.has(l.level)) {
          report("error", "one-block", l.fold.line, `A second block for ${name(l.fold)}. A section has at most one block per layer.`);
          continue;
        }
        seen.add(l.level);
        if (l.level > want) report("error", "level-order", l.fold.line, `${cap(name(l.fold))} without ${levelName(want)} before it. Layers don't skip, though a section may stop early.`);
        want = l.level + 1;
      }
    }
  };
  const levelName = (n) => doc.levels[n - 1] ? `the ${doc.levels[n - 1]} layer` : `layer ${n}`;
  const name = (f) => LEVEL.test(f.handle) ? `an ${f.handle.toUpperCase()}` : `the ${doc.levels[f.level - 1] ?? f.handle} layer`;
  const cap = (s) => s[0].toUpperCase() + s.slice(1);
  const checkFold = (f, layer, parent) => {
    if (f.closeLine === null)
      report("error", "unclosed", f.line, f.form === "details" ? "This `<details>` never closes." : `This \`${":".repeat(f.colons)} ${f.handle}\` fence never closes.`);
    const named = doc.levels[(f.level ?? 0) - 1];
    if (f.form === "details") {
      const code2 = /^<code>([^<]*)<\/code>$/.exec(f.summary.trim());
      if (f.level === null && !code2)
        report("error", "handle", f.summaryLine, `\`${f.summary.trim()}\` names no layer (${doc.levels.slice(1).join(", ")}). A layer's summary is its name, \`<summary>${doc.levels[1] ?? "Explanation"}</summary>\`; a facet's is a word in \`<code>\`, \`<summary><code>code</code></summary>\`.`);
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
    if (f.body.every(isBlank)) report("warning", "empty-block", f.line, `This ${f.level ? named ?? `L${f.level}` : f.handle} block is empty.`);
    checkRegion(f.body, f.level ?? layer + 1, f);
  };
  const checkFrame = (f) => {
    if (f.closeLine === null || f.summaryLine === null) return;
    const after = doc.lines[f.summaryLine];
    const before = doc.lines[f.closeLine - 2];
    const atDepth = (s) => s !== void 0 && s.replace(/[\s>]/g, "") === "" && quoteCount(s) === f.depth;
    const bare2 = f.depth ? `a bare \`${Array(f.depth).fill(">").join(" ")}\`` : "empty";
    if (!atDepth(after))
      report("error", "blank-lines", f.summaryLine + 1, `The line after \`</summary>\` must be ${bare2}, or the content is swallowed into the HTML.`);
    if (!atDepth(before))
      report("error", "blank-lines", f.closeLine - 1, `The line before \`</details>\` must be ${bare2}.`);
    const content = ownLines(f.body).filter((l) => l.line > f.summaryLine + 1 && l.line < f.closeLine - 1);
    const firstLine = content.find((l) => l.text.trim());
    const lastLine = [...content].reverse().find((l) => l.text.trim());
    const spacer2 = (l) => !!l && /^<br\s*\/?>$/i.test(l.text.trim());
    if (f.quoted && firstLine && (!spacer2(firstLine) || !spacer2(lastLine) || content.filter((l) => l.text.trim()).length < 2))
      report("warning", "spacer", f.summaryLine + 1, "A block's content opens and closes with a quoted `<br>`, apart from the text by a quoted blank line.");
  };
  checkRegion(doc.head, 1, null);
  for (const s of doc.sections) {
    section = s.id;
    checkRegion(s.body, 1, null);
  }
  section = void 0;
  return out.sort((a, b) => a.line - b.line);
}
function syntaxErrors(ds) {
  return ds.filter((d) => d.severity === "error");
}

// src/parse/parse.ts
function parseDimensional(src, opts = {}) {
  const tree = buildTree(src);
  if (opts.strict || opts.onDiagnostic) {
    const ds = checkSyntax(tree);
    if (opts.onDiagnostic) for (const d of ds) opts.onDiagnostic(d);
    const errors = syntaxErrors(ds);
    if (opts.strict && errors.length) throw new DimensionalSyntaxError(errors);
  }
  const terms = {};
  for (const fn of tree.footnotes) terms[fn.id] = parseInline(fn.text);
  const legend = tree.legend ? tree.legend.text.trim() : null;
  const title = tree.title ? /^#\s+(.*)$/.exec(tree.title.text)[1].trim() : "";
  const sections = tree.sections.map((s) => parseSection(s.id, s.heading, s.body));
  const intro = tree.head.some((n) => n.kind === "fold" || n.text.trim()) ? parseSection("intro", "", tree.head) : null;
  const meta = tree.meta;
  const model = typeof meta.layers === "string" ? meta.layers : "explain";
  const deepest = Math.max(1, ...[intro, ...sections].map((s) => s?.layers.length ?? 1));
  const levels = tree.levels.slice(0, deepest);
  while (levels.length < deepest) levels.push(`L${levels.length + 1}`);
  const doc = {
    meta,
    title,
    legend,
    levels,
    model,
    intro,
    sections,
    terms,
    termHome: {},
    termLabel: {},
    sources: parseSources(tree.trailer.map((l) => l.text))
  };
  markTerms(doc);
  return doc;
}
function splitRef(args) {
  const m = /^(\S+)\s*(.*)$/.exec(args.trim());
  return m ? { ref: m[1], attrs: attrs(m[2]) } : { ref: "", attrs: {} };
}
function parseSection(id, heading, body) {
  const seen = /* @__PURE__ */ new Set();
  const layers = layerBodies(body).filter((l) => !seen.has(l.level) && seen.add(l.level)).map((l) => parseBlocks(ownLines(l.body).map((x) => x.text)));
  const facets = [];
  for (const { node } of walkTree(body)) {
    if (node.kind !== "fold" || node.level !== null) continue;
    const blocks = parseBlocks(ownLines(node.body).map((l) => l.text));
    if (node.args) blocks.unshift({ t: "snippet", ...splitRef(node.args), fallback: [] });
    facets.push({ name: node.handle, blocks });
  }
  return { id, heading, layers, facets };
}
function parseSources(lines) {
  const groups = readSources(lines);
  assignKeys(groups);
  return groups;
}
function readSources(lines) {
  const groups = [];
  let title = null;
  let chunk = [];
  const ids = /* @__PURE__ */ new Set();
  const flush = () => {
    const items = [];
    for (const b of parseBlocks(chunk)) if (b.t === "list") items.push(...b.items);
    if (items.length) {
      const t = title ?? "Sources";
      const named = items.map(namedKey);
      groups.push({ id: uniqueId(`sources-${slug(t)}`, ids), title: t, items: named.map((n) => n.item), keys: named.map((n) => n.key) });
    }
    chunk = [];
  };
  for (const line2 of lines) {
    const t = line2.trim();
    if (t.endsWith(":") && !/^([-*+]|\d+[.)])\s/.test(t)) {
      flush();
      title = t.slice(0, -1).replace(/^\*+|\*+$/g, "").trim();
      continue;
    }
    chunk.push(line2);
  }
  flush();
  return groups;
}
function namedKey(item) {
  const [first, next, ...rest] = item;
  if (first?.t !== "cite") return { item, key: null };
  if (!next) return { item: [], key: first.key };
  const tail = next.t === "text" ? [{ ...next, v: next.v.replace(/^[\s:]+/, "") }, ...rest] : [next, ...rest];
  return { item: tail.filter((n) => !(n.t === "text" && !n.v)), key: first.key };
}
function assignKeys(groups) {
  const { derived } = sourceKeyTable(groups);
  for (const g of groups) g.keys = g.keys.map((k, i) => k ?? derived.get(g.items[i]) ?? null);
}
function sourceKeyTable(groups) {
  const named = /* @__PURE__ */ new Set();
  const twice = /* @__PURE__ */ new Set();
  for (const g of groups) for (const k of g.keys) if (k) (named.has(k) ? twice : named).add(k);
  const count = /* @__PURE__ */ new Map();
  const guess = /* @__PURE__ */ new Map();
  for (const g of groups)
    g.items.forEach((it, i) => {
      if (g.keys[i]) return;
      const k = sourceKey(it);
      if (!k) return;
      guess.set(it, k);
      count.set(k, (count.get(k) ?? 0) + 1);
    });
  const derived = /* @__PURE__ */ new Map();
  const ambiguous = /* @__PURE__ */ new Set();
  for (const [it, k] of guess) {
    if ((count.get(k) ?? 0) > 1) ambiguous.add(k);
    else if (!named.has(k)) derived.set(it, k);
  }
  return { derived, ambiguous, twice };
}
function eachInline(blocks, fn) {
  const walk = (c) => {
    for (const n of c) {
      fn(n);
      if ("c" in n) walk(n.c);
    }
  };
  for (const b of blocks) {
    if (b.t === "p" || b.t === "h") walk(b.c);
    else if (b.t === "list") b.items.forEach(walk);
    else if (b.t === "table") [b.head, ...b.rows].forEach((r) => r.forEach(walk));
    else if (innerBlocks(b)) eachInline(innerBlocks(b), fn);
  }
}
function markTerms(doc) {
  const all = [doc.intro, ...doc.sections].filter((s) => s !== null);
  for (const s of all) {
    for (const layer of s.layers) {
      eachInline(layer, (n) => {
        if (n.t !== "term" || doc.termHome[n.id]) return;
        doc.termHome[n.id] = s.id;
        const label = inlineText(n.c).trim();
        if (label) doc.termLabel[n.id] = label[0].toUpperCase() + label.slice(1);
      });
    }
  }
  for (const s of all) {
    for (const layer of s.layers) {
      const seen = /* @__PURE__ */ new Set();
      eachInline(layer, (n) => {
        if (n.t !== "term" || doc.termHome[n.id] !== s.id || seen.has(n.id)) return;
        seen.add(n.id);
        n.first = true;
      });
    }
  }
  for (const id of Object.keys(doc.terms)) doc.termLabel[id] ??= id;
}

// src/tools/extract.ts
function parseCodeRef(ref, attrs2 = {}) {
  const hash = ref.indexOf("#");
  const file = hash < 0 ? ref : ref.slice(0, hash);
  const anchor = hash < 0 ? "" : ref.slice(hash + 1);
  const out = { file };
  const range = /^L(\d+)(?:-L?(\d+))?$/.exec(anchor);
  if (range) out.lines = [Number(range[1]), Number(range[2] ?? range[1])];
  else if (anchor) out.symbol = anchor;
  if (attrs2.through) out.through = attrs2.through;
  if (attrs2.from) out.from = attrs2.from;
  if (attrs2.to) out.to = attrs2.to;
  return out;
}
var LANGS = {
  ts: "ts",
  tsx: "tsx",
  mts: "ts",
  cts: "ts",
  js: "js",
  jsx: "jsx",
  mjs: "js",
  cjs: "js",
  py: "python",
  rs: "rust",
  go: "go",
  rb: "ruby",
  java: "java",
  kt: "kotlin",
  swift: "swift",
  c: "c",
  h: "c",
  cpp: "cpp",
  cc: "cpp",
  hpp: "cpp",
  cs: "csharp",
  php: "php",
  sh: "sh",
  bash: "bash",
  zsh: "zsh",
  css: "css",
  scss: "scss",
  html: "html",
  vue: "vue",
  svelte: "svelte",
  json: "json",
  yaml: "yaml",
  yml: "yaml",
  toml: "toml",
  sql: "sql",
  md: "markdown",
  graphql: "graphql"
};
function languageOf(path) {
  const ext = /\.([\w]+)$/.exec(path)?.[1]?.toLowerCase() ?? "";
  return LANGS[ext] ?? ext;
}
var escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
function definitionLine(lines, symbol) {
  const name = escape(symbol);
  const patterns = [
    new RegExp(`^(async\\s+)?def\\s+${name}\\b`),
    new RegExp(`^class\\s+${name}\\b`),
    new RegExp(`^${name}\\s*(:[^=]*)?=`),
    new RegExp(`^(export\\s+)?(default\\s+)?(async\\s+)?function\\*?\\s+${name}\\b`),
    new RegExp(`^(export\\s+)?(declare\\s+)?(abstract\\s+)?(const|let|var|interface|type|class|enum)\\s+${name}\\b`),
    new RegExp(`^(pub(\\([^)]*\\))?\\s+)?(async\\s+)?(fn|struct|enum|trait|type|const|static)\\s+${name}\\b`),
    new RegExp(`^func\\s+(\\([^)]*\\)\\s*)?${name}\\b`)
  ];
  return lines.findIndex((l) => patterns.some((p) => p.test(l)));
}
var isComment = (l) => /^\s*(#(?!!)|\/\/|\/\*|\*)/.test(l);
var isDecorator = (l) => /^@/.test(l) || /^#\[/.test(l);
function depthDelta(line2) {
  let d = 0;
  let quote2 = null;
  for (let i = 0; i < line2.length; i++) {
    const ch = line2[i];
    if (quote2) {
      if (ch === "\\") i++;
      else if (ch === quote2) quote2 = null;
      continue;
    }
    if (ch === "#" || ch === "/" && line2[i + 1] === "/") break;
    if (ch === '"' || ch === "'" || ch === "`") quote2 = ch;
    else if ("([{".includes(ch)) d++;
    else if (")]}".includes(ch)) d--;
  }
  return d;
}
function definitionRange(lines, start) {
  let first = start;
  while (first > 0 && (isComment(lines[first - 1]) || isDecorator(lines[first - 1]))) first--;
  let depth = 0;
  let last = start;
  let inDocstring = false;
  for (let i = start; i < lines.length; i++) {
    const line2 = lines[i];
    if (i > start && depth <= 0 && !inDocstring && line2.trim() !== "" && !/^\s/.test(line2)) {
      if (!/^[)\]}]/.test(line2)) break;
    }
    const triples = (line2.match(/"""|'''/g) ?? []).length;
    if (inDocstring) {
      if (triples % 2 === 1) inDocstring = false;
    } else {
      if (triples % 2 === 1) inDocstring = true;
      else depth += depthDelta(line2);
    }
    if (line2.trim() !== "") last = i;
  }
  return [first, last];
}
function dedent(lines) {
  const indents = lines.filter((l) => l.trim()).map((l) => /^[ \t]*/.exec(l)[0].length);
  const cut = indents.length ? Math.min(...indents) : 0;
  return lines.map((l) => l.slice(Math.min(cut, l.length)));
}
function extractSnippet(source, ref) {
  const lines = source.replace(/\r\n?/g, "\n").replace(/\n$/, "").split("\n");
  let first;
  let last;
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
    const i = lines.findIndex((l, n) => n >= first && n <= last && l.includes(ref.from));
    if (i < 0) return { ok: false, reason: `\`from="${ref.from}"\` isn't in the quote` };
    first = i;
  }
  if (ref.to) {
    const i = lines.findIndex((l, n) => n >= first && n <= last && l.includes(ref.to));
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
      lang: languageOf(ref.file)
    }
  };
}
function fenceSnippet(s) {
  const longest = Math.max(0, ...(s.code.match(/`+/g) ?? []).map((r) => r.length));
  const fence = "`".repeat(Math.max(3, longest + 1));
  return [fence + s.lang, ...s.code.split("\n"), fence];
}
function quote(read2, ref, attrs2 = {}) {
  const r = parseCodeRef(ref, attrs2);
  if (!r.file) return { ok: false, reason: "the binding names no file" };
  const text = read2(r.file);
  if (text === null) return { ok: false, reason: `no file ${r.file}` };
  return extractSnippet(text, r);
}

// src/tools/refresh.ts
var OPEN = /^<!--\s*dd:code\s+(\S+)(.*?)\s*-->$/;
var CLOSE = /^<!--\s*\/dd:code\s*-->$/;
function bare(raw) {
  return raw.replace(/^(\s*>\s?)+/, "");
}
function unquote(raw, q) {
  let s = raw;
  for (let k = 0; k < q; k++) s = s.replace(/^\s*>\s?/, "");
  return s;
}
function quoted(text, q) {
  if (q === 0) return text;
  return text.trim() === "" ? Array(q).fill(">").join(" ") : "> ".repeat(q) + text;
}
function refreshSnippets(src, read2) {
  const crlf = /\r\n/.test(src);
  const lines = src.replace(/\r\n?/g, "\n").split("\n");
  const bares = lines.map(bare);
  const out = [];
  const bindings = [];
  const diagnostics = [];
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
    const r = quote(read2, ref, attrs(open[2]));
    if (!r.ok) {
      diagnostics.push({ rule: "binding", severity: "error", line: i + 1, message: `\`${ref}\`: ${r.reason}.` });
      bindings.push({ line: i + 1, ref, status: "failed", reason: r.reason });
      out.push(...lines.slice(i, close + 1));
      i = close;
      continue;
    }
    const fresh = fenceSnippet(r.snippet);
    const old = lines.slice(i + 1, close).map((l) => unquote(l, q));
    const same = old.length === fresh.length && old.every((l, k) => l.trimEnd() === fresh[k].trimEnd());
    bindings.push(same ? { line: i + 1, ref, status: "current" } : { line: i + 1, ref, status: "updated", before: old, after: fresh });
    out.push(lines[i], ...same ? lines.slice(i + 1, close) : fresh.map((l) => quoted(l, q)), lines[close]);
    i = close;
  }
  const text = out.join("\n");
  return { text: crlf ? text.replace(/\n/g, "\r\n") : text, bindings, diagnostics };
}

// src/tools/format.ts
function formatDimensional(src, opts = {}) {
  const crlf = /\r\n/.test(src);
  const tree = buildTree(src);
  const diagnostics = [];
  const out = [];
  const declared = tree.meta.blocks === "plain" ? "plain" : "quoted";
  const blocks = opts.blocks ?? declared;
  const ctx = { opts, diagnostics, levels: tree.levels, plain: blocks === "plain" };
  for (const text2 of frontMatter(tree.front?.map((l) => l.text) ?? null, opts.blocks && opts.blocks !== tree.meta.blocks ? opts.blocks : null))
    out.push({ text: text2, q: 0 });
  const head = [];
  if (tree.title) head.push({ text: tree.title.text, q: 0 });
  if (tree.legend) pushBlock(head, [{ text: modernLegend(tree.legend.text), q: 0 }]);
  pushBlock(head, region2(tree.head, 0, ctx));
  pushBlock(out, head);
  for (const s of tree.sections) {
    const body = [{ text: tree.lines[s.line - 1], q: 0 }];
    pushBlock(body, region2(s.body, 0, ctx));
    pushBlock(out, body);
  }
  if (tree.rule) {
    const tail = [{ text: tree.rule.text, q: 0 }];
    pushBlock(tail, trim(tree.trailer.map((l) => ({ text: l.text, q: 0 }))));
    pushBlock(out, tail);
  }
  if (tree.footnotes.length) pushBlock(out, tree.footnotes.flatMap((f) => f.lines.map((l) => ({ text: l.text, q: 0 }))));
  const text = out.map((l) => quoted(l.text, l.q)).join("\n") + "\n";
  return { text: crlf ? text.replace(/\n/g, "\r\n") : text, diagnostics };
}
function frontMatter(lines, style) {
  if (!style || style === "quoted" && !lines) return lines ?? [];
  const own = (lines ?? ["---", "---"]).filter((l) => !/^blocks\s*:/.test(l));
  return style === "plain" ? [...own.slice(0, -1), "blocks: plain", own[own.length - 1]] : own;
}
function modernLegend(legend) {
  return legend.replace(
    /Levels:\s*(.*)$/i,
    (_, list) => "Layers: " + list.split("\xB7").map((p) => p.trim().replace(/^L\d+\s+/i, "")).filter(Boolean).join(" \xB7 ")
  );
}
var blank = (l) => l.text.trim() === "";
var spacer = (l) => /^<br\s*\/?>$/i.test(l.text.trim());
function pushBlock(out, lines) {
  if (!lines.length) return;
  if (out.length && !blank(out[out.length - 1])) out.push({ text: "", q: lines[0].q });
  out.push(...lines);
}
function trim(lines, spacers = false) {
  let a = 0;
  let b = lines.length;
  const edge = (l) => blank(l) || spacers && spacer(l);
  while (a < b && edge(lines[a])) a++;
  while (b > a && edge(lines[b - 1])) b--;
  return lines.slice(a, b);
}
function region2(nodes, q, ctx, spacers = false) {
  const out = [];
  let run2 = [];
  const flush = () => {
    const lines = figures(run2).map((text) => ({ text, q }));
    let a = 0;
    if (out.length && blank(out[out.length - 1])) while (a < lines.length && blank(lines[a])) a++;
    out.push(...lines.slice(a));
    run2 = [];
  };
  for (const n of nodes) {
    if (n.kind === "line") {
      run2.push(n);
      continue;
    }
    flush();
    const trimmed = trim(out);
    out.length = 0;
    out.push(...trimmed);
    for (const f of n.level !== null ? hoist(n) : [n]) {
      pushBlock(out, fold2(f, q, ctx));
      out.push({ text: "", q });
    }
  }
  flush();
  return trim(out, spacers);
}
function figures(lines) {
  const texts = lines.map((l) => l.text);
  const out = [];
  const open = [];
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
function hoist(f) {
  const nested = f.body.filter((n) => n.kind === "fold" && n.level !== null);
  if (!nested.length) return [f];
  return [{ ...f, body: f.body.filter((n) => !nested.includes(n)) }, ...nested.flatMap(hoist)];
}
function fold2(f, q, ctx) {
  const { opts, diagnostics } = ctx;
  const cq = ctx.plain ? q : q + 1;
  const summary = f.level !== null ? `<summary>${ctx.levels[f.level - 1] ?? `L${f.level}`}</summary>` : `<summary><code>${f.handle}</code></summary>`;
  const inner = [];
  if (f.level === null && f.args) {
    const { ref, attrs: attrs2 } = splitRef(f.args);
    const rest = f.args.trim().slice(ref.length).trim();
    inner.push({ text: `<!-- dd:code ${ref}${rest ? " " + rest : ""} -->`, q: cq });
    if (opts.read) {
      const r = quote(opts.read, ref, attrs2);
      if (r.ok) inner.push(...fenceSnippet(r.snippet).map((text) => ({ text, q: cq })));
      else diagnostics.push({ rule: "binding", severity: "error", line: f.line, message: `\`${ref}\`: ${r.reason}.` });
    } else {
      diagnostics.push({ rule: "binding", severity: "warning", line: f.line, message: `\`${ref}\` was left empty; give a repo root to fill it.` });
    }
    inner.push({ text: "<!-- /dd:code -->", q: cq });
  }
  pushBlock(inner, region2(f.body, cq, ctx, true));
  let content;
  if (ctx.plain) content = inner;
  else {
    content = [{ text: "<br>", q: cq }];
    if (inner.length) content.push({ text: "", q: cq }, ...inner, { text: "", q: cq }, { text: "<br>", q: cq });
  }
  return [
    { text: "<details>", q },
    { text: summary, q },
    { text: "", q },
    ...content.length ? [...content, { text: "", q }] : [],
    { text: "</details>", q }
  ];
}

// src/collection.ts
function pageIdOf(file) {
  return (file.split("/").pop() ?? file).replace(/\.(md|markdown)$/i, "");
}
function isManifestGroup(e) {
  return Array.isArray(e.pages);
}
function flattenManifest(entries, dir = "", outer = []) {
  const out = [];
  for (const e of entries) {
    if (isManifestGroup(e)) {
      out.push(...flattenManifest(e.pages, e.dir ? joinPath(dir, e.dir) : dir, [...outer, e.group]));
      continue;
    }
    const own = e.group === void 0 ? [] : typeof e.group === "string" ? [e.group] : e.group;
    const group = [...outer, ...own];
    const { group: _, ...rest } = e;
    out.push({ ...rest, file: dir ? joinPath(dir, e.file) : e.file, ...group.length ? { group } : {} });
  }
  return out;
}
function joinPath(dir, path) {
  const out = [];
  for (const part of `${dir}/${path}`.split("/")) {
    if (!part || part === ".") continue;
    if (part === "..") out.pop();
    else out.push(part);
  }
  return out.join("/");
}

// src/tools/init.ts
function isDimensional(src) {
  const tree = buildTree(src);
  if (tree.meta.dimensional !== void 0 || tree.meta.layers !== void 0) return true;
  return [tree.head, ...tree.sections.map((s) => s.body)].some((body) => {
    for (const { node } of walkTree(body)) if (node.kind === "fold" && node.level !== null && node.level > 1) return true;
    return false;
  });
}
var FRONT = /^---\r?\n[\s\S]*?\n---\r?\n/;
var H1_TAG = /^[ \t]*<h1\b[^>]*>(.*?)<\/h1>[ \t]*$/i;
function initDimensional(src, opts = {}) {
  const model = opts.layers ?? "explain";
  const names = STARTER_MODELS[model];
  if (!names) throw new Error(`\`${model}\` isn't a starter model (${Object.keys(STARTER_MODELS).join(", ")}).`);
  const eol = /\r\n/.test(src) ? "\r\n" : "\n";
  let out = src.replace(/\r\n?/g, "\n");
  const want = ["dimensional: 0.5", `layers: ${model}`, ...opts.blocks === "plain" ? ["blocks: plain"] : []];
  const front = FRONT.exec(out);
  if (!front) out = `---
${want.join("\n")}
---

${out.replace(/^\s+/, "")}`;
  else {
    const has = (key) => new RegExp(`^${key}\\s*:`, "m").test(front[0]);
    const missing = want.filter((l) => !has(l.split(":")[0]));
    if (missing.length) out = out.replace(/^---\n/, `---
${missing.join("\n")}
`);
  }
  let tree = buildTree(out);
  let lines = out.split("\n");
  if (!tree.title) {
    const at = (tree.front?.length ?? 0) + lines.slice(tree.front?.length ?? 0).findIndex((l) => H1_TAG.test(l));
    const h1 = at >= (tree.front?.length ?? 0) ? H1_TAG.exec(lines[at]) : null;
    const title = h1 ? h1[1].replace(/<[^>]+>/g, "").trim() : "";
    if (h1 && title) lines[at] = `# ${title}`;
    else lines.splice(tree.front?.length ?? 0, 0, "", `# ${opts.title ?? "Untitled"}`);
    out = lines.join("\n");
    tree = buildTree(out);
    lines = out.split("\n");
  }
  if (tree.title && !(tree.legend && levelsFromLegend(tree.legend.text))) {
    lines.splice(tree.title.line, 0, "", `Guide \xB7 Layers: ${names.map((n) => n.toLowerCase()).join(" \xB7 ")}`);
    out = lines.join("\n");
  }
  return eol === "\n" ? out : out.replace(/\n/g, eol);
}

// src/tools/lint.ts
var DEFAULT_BUDGETS = [80, 400];
var HEADING_WORDS = 10;
function lintDimensional(src, opts = {}) {
  if (!isDimensional(src))
    return [
      {
        rule: "not-dimensional",
        severity: "error",
        line: 1,
        message: "This isn't a dimensional document yet: no front matter names a layer model, and no block names a layer. `dmdoc init <file> --write` adds the front matter and a legend; lint it again after."
      }
    ];
  const tree = buildTree(src);
  const doc = parseDimensional(src);
  const out = [...checkSyntax(tree)];
  const add = (severity, rule, line2, message, section) => out.push({ rule, severity, message, line: line2, ...section ? { section } : {} });
  const custom = customLevels(tree);
  const model = tree.meta.layers;
  const legendLevels = tree.legend ? levelsFromLegend(tree.legend.text) : null;
  if (!tree.front) add("error", "front-matter", 1, "No front matter. It names the layer model: `layers: explain`, or another starter model.");
  else if (model === void 0) add("error", "front-matter", 1, "The front matter doesn't name a layer model (`layers: explain`).");
  else if (typeof model === "string" && model && !STARTER_MODELS[model] && !legendLevels)
    add("error", "model", tree.front[0].line, `\`${model}\` isn't a starter model (${Object.keys(STARTER_MODELS).join(", ")}), and the legend doesn't declare its layers.`);
  if (!tree.title) add("error", "title", tree.front ? tree.front[tree.front.length - 1].line + 1 : 1, "No `# Title`.");
  if (!tree.legend || !legendLevels)
    add("error", "legend", tree.legend?.line ?? tree.title?.line ?? 1, "The line under the title declares the layers: `Layers: overview \xB7 explanation \xB7 reference`.");
  const style = tree.meta.blocks;
  if (style !== void 0 && style !== "plain" && style !== "quoted")
    add("error", "block-style", tree.front?.find((l) => /^blocks\s*:/.test(l.text))?.line ?? 1, `\`blocks: ${String(style)}\` isn't a block style; it's \`quoted\` (the default) or \`plain\`.`);
  else {
    for (const r of [{ id: void 0, body: tree.head }, ...tree.sections.map((s) => ({ id: s.id, body: s.body }))]) {
      for (const { node: f, parent } of walkTree(r.body)) {
        if (f.kind !== "fold" || f.form !== "details" || parent || f.closeLine === null || f.body.every(isBlank)) continue;
        if (style === "plain" && f.quoted)
          add("warning", "block-style", f.line, "This block's lines are quoted, but the front matter says `blocks: plain`. `dmdoc format` takes the quotes off.", r.id);
        else if (style !== "plain" && !f.quoted)
          add("warning", "block-style", f.line, "This block's lines aren't quoted. Quote each with `>`, or add `blocks: plain` to the front matter to write every block unquoted; `dmdoc format` does either.", r.id);
      }
    }
  }
  const declared = legendLevels?.length ?? custom ?? (typeof model === "string" ? STARTER_MODELS[model]?.length : void 0) ?? 3;
  const regions = [{ id: void 0, body: tree.head }, ...tree.sections.map((s) => ({ id: s.id, body: s.body }))];
  let deepest = 1;
  for (const r of regions) {
    for (const { node } of walkTree(r.body)) {
      if (node.kind !== "fold" || node.level === null) continue;
      deepest = Math.max(deepest, node.level);
      if (node.level > declared)
        add("error", "max-depth", node.line, `A block for layer ${node.level}, but the ${legendLevels ? "legend" : "model"} declares ${declared} layer${declared === 1 ? "" : "s"}.`, r.id);
    }
  }
  const depthMeta = Number(tree.meta.depth);
  if (tree.front && tree.meta.depth !== void 0 && Number.isInteger(depthMeta) && depthMeta !== deepest)
    add("warning", "depth", tree.front[0].line, `The front matter says \`depth: ${depthMeta}\`, but the document has ${deepest} layer${deepest === 1 ? "" : "s"}. The spec doesn't use \`depth\`; it can go.`);
  for (const s of tree.sections) {
    const words = s.heading.replace(/[`*_[\]()]/g, "").split(/\s+/).filter(Boolean).length;
    if (words > HEADING_WORDS) add("warning", "heading-length", s.line, `The heading is ${words} words; a heading states its point in ${HEADING_WORDS} or fewer.`, s.id);
    if (!words) add("error", "heading-length", s.line, "An empty heading.", s.id);
  }
  const budgets = readBudgets(tree);
  const sections = [
    ...doc.intro ? [{ s: doc.intro, line: tree.title?.line ?? 1 }] : [],
    ...doc.sections.map((s, i) => ({ s, line: tree.sections[i].line }))
  ];
  for (const { s, line: line2 } of sections) {
    s.layers.forEach((blocks, d) => {
      const budget = budgets[d];
      if (!budget) return;
      const words = Math.round(blockWords(blocks.filter((b) => !sectionLevel(b))));
      if (words > budget)
        add("warning", "word-budget", line2, `${s.id === "intro" ? "The intro's" : "This section's"} ${tree.levels[d] ?? `layer ${d + 1}`} layer is ${words} words; the budget is ${budget}.${d === 0 ? " A first layer that needs more is usually two sections." : ""}`, s.id === "intro" ? void 0 : s.id);
    });
  }
  const used = /* @__PURE__ */ new Set();
  const figures2 = [];
  for (const { s } of sections) {
    for (const blocks of [...s.layers, ...s.facets.map((f) => f.blocks)]) {
      eachBlock(blocks, (b) => {
        if (b.t === "figure" && !b.fallback.length) figures2.push({ id: b.id, section: s.id });
      });
      eachInline2(blocks, (n) => n.t === "term" && used.add(n.id));
    }
  }
  for (const g of doc.sources) for (const it of g.items) walkInlines(it, (n) => n.t === "term" && used.add(n.id));
  for (const fn of tree.footnotes) walkInlines(doc.terms[fn.id] ?? [], (n) => n.t === "term" && used.add(n.id));
  const seen = /* @__PURE__ */ new Set();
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
  const cited = /* @__PURE__ */ new Map();
  for (const { s } of sections)
    for (const blocks of [...s.layers, ...s.facets.map((f) => f.blocks)])
      eachInline2(blocks, (n) => n.t === "cite" && !cited.has(n.key) && cited.set(n.key, s.id === "intro" ? void 0 : s.id));
  for (const fn of tree.footnotes) walkInlines(doc.terms[fn.id] ?? [], (n) => n.t === "cite" && !cited.has(n.key) && cited.set(n.key, void 0));
  if (cited.size) {
    const table = sourceKeyTable(readSources(tree.trailer.map((l) => l.text)));
    const keys = new Set(doc.sources.flatMap((g) => g.keys).filter((k) => !!k));
    for (const k of table.twice) add("error", "source-key", lineOf(tree, new RegExp(`^[-*+]\\s+\\[@${escapeRe2(k)}\\]`)), `Two sources are both named \`[@${k}]\`; citations of it go to the first.`);
    for (const [k, section] of cited) {
      if (keys.has(k)) continue;
      const at = lineOf(tree, new RegExp(`\\[[^\\]]*@${escapeRe2(k)}\\b`));
      if (table.ambiguous.has(k))
        add("error", "cite-ambiguous", at, `\`[@${k}]\` could be any of several sources. Name the one you mean: start its line in the sources with \`[@${k}]\` and the others with keys of their own.`, section);
      else {
        const near = [...keys].filter((x) => x.startsWith(k.replace(/\d+$/, "").slice(0, 4))).slice(0, 4);
        add("error", "cite-undefined", at, `\`[@${k}]\` names no source.${near.length ? ` Sources with near keys: ${near.map((x) => `\`${x}\``).join(", ")}.` : keys.size ? "" : " The document has no sources trailer."}`, section);
      }
    }
  }
  for (const f of figures2)
    add("warning", "figure-fallback", lineOf(tree, new RegExp(`dd:figure\\s+${escapeRe2(f.id)}\\b|^:{3,}\\s*figure\\s+${escapeRe2(f.id)}\\b`)), `The \`${f.id}\` figure has no fallback. Give it an image or a caption, so the page reads without it.`, f.section);
  checkTabs(tree.lines, add);
  if (opts.read) {
    for (const b of refreshSnippets(src, opts.read).bindings) {
      if (b.status === "failed" && b.reason !== "unclosed") add("error", "binding", b.line, `\`${b.ref}\`: ${b.reason}.`);
      if (b.status === "updated") add("warning", "stale-snippet", b.line, `The snippet for \`${b.ref}\` no longer matches the code. Run \`dmdoc refresh\`.`);
    }
    for (const r of regions) {
      for (const { node } of walkTree(r.body)) {
        if (node.kind !== "fold" || node.level !== null || !node.args) continue;
        const { ref, attrs: attrs2 } = splitRef(node.args);
        const q = quote(opts.read, ref, attrs2);
        if (!q.ok) add("error", "binding", node.line, `\`${ref}\`: ${q.reason}.`, r.id);
      }
    }
  }
  return dedupe(out).sort((a, b) => a.line - b.line || severityRank(a) - severityRank(b));
}
function customLevels(tree) {
  if (!tree.front || tree.meta.layers !== "") return null;
  const names = tree.front.filter((l) => /^\s*-\s*name\s*:/.test(l.text)).length;
  return names || null;
}
function readBudgets(tree) {
  const b = tree.meta.budgets;
  if (Array.isArray(b)) return b.map(Number).map((n) => Number.isFinite(n) && n > 0 ? n : 0);
  return DEFAULT_BUDGETS;
}
function severityRank(d) {
  return d.severity === "error" ? 0 : 1;
}
function dedupe(ds) {
  const keys = /* @__PURE__ */ new Set();
  return ds.filter((d) => {
    const k = `${d.line}|${d.rule}|${d.message}`;
    if (keys.has(k)) return false;
    keys.add(k);
    return true;
  });
}
function lineOf(tree, re) {
  const i = tree.lines.findIndex((l) => re.test(l.replace(/^(\s*>\s?)+/, "").trim()));
  return i + 1;
}
function escapeRe2(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
function walkInlines(c, fn) {
  for (const n of c) {
    fn(n);
    if ("c" in n) walkInlines(n.c, fn);
  }
}
function checkTabs(lines, add) {
  const plain = lines.map((l) => l.replace(/^\s*>\s?/, ""));
  let fence = null;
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
    const code2 = items.filter((b) => b.t === "code");
    const langs = code2.map((b) => b.t === "code" ? b.lang.toLowerCase() : "");
    const twice = langs.find((l, j) => l && langs.indexOf(l) !== j);
    if (code2.length < items.length) add("warning", "tabs", i + 1, "Code tabs hold only fenced code blocks; with anything else in the group, its blocks show stacked.");
    else if (code2.length < 2) add("warning", "tabs", i + 1, "Code tabs need two or more code blocks; one shows as a plain block.");
    else if (langs.includes("")) add("warning", "tabs", i + 1, "Every block in code tabs names its language (```go), which is its tab's name.");
    else if (twice) add("warning", "tabs", i + 1, `Two blocks in these code tabs are \`${twice}\`; each tab needs its own language.`);
    i = end;
  }
}
function eachBlock(blocks, fn) {
  for (const b of blocks) {
    fn(b);
    const inner = innerBlocks(b);
    if (inner) eachBlock(inner, fn);
  }
}
function eachInline2(blocks, fn) {
  eachBlock(blocks, (b) => {
    if (b.t === "p" || b.t === "h") walkInlines(b.c, fn);
    else if (b.t === "list") b.items.forEach((it) => walkInlines(it, fn));
    else if (b.t === "table") [b.head, ...b.rows].forEach((r) => r.forEach((c) => walkInlines(c, fn)));
  });
}

// src/tools/fill.ts
function fillSnippets(doc, read2) {
  const failures = [];
  let filled = 0;
  const out = mapBlocks(doc, (b, section) => {
    if (b.t !== "snippet") return b;
    const r = quote(read2, b.ref, b.attrs);
    if (!r.ok) {
      failures.push({ ref: b.ref, section, reason: r.reason });
      return b;
    }
    filled++;
    return { ...b, fallback: [{ t: "code", lang: r.snippet.lang, v: r.snippet.code }] };
  });
  return { doc: out, filled, failures };
}
function mapBlocks(doc, fn) {
  const blocks = (bs, section) => bs.map((b) => {
    const inner = innerBlocks(b);
    return fn(inner ? withInner(b, blocks(inner, section)) : b, section);
  });
  const sec = (s) => ({
    ...s,
    layers: s.layers.map((l) => blocks(l, s.id)),
    facets: s.facets.map((f) => ({ ...f, blocks: blocks(f.blocks, s.id) }))
  });
  return { ...doc, intro: doc.intro && sec(doc.intro), sections: doc.sections.map(sec) };
}
function mapInlines(doc, fn) {
  const inl = (c) => c.map((n) => fn("c" in n ? { ...n, c: inl(n.c) } : n));
  const withInlines = mapBlocks(doc, (b) => {
    switch (b.t) {
      case "p":
      case "h":
        return { ...b, c: inl(b.c) };
      case "list":
        return { ...b, items: b.items.map(inl) };
      case "table":
        return { ...b, head: b.head.map(inl), rows: b.rows.map((r) => r.map(inl)) };
      default:
        return b;
    }
  });
  return {
    ...withInlines,
    terms: Object.fromEntries(Object.entries(doc.terms).map(([k, v]) => [k, inl(v)])),
    sources: doc.sources.map((g) => ({ ...g, items: g.items.map(inl) }))
  };
}

// src/tools/collection.ts
function checkManifest(input) {
  const raw = typeof input === "string" ? input : null;
  const ds = [];
  const lineOf3 = (needle) => {
    if (!raw) return 0;
    const at = raw.indexOf(JSON.stringify(needle));
    return at < 0 ? 0 : raw.slice(0, at).split("\n").length;
  };
  const add = (severity, rule, message, near = "") => ds.push({ rule, severity, message, line: near ? lineOf3(near) : 0 });
  let value = input;
  if (raw !== null) {
    try {
      value = JSON.parse(raw);
    } catch (e) {
      add("error", "manifest-json", `The manifest isn't valid JSON: ${e instanceof Error ? e.message : String(e)}`);
      return { manifest: null, diagnostics: ds };
    }
  }
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    add("error", "manifest-shape", "The manifest is a JSON object with a `title` and `pages`.");
    return { manifest: null, diagnostics: ds };
  }
  const m = value;
  if (typeof m.title !== "string" || !m.title.trim()) add("error", "manifest-title", "The manifest needs a `title`: the collection's name.");
  for (const key of ["subtitle", "glossary"]) {
    if (m[key] !== void 0 && typeof m[key] !== "string") add("error", "manifest-shape", `\`${key}\` is a string.`, key);
  }
  if (m.levels !== void 0 && (!Array.isArray(m.levels) || !m.levels.every((l) => typeof l === "string")))
    add("error", "manifest-shape", "`levels` is a list of level names.", "levels");
  if (!Array.isArray(m.pages) || m.pages.length === 0) {
    add("error", "manifest-pages", "The manifest needs `pages`: the documents, in reading order.");
    return { manifest: null, diagnostics: ds };
  }
  let bad = false;
  const walk = (entries, where) => {
    entries.forEach((e, i) => {
      const at = where ? `${where} \u203A ${i + 1}` : `${i + 1}`;
      if (!e || typeof e !== "object" || Array.isArray(e)) {
        add("error", "manifest-page", `Page ${at} isn't an object.`);
        bad = true;
        return;
      }
      const o = e;
      if ("pages" in o) {
        const name = typeof o.group === "string" ? o.group.trim() : "";
        if (!name) add("error", "manifest-group", `Group ${at} needs a \`group\`: its heading, a non-empty string.`);
        if (o.dir !== void 0 && (typeof o.dir !== "string" || !o.dir.trim() || o.dir.startsWith("/")))
          add("error", "manifest-group", `\`${name || at}\`'s \`dir\` is a folder, relative to the group around it: a non-empty string.`, name);
        if (!Array.isArray(o.pages) || o.pages.length === 0) {
          add("error", "manifest-group", `The group \`${name || at}\` needs \`pages\`: its documents, in reading order.`, name);
          bad = true;
          return;
        }
        if (o.file !== void 0) add("warning", "manifest-group", `The group \`${name || at}\` has a \`file\`; a group is only a heading over its pages.`, name);
        walk(o.pages, name || at);
        return;
      }
      if (typeof o.file !== "string") {
        add("error", "manifest-page", `Page ${at} doesn't name a \`file\`.`);
        bad = true;
        return;
      }
      const id = o.id ?? pageIdOf(o.file);
      const g = o.group;
      const heading = (h) => typeof h === "string" && !!h.trim();
      if (g !== void 0 && !(heading(g) || Array.isArray(g) && g.length > 0 && g.every(heading)))
        add("error", "manifest-page", `\`${id}\`'s \`group\` is a heading, or a list of them: non-empty strings.`, o.file);
    });
  };
  walk(m.pages, "");
  if (bad) return { manifest: null, diagnostics: ds };
  const pages = flattenManifest(m.pages);
  const ids = /* @__PURE__ */ new Map();
  pages.forEach((page2, i) => {
    const id = page2.id ?? pageIdOf(page2.file);
    if (ids.has(id)) add("error", "page-id", `Two pages have the id \`${id}\`; give one an \`id\`.`, page2.file.split("/").pop());
    ids.set(id, i);
  });
  pages.forEach((page2, i) => {
    const id = page2.id ?? pageIdOf(page2.file);
    for (const b of page2.buildsOn ?? []) {
      const at = ids.get(b);
      if (at === void 0) add("error", "builds-on", `\`${id}\` builds on \`${b}\`, which isn't a page here.`, b);
      else if (b === id) add("error", "builds-on", `\`${id}\` builds on itself.`, b);
      else if (at > i) add("warning", "builds-on", `\`${id}\` builds on \`${b}\`, which comes after it. Put what a page assumes before it.`, b);
    }
  });
  const errors = ds.some((d) => d.severity === "error");
  return { manifest: errors ? null : { ...m, pages }, diagnostics: ds };
}
function loadCollection(manifest, read2, opts = {}) {
  const diagnostics = [];
  const pages = [];
  for (const p of flattenManifest(manifest.pages)) {
    const id = p.id ?? pageIdOf(p.file);
    const src = read2(p.file);
    if (src === null) {
      diagnostics.push({ file: "", rule: "page-file", severity: "error", line: 0, message: `No file ${p.file}.` });
      continue;
    }
    const doc = opts.parse ? opts.parse(src, { id, file: p.file }) : parseDimensional(src);
    pages.push({
      id,
      file: p.file,
      label: p.label ?? (doc.title || id),
      buildsOn: p.buildsOn ?? [],
      ...p.inSequence === false ? { inSequence: false } : {},
      ...p.group?.length ? { group: p.group } : {},
      doc
    });
  }
  const collection = {
    title: manifest.title,
    ...manifest.subtitle ? { subtitle: manifest.subtitle } : {},
    levels: manifest.levels ?? pages[0]?.doc.levels ?? ["Overview"],
    ...manifest.glossary ? { glossary: manifest.glossary } : {},
    pages
  };
  return { collection, diagnostics };
}
function lintCollection(manifestSrc, read2, opts = {}) {
  const { manifest, diagnostics } = checkManifest(manifestSrc);
  const out = diagnostics.map((d) => ({ ...d, file: "" }));
  if (!manifest) return out;
  const { collection, diagnostics: loading } = loadCollection(manifest, read2);
  out.push(...loading);
  for (const p of collection.pages) {
    const src = read2(p.file);
    out.push(...lintDimensional(src, opts).map((d) => ({ ...d, file: p.file })));
  }
  const defined = /* @__PURE__ */ new Map();
  for (const p of collection.pages) {
    for (const [id, body] of Object.entries(p.doc.terms)) {
      const text = JSON.stringify(body);
      const first = defined.get(id);
      if (!first) defined.set(id, { file: p.file, text });
      else if (first.text !== text)
        out.push({
          file: p.file,
          rule: "term-conflict",
          severity: "warning",
          line: lineOf2(read2(p.file), `[^${id}]:`),
          message: `\`[^${id}]\` means something different in ${first.file}. Word it the same to share one definition, or use another id.`
        });
    }
  }
  const byFile = new Map(collection.pages.map((p) => [p.file.split("/").pop(), p]));
  for (const p of collection.pages) {
    mapInlines(p.doc, (n) => {
      if (n.t !== "link" || /^[a-z][a-z0-9+.-]*:/i.test(n.href) || n.href.startsWith("#")) return n;
      const [file, step] = n.href.split("#");
      const target = byFile.get(file.split("/").pop() ?? "");
      if (!target || !step) return n;
      const ids = [target.doc.intro, ...target.doc.sections].flatMap((s) => s ? [s.id] : []);
      if (!ids.includes(step) && !target.doc.sources.some((g) => g.id === step))
        out.push({
          file: p.file,
          rule: "link-step",
          severity: "warning",
          line: lineOf2(read2(p.file), n.href),
          message: `The link to \`${n.href}\` (\u201C${inlineText(n.c)}\u201D) names no section of ${target.file}.`
        });
      return n;
    });
  }
  return out;
}
function lineOf2(src, needle) {
  const at = src.indexOf(needle);
  return at < 0 ? 0 : src.slice(0, at).split("\n").length;
}

// src/core/search.ts
var MARKS = /[̀-ͯ]/g;
function fold3(s) {
  let text = "";
  const map = [];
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
function foldText(s) {
  return fold3(s).text;
}
function queryTerms(query) {
  const out = [];
  const re = /"([^"]+)"?|(\S+)/g;
  const q = foldText(query);
  for (let m = re.exec(q); m; m = re.exec(q)) {
    const t = (m[1] ?? m[2]).trim().replace(/\s+/g, " ");
    if (t) out.push(t);
  }
  out.sort((a, b) => b.length - a.length);
  return out.filter((t, i) => !out.slice(0, i).some((o) => o.includes(t)));
}
var WORD2 = /[\p{L}\p{N}_]/u;
var isWord = (c) => c !== void 0 && WORD2.test(c);
function occurrences(text, term) {
  const at = [];
  for (let i = text.indexOf(term); i >= 0; i = text.indexOf(term, i + 1)) at.push(i);
  return at;
}
function quality(text, at, len) {
  const start = !isWord(text[at - 1]);
  const end = !isWord(text[at + len]);
  return start && end ? 3 : start ? 2 : 1;
}
var KIND_WEIGHT = {
  page: 2.2,
  heading: 1.9,
  term: 1.5,
  text: 1,
  facet: 0.85,
  source: 0.7,
  code: 0.65
};
function merge(ranges) {
  const sorted = [...ranges].sort((a, b) => a[0] - b[0]);
  const out = [];
  for (const r of sorted) {
    const last = out[out.length - 1];
    if (last && r[0] <= last[1]) last[1] = Math.max(last[1], r[1]);
    else out.push([r[0], r[1]]);
  }
  return out;
}
function matchText(folded, terms) {
  if (!terms.length) return null;
  const ranges = [];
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
    q += best + Math.min(1, Math.log2(at.length) * 0.25);
  }
  return { ranges: merge(ranges), quality: q, first: folded.map[first] };
}
function snippet(text, ranges, length = 140) {
  const flat = text.replace(/\s+/g, " ");
  const shift = [];
  let j = 0;
  for (let i = 0; i <= text.length; i++) {
    shift.push(j);
    if (i < text.length && !(/\s/.test(text[i]) && i > 0 && /\s/.test(text[i - 1]))) j++;
  }
  const rs = ranges.map(([a2, b2]) => [shift[a2], shift[b2]]);
  if (flat.length <= length) return { text: flat, ranges: rs, before: false, after: false };
  const [a, b] = rs[0] ?? [0, 0];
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
    after: end < flat.length
  };
}
function createSearchIndex(records) {
  const folded = records.map((r) => fold3(r.text));
  const titles = /* @__PURE__ */ new Map();
  for (const r of records) if (r.section && r.sectionTitle) titles.set(`${r.page}\0${r.section}`, foldText(r.sectionTitle));
  return {
    records,
    search(query, opts = {}) {
      const terms = queryTerms(query);
      if (!terms.length) return [];
      const whole = foldText(query).replace(/"/g, "").trim().replace(/\s+/g, " ");
      const hits = [];
      records.forEach((record, index) => {
        if (opts.filter && !opts.filter(record)) return;
        const m = matchText(folded[index], terms);
        if (!m) return;
        let score = m.quality * KIND_WEIGHT[record.kind];
        if (terms.length > 1 && folded[index].text.includes(whole)) score += 4;
        const title = record.section ? titles.get(`${record.page}\0${record.section}`) : void 0;
        if (title && record.kind !== "heading" && terms.every((t) => title.includes(t))) score += 1.5;
        score += Math.min(1, 24 / Math.max(24, record.text.length)) * 0.8;
        score += m.first < 40 ? 0.3 : 0;
        score += record.layer <= 0 ? 0.2 : 0;
        hits.push({ record, index, score, ranges: m.ranges, snippet: snippet(record.text, m.ranges, opts.snippetLength) });
      });
      hits.sort((a, b) => b.score - a.score || a.index - b.index);
      return opts.limit ? hits.slice(0, opts.limit) : hits;
    }
  };
}
function blockRecords(blocks, base, kind = "text") {
  const out = [];
  const push = (text, k, label) => {
    const t = text.trim();
    if (t) out.push({ ...base, kind: k, text: t, ...label ? { label } : base.label ? { label: base.label } : {} });
  };
  const inl = (c) => inlineText(c);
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
        push(b.head.map(inl).join(" \xB7 "), kind);
        for (const row of b.rows) push(row.map(inl).join(" \xB7 "), kind);
        break;
      case "code":
        push(b.v, kind === "facet" ? "facet" : "code", kind === "facet" ? void 0 : b.lang || void 0);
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
        push(b.v, kind === "facet" ? "facet" : "code", kind === "facet" ? void 0 : "tex");
        break;
    }
  }
  return out;
}
function parsedDocRecords(doc, page2) {
  const out = [];
  const sections = doc.intro ? doc.intro.layers.length === 1 ? doc.sections : [doc.intro, ...doc.sections] : doc.sections;
  if (doc.intro && doc.intro.layers.length === 1) out.push(...blockRecords(doc.intro.layers[0], { page: page2, section: null, layer: -1 }));
  let num = 0;
  for (const s of sections) {
    const titled = !!s.heading;
    if (titled) num++;
    const base = { page: page2, section: s.id, sectionTitle: s.heading || void 0, num: titled ? num : void 0 };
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

// src/tools/find.ts
function findInDocs(docs, query, opts = {}) {
  const perSection = opts.perSection ?? 3;
  const out = /* @__PURE__ */ new Map();
  const all = /* @__PURE__ */ new Map();
  docs.forEach(({ file, src }) => {
    const doc = parseDimensional(src);
    const number = new Map(doc.sections.map((s, i) => [s.id, i + 1]));
    const index = createSearchIndex(parsedDocRecords(doc, file));
    for (const h of index.search(query, { snippetLength: 160 })) {
      const r = h.record;
      const n = r.section ? number.get(r.section) ?? 0 : 0;
      const key = `${file}\0${n}`;
      let s = out.get(key);
      if (!s) {
        s = { file, section: n, id: n ? r.section : null, heading: n ? r.sectionTitle ?? "" : "(intro)", score: h.score, hits: [] };
        out.set(key, s);
        all.set(s, []);
      }
      const where = r.kind === "heading" ? "heading" : r.kind === "facet" ? r.label ?? "facet" : r.layer >= 0 ? doc.levels[r.layer] ?? `L${r.layer + 1}` : doc.levels[0] ?? "L1";
      const { text, before, after } = h.snippet;
      all.get(s).push({
        where,
        kind: r.kind,
        ...r.ref ? { ref: r.ref } : {},
        text: `${before ? "\u2026" : ""}${text.replace(/\s+/g, " ")}${after ? "\u2026" : ""}`
      });
    }
  });
  for (const [s, hits] of all) {
    const firsts = hits.filter((h, i) => hits.findIndex((o) => o.where === h.where) === i);
    const picked = new Set([...firsts, ...hits].slice(0, perSection));
    s.hits = hits.filter((h) => picked.has(h));
  }
  const sections = [...out.values()].sort((a, b) => b.score - a.score);
  return opts.limit ? sections.slice(0, opts.limit) : sections;
}
function formatFind(sections) {
  return sections.map((s) => {
    const head = `${s.file}  \xA7${s.section} ${s.heading}`;
    return [head, ...s.hits.map((h) => `  ${hitPlace(h)}: ${h.text}`)].join("\n");
  }).join("\n\n");
}
function hitPlace(h) {
  return h.ref ? `${h.where} (${h.ref})` : h.where;
}

// src/tools/versions.ts
function cutVersion(src, spec, opts = {}) {
  const crlf = /\r\n/.test(src);
  const tree = buildTree(src);
  const names = tree.levels;
  const parts = [];
  const at = typeof spec === "object" && !("path" in spec) ? layerIndex(names, "layer" in spec ? spec.layer : spec.depth) : 0;
  const label = spec === "outline" ? "outline" : spec === "short" ? (names[0] ?? "first layer").toLowerCase() : spec === "full" ? "full" : "path" in spec ? `path ${isIntro(tree, spec.path) ? "intro" : findSection(tree, spec.path).id}` + (spec.layers?.length ? ` \xB7 ${spec.layers.map((l) => (names[layerIndex(names, l) - 1] ?? `layer ${l}`).toLowerCase()).join(", ")}` : "") : (names[at - 1] ?? `layer ${at}`).toLowerCase();
  if (tree.front) {
    const front = tree.front.map((l) => l.text);
    const at2 = front.findIndex((l, i) => i > 0 && /^version\s*:/.test(l));
    if (at2 > 0) front[at2] = `version: ${label}`;
    else front.splice(front.length - 1, 0, `version: ${label}`);
    parts.push(front);
  }
  const head = [];
  if (tree.title) head.push(tree.title.text);
  if (tree.legend) head.push("", versionLegend(tree.legend.text, spec, label));
  if (head.length) parts.push(head);
  if (spec === "outline") {
    parts.push(
      tree.sections.flatMap((s, i) => {
        return [`${i + 1}. ${s.heading}`];
      })
    );
  } else if (typeof spec === "object" && "path" in spec) {
    const s = isIntro(tree, spec.path) ? null : findSection(tree, spec.path);
    if (s) parts.push([tree.lines[s.line - 1]]);
    const body = s ? s.body : tree.head;
    const all = layerBodies(body);
    const chosen = spec.layers?.length ? [...new Set(spec.layers.map((l) => layerIndex(names, l)))].sort((a, b) => a - b) : null;
    for (const level of chosen ?? all.map((l) => l.level)) {
      const l = all.find((x) => x.level === level);
      const name = names[level - 1] ?? `Layer ${level}`;
      if (!l) {
        parts.push([`### ${name}`], [`_This section has no ${name} layer._`]);
        continue;
      }
      parts.push([`### ${name}`], trim2(ownLines(l.body).map((x) => x.text)));
    }
    if (chosen && !chosen.includes(1)) {
      const bound = sectionBindings(ownLines(body).map((x) => x.text));
      if (bound.length) parts.push(bound);
    }
    parts.push(...facetParts(body));
  } else {
    const depth = spec === "short" ? 1 : spec === "full" ? Infinity : at;
    const intro = layerAt(tree.head, depth);
    if (intro.length) parts.push(intro);
    for (const s of tree.sections) {
      parts.push([tree.lines[s.line - 1]]);
      const body = layerAt(s.body, depth);
      if (body.length) parts.push(body);
      if (opts.facets) parts.push(...facetParts(s.body));
    }
    if (tree.rule) parts.push([tree.rule.text], trim2(tree.trailer.map((l) => l.text)));
  }
  const text = parts.flat().join("\n");
  const used = new Set([...text.matchAll(/\[\^([^\]]+)\](?!:)/g)].map((m) => m[1]));
  const notes = tree.footnotes.filter((f) => used.has(f.id)).flatMap((f) => f.lines.map((l) => l.text));
  if (notes.length) parts.push(notes);
  const out = parts.filter((p) => p.length).map((p) => p.join("\n")).join("\n\n") + "\n";
  return crlf ? out.replace(/\n/g, "\r\n") : out;
}
function layerIndex(names, layer) {
  if (typeof layer === "number" || /^\d+$/.test(layer.trim().replace(/^L/i, ""))) {
    const n = typeof layer === "number" ? layer : Number(layer.trim().replace(/^L/i, ""));
    if (!Number.isInteger(n) || n < 1) throw new Error(`No layer ${layer}. Layers count from 1.`);
    return n;
  }
  const i = names.findIndex((n) => nameKey(n) === nameKey(layer));
  if (i < 0) throw new Error(`No layer "${layer}". The layers are: ${names.join(", ")}.`);
  return i + 1;
}
function versionLegend(legend, spec, label) {
  const kept = legend.replace(/\s*·?\s*(?:Layers|Levels):.*$/i, "").trim();
  const what = spec === "full" ? "Full version" : spec === "outline" ? "Outline" : `Version: ${label}`;
  return kept ? `${kept} \xB7 ${what}` : what;
}
function isIntro(tree, key) {
  const k = key.trim().toLowerCase();
  return k === "0" || k === "intro" && !tree.sections.some((s) => s.id === "intro");
}
function findSection(tree, key) {
  const k = key.trim();
  const n = /^\d+$/.test(k) ? Number(k) : NaN;
  const found = tree.sections.find((s) => s.id === k) ?? (Number.isFinite(n) ? tree.sections[n - 1] : void 0) ?? tree.sections.find((s) => s.heading.toLowerCase().startsWith(k.toLowerCase()));
  if (!found) {
    const ids = tree.sections.map((s, i) => `  ${i + 1}. ${s.id}`).join("\n");
    throw new Error(`No section "${key}". The sections are:
${ids}`);
  }
  return found;
}
function trim2(lines) {
  const edge = (l) => !l.trim() || /^<br\s*\/?>$/i.test(l.trim());
  let a = 0;
  let b = lines.length;
  while (a < b && edge(lines[a])) a++;
  while (b > a && edge(lines[b - 1])) b--;
  return lines.slice(a, b).filter((l, i, all) => l.trim() || all[i - 1]?.trim());
}
function layerAt(nodes, at) {
  const own = ownLines(nodes).map((l) => l.text);
  let layer = nodes;
  for (const l of layerBodies(nodes).slice(1)) {
    if (l.level > at) break;
    if (!ownLines(l.body).some((n) => n.text.trim())) break;
    layer = l.body;
  }
  if (layer === nodes) return trim2(own);
  const body = trim2(ownLines(layer).map((l) => l.text));
  const bound = sectionBindings(own);
  return bound.length ? [...body, "", ...bound] : body;
}
function sectionBindings(lines) {
  const out = [];
  for (let i = 0; i < lines.length; i++) {
    const t = lines[i].trim();
    if (/^<!--\s*dd:data\s/.test(t)) {
      if (out.length) out.push("");
      out.push(lines[i]);
      continue;
    }
    const comment = /^<!--\s*dd:figure\s/.test(t);
    const fence = /^(:{3,})\s*figure\s/.exec(t);
    if (!comment && !fence) continue;
    const close = comment ? /^<!--\s*\/dd:figure\s*-->$/ : new RegExp(`^:{${fence[1].length}}\\s*$`);
    let end = i + 1;
    while (end < lines.length && !close.test(lines[end].trim())) end++;
    if (out.length) out.push("");
    out.push(...lines.slice(i, end + 1));
    i = end;
  }
  return out;
}
function facetParts(nodes) {
  return folds(nodes).filter((f) => f.level === null).map((f) => {
    const label = f.handle[0].toUpperCase() + f.handle.slice(1);
    const ref = f.args ? ` \xB7 \`${splitRef(f.args).ref}\`` : "";
    return [`**${label}**${ref}`, "", ...trim2(ownLines(f.body).map((l) => l.text))];
  });
}

// src/tools/drift.ts
var OPEN2 = /^<!--\s*dd:code\s+(\S+)(.*?)\s*-->$/;
var CLOSE2 = /^<!--\s*\/dd:code\s*-->$/;
var FENCE2 = /^(`{3,}|~{3,})/;
var NUMBER = /(?<![\w.])\d[\d,]*(?:\.\d+)?%?(?![\w.]*\w)/g;
function proseOf(body) {
  const out = [];
  let fence = null;
  let snippet2 = false;
  for (const n of body) {
    if (n.kind === "fold") continue;
    const t = n.text.trim();
    if (fence) {
      if (t.startsWith(fence)) fence = null;
      continue;
    }
    if (snippet2) {
      if (CLOSE2.test(t)) snippet2 = false;
      continue;
    }
    if (OPEN2.test(t)) {
      snippet2 = true;
      continue;
    }
    const f = FENCE2.exec(t);
    if (f) {
      fence = f[1];
      continue;
    }
    if (/^<!--.*-->$/.test(t) || /^<\/?(details|summary)\b/i.test(t) || t === "<br>") continue;
    out.push(t);
  }
  return out.join(" ").replace(/\s+/g, " ").trim();
}
function quotesOf(nodes, into) {
  for (const n of nodes) {
    if (n.kind === "fold") {
      if (n.level === null && n.form === "colon" && n.args.trim()) {
        const [ref] = n.args.trim().split(/\s+/);
        into.add(parseCodeRef(ref).file);
      }
      quotesOf(n.body, into);
      continue;
    }
    const m = OPEN2.exec(n.text.trim());
    if (m) into.add(parseCodeRef(m[1], attrs(m[2])).file);
  }
}
function shape(doc, section) {
  const layers = /* @__PURE__ */ new Map();
  for (const { level, body } of layerBodies(section.body)) {
    if (layers.has(level)) continue;
    layers.set(level, { name: doc.levels[level - 1] ?? `layer ${level}`, prose: proseOf(body) });
  }
  const quotes = /* @__PURE__ */ new Set();
  quotesOf(section.body, quotes);
  return { section, layers, quotes };
}
function numbers(text) {
  return new Set((text.match(NUMBER) ?? []).map((n) => n.replace(/,+$/, "")));
}
function facts(text) {
  const out = numbers(text.replace(/`[^`]*`/g, " "));
  for (const m of text.matchAll(/`([^`]+)`/g)) out.add(`\`${m[1]}\``);
  return out;
}
function some(items) {
  const shown = items.slice(0, 3).join(", ");
  return items.length > 3 ? `${shown} and ${items.length - 3} more` : shown;
}
function counterpart(before, s) {
  return before.sections.find((b) => b.id === s.id) ?? before.sections.find((b) => b.heading === s.heading);
}
function driftDimensional(before, after, opts = {}) {
  if (before === null) return [];
  const old = buildTree(before);
  const now = buildTree(after);
  const changed = new Set(opts.changed ?? []);
  const since = opts.base ? ` since ${opts.base}` : "";
  const out = [];
  const add = (rule, s, message) => out.push({ rule, severity: "warning", line: s.line, message, section: s.id });
  for (const s of now.sections) {
    const prev = counterpart(old, s);
    if (!prev) continue;
    const a = shape(old, prev);
    const b = shape(now, s);
    const first = b.layers.get(1)?.prose ?? "";
    const firstBefore = a.layers.get(1)?.prose ?? "";
    if (first === firstBefore) {
      for (const [level, l] of b.layers) {
        const was = a.layers.get(level);
        if (level === 1 || !was || was.prose === l.prose) continue;
        const f = numbers(l.prose);
        const g = numbers(was.prose);
        const added = [...f].filter((x) => !g.has(x));
        const dropped = [...g].filter((x) => !f.has(x));
        if (!added.length) continue;
        const what = `now says ${some(added)}${dropped.length ? ` where it said ${some(dropped)}` : ""}`;
        add("first-layer-stale", s, `The ${l.name} layer ${what}${since}, and the first layer didn't change. Check that it still holds.`);
      }
    }
    for (const [level, l] of b.layers) {
      const was = a.layers.get(level);
      if (!was || was.prose === l.prose) continue;
      const kept = facts(l.prose);
      const had = facts(was.prose);
      const code2 = (n) => n.startsWith("`");
      const gained = [...kept].filter((n) => !had.has(n));
      const gone = [...had].filter((n) => !kept.has(n) && gained.some((g) => code2(g) === code2(n)));
      const stale = /* @__PURE__ */ new Map();
      for (const n of gone) {
        for (const [other, o] of b.layers) {
          const before2 = a.layers.get(other);
          if (other === level || !before2 || !facts(before2.prose).has(n) || !facts(o.prose).has(n)) continue;
          stale.set(o.name, [...stale.get(o.name) ?? [], n]);
        }
      }
      for (const [name, ns] of stale)
        add("fact-drift", s, `The ${l.name} layer no longer says ${some(ns)}${since}, and the ${name} layer still does. Check which is right.`);
    }
    const touched = [...b.quotes].filter((p) => changed.has(p));
    const proseSame = [...b.layers].every(([level, l]) => a.layers.get(level)?.prose === l.prose);
    if (touched.length && proseSame) {
      const files = touched.map((p) => `\`${p}\``).join(", ");
      add("code-drift", s, `${files} changed${since} and this section's prose didn't. Check that it still describes the code.`);
    }
  }
  return out;
}

// src/node/git.ts
import { execFileSync } from "child_process";
import { dirname as dirname2, relative as relative2, resolve as resolve2, sep } from "path";
function git(cwd, args) {
  return execFileSync("git", args, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], maxBuffer: 64 * 1024 * 1024 });
}
var slash = (p) => p.split(sep).join("/");
function gitTop(path) {
  try {
    return git(dirname2(path), ["rev-parse", "--show-toplevel"]).trim();
  } catch {
    throw new Error(`${path} isn't in a git work tree.`);
  }
}
function checkRef(top, ref) {
  try {
    git(top, ["rev-parse", "--verify", "--quiet", `${ref}^{commit}`]);
  } catch {
    throw new Error(`"${ref}" isn't a commit here. In CI, check out with fetch-depth: 0, or fetch the base first.`);
  }
}
function showAt(top, ref, absolute) {
  try {
    return git(top, ["show", `${ref}:${slash(relative2(top, absolute))}`]);
  } catch {
    return null;
  }
}
function changedSince(top, ref) {
  return git(top, ["diff", "--name-only", "-z", ref]).split("\0").filter(Boolean).map((p) => resolve2(top, p));
}

// src/node/html.ts
import { execFileSync as execFileSync2 } from "child_process";
import { existsSync as existsSync2, mkdirSync, readFileSync as readFileSync3 } from "fs";
import { createRequire } from "module";
import { homedir } from "os";
import { basename, dirname as dirname3, extname, join as join3, resolve as resolve3 } from "path";
import { fileURLToPath, pathToFileURL } from "url";

// src/core/theme.ts
var EMBER = { light: "ember-light", dark: "ember" };
var TEAL = { light: "teal", dark: "teal-dark" };
var COBALT = { light: "cobalt", dark: "cobalt-dark" };
var RFC = { light: "rfc", dark: "rfc-dark" };
var DRAFT = { light: "draft", dark: "draft-dark" };
var DEFAULT_THEME = COBALT;

// src/themes/index.ts
var SCROLLBAR = "color-mix(in srgb, var(--dd-ink-faint) 55%, var(--dd-bg))";
function side(scheme, tokens, masthead, radius) {
  return {
    extends: scheme === "light" ? "cobalt" : "cobalt-dark",
    scheme,
    tokens: { scrollbar: SCROLLBAR, ...tokens, radiusMd: radius, radiusPop: radius },
    masthead
  };
}
var SOLARIZED = {
  light: side(
    "light",
    {
      bg: "#fdf6e3",
      surface: "#eee8d5",
      popBg: "#fdf6e3",
      popFootBg: "#f5efdc",
      ink: "#073642",
      inkProse: "#3f565e",
      inkMuted: "#485e65",
      inkFaint: "#55696f",
      accent: "#1d6aa3",
      quietAccent: "#5b5fa8",
      quietRule: "#c9c4a8",
      onAccent: "#fdf6e3",
      border: "#e2dcc6",
      line: "#d8d1b8",
      tint: "#073642",
      scrim: "#073642",
      rule: "#55696f",
      codeBg: "#eee8d5",
      codeInk: "#3f565e",
      codeKeyword: "#5a6600",
      codeString: "#1b7069",
      codeFunction: "#1d6aa3",
      codeConstant: "#a8312a",
      codeComment: "#55696f",
      codePunct: "#55696f",
      monoBg: "#eee8d5",
      monoInk: "#073642"
    },
    { bg: "#eee8d5", ink: "#073642" },
    4
  ),
  dark: side(
    "dark",
    {
      bg: "#002b36",
      surface: "#073642",
      popBg: "#073642",
      popFootBg: "#0b3d4a",
      ink: "#eee8d5",
      inkProse: "#a7b3b3",
      inkMuted: "#9aa8a8",
      inkFaint: "#8d9d9e",
      accent: "#4aa3e6",
      quietAccent: "#9093d8",
      quietRule: "#2a5560",
      onAccent: "#002b36",
      border: "#0e4050",
      line: "#164b59",
      tint: "#fdf6e3",
      scrim: "#00151b",
      rule: "#839496",
      codeBg: "#00222b",
      codeInk: "#93a1a1",
      codeKeyword: "#a3b318",
      codeString: "#2aa198",
      codeFunction: "#4aa3e6",
      codeConstant: "#e0645f",
      codeComment: "#839496",
      codePunct: "#839496",
      monoBg: "#073642",
      monoInk: "#eee8d5"
    },
    { bg: "#002b36", ink: "#eee8d5" },
    4
  )
};
var CATPPUCCIN = {
  light: side(
    "light",
    {
      bg: "#eff1f5",
      surface: "#e6e9ef",
      popBg: "#ffffff",
      popFootBg: "#e6e9ef",
      ink: "#4c4f69",
      inkProse: "#4c4f69",
      inkMuted: "#5c5f77",
      inkFaint: "#5f6278",
      accent: "#7a2fdb",
      quietAccent: "#5157bf",
      quietRule: "#c6c9f5",
      onAccent: "#ffffff",
      border: "#ccd0da",
      line: "#ccd0da",
      tint: "#4c4f69",
      scrim: "#4c4f69",
      rule: "#5f6278",
      codeBg: "#e6e9ef",
      codeInk: "#4c4f69",
      codeKeyword: "#7a2fdb",
      codeString: "#2a6c1b",
      codeFunction: "#1957d6",
      codeConstant: "#b0420b",
      codeComment: "#5f6278",
      codePunct: "#5f6278",
      monoBg: "#dce0e8",
      monoInk: "#4c4f69"
    },
    { bg: "#e6e9ef", ink: "#4c4f69" },
    10
  ),
  dark: side(
    "dark",
    {
      bg: "#1e1e2e",
      surface: "#181825",
      popBg: "#313244",
      popFootBg: "#292a3c",
      ink: "#cdd6f4",
      inkProse: "#bac2de",
      inkMuted: "#a6adc8",
      inkFaint: "#9399b2",
      accent: "#cba6f7",
      quietAccent: "#b4befe",
      quietRule: "#45475a",
      onAccent: "#1e1e2e",
      border: "#313244",
      line: "#45475a",
      tint: "#cdd6f4",
      scrim: "#11111b",
      rule: "#9399b2",
      codeBg: "#181825",
      codeInk: "#cdd6f4",
      codeKeyword: "#cba6f7",
      codeString: "#a6e3a1",
      codeFunction: "#89b4fa",
      codeConstant: "#fab387",
      codeComment: "#9399b2",
      codePunct: "#9399b2",
      monoBg: "#313244",
      monoInk: "#cdd6f4"
    },
    { bg: "#181825", ink: "#cdd6f4" },
    10
  )
};
var NORD = {
  light: side(
    "light",
    {
      bg: "#eceff4",
      surface: "#e5e9f0",
      popBg: "#ffffff",
      popFootBg: "#e5e9f0",
      ink: "#2e3440",
      inkProse: "#3b4252",
      inkMuted: "#434c5e",
      inkFaint: "#4c566a",
      accent: "#3b6290",
      quietAccent: "#4f5f7a",
      quietRule: "#b9c7d8",
      onAccent: "#eceff4",
      border: "#d8dee9",
      line: "#d8dee9",
      tint: "#2e3440",
      scrim: "#2e3440",
      rule: "#4c566a",
      codeBg: "#e5e9f0",
      codeInk: "#2e3440",
      codeKeyword: "#3b6290",
      codeString: "#4e6b31",
      codeFunction: "#2d6b78",
      codeConstant: "#8a4f6d",
      codeComment: "#4c566a",
      codePunct: "#4c566a",
      monoBg: "#d8dee9",
      monoInk: "#2e3440"
    },
    { bg: "#e5e9f0", ink: "#2e3440" },
    6
  ),
  dark: side(
    "dark",
    {
      bg: "#2e3440",
      surface: "#3b4252",
      popBg: "#3b4252",
      popFootBg: "#434c5e",
      ink: "#eceff4",
      inkProse: "#d8dee9",
      inkMuted: "#c2cad8",
      inkFaint: "#aeb7c7",
      accent: "#88c0d0",
      quietAccent: "#a6c8de",
      quietRule: "#4c566a",
      onAccent: "#2e3440",
      border: "#3b4252",
      line: "#4c566a",
      tint: "#eceff4",
      scrim: "#1c2028",
      rule: "#aeb7c7",
      codeBg: "#272c36",
      codeInk: "#d8dee9",
      codeKeyword: "#81a1c1",
      codeString: "#a3be8c",
      codeFunction: "#88c0d0",
      codeConstant: "#d8a0c8",
      codeComment: "#a0aab9",
      codePunct: "#aeb7c7",
      monoBg: "#3b4252",
      monoInk: "#eceff4"
    },
    { bg: "#3b4252", ink: "#eceff4" },
    6
  )
};
var PALETTES = { solarized: SOLARIZED, catppuccin: CATPPUCCIN, nord: NORD };

// src/vite/highlight.ts
var THEME = "dd";
var PREFIX = "--dd-shiki-";
var KINDS = {
  keyword: "keyword",
  string: "string",
  "string-expression": "string",
  link: "string",
  comment: "comment",
  function: "function",
  constant: "constant",
  punctuation: "punct"
};
var PLAIN = /* @__PURE__ */ new Set(["", "text", "txt", "plain", "plaintext"]);
var shiki = null;
function load(importShiki = () => import("shiki")) {
  shiki ??= importShiki().then(
    async (s) => {
      const theme = s.createCssVariablesTheme({ name: THEME, variablePrefix: PREFIX });
      const h = await s.createHighlighter({ themes: [theme], langs: [] });
      return { h, known: new Set(Object.keys(s.bundledLanguages)) };
    },
    () => null
  );
  return shiki;
}
var cache = /* @__PURE__ */ new Map();
function tokenize(h, lang, v) {
  const { tokens } = h.codeToTokens(v, { lang, theme: THEME });
  const lines = tokens.map((line2) => {
    const out = [];
    for (const t of line2) {
      const m = /--dd-shiki-token-([a-z-]+)/.exec(t.color ?? "");
      const kind = m && t.content.trim() ? KINDS[m[1]] : void 0;
      const last = out[out.length - 1];
      const lastKind = last === void 0 ? null : typeof last === "string" ? void 0 : last[1];
      if (last !== void 0 && lastKind === kind) {
        out[out.length - 1] = typeof last === "string" ? last + t.content : [last[0] + t.content, last[1]];
      } else {
        out.push(kind ? [t.content, kind] : t.content);
      }
    }
    return out;
  });
  const text = lines.map((l) => l.map((t) => typeof t === "string" ? t : t[0]).join("")).join("\n");
  return text === v ? lines : null;
}
function languages(docs, known) {
  const out = /* @__PURE__ */ new Set();
  for (const d of docs) {
    mapBlocks(d, (b) => {
      const lang = b.t === "code" ? b.lang.toLowerCase() : "";
      if (lang && !PLAIN.has(lang) && known.has(lang)) out.add(lang);
      return b;
    });
  }
  return out;
}
async function highlightCode(data, importShiki) {
  const s = await load(importShiki);
  if (!s) return data;
  const docs = "pages" in data ? data.pages.map((p) => p.doc) : [data];
  const langs = languages(docs, s.known);
  const loaded = new Set(s.h.getLoadedLanguages());
  await Promise.all([...langs].filter((l) => !loaded.has(l)).map((l) => s.h.loadLanguage(l)));
  const colour = (d) => mapBlocks(d, (b) => {
    if (b.t !== "code") return b;
    const lang = b.lang.toLowerCase();
    if (!langs.has(lang)) return b;
    const key = `${lang}\0${b.v}`;
    let tokens = cache.get(key);
    if (tokens === void 0) {
      try {
        tokens = tokenize(s.h, lang, b.v);
      } catch {
        tokens = null;
      }
      if (cache.size > 4e3) cache.clear();
      cache.set(key, tokens);
    }
    return tokens ? { ...b, tokens } : b;
  });
  if ("pages" in data) return { ...data, pages: data.pages.map((p) => ({ ...p, doc: colour(p.doc) })) };
  return colour(data);
}

// src/vite/math.ts
var katex = null;
function load2(importKatex = () => import("katex")) {
  katex ??= importKatex().then(
    (m) => {
      const k = m.default ?? m;
      return typeof k?.renderToString === "function" ? k : null;
    },
    () => null
  );
  return katex;
}
function hasMath(data) {
  const docs = "pages" in data ? data.pages.map((p) => p.doc) : [data];
  let found = false;
  for (const d of docs) {
    mapBlocks(d, (b) => {
      if (b.t === "math") found = true;
      return b;
    });
    if (found) return true;
    mapInlines(d, (n) => {
      if (n.t === "math") found = true;
      return n;
    });
    if (found) return true;
  }
  return false;
}
async function typesetMath(data, importKatex) {
  if (!hasMath(data)) return data;
  const k = await load2(importKatex);
  if (!k) return data;
  const render = (v, display) => k.renderToString(v, { displayMode: display, throwOnError: false, output: "htmlAndMathml" });
  const one = (d) => {
    const blocks = mapBlocks(d, (b) => b.t === "math" && b.html === void 0 ? { ...b, html: render(b.v, true) } : b);
    return mapInlines(blocks, (n) => n.t === "math" && n.html === void 0 ? { ...n, html: render(n.v, false) } : n);
  };
  if ("pages" in data) return { ...data, pages: data.pages.map((p) => ({ ...p, doc: one(p.doc) })) };
  return one(data);
}

// src/node/fonts.ts
import { readFileSync as readFileSync2 } from "fs";
import { join as join2 } from "path";
function facesFor(css, families) {
  const faces = css.match(/@font-face\s*\{[^}]*\}/g) ?? [];
  return faces.filter((f) => families.some((name) => new RegExp(`font-family:\\s*["']?${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}["']?\\s*;`).test(f))).join("\n");
}
var THEME_FONTS = {
  ember: ["DM Sans", "Space Mono"],
  rfc: ["JetBrains Mono"],
  draft: ["IBM Plex Sans", "IBM Plex Sans Condensed", "IBM Plex Mono"]
};
function themeFonts(name) {
  const family = name.replace(/-(light|dark)$/, "");
  return THEME_FONTS[family] ?? [];
}

// src/page/inline.ts
function scriptText(code2) {
  return code2.replace(/<(?=!--|\/?script)/gi, "\\x3C");
}

// src/node/html.ts
var PAIRS = { ember: EMBER, teal: TEAL, cobalt: COBALT, rfc: RFC, draft: DRAFT, ...PALETTES };
var ESBUILD = "0.25.12";
var GLOBALS = {
  react: "React",
  "react-dom": "ReactDOM",
  "react-dom/client": "ReactDOMClient",
  "react/jsx-runtime": "jsxRuntime",
  "react/jsx-dev-runtime": "jsxRuntime",
  "@jekrch/dimensional-docs": "dd",
  "@jekrch/dimensional-docs/core": "core",
  "@jekrch/dimensional-docs/figures": "figures"
};
async function buildHtml(o) {
  const path = resolve3(o.file);
  const src = readFileSync3(path, "utf8");
  const diagnostics = [];
  const project = o.project ?? dirname3(path);
  const shiki2 = () => importFrom("shiki", [project, process.cwd()]);
  const katex2 = () => importFrom("katex", [project, process.cwd()]);
  const coloured = await highlightCode(prepareDoc(src, path, o.repo, diagnostics), shiki2);
  const doc = await typesetMath(coloured, katex2);
  const mathCss = doc !== coloured ? katexCss(project, JSON.stringify(doc)) : "";
  const figureIds = figuresIn(doc);
  const { runtime, css: framework, kit, fonts, dir: assetsDir } = readAssets(o.assets, o.artifact);
  const css = [framework, ...(o.css ?? []).map((f) => readFileSync3(resolve3(f), "utf8"))].join("\n");
  let figures2 = null;
  if (o.figures) {
    figures2 = await buildFigures(resolve3(o.figures), {
      framework: o.framework ? resolve3(o.framework) : void 0,
      project,
      log: o.log,
      // A figure may import a document as the Vite plugin gives it (`./x.md?dimensional`).
      loadDoc: async (file) => {
        const ds = [];
        const data2 = await typesetMath(await highlightCode(loadDimensional(file, o.repo, ds), shiki2), katex2);
        for (const d of ds) diagnostics.push({ ...d, message: `${basename(file)}: ${d.message}` });
        return data2;
      }
    });
    if (kit && figures2.js.includes("DimensionalRuntime.figures")) figures2 = { ...figures2, css: `${kit}
${figures2.css}` };
  }
  const missingFigures = figures2 ? figureIds.filter((id2) => !figures2.js.includes(JSON.stringify(id2)) && !new RegExp(`[{,]${id2.replace(/[$]/g, "\\$")}:`).test(figures2.js)) : [];
  const id = slug(basename(path, extname(path))) || "doc";
  const theme = !o.theme ? DEFAULT_THEME : PAIRS[o.theme] ?? o.theme;
  const data = {
    version: 1,
    id,
    title: doc.title || basename(path),
    levels: doc.levels,
    doc,
    theme,
    colorModeSwitch: typeof theme === "object",
    allLayers: true,
    search: true,
    exportMarkdown: !o.artifact,
    depth: 0,
    depths: {},
    store: {},
    hostScheme: true
  };
  const html2 = page({
    title: data.title,
    data,
    css,
    runtime,
    figures: figures2,
    staticCopy: await prerender(assetsDir, data),
    fallback: cutVersion(src, "short"),
    fonts: [facesFor(fonts, pageFonts(theme)), mathCss].filter(Boolean).join("\n")
  });
  return { html: html2, diagnostics, missingFigures, figureIds };
}
function page(p) {
  const script = (code2) => `<script>${scriptText(code2)}</script>`;
  return [
    "<!doctype html>",
    '<html lang="en">',
    "<head>",
    '<meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width, initial-scale=1">',
    `<title>${esc(p.title)}</title>`,
    '<meta name="generator" content="dmdoc html">',
    p.fonts ? `<style>
${p.fonts}
</style>` : "",
    `<style>
${BASE}
${p.css}
</style>`,
    p.figures?.css ? `<style>
${p.figures.css}
</style>` : "",
    "</head>",
    "<body>",
    '<div id="dd-page">',
    // What a reader without scripts gets: the page with every layer, or failing that its first layers as text.
    p.staticCopy ?? `<noscript><pre class="dd-x-plain">${esc(p.fallback)}</pre></noscript>`,
    "</div>",
    p.staticCopy && typeof p.data.theme === "object" && "light" in p.data.theme ? script(schemeScript(p.data.theme)) : "",
    // `<` written as \u003c, so no string in the document can close the script.
    `<script type="application/json" id="dd-page-data">${JSON.stringify(p.data).replace(/</g, "\\u003c")}</script>`,
    script(p.runtime),
    p.figures ? script(p.figures.js) : "",
    script(BOOT),
    "</body>",
    "</html>",
    ""
  ].filter((l) => l !== "").join("\n");
}
var BASE = `html,body{margin:0}body{background:#0a0a0a}@media (prefers-color-scheme: light){body{background:#fbfaf8}}:root[data-theme=dark] body{background:#0a0a0a}:root[data-theme=light] body{background:#fbfaf8}@media (min-width: 900px){#dd-page>.dd-root>.dd-grid:not(.is-desktop)>.dd-prose{max-width:46rem;margin-inline:auto}}.dd-x-plain{white-space:pre-wrap;font:15px/1.6 system-ui,sans-serif;max-width:42rem;margin:2rem auto;padding:0 16px}`;
var BOOT = `(function(){var el=document.getElementById("dd-page");try{var d=JSON.parse(document.getElementById("dd-page-data").textContent);DimensionalRuntime.mount(el,d)}catch(e){console.error("The page couldn't start.",e);el.textContent="This page needs JavaScript to show its document."}})();`;
function schemeScript(pair) {
  if (typeof pair.light !== "string" || typeof pair.dark !== "string") return "";
  return `(function(){var t=document.documentElement.getAttribute("data-theme"),d=t==="dark"||(t!=="light"&&matchMedia("(prefers-color-scheme: dark)").matches),r=document.querySelector("#dd-page > .dd-root");if(d&&r)r.setAttribute("data-dd-theme",${JSON.stringify(pair.dark)})})();`;
}
async function prerender(dir, data) {
  const file = join3(dir, "prerender.js");
  if (!existsSync2(file)) return null;
  const m = await import(pathToFileURL(file).href);
  return m.renderPage(data);
}
function pageFonts(t) {
  const names = [];
  const add = (x) => {
    if (typeof x === "string") names.push(...themeFonts(x));
    else if (x && typeof x === "object") {
      const tokens = x.tokens ?? {};
      const fams = Object.entries(tokens).filter(([k]) => /^(--dd-)?font/i.test(k)).map(([, v]) => String(v)).join(",");
      for (const f of new Set(Object.values(THEME_FONTS).flat())) if (fams.includes(f)) names.push(f);
      add(x.extends);
    }
  };
  if (typeof t === "object" && t && "light" in t) {
    add(t.light);
    add(t.dark);
  } else add(t);
  return [...new Set(names)];
}
function katexCss(project, html2) {
  let dir;
  try {
    dir = dirname3(createRequire(join3(resolve3(project), "_.js")).resolve("katex/package.json"));
  } catch {
    try {
      dir = dirname3(createRequire(join3(process.cwd(), "_.js")).resolve("katex/package.json"));
    } catch {
      return "";
    }
  }
  const css = readFileSync3(join3(dir, "dist/katex.min.css"), "utf8");
  const used = katexFamilies(html2);
  return css.replace(/@font-face\{[^}]*\}/g, (face) => {
    const family = /font-family:\s*["']?(KaTeX_[A-Za-z0-9]+)/.exec(face)?.[1];
    if (!family || !used.has(family)) return "";
    return face.replace(/src:([^;}]*)/, (_, list) => {
      const woff2 = /url\(([^)]+\.woff2)\)/.exec(list);
      if (!woff2) return `src:${list}`;
      const file = join3(dir, "dist", woff2[1].replace(/^["']|["']$/g, ""));
      return existsSync2(file) ? `src:url(data:font/woff2;base64,${readFileSync3(file).toString("base64")}) format("woff2")` : `src:${list}`;
    });
  });
}
function katexFamilies(html2) {
  const used = /* @__PURE__ */ new Set(["KaTeX_Main", "KaTeX_Math"]);
  const by = [
    [/\bsize[1-4]\b|delimsizing|op-symbol large-op/, "KaTeX_Size1"],
    [/delimsizing size2|large-op/, "KaTeX_Size2"],
    [/delimsizing size3/, "KaTeX_Size3"],
    [/delimsizing size4|delim-size4/, "KaTeX_Size4"],
    [/\bamsrm\b|\bmathbb\b|\btextbb\b/, "KaTeX_AMS"],
    [/\bmathcal\b|\bcal\b/, "KaTeX_Caligraphic"],
    [/\bmathfrak\b|\btextfrak\b/, "KaTeX_Fraktur"],
    [/\bmathsf\b|\btextsf\b|\bmathsfit\b/, "KaTeX_SansSerif"],
    [/\bmathscr\b|\btextscr\b/, "KaTeX_Script"],
    [/\bmathtt\b|\btexttt\b/, "KaTeX_Typewriter"]
  ];
  for (const [re, family] of by) if (re.test(html2)) used.add(family);
  if (used.has("KaTeX_Size2")) used.add("KaTeX_Size1");
  return used;
}
function esc(s) {
  return s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}
var MIME = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".webp": "image/webp",
  ".avif": "image/avif",
  ".svg": "image/svg+xml"
};
function prepareDoc(src, path, repo, diagnostics) {
  const doc = parseDimensional(src, { onDiagnostic: (d) => diagnostics.push(d) });
  const filled = fillSnippets(doc, fileReader(repo));
  for (const f of filled.failures) diagnostics.push({ rule: "binding", severity: "error", line: 0, section: f.section, message: `\`${f.ref}\`: ${f.reason}.` });
  return inlineImages(filled.doc, dirname3(path), diagnostics);
}
function loadDimensional(file, repo, diagnostics) {
  if (!/\.json$/i.test(file)) return prepareDoc(readFileSync3(file, "utf8"), file, repo, diagnostics);
  const { manifest, diagnostics: ds } = checkManifest(readFileSync3(file, "utf8"));
  diagnostics.push(...ds);
  if (!manifest) throw new Error(`${file} isn't a collection manifest.`);
  const base = dirname3(file);
  const { collection, diagnostics: loading } = loadCollection(
    manifest,
    (f) => {
      const abs = resolve3(base, f);
      return existsSync2(abs) ? readFileSync3(abs, "utf8") : null;
    },
    { parse: (src, p) => prepareDoc(src, resolve3(base, p.file), repo, diagnostics) }
  );
  diagnostics.push(...loading);
  return collection;
}
function inlineImages(doc, dir, diagnostics) {
  return mapInlines(doc, (n) => {
    if (n.t !== "img" || /^([a-z][a-z0-9+.-]*:|\/\/|#)/i.test(n.src)) return n;
    const abs = resolve3(dir, decodeURI(n.src.split(/[?#]/)[0]));
    const mime = MIME[extname(abs).toLowerCase()];
    if (!existsSync2(abs) || !mime) {
      diagnostics.push({ rule: "image", severity: "warning", line: 0, message: `No image at ${n.src}.` });
      return n;
    }
    return { ...n, src: `data:${mime};base64,${readFileSync3(abs).toString("base64")}` };
  });
}
function figuresIn(doc) {
  const ids = [];
  const walk = (bs) => {
    for (const b of bs) {
      if (b.t === "figure" && !ids.includes(b.id)) ids.push(b.id);
      const inner = innerBlocks(b);
      if (inner) walk(inner);
    }
  };
  for (const s of [doc.intro, ...doc.sections]) {
    if (!s) continue;
    s.layers.forEach(walk);
    s.facets.forEach((f) => walk(f.blocks));
  }
  return ids;
}
function readAssets(dir, artifact = false) {
  const here = dirname3(fileURLToPath(import.meta.url));
  const dirs = dir ? [resolve3(dir)] : [here, resolve3(here, "../../dist")];
  for (const d of dirs) {
    const plain = join3(d, "runtime.js");
    const js = artifact && existsSync2(join3(d, "runtime-artifact.js")) ? join3(d, "runtime-artifact.js") : plain;
    const css = join3(d, "styles.css");
    const kit = join3(d, "figures.css");
    const fonts = join3(d, "fonts.inline.css");
    if (existsSync2(js) && existsSync2(css))
      return {
        runtime: readFileSync3(js, "utf8"),
        css: readFileSync3(css, "utf8"),
        kit: existsSync2(kit) ? readFileSync3(kit, "utf8") : "",
        fonts: existsSync2(fonts) ? readFileSync3(fonts, "utf8") : "",
        dir: d
      };
  }
  throw new Error(`html: no runtime.js and styles.css in ${dirs.join(" or ")}. They ship beside dmdoc; from the repo, run \`bun run build\` first.`);
}
async function buildFigures(file, o) {
  const { framework, project, log } = o;
  if (!existsSync2(file)) throw new Error(`html: no figures module at ${file}.`);
  const esbuild = await loadEsbuild([dirname3(file), project, process.cwd()], log);
  const frameworkBase = framework?.replace(/\.(tsx?|jsx?|mjs)$/, "");
  const entry = [
    `import * as m from ${JSON.stringify(file)};`,
    "const r = m.FIGURES || m.default || {};",
    "DimensionalRuntime.addFigures(r);"
  ].join("\n");
  const out = await esbuild.build({
    stdin: { contents: entry, resolveDir: dirname3(file), sourcefile: "dmdoc-figures.js", loader: "js" },
    bundle: true,
    write: false,
    outdir: "dmdoc-figures",
    format: "iife",
    platform: "browser",
    target: "es2020",
    minify: true,
    jsx: "automatic",
    legalComments: "none",
    logLevel: "silent",
    define: { "process.env.NODE_ENV": '"production"' },
    loader: { ".png": "dataurl", ".jpg": "dataurl", ".jpeg": "dataurl", ".gif": "dataurl", ".webp": "dataurl", ".svg": "dataurl" },
    plugins: [
      {
        name: "dmdoc-runtime-globals",
        setup(b) {
          b.onResolve({ filter: /\?raw$/ }, (a) => ({ path: resolve3(a.resolveDir, a.path.slice(0, -"?raw".length)), namespace: "dd-raw" }));
          b.onLoad({ filter: /.*/, namespace: "dd-raw" }, (a) => ({ contents: readFileSync3(a.path, "utf8"), loader: "text" }));
          b.onResolve({ filter: /\?dimensional$/ }, (a) => ({ path: resolve3(a.resolveDir, a.path.slice(0, -"?dimensional".length)), namespace: "dd-doc" }));
          b.onLoad({ filter: /.*/, namespace: "dd-doc" }, async (a) => ({ contents: JSON.stringify(await o.loadDoc(a.path)), loader: "json" }));
          b.onResolve({ filter: /.*/ }, (a) => {
            if (GLOBALS[a.path]) return { path: a.path, namespace: "dd-global" };
            if (a.path === "@jekrch/dimensional-docs/styles.css" || a.path === "@jekrch/dimensional-docs/figures.css") return { path: a.path, namespace: "dd-empty" };
            if (frameworkBase && a.path.startsWith(".")) {
              const abs = resolve3(a.resolveDir, a.path).replace(/\.(tsx?|jsx?|mjs)$/, "");
              if (abs === frameworkBase || abs === join3(frameworkBase, "index")) return { path: "@jekrch/dimensional-docs", namespace: "dd-global" };
            }
            return void 0;
          });
          b.onLoad({ filter: /.*/, namespace: "dd-global" }, (a) => ({ contents: `module.exports = DimensionalRuntime.${GLOBALS[a.path]};`, loader: "js" }));
          b.onLoad({ filter: /.*/, namespace: "dd-empty" }, () => ({ contents: "", loader: "css" }));
        }
      }
    ]
  }).catch((e) => {
    const first = e.errors?.[0];
    const where = first?.location ? ` (${first.location.file}:${first.location.line})` : "";
    throw new Error(`html: the figures didn't build: ${first?.text ?? String(e)}${where}`);
  });
  let js = "";
  let css = "";
  for (const f of out.outputFiles ?? []) {
    if (f.path.endsWith(".js")) js += f.text;
    else if (f.path.endsWith(".css")) css += f.text;
  }
  return { js, css };
}
async function loadEsbuild(dirs, log) {
  try {
    return await importFrom("esbuild", dirs);
  } catch {
  }
  const cache2 = join3(process.env.XDG_CACHE_HOME || join3(homedir(), ".cache"), "dmdoc", `esbuild-${ESBUILD}`);
  if (!existsSync2(join3(cache2, "node_modules/esbuild/package.json"))) {
    log?.(`dmdoc: the figures need esbuild; installing esbuild@${ESBUILD} into ${cache2} (once).
`);
    mkdirSync(cache2, { recursive: true });
    try {
      execFileSync2(process.platform === "win32" ? "npm.cmd" : "npm", ["install", "--prefix", cache2, "--no-save", "--no-audit", "--no-fund", "--silent", `esbuild@${ESBUILD}`], {
        stdio: ["ignore", "ignore", "inherit"],
        shell: process.platform === "win32"
      });
    } catch {
      throw new Error(`html: couldn't install esbuild. Add it to the project (npm i -D esbuild) and run again.`);
    }
  }
  return importFrom("esbuild", [cache2]);
}
async function importFrom(name, dirs) {
  for (const d of dirs) {
    let at;
    try {
      at = createRequire(join3(resolve3(d), "_.js")).resolve(name);
    } catch {
      continue;
    }
    const m = await import(pathToFileURL(at).href);
    return m.default && typeof m.default === "object" ? m.default : m;
  }
  throw new Error(`${name} isn't installed in ${dirs.join(" or ")}.`);
}

// src/node/mcp.ts
import { existsSync as existsSync3, readFileSync as readFileSync4, readdirSync, statSync } from "fs";
import { join as join4, relative as relative3, resolve as resolve4, sep as sep2 } from "path";
import { createInterface } from "readline";
var PROTOCOLS = ["2025-06-18", "2025-03-26", "2024-11-05"];
var SKIP_DIRS = /* @__PURE__ */ new Set(["node_modules", "dist", "build", "coverage", "out", "vendor"]);
var MAX_FILES = 5e3;
var INSTRUCTIONS = `These are dimensional documents: every section opens with a short first layer, and its other layers (named in each document's legend, such as Explanation and Reference) tell the same section in more depth or for another reader. Read them in this order, and stop as soon as you can answer:
1. outline: every document's title, layers and numbered section headings. Headings are statements, so the outline alone says what each document claims.
2. find: which sections, and which layer of each, mention some words.
3. open: one section, with all its layers or only the ones named.
read gives a whole document at one layer: the first layer by default, which is the document in brief.`;
var TOOLS = [
  {
    name: "outline",
    description: "List the dimensional documents served, each with its title, its layers, and its sections numbered for `open`. Start here.",
    inputSchema: {
      type: "object",
      properties: { file: { type: "string", description: "One document, by its path or file name. All of them when left out." } }
    }
  },
  {
    name: "find",
    description: "Find which sections mention a query, best first, with the layer each hit is in and the section's number for `open`. Every word must appear in one block; put a phrase in double quotes to keep it together.",
    inputSchema: {
      type: "object",
      properties: {
        query: { type: "string" },
        limit: { type: "integer", minimum: 1, description: "At most this many sections (8 by default)." }
      },
      required: ["query"]
    }
  },
  {
    name: "open",
    description: "Open one section of a document with each of its layers in turn and its code, or only the layers named. Use after `outline` or `find`; a reader who has the first layer usually wants one deeper layer, not all of them.",
    inputSchema: {
      type: "object",
      properties: {
        file: { type: "string", description: "The document, by its path or file name." },
        section: { type: "string", description: "The section's number from `outline` or `find` (0 for the intro), its id, or its heading." },
        layers: { type: "array", items: { type: "string" }, description: "Only these layers, by name (`Reference`) or number (`2`)." }
      },
      required: ["file", "section"]
    }
  },
  {
    name: "read",
    description: "Read a whole document at one layer: the first layer by default, which is the whole document in brief, or every section at the layer named.",
    inputSchema: {
      type: "object",
      properties: {
        file: { type: "string", description: "The document, by its path or file name." },
        layer: { type: "string", description: "A layer's name (`Explanation`) or number; `full` for every section at its last layer." }
      },
      required: ["file"]
    }
  }
];
function discoverDocs(paths, cwd) {
  const out = /* @__PURE__ */ new Map();
  const add = (path) => {
    if (out.size >= MAX_FILES) return;
    const name = relative3(cwd, path).split(sep2).join("/") || path;
    out.set(path, { name, path });
  };
  const walk = (dir) => {
    let entries;
    try {
      entries = readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const e of entries.sort((a, b) => a.name.localeCompare(b.name))) {
      const p = join4(dir, e.name);
      if (e.isDirectory()) {
        if (!e.name.startsWith(".") && !SKIP_DIRS.has(e.name)) walk(p);
      } else if (e.isFile() && /\.md$/i.test(e.name) && !/\.(short|full|outline)\.md$/i.test(e.name)) {
        try {
          if (isDimensional(readFileSync4(p, "utf8"))) add(p);
        } catch {
        }
      }
    }
  };
  for (const given of paths.length ? paths : ["."]) {
    const p = resolve4(cwd, given);
    if (!existsSync3(p)) throw new Error(`mcp: no such file or directory: ${given}`);
    if (statSync(p).isDirectory()) walk(p);
    else add(p);
  }
  return [...out.values()];
}
var ToolError = class extends Error {
};
function mcpTools(docs) {
  const pick = (file) => {
    const all = docs();
    if (typeof file !== "string" || !file.trim()) throw new ToolError("Name a document: `file`, as `outline` lists it.");
    const want = file.trim().replace(/\\/g, "/").replace(/^\.\//, "");
    const exact = all.find((d) => d.name === want);
    if (exact) return exact;
    const hits = all.filter((d) => d.name.endsWith("/" + want));
    if (hits.length === 1) return hits[0];
    if (hits.length) throw new ToolError(`\`${file}\` matches several documents: ${hits.map((d) => d.name).join(", ")}.`);
    throw new ToolError(`No document \`${file}\`. Served: ${all.map((d) => d.name).join(", ") || "none"}.`);
  };
  const text = (d) => readFileSync4(d.path, "utf8");
  const outline = (args) => {
    const list = args.file !== void 0 ? [pick(args.file)] : docs();
    if (!list.length) return "No dimensional documents are served.";
    return list.map((d) => {
      const doc = parseDimensional(text(d));
      const lines = [`${d.name}: ${doc.title || "(untitled)"}`, `Layers: ${doc.levels.join(" \xB7 ")}`];
      if (doc.intro) lines.push("  0. (intro)");
      doc.sections.forEach((s, i) => lines.push(`  ${i + 1}. ${s.heading}`));
      return lines.join("\n");
    }).join("\n\n");
  };
  const find2 = (args) => {
    if (typeof args.query !== "string" || !args.query.trim()) throw new ToolError("Give a `query`.");
    const limit = args.limit === void 0 ? 8 : Number(args.limit);
    if (!Number.isInteger(limit) || limit < 1) throw new ToolError("`limit` is a whole number from 1.");
    const found = findInDocs(
      docs().map((d) => ({ file: d.name, src: text(d) })),
      args.query,
      { limit }
    );
    return found.length ? formatFind(found) : `No section mentions "${args.query}".`;
  };
  const open = (args) => {
    const d = pick(args.file);
    const section = args.section === void 0 ? "" : String(args.section);
    if (!section.trim()) throw new ToolError("Name a `section`: its number from `outline`, its id or its heading.");
    const layers = Array.isArray(args.layers) ? args.layers.map(String).filter((l) => l.trim()) : void 0;
    return cutVersion(text(d), layers?.length ? { path: section, layers } : { path: section });
  };
  const read2 = (args) => {
    const d = pick(args.file);
    const layer = args.layer === void 0 ? "" : String(args.layer).trim();
    if (!layer) return cutVersion(text(d), "short");
    if (layer.toLowerCase() === "full") return cutVersion(text(d), "full");
    const n = Number(layer);
    return cutVersion(text(d), { layer: Number.isInteger(n) && n > 0 ? n : layer });
  };
  const byName = { outline, find: find2, open, read: read2 };
  return (name, args) => {
    const tool = byName[name];
    if (!tool) return { content: [{ type: "text", text: `No tool \`${name}\`.` }], isError: true };
    try {
      return { content: [{ type: "text", text: tool(args ?? {}) }] };
    } catch (e) {
      return { content: [{ type: "text", text: e instanceof Error ? e.message : String(e) }], isError: true };
    }
  };
}
function mcpHandler(opts) {
  const call = mcpTools(() => discoverDocs(opts.paths, opts.cwd));
  const ok = (id, result) => ({ jsonrpc: "2.0", id, result });
  const fail = (id, code2, message) => ({ jsonrpc: "2.0", id: id ?? null, error: { code: code2, message } });
  return (msg) => {
    if (!msg || typeof msg !== "object" || typeof msg.method !== "string") {
      return msg && typeof msg === "object" && "id" in msg ? fail(msg.id, -32600, "Invalid request") : null;
    }
    const isRequest = msg.id !== void 0 && msg.id !== null;
    if (!isRequest) return null;
    switch (msg.method) {
      case "initialize": {
        const asked = typeof msg.params?.protocolVersion === "string" ? msg.params.protocolVersion : "";
        return ok(msg.id, {
          protocolVersion: PROTOCOLS.includes(asked) ? asked : PROTOCOLS[0],
          capabilities: { tools: { listChanged: false } },
          serverInfo: { name: "dmdoc", version: opts.version },
          instructions: INSTRUCTIONS
        });
      }
      case "ping":
        return ok(msg.id, {});
      case "tools/list":
        return ok(msg.id, { tools: TOOLS });
      case "tools/call": {
        const name = msg.params?.name;
        if (typeof name !== "string") return fail(msg.id, -32602, "tools/call needs a tool `name`.");
        return ok(msg.id, call(name, msg.params?.arguments ?? {}));
      }
      default:
        return fail(msg.id, -32601, `Method not found: ${msg.method}`);
    }
  };
}
function serveMcp(opts, err) {
  const found = discoverDocs(opts.paths, opts.cwd);
  err(`dmdoc mcp: serving ${found.length} document${found.length === 1 ? "" : "s"} from ${opts.paths.join(", ") || "."}
`);
  const handle = mcpHandler(opts);
  const send = (m) => process.stdout.write(JSON.stringify(m) + "\n");
  const rl = createInterface({ input: process.stdin, crlfDelay: Infinity });
  rl.on("line", (line2) => {
    if (!line2.trim()) return;
    let msg;
    try {
      msg = JSON.parse(line2);
    } catch {
      send({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } });
      return;
    }
    if (Array.isArray(msg)) {
      const out = msg.map((m) => handle(m)).filter((r) => r !== null);
      if (out.length) send(out);
    } else {
      const r = handle(msg);
      if (r) send(r);
    }
  });
  return new Promise((done) => rl.on("close", () => done(0)));
}

// src/node/starter.ts
import { existsSync as existsSync4, mkdirSync as mkdirSync2, readdirSync as readdirSync2, readFileSync as readFileSync5, statSync as statSync2, writeFileSync } from "fs";
import { basename as basename2, dirname as dirname4, join as join5, relative as relative4, resolve as resolve5 } from "path";
import { fileURLToPath as fileURLToPath2 } from "url";
var FILLED = ["package.json", "index.html", "README.md", "src/main.tsx", "docs/collection.json", "docs/welcome.md"];
function readStarter(dir) {
  const files = {};
  const walk = (d) => {
    for (const f of readdirSync2(d).sort()) {
      const p = join5(d, f);
      if (statSync2(p).isDirectory()) walk(p);
      else files[relative4(dir, p).split("\\").join("/")] = readFileSync5(p, "utf8");
    }
  };
  walk(dir);
  return files;
}
function starterFiles() {
  if (true) return JSON.parse('{".github/workflows/docs.yml":"# Checks the pages on every pull request: lint, quoted code that no longer\\n# matches the repo, and layers that changed out of step.\\nname: Docs\\n\\non: pull_request\\n\\njobs:\\n  check:\\n    runs-on: ubuntu-latest\\n    steps:\\n      - uses: actions/checkout@v4\\n        with:\\n          fetch-depth: 0 # drift compares with the base commit\\n      - uses: jekrch/dimensional-docs@main\\n        with:\\n          files: docs\\n",".github/workflows/pages.yml":"# Builds the site and publishes it to GitHub Pages on every push to main.\\n# Turn Pages on first: Settings \u2192 Pages \u2192 Source: GitHub Actions.\\nname: Pages\\n\\non:\\n  push:\\n    branches: [main]\\n  workflow_dispatch:\\n\\npermissions:\\n  contents: read\\n  pages: write\\n  id-token: write\\n\\nconcurrency:\\n  group: pages\\n  cancel-in-progress: true\\n\\njobs:\\n  build:\\n    runs-on: ubuntu-latest\\n    steps:\\n      - uses: actions/checkout@v4\\n      - uses: actions/setup-node@v4\\n        with:\\n          node-version: 22\\n      - run: npm install\\n      - run: npm run build\\n        env:\\n          BASE: /${{ github.event.repository.name }}/\\n      - uses: actions/upload-pages-artifact@v3\\n        with:\\n          path: dist\\n\\n  deploy:\\n    needs: build\\n    runs-on: ubuntu-latest\\n    environment:\\n      name: github-pages\\n      url: ${{ steps.deployment.outputs.page_url }}\\n    steps:\\n      - id: deployment\\n        uses: actions/deploy-pages@v4\\n","README.md":"# {{title}}\\n\\nDocumentation as [dimensional docs](https://github.com/jekrch/dimensional-docs):\\nevery section reads short first and opens deeper on request.\\n\\n```sh\\nnpm install\\nnpm run dev      # the site, reloading as you edit docs/\\nnpm run check    # lint every page\\nnpm run build    # the static site, in dist/\\n```\\n\\nThe pages are in `docs/`, listed in `docs/collection.json`. The site\\nexplains how to add one; open it with `npm run dev`.\\n\\nPublishing: `.github/workflows/pages.yml` deploys to GitHub Pages on each\\npush to main (turn on Settings \u2192 Pages \u2192 Source: GitHub Actions), and\\n`.github/workflows/docs.yml` checks the pages on each pull request.\\n","_gitignore":"node_modules\\ndist\\n*.log\\n.DS_Store\\n","docs/collection.json":"{\\n  \\"title\\": \\"{{title}}\\",\\n  \\"glossary\\": \\"Glossary\\",\\n  \\"pages\\": [\\n    { \\"file\\": \\"welcome.md\\", \\"label\\": \\"Welcome\\" },\\n    { \\"file\\": \\"writing.md\\", \\"label\\": \\"Add a page\\", \\"buildsOn\\": [\\"welcome\\"] }\\n  ]\\n}\\n","docs/welcome.md":"---\\ndimensional: 0.5\\nlayers: explain\\n---\\n\\n# {{title}}\\n\\nGuide \xB7 Layers: overview \xB7 explanation \xB7 reference\\n\\nThis site is a starter: two pages, the reader that shows them, and the checks that keep them honest. Read each section\'s first paragraph, then open the ones you want with the switch by its heading, or press `D`.\\n\\n## Every section is short first and deep on request\\n\\nEach section opens with a paragraph that makes its point. The rest folds underneath it in named layers, so a reader who stops at the first paragraphs still has the whole document in brief.\\n\\n::: explanation\\nThe layers here are the `explain` model: an overview, then an explanation of why and how, then reference detail. Another model may suit your pages better: `procedure` for runbooks (steps, with reasons, troubleshooting) or `decision` for proposals (the decision, the case, the evidence). Front matter names the model, and the line under the title lists its layers.\\n\\nEach layer means the same thing in every section, so a reader who wants the reasons opens Explanation wherever they are. And each one stands alone: an opened section relies only on the first paragraphs before it.\\n:::\\n\\n::: reference\\n| Key | Does |\\n|---|---|\\n| `D` / `Shift+D` | every section one layer deeper / shallower |\\n| `/` | find in the page, deeper layers included |\\n| `G` | the contents |\\n:::\\n\\n## The pages are Markdown files in docs\\n\\nEach page is a file in `docs/`, and `docs/collection.json` lists them in order. Edit one while `npm run dev` is running and the page reloads.\\n\\n::: explanation\\nThis page is in the authoring form: each `:::` block is a layer. GitHub doesn\'t fold that form, so before you push a page people will read on GitHub, run `npx dmdoc format docs/welcome.md --write`. It turns each block into a `<details>` block, which GitHub folds and the reader reads the same way.\\n:::\\n\\n::: reference\\n```text\\ndocs/\\n  collection.json   the pages, their order, and what each builds on\\n  welcome.md        this page\\n  writing.md        how to add one\\nsrc/main.tsx        the reader: theme, routes, which features are on\\nvite.config.ts      the plugin that reads docs/ at build time\\n```\\n:::\\n\\n## Checks run before anything ships\\n\\n`npm run check` lints every page: structure, headings that state a point, and first paragraphs within their word budget. The included GitHub workflow runs the same checks on every pull request, and flags layers that fell out of step.\\n\\n::: explanation\\nLint catches what a script can: blocks that don\'t close, layers out of order, a first paragraph over 80 words, a heading over ten. The workflow in `.github/workflows/docs.yml` adds two checks that need history. Code quoted with `::: code path#symbol` must still match the file it came from, and a section where a deeper layer changed a number its first paragraph didn\'t follow gets a warning on the pull request.\\n\\nWhether each layer reads well is still a person\'s call. Read the short version through (`npm run short`) after any big change.\\n:::\\n","docs/writing.md":"---\\ndimensional: 0.5\\nlayers: procedure\\n---\\n\\n# Add a page\\n\\nGuide \xB7 Layers: steps \xB7 with reasons \xB7 troubleshooting\\n\\nThree steps: write the file, list it in the manifest, check it. An agent can do the first one for you.\\n\\n## Write the page, or have an agent write it\\n\\nCreate a Markdown file in `docs/` with front matter naming a layer model, a title, the legend line under it, and sections that each open with a short paragraph. Or ask an agent with the writing skill to write or convert it.\\n\\n::: with reasons\\nWriting the layers by hand works, but it\'s the part models do well and people tire of: keeping every section\'s first paragraph short and every deeper layer to what its name promises. The skill writes the whole short version first, then each section\'s other layers, then lints until it\'s clean, so you check its work rather than doing it.\\n\\n```sh\\nclaude plugin marketplace add jekrch/dimensional-docs\\nclaude plugin install dimensional-docs@dimensional-docs\\n```\\n\\nThen ask: \\"Write a dimensional doc in docs/ about how our deploys work, from these notes.\\"\\n:::\\n\\n::: troubleshooting\\nTo see a draft folded before it\'s in the site, paste it into the [playground](https://jekrch.github.io/dimensional-docs/playground.html), which shows lint beside it.\\n:::\\n\\n## List it in the manifest\\n\\nAdd the file to `pages` in `docs/collection.json`, where it should sit in the reading order. Name the pages it relies on in `buildsOn`.\\n\\n::: with reasons\\nThe manifest gives the reader its order, its contents rail and its pager. `buildsOn` tells readers what to read first, and lets a term defined on an earlier page be explained there rather than again.\\n:::\\n\\n::: troubleshooting\\nA page that isn\'t listed doesn\'t appear: the plugin builds only what the manifest names. To group pages under a heading, wrap them as `{ \\"group\\": \\"Guides\\", \\"dir\\": \\"guides\\", \\"pages\\": [...] }`.\\n:::\\n\\n## Check it, then read it closed\\n\\nRun `npm run check`, fix what it reports, then read the page with every section at its first layer. If the first paragraphs don\'t read as one piece, fix those before anything else.\\n\\n::: with reasons\\nThe first layers are the document most readers get, and the outline is how they find their way, so both have to stand alone. Lint can count words and check structure; only reading it tells you whether it flows.\\n:::\\n\\n::: troubleshooting\\nA word-budget warning usually means a section is doing two jobs: split it in two rather than trimming it to fit. A `legend` error means the line under the title must list the model\'s layers, as in `Guide \xB7 Layers: steps \xB7 with reasons \xB7 troubleshooting`.\\n:::\\n","index.html":"<!doctype html>\\n<html lang=\\"en\\">\\n  <head>\\n    <meta charset=\\"utf-8\\" />\\n    <meta name=\\"viewport\\" content=\\"width=device-width, initial-scale=1, viewport-fit=cover\\" />\\n    <title>{{title}}</title>\\n    <meta name=\\"description\\" content=\\"{{title}}: documentation that reads short and opens deep.\\" />\\n  </head>\\n  <body>\\n    <div id=\\"app\\"></div>\\n    <script type=\\"module\\" src=\\"/src/main.tsx\\"></script>\\n  </body>\\n</html>\\n","package.json":"{\\n  \\"name\\": \\"{{name}}\\",\\n  \\"private\\": true,\\n  \\"version\\": \\"0.0.0\\",\\n  \\"type\\": \\"module\\",\\n  \\"scripts\\": {\\n    \\"dev\\": \\"vite\\",\\n    \\"build\\": \\"vite build\\",\\n    \\"preview\\": \\"vite preview\\",\\n    \\"check\\": \\"dmdoc lint docs/collection.json --root .\\",\\n    \\"short\\": \\"dmdoc versions docs/welcome.md --short\\"\\n  },\\n  \\"dependencies\\": {\\n    \\"@jekrch/dimensional-docs\\": \\"{{range}}\\",\\n    \\"react\\": \\"^19.0.0\\",\\n    \\"react-dom\\": \\"^19.0.0\\"\\n  },\\n  \\"devDependencies\\": {\\n    \\"@jekrch/dmdoc\\": \\"{{range}}\\",\\n    \\"@types/node\\": \\"^22.0.0\\",\\n    \\"@types/react\\": \\"^19.0.0\\",\\n    \\"@types/react-dom\\": \\"^19.0.0\\",\\n    \\"@vitejs/plugin-react\\": \\"^6.0.0\\",\\n    \\"typescript\\": \\"^5.6.0\\",\\n    \\"vite\\": \\"^8.0.0\\"\\n  }\\n}\\n","src/main.tsx":"/// <reference types=\\"@jekrch/dimensional-docs/client\\" />\\nimport { StrictMode, useMemo, useState } from \\"react\\";\\nimport { createRoot } from \\"react-dom/client\\";\\nimport { COBALT, DimDoc, hashRoute, localStore, markdownCollection, type ColorMode } from \\"@jekrch/dimensional-docs\\";\\nimport \\"@jekrch/dimensional-docs/styles.css\\";\\nimport \\"./site.css\\";\\n// Every page in the manifest, parsed at build time by the Vite plugin.\\nimport docs from \\"../docs/collection.json?dimensional\\";\\n\\nfunction App() {\\n  const route = useMemo(() => hashRoute(), []);\\n  const storage = useMemo(() => localStore(\\"{{name}}\\"), []);\\n  const collection = useMemo(() => markdownCollection(docs), []);\\n  const [mode, setMode] = useState<ColorMode>(\\"auto\\");\\n  return (\\n    <DimDoc\\n      {...collection}\\n      route={route}\\n      storage={storage}\\n      theme={COBALT}\\n      colorMode={mode}\\n      onColorModeChange={setMode}\\n      colorModeSwitch\\n      // Every layer in the page\'s HTML, folded, so find-in-page reaches it.\\n      allLayers\\n      exportMarkdown\\n    />\\n  );\\n}\\n\\ncreateRoot(document.getElementById(\\"app\\")!).render(\\n  <StrictMode>\\n    <App />\\n  </StrictMode>,\\n);\\n","src/site.css":"/* The reader draws the pages; this only sets the page behind them.\\n   Swap COBALT in main.tsx for TEAL or EMBER, or see the Themes reference\\n   for your own tokens. */\\nhtml,\\nbody {\\n  margin: 0;\\n  background: #ffffff;\\n}\\n@media (prefers-color-scheme: dark) {\\n  html,\\n  body {\\n    background: #0e1014;\\n  }\\n}\\n","tsconfig.json":"{\\n  \\"compilerOptions\\": {\\n    \\"target\\": \\"ES2022\\",\\n    \\"lib\\": [\\"ES2022\\", \\"DOM\\", \\"DOM.Iterable\\"],\\n    \\"module\\": \\"ESNext\\",\\n    \\"moduleResolution\\": \\"Bundler\\",\\n    \\"jsx\\": \\"react-jsx\\",\\n    \\"strict\\": true,\\n    \\"noEmit\\": true,\\n    \\"isolatedModules\\": true,\\n    \\"skipLibCheck\\": true,\\n    \\"types\\": [\\"vite/client\\", \\"node\\"]\\n  },\\n  \\"include\\": [\\"src\\", \\"vite.config.ts\\"]\\n}\\n","vite.config.ts":"import react from \\"@vitejs/plugin-react\\";\\nimport { dimensional } from \\"@jekrch/dimensional-docs/vite\\";\\nimport { defineConfig } from \\"vite\\";\\n\\n// `dimensional()` reads docs/*.md and docs/collection.json at build time,\\n// so the browser gets parsed pages, not a Markdown parser. BASE is set by\\n// the Pages workflow to the repo\'s path (/<repo>/).\\nexport default defineConfig({\\n  base: process.env.BASE ?? \\"/\\",\\n  plugins: [react(), dimensional()],\\n});\\n"}');
  return readStarter(resolve5(dirname4(fileURLToPath2(import.meta.url)), "../../starter"));
}
function packageName(folder) {
  const n = basename2(resolve5(folder)).toLowerCase().replace(/[^a-z0-9._~-]+/g, "-").replace(/^[._-]+|-+$/g, "");
  return n || "docs";
}
function titleOf(folder) {
  const words = basename2(resolve5(folder)).replace(/[-_.]+/g, " ").trim();
  return words ? words[0].toUpperCase() + words.slice(1) : "Docs";
}
function rangeFor(version) {
  const m = /^(\d+)\.(\d+)\.\d+$/.exec(version);
  return m ? `^${m[1]}.${m[2]}.0` : "latest";
}
function isEmpty(dir) {
  return !existsSync4(dir) || readdirSync2(dir).filter((f) => f !== ".git").length === 0;
}
function createSite(target, opts) {
  const dir = resolve5(target);
  if (!isEmpty(dir)) throw new Error(`new: ${basename2(dir)} isn't empty. Pick a new folder.`);
  const values = { name: opts.name ?? packageName(dir), title: opts.title ?? titleOf(dir), range: opts.range };
  for (const [path, text] of Object.entries(opts.files ?? starterFiles())) {
    const out = join5(dir, path === "_gitignore" ? ".gitignore" : path);
    const fill = (k) => path.endsWith(".json") ? JSON.stringify(values[k]).slice(1, -1) : values[k];
    mkdirSync2(dirname4(out), { recursive: true });
    writeFileSync(out, FILLED.includes(path) ? text.replace(/\{\{(name|title|range)\}\}/g, (_, k) => fill(k)) : text);
  }
  return { dir, name: values.name, title: values.title };
}
function manager(agent = process.env.npm_config_user_agent ?? "") {
  for (const m of ["pnpm", "yarn", "bun"]) if (agent.startsWith(m)) return m;
  return "npm";
}

// src/cli/main.ts
var VERSION = true ? "0.4.0" : "dev";
var USAGE = `dmdoc: tools for dimensional documents

Usage:
  dmdoc new [<folder>] [--title <title>]
      Start a docs site in a new folder (default: docs): Markdown pages in
      docs/ shown in the dimensional-docs reader, a lint script, and
      workflows for GitHub Pages and for checking pages on pull requests.
      The title defaults to the folder's name.

  dmdoc lint <file>... [--root <dir>] [--json | --format github] [--errors-only]
      Check structure and the writing rules a script can check.
      Exits 1 on any error. --root checks code bindings against a repo.
      A .json file is a collection manifest: lints it, each of its
      documents, and what spans them (terms, links between pages).

  dmdoc init <file> [-o <out>] [--write] [--layers <model>] [--blocks plain]
      Start a dimensional document from a Markdown file: front matter
      naming the model (explain by default; procedure, decision, report,
      audience, scope, teach), a title if it has none, and the legend
      under it. Keeps what's there. Prints it, writes <out>, or rewrites
      <file> (--write). Lint it after: it says what to write.

  dmdoc format <file> [-o <out>] [--write] [--check] [--root <dir>] [--blocks quoted|plain]
      Write the published form of a document in either form. Prints it,
      writes it to <out>, or rewrites <file> (--write). --check writes
      nothing and exits 1 when <out>, or else <file>, differs from it.
      --root fills code facets from a repo. --blocks rewrites every block
      quoted (each line under a >, the default) or plain (as written,
      easier to edit by hand), and the front matter's blocks: to match.

  dmdoc versions <file> [--short | --full | --layer <name|n> | --outline | --path <section>]
                              [--facets] [-o <out>] [--write [--check]]
      Cut one version: the first layer by default. --layer takes a layer's
      name ("reference") or number. --path takes a section's number (0 for
      the intro), id or heading, and gives it with every layer and its code;
      with --layer, only those layers (comma-separated) and its code. --write puts <name>.short.md,
      <name>.full.md and <name>.outline.md beside <file>; with --check it
      writes nothing and exits 1 when any of them is missing or stale.

  dmdoc find <query> <file>... [--limit <n>] [--json]
      Which sections mention the query, best first, each with its number
      for --path and the layer each hit is in. Every word of the query must
      appear in one block; "quote" a phrase to keep it together.

  dmdoc refresh <file>... [--root <dir>] [--check [--diff]] [--json | --format github]
      Re-quote every dd:code binding from the repo. --check exits 1 when
      a snippet is stale instead of rewriting it; --diff shows how.

  dmdoc drift <file>... [--since <ref>] [--root <dir>] [--strict] [--json | --format github]
      What changed since <ref> (default HEAD) that a section's layers don't
      agree on yet: a deeper layer edited under an unchanged first layer, a
      number one layer dropped that another still states, a quoted file
      changed under unchanged prose. Warnings; --strict exits 1 on any.

  dmdoc html <file> [-o <out>] [--figures <module> [--framework <path>]]
                     [--css <file>]... [--theme <name>] [--artifact] [--root <dir>]
      Write the document as one web page that needs nothing else: every
      layer, search, the colour switch, and its figures live. Prints it, or
      writes <out>. --figures names a module exporting the figure registry
      (FIGURES, or its default export) as a site gives DimDoc; it's built
      with the project's esbuild, else one dmdoc installs once into
      ~/.cache/dmdoc. --framework is the path the figures import the
      framework by, when not @jekrch/dimensional-docs. CSS the figures
      import comes along; --css adds a stylesheet of your own (repeatable).
      --theme is a family following the reader's colour scheme: cobalt
      (the default), ember, teal, rfc or draft, or an editor palette:
      solarized, catppuccin or nord. Or one theme by name (teal-dark).
      --artifact leaves out the download control and the code behind it,
      for hosts that never let a page save a file, such as a Claude artifact.
      Code is coloured when the project has Shiki.

  dmdoc mcp [<file|dir>...]
      Serve documents to any agent over the Model Context Protocol
      (stdio). Its tools follow the reading path: outline, find, open one
      section at the layers it needs, and read a whole document at one
      layer. Directories (default: .) are searched for dimensional .md
      files. Read-only. Add it to a client as: npx -y @jekrch/dmdoc mcp docs

  dmdoc --version

The repo root defaults to the nearest directory above the file with a .git.
`;
var defaultIo = {
  out: (s) => process.stdout.write(s),
  err: (s) => process.stderr.write(s),
  cwd: process.cwd()
};
function run(argv, io = defaultIo) {
  const [command, ...rest] = argv;
  if (!command || command === "-h" || command === "--help" || command === "help") {
    io.out(USAGE);
    return command ? 0 : 2;
  }
  if (command === "--version" || command === "-v" || command === "version") {
    io.out(`${VERSION}
`);
    return 0;
  }
  try {
    switch (command) {
      case "new":
        return newSite(rest, io);
      case "lint":
        return lint(rest, io);
      case "init":
        return init(rest, io);
      case "format":
        return format(rest, io);
      case "mcp":
        return mcp(rest, io);
      case "versions":
        return versions(rest, io);
      case "find":
        return find(rest, io);
      case "refresh":
        return refresh(rest, io);
      case "drift":
        return drift(rest, io);
      case "html":
        return html(rest, io).catch((e) => {
          io.err(`${e instanceof Error ? e.message : String(e)}
`);
          return 2;
        });
      default:
        io.err(`Unknown command "${command}".

${USAGE}`);
        return 2;
    }
  } catch (e) {
    io.err(`${e instanceof Error ? e.message : String(e)}
`);
    return 2;
  }
}
function read(path) {
  if (!existsSync5(path)) throw new Error(`No such file: ${path}`);
  return readFileSync6(path, "utf8");
}
function styleOf(v) {
  if (v === void 0 || v === "text") return "text";
  if (v === "github") return "github";
  throw new Error(`--format takes text or github, not "${v}".`);
}
var ghData = (s) => s.replace(/%/g, "%25").replace(/\r/g, "%0D").replace(/\n/g, "%0A");
var ghProp = (s) => ghData(s).replace(/:/g, "%3A").replace(/,/g, "%2C");
function printDiagnostics(file, ds, io, style = "text") {
  for (const d of ds) {
    if (style === "github") {
      const at = d.line > 0 ? `,line=${d.line}` : "";
      io.out(`::${d.severity} file=${ghProp(file)}${at},title=${ghProp(`dmdoc ${d.rule}`)}::${ghData(d.message)}
`);
    } else io.out(`${file}:${d.line}  ${d.severity === "error" ? "error  " : "warning"}  ${d.message}  (${d.rule})
`);
  }
}
function lint(args, io) {
  const { values, positionals } = parseArgs({
    args,
    allowPositionals: true,
    options: { root: { type: "string" }, json: { type: "boolean" }, format: { type: "string" }, "errors-only": { type: "boolean" } }
  });
  if (!positionals.length) throw new Error("lint: name at least one file.");
  const style = styleOf(values.format);
  let errors = 0;
  let warnings = 0;
  const all = {};
  for (const file of positionals) {
    const path = resolve6(io.cwd, file);
    const withRoot = values.root !== void 0;
    const opts = withRoot ? { read: fileReader(repoRoot(file, values.root, io.cwd)) } : {};
    const byFile = {};
    if (/\.json$/i.test(file)) {
      const base = dirname5(path);
      const docs = (f) => existsSync5(resolve6(base, f)) ? readFileSync6(resolve6(base, f), "utf8") : null;
      for (const { file: f, ...d } of lintCollection(read(path), docs, opts)) {
        const name = f ? relative5(io.cwd, resolve6(base, f)) : file;
        (byFile[name] ??= []).push(d);
      }
      byFile[file] ??= [];
    } else {
      byFile[file] = lintDimensional(read(path), opts);
    }
    for (const [name, found] of Object.entries(byFile)) {
      let ds = found;
      if (values["errors-only"]) ds = ds.filter((d) => d.severity === "error");
      errors += ds.filter((d) => d.severity === "error").length;
      warnings += ds.filter((d) => d.severity === "warning").length;
      all[name] = ds;
      if (!values.json) printDiagnostics(name, ds, io, style);
    }
  }
  if (values.json) io.out(JSON.stringify(all, null, 2) + "\n");
  else if ((errors || warnings) && style === "text") io.out(`
${errors} error${errors === 1 ? "" : "s"}, ${warnings} warning${warnings === 1 ? "" : "s"}
`);
  return errors ? 1 : 0;
}
function format(args, io) {
  const { values, positionals } = parseArgs({
    args,
    allowPositionals: true,
    options: {
      out: { type: "string", short: "o" },
      write: { type: "boolean" },
      check: { type: "boolean" },
      root: { type: "string" },
      blocks: { type: "string" }
    }
  });
  const [file] = positionals;
  if (!file || positionals.length > 1) throw new Error("format: name one file.");
  const blocks = values.blocks;
  if (blocks !== void 0 && blocks !== "quoted" && blocks !== "plain") throw new Error(`format: --blocks takes quoted or plain, not "${blocks}".`);
  const path = resolve6(io.cwd, file);
  const root = repoRoot(file, values.root, io.cwd);
  const { text, diagnostics } = formatDimensional(read(path), { read: fileReader(root), blocks });
  printDiagnostics(file, diagnostics, { ...io, out: io.err });
  const target = values.write ? path : values.out ? resolve6(io.cwd, values.out) : null;
  if (values.check) {
    const checked = target ?? path;
    const current = existsSync5(checked) ? readFileSync6(checked, "utf8") : null;
    if (current !== text) {
      io.err(`${relative5(io.cwd, checked)} isn't formatted. Run dmdoc format ${file}${values.out ? ` -o ${values.out}` : " --write"}.
`);
      return 1;
    }
    return 0;
  }
  if (target) writeFileSync2(target, text);
  else io.out(text);
  return diagnostics.some((d) => d.severity === "error") ? 1 : 0;
}
function newSite(args, io) {
  const { values, positionals } = parseArgs({ args, allowPositionals: true, options: { title: { type: "string" } } });
  if (positionals.length > 1) throw new Error("new: name one folder.");
  const made = createSite(resolve6(io.cwd, positionals[0] ?? "docs"), { title: values.title, range: rangeFor(VERSION) });
  const m = manager();
  const run2 = (s) => m === "npm" ? `npm run ${s}` : `${m} ${s}`;
  const rel = relative5(io.cwd, made.dir) || ".";
  const cd = rel.startsWith("..") ? made.dir : rel;
  io.out(`Made "${made.title}" in ${cd}.

  cd ${cd}
  ${m} install
  ${run2("dev")}

The pages are in docs/. ${run2("check")} lints them; the site's own
"Add a page" explains the rest, including the writing skill for agents.
`);
  return 0;
}
function init(args, io) {
  const { values, positionals } = parseArgs({
    args,
    allowPositionals: true,
    options: { out: { type: "string", short: "o" }, write: { type: "boolean" }, layers: { type: "string" }, blocks: { type: "string" } }
  });
  const [file] = positionals;
  if (!file || positionals.length > 1) throw new Error("init: name one file.");
  const blocks = values.blocks;
  if (blocks !== void 0 && blocks !== "quoted" && blocks !== "plain") throw new Error(`init: --blocks takes quoted or plain, not "${blocks}".`);
  const path = resolve6(io.cwd, file);
  const text = initDimensional(read(path), { layers: values.layers, blocks });
  const target = values.write ? path : values.out ? resolve6(io.cwd, values.out) : null;
  if (!target) {
    io.out(text);
    return 0;
  }
  writeFileSync2(target, text);
  const shown = values.write ? file : values.out;
  io.err(`${shown}: started. Next: dmdoc lint ${shown}
`);
  return 0;
}
function mcp(args, io) {
  const { positionals } = parseArgs({ args, allowPositionals: true, options: {} });
  return serveMcp({ paths: positionals, cwd: io.cwd, version: VERSION }, io.err);
}
function versions(args, io) {
  const { values, positionals } = parseArgs({
    args,
    allowPositionals: true,
    options: {
      short: { type: "boolean" },
      full: { type: "boolean" },
      layer: { type: "string" },
      // The older name for --layer.
      depth: { type: "string" },
      outline: { type: "boolean" },
      path: { type: "string" },
      facets: { type: "boolean" },
      out: { type: "string", short: "o" },
      write: { type: "boolean" },
      check: { type: "boolean" }
    }
  });
  const [file] = positionals;
  if (!file || positionals.length > 1) throw new Error("versions: name one file.");
  if (values.check && !values.write) throw new Error("versions: --check goes with --write.");
  const path = resolve6(io.cwd, file);
  const src = read(path);
  const opts = { facets: values.facets };
  if (values.write) {
    const stem = join6(dirname5(path), basename3(path).replace(/\.md$/i, ""));
    let stale = 0;
    for (const [suffix, spec2] of [["short", "short"], ["full", "full"], ["outline", "outline"]]) {
      const target = `${stem}.${suffix}.md`;
      const text2 = cutVersion(src, spec2, opts);
      if (values.check) {
        if (!existsSync5(target) || readFileSync6(target, "utf8") !== text2) {
          io.err(`${relative5(io.cwd, target)} is out of date. Run dmdoc versions ${file} --write.
`);
          stale++;
        }
        continue;
      }
      writeFileSync2(target, text2);
      io.out(`${relative5(io.cwd, target)}
`);
    }
    return stale ? 1 : 0;
  }
  const layer = values.layer ?? values.depth;
  const narrows = values.path !== void 0 && values.layer !== void 0;
  const chosen = [values.short, values.full, values.layer !== void 0 && !narrows, values.depth !== void 0, values.outline, values.path !== void 0].filter(Boolean).length;
  if (chosen > 1) throw new Error("versions: choose one of --short, --full, --layer, --outline, --path (--layer may narrow --path).");
  let spec = "short";
  if (values.full) spec = "full";
  else if (values.outline) spec = "outline";
  else if (values.path !== void 0) {
    const layers = narrows ? values.layer.split(",").map((l) => l.trim()).filter(Boolean) : void 0;
    spec = layers ? { path: values.path, layers } : { path: values.path };
  } else if (layer !== void 0) {
    const n = Number(layer);
    if (/^\s*-?\d/.test(layer) && (!Number.isInteger(n) || n < 1)) throw new Error("versions: --layer takes a layer's name, or a whole number from 1.");
    spec = { layer: Number.isInteger(n) ? n : layer };
  }
  const text = cutVersion(src, spec, opts);
  if (values.out) writeFileSync2(resolve6(io.cwd, values.out), text);
  else io.out(text);
  return 0;
}
function find(args, io) {
  const { values, positionals } = parseArgs({
    args,
    allowPositionals: true,
    options: { limit: { type: "string" }, json: { type: "boolean" } }
  });
  const [query, ...files] = positionals;
  if (!query || !files.length) throw new Error("find: give a query, then at least one file.");
  const limit = values.limit === void 0 ? 10 : Number(values.limit);
  if (!Number.isInteger(limit) || limit < 1) throw new Error("find: --limit takes a whole number from 1.");
  const docs = files.map((file) => ({ file, src: read(resolve6(io.cwd, file)) }));
  const found = findInDocs(docs, query, { limit });
  if (values.json) io.out(JSON.stringify(found, null, 2) + "\n");
  else if (found.length) io.out(formatFind(found) + "\n");
  else io.err(`No section mentions "${query}".
`);
  return found.length ? 0 : 1;
}
function refresh(args, io) {
  const { values, positionals } = parseArgs({
    args,
    allowPositionals: true,
    options: { root: { type: "string" }, check: { type: "boolean" }, diff: { type: "boolean" }, json: { type: "boolean" }, format: { type: "string" } }
  });
  if (!positionals.length) throw new Error("refresh: name at least one file.");
  if (values.diff && !values.check) throw new Error("refresh: --diff goes with --check.");
  const style = styleOf(values.format);
  const quiet = values.json || style === "github";
  let failed = false;
  let stale = false;
  const all = {};
  for (const file of positionals) {
    const path = resolve6(io.cwd, file);
    const src = read(path);
    const r = refreshSnippets(src, fileReader(repoRoot(file, values.root, io.cwd)));
    all[file] = { diagnostics: r.diagnostics, bindings: r.bindings };
    if (!values.json) printDiagnostics(file, r.diagnostics, io, style);
    failed ||= r.diagnostics.some((d) => d.severity === "error");
    const updated = r.bindings.filter((b) => b.status === "updated");
    if (values.check) {
      for (const b of updated) {
        if (values.json) continue;
        if (style === "github") printDiagnostics(file, [{ rule: "stale-snippet", severity: "error", line: b.line, message: `The snippet from ${b.ref} is out of date. Run dmdoc refresh ${file}.` }], io, style);
        else io.out(`${file}:${b.line}  stale  ${b.ref}
`);
        if (values.diff && style === "text") io.out(snippetDiff(b.before ?? [], b.after ?? []));
      }
      stale ||= updated.length > 0;
    } else if (r.text !== src) {
      writeFileSync2(path, r.text);
      if (!quiet) io.out(`${file}: ${updated.length} snippet${updated.length === 1 ? "" : "s"} updated
`);
    }
  }
  if (values.json) io.out(JSON.stringify(all, null, 2) + "\n");
  return failed || stale ? 1 : 0;
}
function snippetDiff(before, after) {
  let head = 0;
  while (head < before.length && head < after.length && before[head] === after[head]) head++;
  let tail = 0;
  while (tail < before.length - head && tail < after.length - head && before[before.length - 1 - tail] === after[after.length - 1 - tail]) tail++;
  const ctx = (ls) => ls.map((l) => `    ${l}
`).join("");
  const keep = 2;
  return (head > keep ? "    \u2026\n" : "") + ctx(before.slice(Math.max(0, head - keep), head)) + before.slice(head, before.length - tail).map((l) => `  - ${l}
`).join("") + after.slice(head, after.length - tail).map((l) => `  + ${l}
`).join("") + ctx(before.slice(before.length - tail, before.length - tail + keep)) + (tail > keep ? "    \u2026\n" : "");
}
async function html(args, io) {
  const { values, positionals } = parseArgs({
    args,
    allowPositionals: true,
    options: {
      out: { type: "string", short: "o" },
      figures: { type: "string" },
      framework: { type: "string" },
      css: { type: "string", multiple: true },
      artifact: { type: "boolean" },
      theme: { type: "string" },
      root: { type: "string" }
    }
  });
  if (positionals.length !== 1) throw new Error("html: name one document.");
  if (values.framework && !values.figures) throw new Error("html: --framework goes with --figures.");
  const file = positionals[0];
  const path = resolve6(io.cwd, file);
  read(path);
  const r = await buildHtml({
    file: path,
    repo: repoRoot(file, values.root, io.cwd),
    figures: values.figures && resolve6(io.cwd, values.figures),
    framework: values.framework && resolve6(io.cwd, values.framework),
    css: values.css?.map((f) => resolve6(io.cwd, f)),
    theme: values.theme,
    artifact: values.artifact,
    log: io.err
  });
  printDiagnostics(file, r.diagnostics, { ...io, out: io.err });
  const errors = r.diagnostics.some((d) => d.severity === "error");
  if (r.missingFigures.length) {
    io.err(`${file}: no figure registered as ${r.missingFigures.map((f) => `"${f}"`).join(", ")}; ${r.missingFigures.length === 1 ? "it shows its" : "they show their"} fallback.
`);
  } else if (r.figureIds.length && !values.figures) {
    io.err(`${file}: ${r.figureIds.length} figure${r.figureIds.length === 1 ? "" : "s"} show their fallback; --figures <module> makes them live.
`);
  }
  if (values.out) {
    writeFileSync2(resolve6(io.cwd, values.out), r.html);
    io.err(`${values.out}: ${(Buffer.byteLength(r.html) / 1024).toFixed(0)} KB${values.figures ? `, ${r.figureIds.length - r.missingFigures.length} live figure${r.figureIds.length - r.missingFigures.length === 1 ? "" : "s"}` : ""}
`);
  } else {
    io.out(r.html);
  }
  return errors ? 1 : 0;
}
function drift(args, io) {
  const { values, positionals } = parseArgs({
    args,
    allowPositionals: true,
    options: { since: { type: "string" }, root: { type: "string" }, strict: { type: "boolean" }, json: { type: "boolean" }, format: { type: "string" } }
  });
  if (!positionals.length) throw new Error("drift: name at least one file.");
  const style = styleOf(values.format);
  const since = values.since ?? "HEAD";
  let warnings = 0;
  const all = {};
  const changedBy = /* @__PURE__ */ new Map();
  for (const file of positionals) {
    const path = resolve6(io.cwd, file);
    const now = read(path);
    const top = gitTop(path);
    if (!changedBy.has(top)) {
      checkRef(top, since);
      changedBy.set(top, changedSince(top, since));
    }
    const root = repoRoot(file, values.root, io.cwd);
    const changed = changedBy.get(top).map((p) => relative5(root, p).split("\\").join("/")).filter((p) => !p.startsWith(".."));
    const ds = driftDimensional(showAt(top, since, path), now, { changed, base: since });
    all[file] = ds;
    warnings += ds.length;
    if (!values.json) printDiagnostics(file, ds, io, style);
  }
  if (values.json) io.out(JSON.stringify(all, null, 2) + "\n");
  else if (warnings && style === "text") io.out(`
${warnings} warning${warnings === 1 ? "" : "s"} since ${since}
`);
  return values.strict && warnings ? 1 : 0;
}

// src/cli/bin.ts
var code = run(process.argv.slice(2));
if (typeof code === "number") process.exitCode = code;
else void code.then((c) => process.exitCode = c);
//# sourceMappingURL=cli.js.map