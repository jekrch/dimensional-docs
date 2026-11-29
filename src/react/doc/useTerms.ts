import { useCallback, useMemo } from "react";
import type { CiteDef, TermDef } from "../context";
import { sourceItemId, type PageProps } from "./types";

/**
 * Every term in the document (each page's, then the document's own), and
 * how a word on this page finds its meaning: the page's own first, then
 * the document's, then any page's.
 */
export function useTerms(pages: PageProps[], docTerms: Record<string, TermDef> | undefined, page: Pick<PageProps, "terms">) {
  const allTerms = useMemo(() => {
    const out: { key: string; def: TermDef }[] = [];
    for (const p of pages) for (const [id, def] of Object.entries(p.terms ?? {})) out.push({ key: `${p.id}/${id}`, def });
    for (const [id, def] of Object.entries(docTerms ?? {})) out.push({ key: id, def });
    return out;
  }, [pages, docTerms]);
  const term = useCallback(
    (id: string): TermDef | null =>
      page.terms?.[id] ?? docTerms?.[id] ?? allTerms.find((t) => t.key.endsWith(`/${id}`))?.def ?? null,
    [page.terms, docTerms, allTerms],
  );
  return { allTerms, term };
}

/** The page's sources by key, numbered down the list (null when none has a key), and a citation's source by its key. */
export function useCites(sources: PageProps["sources"]) {
  const cites = useMemo(() => {
    const out = new Map<string, CiteDef>();
    let n = 0;
    for (const g of sources ?? []) {
      g.items.forEach((body, i) => {
        n++;
        const key = g.keys?.[i];
        if (key && !out.has(key)) out.set(key, { n, id: sourceItemId(key), group: g.title, body });
      });
    }
    return out.size ? out : null;
  }, [sources]);
  const cite = useCallback((key: string) => cites?.get(key) ?? null, [cites]);
  return { cites, cite };
}
