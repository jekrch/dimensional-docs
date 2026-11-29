import { useCallback, useEffect, useLayoutEffect, useRef, useState, type MutableRefObject } from "react";
import type { Route, StorageAdapter } from "../../core/adapters";
import { blockOf, findRanges, flashBlock, pickRange } from "../../core/highlight";
import { holdPlace, offsetIn, viewBottom, viewTop, type SpyState } from "../../core/scroll";
import type { OpenFacet, SectionEntry } from "../context";
import { GLOSSARY_ID, type FindTarget, type Host } from "./types";

/**
 * Making the jumps that have been asked for (a rail click, a link, opening
 * on a step, a search hit) once the page they're on is ready, and holding
 * the place while what's above it settles. A page reached from another
 * starts at its top; the first page shown goes back to where the reader
 * left it.
 */
export function useJumps(opts: {
  r: Route & { nonce: number };
  pageId: string;
  scroller: HTMLElement | null;
  rootEl: HTMLElement | null;
  ready: boolean;
  mode: Host["mode"];
  desktop: boolean;
  chrome: number;
  hostTop: number;
  reduced: boolean;
  storage: StorageAdapter;
  registry: MutableRefObject<Map<string, SectionEntry>>;
  setFacet: (f: OpenFacet | null) => void;
  setFacetExpanded: (v: boolean) => void;
  facetFind: MutableRefObject<string | null>;
  sectionNoun?: string;
  sectionNumber: (id: string) => number;
}) {
  const { r, pageId, scroller, rootEl, ready, mode, desktop, chrome, hostTop, reduced, storage, registry, setFacet, setFacetExpanded, facetFind, sectionNumber } = opts;
  const positions = useCallback(() => storage.get<Record<string, number>>("positions", {}), [storage]);

  // A jump that's been asked for (a rail click, a link, opening on a step)
  // and not yet made. `keep`: the page switch, which changes every section
  // at once, so the jump is instant and held while figures settle.
  const pending = useRef<{ page: string; step: string | null; keep?: boolean; find?: FindTarget } | null>(null);
  /** A search hit to land on with the next jump: set just before the navigation that makes it. */
  const pendingFind = useRef<FindTarget | null>(null);
  const seenNonce = useRef(-1);
  if (r.nonce !== seenNonce.current) {
    seenNonce.current = r.nonce;
    pending.current = { page: pageId, step: r.step, find: pendingFind.current ?? undefined };
    pendingFind.current = null;
  }
  /** The match the reader was taken to, marked apart from the others. */
  const findCurrent = useRef<Range | null>(null);
  const [painted, setPainted] = useState(0);
  const shownPage = useRef<string | null>(null);
  const pin = useRef<(() => void) | null>(null);
  useEffect(() => () => pin.current?.(), []);

  const jumpOffset = mode === "embedded" ? hostTop + 16 : (desktop ? 72 : 64) - chrome;
  useLayoutEffect(() => {
    const p = pending.current;
    if (!p || !scroller || !rootEl || p.page !== pageId || !ready) return;
    pending.current = null;
    pin.current?.();
    const samePage = shownPage.current === pageId;
    // The first page shown (opening the document, a reload) goes back to
    // where the reader left it; a page reached from another starts at its top.
    const first = shownPage.current === null;
    shownPage.current = pageId;
    const stepTop = (step: string): number | null => {
      const el = rootEl.querySelector(`[data-step="${CSS.escape(step)}"]`) ?? rootEl.querySelector(`#${CSS.escape(step)}`);
      return el ? Math.max(0, offsetIn(scroller, el) - jumpOffset) : null;
    };
    let top: number | null;
    if (p.step) top = stepTop(p.step) ?? (samePage ? null : 0);
    else if (mode === "embedded") {
      // In the host's page: up to the document's top when the reader is
      // below it, and left alone when the document first mounts.
      const docTop = Math.max(0, offsetIn(scroller, rootEl) - jumpOffset);
      top = samePage ? docTop : !first && scroller.scrollTop > docTop ? docTop : null;
    } else top = samePage || p.find || !first ? 0 : (positions()[pageId] ?? 0);
    // A search hit: land on the match itself when it's further into its
    // section than the view would show from the heading.
    const found = p.find ? landOnMatch(p.find, rootEl, p.step) : null;
    const matchTop = (): number | null => {
      if (!found || !found.isConnected) return null;
      const sectionTop = p.step ? stepTop(p.step) : 0;
      const view = viewBottom(scroller) - viewTop(scroller);
      const at = offsetIn(scroller, found);
      const want = Math.max(0, at - Math.max(jumpOffset, view * 0.3));
      return sectionTop !== null && at - sectionTop < view * 0.55 && at >= sectionTop ? sectionTop : want;
    };
    if (found) top = matchTop() ?? top;
    if (top === null) return;
    scroller.scrollTo({ top, behavior: samePage && !p.keep && !reduced ? "smooth" : "auto" });
    if (found) {
      flashBlock(found);
      setPainted((n) => n + 1);
      if (!samePage) pin.current = holdPlace(scroller, rootEl, matchTop);
      return;
    }
    if (!p.step || (samePage && !p.keep)) return;
    const step = p.step;
    pin.current = holdPlace(scroller, rootEl, () => stepTop(step));
  });

  /**
   * Finds a hit's words where its record lives and keeps that match as the
   * current one; returns the block to scroll to. A facet hit opens the facet.
   */
  function landOnMatch(f: FindTarget, root: HTMLElement, step: string | null): HTMLElement | null {
    const rec = f.record;
    const byId = step ? root.querySelector<HTMLElement>(`#${CSS.escape(step)}`) : null;
    if (rec.kind === "facet" && rec.section) {
      const facets = registry.current.get(rec.section)?.facets?.() ?? [];
      const fc = facets.find((x) => x.name === rec.label) ?? facets[0];
      if (fc) {
        setFacetExpanded(false);
        setFacet({ ...fc, section: rec.section, sectionLabel: `${opts.sectionNoun ?? "Section"} ${rec.num || sectionNumber(rec.section) || "·"}` });
        facetFind.current = rec.text;
      }
      findCurrent.current = null;
      return byId;
    }
    let scope: Element | null;
    if (!rec.section || rec.kind === "page") scope = root.querySelector(".dd-page-head");
    else if (rec.kind === "heading") scope = byId?.querySelector(":scope > h2") ?? byId;
    else scope = byId?.querySelector(":scope > .dd-section-body") ?? byId;
    if (!scope) return byId;
    const cur = pickRange(findRanges([scope], f.terms), rec.text);
    findCurrent.current = cur;
    return (cur ? blockOf(cur) : null) ?? (scope as HTMLElement);
  }

  return { positions, pending, pendingFind, findCurrent, painted };
}

