import { useCallback, useLayoutEffect, useRef, useState } from "react";
import type { Facet, OpenFacet } from "../context";

/**
 * The facet open beside the prose (code and the like): in the margin on
 * wide screens, a sheet on phones. A page change closes it, unless a search
 * opened it on its way there.
 */
export function useFacet(opts: {
  pageId: string;
  sectionNumber: (id: string) => number;
  sectionNoun?: string;
  rootEl: HTMLElement | null;
}) {
  const { pageId, sectionNumber, sectionNoun, rootEl } = opts;
  const [facet, setFacet] = useState<OpenFacet | null>(null);
  const [facetExpanded, setFacetExpanded] = useState(false);
  /** A search hit in a facet: the text to find once its pane is open. */
  const facetFind = useRef<string | null>(null);
  const facetPage = useRef(pageId);
  useLayoutEffect(() => {
    if (facetPage.current === pageId) return;
    facetPage.current = pageId;
    // A facet a search opened on its way to this page stays open.
    if (facetFind.current && facet) return;
    setFacet(null);
    setFacetExpanded(false);
  }, [pageId, facet]);
  const toggleFacet = useCallback(
    (section: string, f: Facet) => {
      setFacetExpanded(false);
      setFacet((cur) =>
        cur?.section === section && cur.name === f.name
          ? null
          : { ...f, section, sectionLabel: `${sectionNoun ?? "Section"} ${sectionNumber(section) || "·"}` },
      );
    },
    [sectionNumber, sectionNoun],
  );
  /**
   * Close the facet. When focus was in it (its close button, a link in the
   * code) or nowhere, it goes back to the button that opened it, rather than
   * dropping to the page's start as the pane leaves. A reader who has moved
   * on elsewhere keeps their focus.
   */
  const closeFacet = useCallback(() => {
    setFacetExpanded(false);
    setFacet(null);
    if (!facet || !rootEl) return;
    const active = document.activeElement;
    if (active && active !== document.body && !active.closest(".dd-facet-pane, .dd-facet-sheet")) return;
    rootEl
      .querySelector<HTMLElement>(`[id="${CSS.escape(facet.section)}"] .dd-facet-btn[data-facet="${CSS.escape(facet.name)}"]`)
      ?.focus({ preventScroll: true });
  }, [facet, rootEl]);
  return { facet, setFacet, facetExpanded, setFacetExpanded, facetFind, toggleFacet, closeFacet };
}
