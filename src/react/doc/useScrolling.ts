import { useLayoutEffect, useRef, useState } from "react";
import { scrollParent } from "../../core/scroll";
import { useBox, useClassicScrollbars, useReveal, useScrollSpy } from "../hooks";
import type { EmbeddedHost, Host } from "./types";

/**
 * What scrolls the document, and what follows the scrolling: the scroll spy
 * (the reader's section and progress) and the reveals.
 *
 * Page mode scrolls with the window, overlay mode in its sheet, and
 * embedded mode with whatever scrolls the host: the window, or an app
 * shell's content pane. Framed: the masthead sits above a scroller of the
 * document's own instead of riding inside it, so the scrollbar starts
 * under the bar rather than running beside it. Overlay mode always; page
 * mode wherever scrollbars take room (at any width), or on a desktop-wide
 * window. A phone keeps the window, so its toolbar still collapses as the
 * reader scrolls, and its scrollbar floats over the page anyway.
 */
export function useScrolling(opts: {
  mode: Host["mode"];
  embedded: EmbeddedHost | null;
  desktop: boolean;
  rootEl: HTMLDivElement | null;
  /** The resolved theme: the window's scrollbar takes its colours again when it changes. */
  theme: unknown;
  pageId: string;
  ready: boolean;
  sectionCount: number;
  hostTop: number;
  reduced: boolean;
  revealSelector?: string;
}) {
  const { mode, embedded, desktop, rootEl, theme, pageId, ready, sectionCount, hostTop, reduced } = opts;
  const classicBars = useClassicScrollbars();
  const framed = mode === "overlay" || (mode === "page" && (desktop || classicBars));
  // The masthead's height when it's above the scroller rather than over the
  // top of it: offsets measured from the scroller's top drop by it.
  const chrome = framed ? (desktop ? 52 : 48) : 0;
  const [ownScroller, setOwnScroller] = useState<HTMLDivElement | null>(null);
  const [hostScroller, setHostScroller] = useState<HTMLElement | null>(null);
  const findScroller = embedded?.scroller;
  useLayoutEffect(() => {
    if (mode !== "embedded" || !rootEl) return;
    setHostScroller(findScroller?.() ?? scrollParent(rootEl));
  }, [mode, rootEl, findScroller]);
  const windowScroller = typeof document !== "undefined" ? (document.scrollingElement as HTMLElement | null) : null;
  // The window's scrollbar is <html>'s, outside the document, so page mode
  // (which owns the window) gives it the theme's colours while mounted.
  useLayoutEffect(() => {
    if (mode !== "page" || !rootEl) return;
    const html = document.documentElement;
    const was = { scrollbarColor: html.style.scrollbarColor, colorScheme: html.style.colorScheme };
    const cs = getComputedStyle(rootEl);
    html.style.scrollbarColor = cs.scrollbarColor;
    html.style.colorScheme = cs.colorScheme;
    return () => {
      html.style.scrollbarColor = was.scrollbarColor;
      html.style.colorScheme = was.colorScheme;
    };
  }, [mode, rootEl, theme]);
  const scroller = framed ? ownScroller : mode === "embedded" ? hostScroller : windowScroller;
  // An embedded scroller's height, for the sticky columns' 100vh; the
  // window's is 100vh already.
  const scrollerBox = useBox(embedded && hostScroller !== windowScroller ? hostScroller : null);
  const contentKey = `${pageId}:${ready}:${sectionCount}`;
  const spy = useScrollSpy(rootEl ? scroller : null, contentKey, {
    root: rootEl ?? undefined,
    offset: embedded ? 140 + hostTop : 140 - chrome,
  });
  const revealSelector = `.dd-section, .dd-glossary-entry${opts.revealSelector ? `, ${opts.revealSelector}` : ""}`;
  useReveal(rootEl ? scroller : null, `${pageId}:${ready}`, !reduced, revealSelector, rootEl);
  // The page's content fades up when it arrives after its "Loading…" line.
  const sawLoading = useRef<string | null>(null);
  if (!ready) sawLoading.current = pageId;
  return { framed, chrome, ownScroller, setOwnScroller, scroller, scrollerBox, spy, sawLoading };
}
