import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import type { Route } from "../../core/adapters";
import { freezeLayers, type AppBehind } from "../../core/layers";
import { MOTION } from "../../core/motion";
import type { Host } from "./types";

/**
 * Overlay mode's coming and going: the app behind frozen and moved aside as
 * the sheet slides in, hidden once covered, shown and slid back on the way
 * out, and the edge swipe that closes it. Also, in every mode, focus on the
 * document's own scroller once there is one, so Space and the arrow keys
 * scroll it.
 */
export function useOverlayHost(opts: {
  host: Host;
  open: boolean;
  reduced: boolean;
  navigate: (next: Route, how: "push" | "replace") => void;
  ownScroller: HTMLElement | null;
}) {
  const { host, open, reduced, navigate, ownScroller } = opts;
  const mode = host.mode;
  const app = useRef<AppBehind | null>(null);
  const instant = host.mode === "overlay" && !!host.instant;
  const [entered, setEntered] = useState(mode !== "overlay" || instant);
  // Opened from a link with nothing to slide over: the sheet's contents land
  // in a sequence instead (`.is-landing`), once.
  const [landing, setLanding] = useState(host.mode === "overlay" && !!host.landing);
  useEffect(() => {
    if (!landing) return;
    const t = window.setTimeout(() => setLanding(false), 1400);
    return () => window.clearTimeout(t);
  }, [landing]);
  const [drag, setDrag] = useState<number | null>(null);
  const slideMs = MOTION.slideMs;
  const slide = `transform ${slideMs}ms ${MOTION.ease}`;
  const close = useCallback(() => {
    if (host.mode !== "overlay") return;
    if (host.onClose) host.onClose();
    else navigate({ page: null, step: null }, "push");
  }, [host, navigate]);

  useLayoutEffect(() => {
    if (host.mode !== "overlay") return;
    const behind = host.behind ? host.behind() : freezeLayers(host.appLayers(), host.shift ?? MOTION.appShift);
    app.current = behind;
    if (host.instant) {
      behind.shift(reduced ? 0 : 1, null);
      behind.hide();
    }
    return () => {
      behind.restore();
      app.current = null;
    };
    // Once, for the document's whole stay.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Focus on the document's own scroller, so Space and the arrow keys scroll it.
  useEffect(() => {
    ownScroller?.focus({ preventScroll: true });
  }, [ownScroller]);

  useEffect(() => {
    if (mode !== "overlay" || instant) return;
    let live = true;
    const r1 = requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        if (!live) return;
        setEntered(true);
        app.current?.shift(reduced ? 0 : 1, reduced ? null : slide);
      }),
    );
    return () => {
      live = false;
      cancelAnimationFrame(r1);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Once fully covered, stop painting the app underneath.
  useEffect(() => {
    if (mode !== "overlay" || !open || !entered || drag !== null) return;
    const t = window.setTimeout(() => app.current?.hide(), instant ? 0 : (reduced ? MOTION.fadeMs : slideMs) + 30);
    return () => window.clearTimeout(t);
  }, [mode, open, entered, drag, reduced, slideMs, instant]);

  // Leave: show the app first, so it's painted before it slides back.
  useEffect(() => {
    if (host.mode !== "overlay" || open) return;
    app.current?.show();
    // Closed by a back swipe that already animated itself: leave at once.
    if (host.instant) {
      host.onExited?.();
      return;
    }
    setDrag(null);
    setEntered(false);
    app.current?.shift(0, reduced ? null : slide);
    const t = window.setTimeout(() => host.onExited?.(), reduced ? MOTION.fadeMs : slideMs);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  // Edge swipe to close.
  const swipe = useRef<{ x: number; y: number; t: number; locked: boolean } | null>(null);
  const onTouchStart = (e: React.TouchEvent) => {
    if (host.mode !== "overlay" || host.swipe === false || reduced || !open) return;
    const t = e.touches[0];
    if (t && t.clientX < 20) swipe.current = { x: t.clientX, y: t.clientY, t: performance.now(), locked: false };
  };
  const onTouchMove = (e: React.TouchEvent) => {
    const s = swipe.current;
    const t = e.touches[0];
    if (!s || !t) return;
    const dx = t.clientX - s.x;
    const dy = t.clientY - s.y;
    if (!s.locked) {
      if (Math.abs(dy) > Math.abs(dx) && Math.abs(dy) > 8) {
        swipe.current = null;
        return;
      }
      if (Math.abs(dx) < 8) return;
      s.locked = true;
      app.current?.show();
    }
    const d = Math.max(0, dx);
    setDrag(d);
    app.current?.shift(1 - d / window.innerWidth, null);
  };
  const onTouchEnd = () => {
    const s = swipe.current;
    swipe.current = null;
    if (!s || drag === null) return;
    const v = drag / Math.max(1, performance.now() - s.t);
    if (drag > window.innerWidth * 0.35 || v > 0.5) close();
    else {
      setDrag(null);
      app.current?.shift(1, slide);
    }
  };
  return { entered, landing, drag, close, slide, slideMs, onTouchStart, onTouchMove, onTouchEnd };
}
