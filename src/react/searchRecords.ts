import { Children, Fragment, isValidElement } from "react";
import type { ReactElement, ReactNode } from "react";
import type { SearchKind, SearchRecord } from "../core/search";
import type { Facet } from "./context";
import { Layer, Section, type SectionProps } from "./Section";

/**
 * Search records for a page written as React rather than Markdown, read off
 * its element tree without rendering it: every `Section`, every `Layer` of
 * each (folded or not), the code and facets beside them, the lede. Text is
 * whatever strings the tree holds; a component that draws its own text from
 * elsewhere (a figure, a code viewer that loads a file) adds nothing, so a
 * page that needs those found passes its own `search` records.
 */

const BLOCKS = new Set([
  "p", "li", "pre", "td", "th", "tr", "dt", "dd", "h1", "h2", "h3", "h4", "h5", "h6",
  "blockquote", "figcaption", "caption", "div", "section", "table", "ul", "ol", "dl", "figure",
]);

type Emit = (text: string, kind: "text" | "code") => void;

/** The text in a tree, block by block. */
function walk(node: ReactNode, emit: Emit, buf: { s: string }, kind: "text" | "code" = "text"): void {
  if (node === null || node === undefined || typeof node === "boolean") return;
  if (typeof node === "string" || typeof node === "number") {
    buf.s += String(node);
    return;
  }
  if (Array.isArray(node)) {
    for (const n of node) walk(n, emit, buf, kind);
    return;
  }
  if (!isValidElement(node)) return;
  const el = node as ReactElement<{ children?: ReactNode }>;
  if (typeof el.type === "string") {
    if (el.type === "br") {
      buf.s += " ";
      return;
    }
    const block = BLOCKS.has(el.type);
    const k = el.type === "pre" ? "code" : kind;
    if (block) flush(emit, buf, kind);
    walk(el.props.children, emit, buf, k);
    if (block) flush(emit, buf, k);
    return;
  }
  walk(el.props.children, emit, buf, kind);
}

function flush(emit: Emit, buf: { s: string }, kind: "text" | "code") {
  const t = kind === "code" ? buf.s.replace(/^\n+|\s+$/g, "") : buf.s.replace(/\s+/g, " ").trim();
  buf.s = "";
  if (t) emit(t, kind);
}

/** All the text in a tree, as one line: a term's body, a source. */
export function nodeText(node: ReactNode): string {
  const parts: string[] = [];
  const buf = { s: "" };
  const emit: Emit = (t) => parts.push(t);
  walk(node, emit, buf);
  flush(emit, buf, "text");
  return parts.join(" ").replace(/\s+/g, " ").trim();
}

function records(node: ReactNode, base: Omit<SearchRecord, "kind" | "text">, facet = false): SearchRecord[] {
  const out: SearchRecord[] = [];
  const buf = { s: "" };
  const emit: Emit = (text, kind) => {
    const k: SearchKind = facet ? "facet" : kind;
    out.push({ ...base, kind: k, text });
  };
  walk(node, emit, buf);
  flush(emit, buf, "text");
  return out;
}

function layersOf(children: ReactNode): ReactElement<{ children?: ReactNode }>[] {
  return Children.toArray(children).filter(
    (c): c is ReactElement<{ children?: ReactNode }> => isValidElement(c) && c.type === Layer,
  );
}

interface SectionLike {
  id: string;
  title: string;
  children: ReactNode;
  facets: Facet[];
}

/**
 * A `Section`, or a host's own component wrapped round one: anything whose
 * children are `Layer`s, with an `id` (or a `step`, as one host names it).
 */
function asSection(el: ReactElement): SectionLike | null {
  const p = el.props as Partial<SectionProps> & { step?: string; children?: ReactNode };
  const id = typeof p.id === "string" ? p.id : typeof p.step === "string" ? p.step : null;
  if (el.type !== Section && !(typeof el.type !== "string" && id && layersOf(p.children).length > 0)) return null;
  if (!id) return null;
  const facets: Facet[] = [
    ...(p.code ? [{ name: "code", title: p.code.title, body: p.code.body }] : []),
    ...(p.facets ?? []),
  ];
  return { id, title: typeof p.title === "string" ? p.title : "", children: p.children, facets };
}

/** A hand-written page's records: its lede, then each section's heading, layers and facets. */
export function reactPageRecords(page: { id: string; gist?: ReactNode; lede?: ReactNode; children?: ReactNode }): SearchRecord[] {
  const out: SearchRecord[] = [];
  const head = { page: page.id, section: null, layer: -1 };
  out.push(...records(page.gist, head));
  if (page.lede !== undefined && page.lede !== page.gist) out.push(...records(page.lede, head));
  let num = 0;

  const visit = (node: ReactNode): void => {
    Children.forEach(node as ReactNode, (c) => {
      if (!isValidElement(c)) return;
      if (c.type === Fragment) return visit((c as ReactElement<{ children?: ReactNode }>).props.children);
      const s = asSection(c);
      if (!s) {
        // Not a section: look inside it (a context provider round the sections).
        const kids = (c as ReactElement<{ children?: ReactNode }>).props.children;
        if (kids !== undefined && layersOf(kids).length === 0) visit(kids);
        return;
      }
      if (s.title) num++;
      const base = { page: page.id, section: s.id, sectionTitle: s.title || undefined, num: s.title ? num : undefined };
      if (s.title) out.push({ ...base, layer: -1, kind: "heading", text: s.title });
      const layers = layersOf(s.children);
      if (layers.length) layers.forEach((l, i) => out.push(...records(l.props.children, { ...base, layer: layers.length > 1 ? i : -1 })));
      else out.push(...records(s.children, { ...base, layer: -1 }));
      for (const f of s.facets) out.push(...records(f.body, { ...base, layer: -1, label: f.name }, true));
    });
  };
  visit(page.children);
  return out;
}
