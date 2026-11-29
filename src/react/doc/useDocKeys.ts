import { useEffect } from "react";
import { hasOverlays, isTopOverlay } from "../../core/overlayStack";
import type { OpenFacet } from "../context";
import type { Host, PageProps } from "./types";

function isEditable(t: EventTarget | null): boolean {
  if (!(t instanceof HTMLElement)) return false;
  return t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName);
}

/**
 * The keyboard. Escape closes the innermost thing; arrows walk the pages; D
 * steps the depth; / or g goes to the contents; Ctrl F (⌘ F) or Ctrl K
 * searches, F3 and Ctrl G step through what it found. Only while this is
 * the top layer, or, embedded, while nothing is open over the host's page;
 * and embedded, the letters only once the reader is in the document, so
 * they don't take the host's own shortcuts.
 */
export function useDocKeys(o: {
  open: boolean;
  mode: Host["mode"];
  overlayId: string;
  /** Embedded inside another document: that document's overlay-stack id. */
  parentLayer: string | null;
  rootEl: HTMLElement | null;
  keysWithin: boolean;
  desktop: boolean;
  facet: OpenFacet | null;
  facetExpanded: boolean;
  setFacetExpanded: (v: boolean) => void;
  closeFacet: () => void;
  find: unknown;
  closeFind: () => void;
  stepFind: (delta: number) => void;
  searchOn: boolean;
  openSearch: () => void;
  close: () => void;
  prev: PageProps | null;
  next: PageProps | null;
  goTo: (page: string, step?: string | null) => void;
  levelCount: number;
  pressed: number;
  setPageDepth: (depth: number) => void;
  showRail: boolean;
  focusRail: () => void;
  openContents: () => void;
}) {
  const { open, mode, overlayId, parentLayer, rootEl, keysWithin, desktop, facet, facetExpanded, setFacetExpanded, closeFacet, find, closeFind, stepFind, searchOn, openSearch, close, prev, next, goTo, levelCount, pressed, setPageDepth, showRail, focusRail, openContents } = o;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const onTop = mode === "embedded" ? (parentLayer ? isTopOverlay(parentLayer) : !hasOverlays()) : isTopOverlay(overlayId);
      if (!open || !onTop) return;
      // A document nested inside this one (embedded in a figure) answers its own keys.
      const owner = e.target instanceof Element ? e.target.closest(".dd-root") : null;
      if (owner && rootEl && owner !== rootEl && rootEl.contains(owner)) return;
      if (e.key === "Escape") {
        if (facetExpanded) setFacetExpanded(false);
        else if (facet && desktop) closeFacet();
        else if (find) closeFind();
        else if (mode === "overlay") close();
        else return;
        e.preventDefault();
        return;
      }
      const inside = !keysWithin || (e.target instanceof Node && !!rootEl?.contains(e.target));
      // Ctrl F (⌘ F) or Ctrl K: search. F3 and Ctrl G step through what it found.
      if (searchOn && inside && !e.altKey && (e.ctrlKey || e.metaKey) && /^[fk]$/i.test(e.key) && !e.shiftKey) {
        e.preventDefault();
        openSearch();
        return;
      }
      if (find && inside && (e.key === "F3" || ((e.ctrlKey || e.metaKey) && /^g$/i.test(e.key)))) {
        e.preventDefault();
        stepFind(e.shiftKey ? -1 : 1);
        return;
      }
      if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey || isEditable(e.target)) return;
      if (!inside) return;
      if (e.key === "ArrowLeft" && prev && mode !== "embedded") {
        e.preventDefault();
        goTo(prev.id);
      } else if (e.key === "ArrowRight" && next && mode !== "embedded") {
        e.preventDefault();
        goTo(next.id);
      } else if ((e.key === "d" || e.key === "D") && levelCount > 1) {
        e.preventDefault();
        setPageDepth(pressed < 0 ? 0 : (pressed + 1) % levelCount);
      } else if ((e.key === "/" || e.key === "g") && showRail) {
        e.preventDefault();
        if (desktop) focusRail();
        else openContents();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, overlayId, parentLayer, facet, facetExpanded, setFacetExpanded, closeFacet, desktop, mode, close, prev, next, goTo, levelCount, pressed, setPageDepth, showRail, keysWithin, rootEl, searchOn, openSearch, find, closeFind, stepFind, focusRail, openContents]);
}
