import { prefersReducedMotion } from "./motion";

/** Where a theme change starts from: an element (its centre) or a point in the viewport. */
export type ThemeOrigin = Element | { x: number; y: number };

export interface ThemeTransitionOptions {
  /**
   * Where the new theme spreads out from, in a circle that grows until it
   * covers the window. Leave it out for a crossfade (the right choice
   * when nothing on the page caused the change, such as the OS switching
   * to dark).
   */
  origin?: ThemeOrigin | null;
  /** How long the circle takes to cover the window. 560ms by default; a crossfade takes 60% of it. */
  duration?: number;
  /** The circle's curve. Slow at both ends by default, so it starts gently and settles rather than stopping. */
  easing?: string;
}

/** The class on `<html>` while a theme transition runs, which the stylesheet's `::view-transition` rules are scoped to. */
export const THEME_TRANSITION_CLASS = "dd-theme-vt";

type ViewTransitionLike = { ready: Promise<void>; finished: Promise<void> };
type StartViewTransition = (update: () => void) => ViewTransitionLike;

function point(origin: ThemeOrigin): { x: number; y: number } {
  if ("getBoundingClientRect" in origin) {
    const r = origin.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  }
  return origin;
}

let running: ViewTransitionLike | null = null;

/**
 * Changes the theme with a transition: the page as it was stays on screen
 * while the new one is revealed over it. `update` makes the change and must
 * finish it before returning, so the browser can capture the new page; from
 * React, set the state inside `flushSync`:
 *
 * ```ts
 * transitionTheme(() => flushSync(() => setTheme("teal")), { origin: button });
 * ```
 *
 * Works on any theme change, a named theme, a token object or a scheme, as
 * it captures the page rather than animating tokens; colours, fonts and
 * radii all change together. Where the browser lacks view transitions,
 * the change is immediate; with reduced motion, a short crossfade. Returns
 * a promise that settles once the transition has finished.
 */
export function transitionTheme(update: () => void, options: ThemeTransitionOptions = {}): Promise<void> {
  const doc = typeof document !== "undefined" ? document : null;
  const start = doc && (doc as Document & { startViewTransition?: StartViewTransition }).startViewTransition;
  // A second change while one runs starts over: the browser skips the
  // first, and `running` keeps the first's cleanup off the second's class.
  if (!doc || typeof start !== "function" || doc.visibilityState === "hidden") {
    update();
    return Promise.resolve();
  }
  const reduced = prefersReducedMotion();
  const duration = options.duration ?? 560;
  const easing = options.easing ?? "cubic-bezier(0.65, 0, 0.35, 1)";
  const html = doc.documentElement;
  const circle = !reduced && options.origin ? point(options.origin) : null;
  html.classList.add(THEME_TRANSITION_CLASS);
  html.dataset.ddThemeVt = circle ? "reveal" : "fade";
  html.style.setProperty("--dd-theme-vt-ms", `${reduced ? 150 : circle ? duration : Math.round(duration * 0.6)}ms`);

  const vt = start.call(doc, update);
  running = vt;
  if (circle) {
    const w = window.innerWidth;
    const h = window.innerHeight;
    const r = Math.hypot(Math.max(circle.x, w - circle.x), Math.max(circle.y, h - circle.y));
    vt.ready
      .then(() => {
        html.animate(
          { clipPath: [`circle(0px at ${circle.x}px ${circle.y}px)`, `circle(${r}px at ${circle.x}px ${circle.y}px)`] },
          { duration, easing, pseudoElement: "::view-transition-new(root)" } as KeyframeAnimationOptions,
        );
      })
      .catch(() => {});
  }
  const done = () => {
    if (running !== vt) return;
    running = null;
    html.classList.remove(THEME_TRANSITION_CLASS);
    delete html.dataset.ddThemeVt;
    html.style.removeProperty("--dd-theme-vt-ms");
  };
  return vt.finished.then(done, done);
}