/**
 * What the document remembers of the reader's place: the address follows
 * their section, each page's scroll position is kept, and a page read to
 * the end is marked read.
 */
export function useReadingPlace(opts: {
  open: boolean;
  pending: MutableRefObject<unknown>;
  spy: SpyState;
  pageId: string;
  record: (next: Route) => void;
  mode: Host["mode"];
  ready: boolean;
  storage: StorageAdapter;
  positions: () => Record<string, number>;
}) {
  const { open, pending, spy, pageId, record, mode, ready, storage, positions } = opts;
  // The address follows the reader's section.
  useEffect(() => {
    if (!open || pending.current) return;
    const t = window.setTimeout(() => record({ page: pageId, step: spy.step }), 200);
    return () => window.clearTimeout(t);
  }, [open, spy.step, pageId, record]);

  // Where each page was left, and which pages were read to the end.
  useEffect(() => {
    if (mode === "embedded" || pending.current || !ready) return;
    const t = window.setTimeout(() => storage.set("positions", { ...positions(), [pageId]: Math.round(spy.scrollTop) }), 400);
    return () => window.clearTimeout(t);
  }, [spy.scrollTop, pageId, mode, storage, positions]);
  const [finished, setFinished] = useState(() => new Set(storage.get<string[]>("finished", [])));
  useEffect(() => {
    if (pageId === GLOSSARY_ID || finished.has(pageId) || spy.scrollTop <= 0 || spy.progress <= 0.97) return;
    const next = new Set(finished).add(pageId);
    storage.set("finished", [...next]);
    setFinished(next);
  }, [spy.progress, spy.scrollTop, pageId, finished, storage]);
  return { finished };
}
