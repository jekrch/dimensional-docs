import { useCallback, useEffect, useMemo, useState, type MutableRefObject } from "react";
import type { Route, StorageAdapter } from "../../core/adapters";
import { blockOf, clearHighlights, findRanges, flashBlock, paintHighlights, pickRange, sameBlock } from "../../core/highlight";
import { createSearchIndex, queryTerms, type SearchIndex, type SearchRecord } from "../../core/search";
import type { OpenFacet, TermDef } from "../context";
import type { SearchPage, SearchPick } from "../Search";
import { nodeText, reactPageRecords } from "../searchRecords";
import { GLOSSARY_ID, type FindState, type FindTarget, type PageProps } from "./types";

/**
 * Search across every page and layer, and the find bar that steps through
 * what it found. The index is built the first time search opens. A hit
 * opens its section to the hit's layer (`setOverrides`), and the jump to it
 * lands on the match (`pendingFind`, read by the jump).
 */
export function useDocSearch(opts: {
  search?: boolean;
  pages: PageProps[];
  levels: string[];
  glossary?: string;
  allTerms: { key: string; def: TermDef }[];
  storage: StorageAdapter;
  setOverrides: (f: (o: Record<string, number>) => Record<string, number>) => void;
  facetFind: MutableRefObject<string | null>;
  pendingFind: MutableRefObject<FindTarget | null>;
  findCurrent: MutableRefObject<Range | null>;
  navigate: (next: Route, how: "push" | "replace") => void;
  pageId: string;
  rootEl: HTMLElement | null;
  ready: boolean;
  overrides: Record<string, number>;
  pageDepth: number;
  facet: OpenFacet | null;
  painted: number;
}) {
  const { pages, allTerms, storage, setOverrides, facetFind, pendingFind, findCurrent, navigate, pageId, rootEl, ready, overrides, pageDepth, facet, painted } = opts;
  const searchOn = opts.search !== false;
  const [searchOpen, setSearchOpen] = useState(false);
  const [find, setFind] = useState<FindState | null>(null);
  const needIndex = searchOpen || find !== null;
  const searchPages: SearchPage[] = useMemo(
    () => pages.map((p) => ({ id: p.id, title: p.label ?? p.title, levels: p.levels ?? opts.levels })),
    [pages, opts.levels],
  );
  const index = useMemo<SearchIndex | null>(() => {
    if (!needIndex) return null;
    const records: SearchRecord[] = [];
    for (const p of pages) {
      if (p.id === GLOSSARY_ID && opts.glossary) continue;
      records.push({ page: p.id, section: null, layer: -1, kind: "page", text: p.title });
      const own = typeof p.search === "function" ? p.search() : p.search;
      records.push(...(own ?? reactPageRecords(p)));
      for (const g of p.sources ?? []) {
        for (const item of g.items) {
          const text = nodeText(item);
          if (text) records.push({ page: p.id, section: g.id, sectionTitle: g.title, layer: -1, kind: "source", text });
        }
      }
    }
    for (const { key, def } of allTerms) {
      const body = def.text ?? nodeText(def.body);
      const text = body ? `${def.label}: ${body}` : def.label;
      if (opts.glossary) {
        records.push({ page: GLOSSARY_ID, section: `term-${key.replace(/\//g, "-")}`, sectionTitle: def.label, layer: -1, kind: "term", text });
      } else {
        records.push({ page: def.page, section: def.section || null, sectionTitle: def.label, layer: -1, kind: "term", text });
      }
    }
    return createSearchIndex(records);
  }, [needIndex, pages, allTerms, opts.glossary]);

  const recentSearches = useCallback(() => storage.get<string[]>("searches", []), [storage]);
  /** Drops one recent search, or every one when given nothing. */
  const forgetSearch = useCallback(
    (q?: string) => storage.set("searches", q === undefined ? [] : recentSearches().filter((x) => x !== q)),
    [storage, recentSearches],
  );
  const openSearch = useCallback(() => setSearchOpen(true), []);

  /** Takes the reader to a hit: its page, its section opened to the hit's layer, the match marked. */
  const jumpToHit = useCallback(
    (rec: SearchRecord, query: string) => {
      if (rec.layer >= 0 && rec.section) {
        const key = `${rec.page}:${rec.section}`;
        setOverrides((o) => (o[key] === rec.layer ? o : { ...o, [key]: rec.layer }));
      }
      if (rec.kind !== "facet") facetFind.current = null;
      pendingFind.current = { record: rec, terms: queryTerms(query) };
      navigate({ page: rec.page, step: rec.section }, rec.page === pageId ? "replace" : "push");
    },
    [navigate, pageId],
  );

  const pickHit = useCallback(
    ({ hit, query, inOrder }: SearchPick) => {
      const q = query.trim();
      storage.set("searches", [q, ...recentSearches().filter((x) => x !== q)].slice(0, 6));
      const at = Math.max(0, inOrder.findIndex((h) => h.index === hit.index));
      setFind({ query: q, hits: inOrder, at });
      jumpToHit(hit.record, q);
    },
    [storage, recentSearches, jumpToHit],
  );

  const stepFind = useCallback(
    (delta: number) => {
      if (!find || find.hits.length === 0) return;
      const at = (find.at + delta + find.hits.length) % find.hits.length;
      setFind({ ...find, at });
      jumpToHit(find.hits[at].record, find.query);
    },
    [find, jumpToHit],
  );

  const closeFind = useCallback(() => {
    setFind(null);
    findCurrent.current = null;
    facetFind.current = null;
    clearHighlights();
  }, []);

  // Every match on the page marked while the find bar is up, again whenever
  // the content changes under it (a layer switched, a page turned).
  useEffect(() => {
    if (!find || !rootEl) return;
    const terms = queryTerms(find.query);
    const run = () => {
      const roots: Element[] = [...rootEl.querySelectorAll(".dd-prose"), ...document.querySelectorAll(".dd-root .dd-facet-body")];
      const all = findRanges(roots, terms);
      const cur = findCurrent.current?.startContainer.isConnected ? findCurrent.current : null;
      // A facet opened by the search: the match in it, scrolled to.
      if (facetFind.current) {
        const bodies = [...document.querySelectorAll(".dd-root .dd-facet-body")];
        const inFacet = pickRange(findRanges(bodies, terms), facetFind.current);
        if (inFacet) {
          findCurrent.current = inFacet;
          facetFind.current = null;
          const block = blockOf(inFacet);
          const box = block?.closest<HTMLElement>(".dd-facet-body");
          if (block && box) {
            const pad = Math.min(80, box.clientHeight / 4);
            box.scrollTo({ top: box.scrollTop + block.getBoundingClientRect().top - box.getBoundingClientRect().top - pad });
            flashBlock(block);
          }
          paintHighlights(all, sameBlock(all, inFacet));
          return;
        }
      }
      paintHighlights(all, sameBlock(all, cur));
    };
    // After the facet pane or a swapped layer has mounted.
    const raf = requestAnimationFrame(() => requestAnimationFrame(run));
    return () => cancelAnimationFrame(raf);
  }, [find, rootEl, pageId, ready, overrides, pageDepth, facet, painted]);
  useEffect(() => clearHighlights, []);
  return { searchOn, searchOpen, setSearchOpen, find, searchPages, index, recentSearches, forgetSearch, openSearch, pickHit, stepFind, closeFind };
}
