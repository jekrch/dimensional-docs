import { useCallback, useEffect, useId, useLayoutEffect, useState, useSyncExternalStore } from "react";
import { popOverlay, pushOverlay } from "../core/overlayStack";
import { prefersReducedMotion } from "../core/motion";
import { INITIAL_SPY, createScrollSpy, type SpyOptions, type SpyState } from "../core/scroll";
import { observeReveal } from "../core/reveal";

const queries = new Map<string, MediaQueryList>();
const mediaQuery = (query: string): MediaQueryList => {
  let mq = queries.get(query);
  if (!mq) queries.set(query, (mq = window.matchMedia(query)));
  return mq;
};

/**
 * Whether a media query matches, kept current. False on the server; while
 * hydrating server HTML, false too (what the server rendered), then the
 * real value straight after, so the first client render matches the
 * markup. A client-only mount gets the real value from its first render.
 */
export function useMediaQuery(query: string): boolean {
  const subscribe = useCallback(
    (on: () => void) => {
      const mq = mediaQuery(query);
      mq.addEventListener("change", on);
      return () => mq.removeEventListener("change", on);
    },
    [query],
  );
  return useSyncExternalStore(subscribe, () => mediaQuery(query).matches, () => false);
}

/**
 * An element's content width (inside its padding) and its visible height,
 * kept current; null without an element. Read before the first paint, so a
 * layout that depends on it doesn't flash the wrong one.
 */
/**
 * Whether scrollbars take up room beside the content (a desktop browser's
 * classic bars) rather than floating over it (phones, macOS by default).
 * False until measured, and on the server.
 */
export function useClassicScrollbars(): boolean {
  const [classic, setClassic] = useState(false);
  useLayoutEffect(() => {
    const probe = document.createElement("div");
    probe.style.cssText = "position:absolute;top:-9999px;width:100px;height:100px;overflow:scroll;visibility:hidden";
    document.body.appendChild(probe);
    setClassic(probe.offsetWidth - probe.clientWidth > 0);
    probe.remove();
  }, []);
  return classic;
}

export function useBox(el: HTMLElement | null): { width: number; height: number } | null {
  const [box, setBox] = useState<{ width: number; height: number } | null>(null);
  useLayoutEffect(() => {
    if (!el) {
      setBox(null);
      return;
    }
    const read = () => {
      const cs = getComputedStyle(el);
      const width = el.clientWidth - (parseFloat(cs.paddingLeft) || 0) - (parseFloat(cs.paddingRight) || 0);
      const height = el.clientHeight;
      setBox((b) => (b && b.width === width && b.height === height ? b : { width, height }));
    };
    read();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(read);
    ro.observe(el);
    return () => ro.disconnect();
  }, [el]);
  return box;
}

/**
 * Keeps the last non-null value around for `ms` after it goes null, so
 * something closing can animate out before it unmounts.
 */
export function usePresence<T>(value: T | null, ms: number): { item: T | null; leaving: boolean } {
  const [kept, setKept] = useState<T | null>(value);
  useEffect(() => {
    if (value !== null) {
      setKept(value);
      return;
    }
    const t = window.setTimeout(() => setKept(null), prefersReducedMotion() ? 0 : ms);
    return () => window.clearTimeout(t);
  }, [value, ms]);
  return { item: value ?? kept, leaving: value === null && kept !== null };
}

/**
 * Holds a place on the overlay stack while `active`, and returns the
 * entry's id so the layer can ask whether it's on top.
 */
export function useOverlay(active: boolean, name = "overlay"): string {
  const id = `${name}${useId()}`;
  useEffect(() => {
    if (!active) return;
    pushOverlay(id);
    return () => popOverlay(id);
  }, [active, id]);
  return id;
}

/** The scroll spy (core/scroll), re-reading the steps whenever `contentKey` changes. */
export function useScrollSpy(scroller: HTMLElement | null, contentKey: unknown, opts?: SpyOptions): SpyState {
  const [state, setState] = useState<SpyState>(INITIAL_SPY);
  const root = opts?.root;
  const offset = opts?.offset;
  useEffect(() => {
    if (!scroller) return;
    const spy = createScrollSpy(scroller, setState, { root: root ?? scroller, offset });
    return spy.destroy;
  }, [scroller, root, offset, contentKey]);
  return state;
}

/** Reveal on first view (core/reveal), looked for again when `contentKey` changes. */
export function useReveal(
  scroller: HTMLElement | null,
  contentKey: unknown,
  enabled: boolean,
  selector: string,
  root?: Element | null,
) {
  useEffect(() => {
    if (!scroller || !enabled) return;
    return observeReveal(scroller, root ?? scroller, selector);
  }, [scroller, root, contentKey, enabled, selector]);
}
