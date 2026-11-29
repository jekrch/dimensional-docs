import type { Collection } from "../collection";
import type { Block, CodeKind, CodeLine, ParsedDoc } from "../model";
import { mapBlocks } from "../tools/fill";

/**
 * Colouring code blocks at build time, with Shiki (an optional peer): the
 * grammars VS Code uses, run once here so the page ships each block's runs
 * and their kinds, not a highlighter. Shiki's CSS-variables theme names a
 * kind for every run; those fold to the six `CodeKind`s, which the
 * stylesheet colours per theme (`--dd-code-keyword` and the rest). Without
 * Shiki, or for a language it doesn't know, a block stays plain.
 */

type Shiki = typeof import("shiki");
type Highlighter = Awaited<ReturnType<Shiki["createHighlighter"]>>;
/** A fence name Shiki knows, checked against its list before it's used. */
type Lang = import("shiki").BundledLanguage;

const THEME = "dd";
const PREFIX = "--dd-shiki-";

/** Shiki's kinds (its CSS variable names, after `token-`) to ours. */
const KINDS: Record<string, CodeKind | undefined> = {
  keyword: "keyword",
  string: "string",
  "string-expression": "string",
  link: "string",
  comment: "comment",
  function: "function",
  constant: "constant",
  punctuation: "punct",
};

/** Fence names that mean "no language". */
const PLAIN = new Set(["", "text", "txt", "plain", "plaintext"]);

let shiki: Promise<{ h: Highlighter; known: Set<string> } | null> | null = null;

function load(importShiki: () => Promise<Shiki> = () => import("shiki")) {
  shiki ??= importShiki().then(
    async (s) => {
      const theme = s.createCssVariablesTheme({ name: THEME, variablePrefix: PREFIX });
      const h = await s.createHighlighter({ themes: [theme], langs: [] });
      return { h, known: new Set(Object.keys(s.bundledLanguages)) };
    },
    () => null,
  );
  return shiki;
}

/** Highlighted blocks by language and text, so a reload re-tokenizes only what changed. */
const cache = new Map<string, CodeLine[] | null>();

/**
 * A block's runs: Shiki's tokens with whitespace and unknown kinds made
 * plain and neighbours of one kind merged. Null when they don't spell `v`
 * exactly, so a quirk of Shiki's never changes the code a reader sees.
 */
function tokenize(h: Highlighter, lang: string, v: string): CodeLine[] | null {
  const { tokens } = h.codeToTokens(v, { lang: lang as Lang, theme: THEME });
  const lines = tokens.map((line) => {
    const out: CodeLine = [];
    for (const t of line) {
      const m = /--dd-shiki-token-([a-z-]+)/.exec(t.color ?? "");
      const kind = m && t.content.trim() ? KINDS[m[1]] : undefined;
      const last = out[out.length - 1];
      const lastKind = last === undefined ? null : typeof last === "string" ? undefined : last[1];
      if (last !== undefined && lastKind === kind) {
        out[out.length - 1] = typeof last === "string" ? last + t.content : [last[0] + t.content, last[1]];
      } else {
        out.push(kind ? [t.content, kind] : t.content);
      }
    }
    return out;
  });
  const text = lines.map((l) => l.map((t) => (typeof t === "string" ? t : t[0])).join("")).join("\n");
  return text === v ? lines : null;
}

/** The languages a document's code blocks are in, as Shiki names them. */
function languages(docs: ParsedDoc[], known: Set<string>): Set<string> {
  const out = new Set<string>();
  for (const d of docs) {
    mapBlocks(d, (b) => {
      const lang = b.t === "code" ? b.lang.toLowerCase() : "";
      if (lang && !PLAIN.has(lang) && known.has(lang)) out.add(lang);
      return b;
    });
  }
  return out;
}

/**
 * A copy of a document (or every page of a collection) with its code blocks
 * coloured. Leaves it as it is when Shiki isn't installed. `importShiki`
 * loads it from somewhere other than beside this module (the CLI looks in
 * the document's project).
 */
export async function highlightCode<T extends ParsedDoc | Collection>(data: T, importShiki?: () => Promise<Shiki>): Promise<T> {
  const s = await load(importShiki);
  if (!s) return data;
  const docs = "pages" in data ? data.pages.map((p) => p.doc) : [data as ParsedDoc];
  const langs = languages(docs, s.known);
  const loaded = new Set(s.h.getLoadedLanguages());
  await Promise.all([...langs].filter((l) => !loaded.has(l)).map((l) => s.h.loadLanguage(l as Lang)));

  const colour = (d: ParsedDoc): ParsedDoc =>
    mapBlocks(d, (b): Block => {
      if (b.t !== "code") return b;
      const lang = b.lang.toLowerCase();
      if (!langs.has(lang)) return b;
      const key = `${lang}\0${b.v}`;
      let tokens = cache.get(key);
      if (tokens === undefined) {
        try {
          tokens = tokenize(s.h, lang, b.v);
        } catch {
          tokens = null;
        }
        if (cache.size > 4000) cache.clear();
        cache.set(key, tokens);
      }
      return tokens ? { ...b, tokens } : b;
    });

  if ("pages" in data) return { ...data, pages: data.pages.map((p) => ({ ...p, doc: colour(p.doc) })) };
  return colour(data as ParsedDoc) as T;
}
