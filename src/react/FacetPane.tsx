import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { STOP_EVENTS, isTopOverlay } from "../core/overlayStack";
import { prefersReducedMotion } from "../core/motion";
import type { OpenFacet } from "./context";
import { useOverlay } from "./hooks";
import { useThemeAttrs, withTheme } from "./theme";
import { Close, Collapse, Expand } from "./icons";

/** How long the pane takes to leave the margin (CSS: ddFacetOut). */
export const FACET_EXIT_MS = 200;

function Header({
  facet,
  onGoToSection,
  children,
  ...grab
}: {
  facet: OpenFacet;
  onGoToSection: () => void;
  children: React.ReactNode;
  onPointerDown?: (e: React.PointerEvent) => void;
  onDoubleClick?: (e: React.MouseEvent) => void;
  title?: string;
}) {
  return (
    <div className="dd-facet-head" {...grab}>
      <div className="dd-facet-head-text">
        <p className="dd-label">{facet.name === "code" ? "The code behind" : facet.name}</p>
        <p className="dd-facet-title" key={facet.section}>
          {facet.title}
        </p>
        <button type="button" className="dd-facet-section" onClick={onGoToSection}>
          {facet.sectionLabel} ↑
        </button>
      </div>
      <div className="dd-facet-head-tools">{children}</div>
    </div>
  );
}

const FLIGHT_MS = { grow: 380, settle: 340 };

type Box = { left: number; top: number; width: number; height: number };

/** The smallest an expanded pane can be resized to, and how near a window edge it may go. */
const MIN_W = 360;
const MIN_H = 220;
const EDGE = 8;
/** The nearest a fitted pane comes to the window's left edge. */
const SIDE = 32;

const setBox = (el: HTMLElement, b: Box) => {
  el.style.left = `${b.left}px`;
  el.style.top = `${b.top}px`;
  el.style.width = `${b.width}px`;
  el.style.height = `${b.height}px`;
};

const clearBox = (el: HTMLElement) => {
  for (const k of ["left", "top", "width", "height"]) el.style.removeProperty(k);
};

const clamp = (v: number, lo: number, hi: number) => Math.min(Math.max(v, lo), Math.max(lo, hi));

/** Keeps a box inside the window, below `minTop` (the masthead). */
function contain(b: Box, minTop: number): Box {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const width = clamp(b.width, Math.min(MIN_W, vw - 2 * EDGE), vw - 2 * EDGE);
  const height = clamp(b.height, Math.min(MIN_H, vh - minTop - EDGE), vh - minTop - EDGE);
  return {
    width,
    height,
    left: clamp(b.left, EDGE, vw - EDGE - width),
    top: clamp(b.top, minTop, vh - EDGE - height),
  };
}

/**
 * Where the pane goes when it expands: it grows out of its place in the
 * margin, keeping that right edge and top, and widens leftward only as far
 * as its longest line needs to show without a sideways scroll (never
 * narrower than it was, never wider than the window allows). It's as tall
 * as its content, sliding up if that would run off the bottom. Returns the
 * box and the highest it may go (the stylesheet's expanded top, under the
 * masthead). The element must have `is-expanded`.
 */
function fitBox(el: HTMLElement): { box: Box; minTop: number } {
  clearBox(el);
  el.classList.remove("is-expanded");
  const docked = el.getBoundingClientRect();
  el.classList.add("is-expanded");
  const minTop = el.getBoundingClientRect().top;
  const vw = window.innerWidth;
  const vh = window.innerHeight;

  el.style.width = "max-content";
  const needW = Math.ceil(el.getBoundingClientRect().width);
  const maxW = Math.max(MIN_W, vw - 2 * SIDE);
  const width = clamp(needW, Math.min(Math.max(MIN_W, docked.width), maxW), maxW);
  el.style.width = `${width}px`;
  el.style.height = "max-content";
  const needH = Math.ceil(el.getBoundingClientRect().height);
  clearBox(el);
  const maxH = vh - minTop - EDGE;
  const height = clamp(needH, Math.min(MIN_H, maxH), maxH);

  const right = Math.min(docked.right, vw - EDGE);
  const left = clamp(right - width, Math.min(SIDE, vw - EDGE - width), vw - EDGE - width);
  const top = clamp(docked.top, minTop, vh - EDGE - height);
  return { box: { left, top, width, height }, minTop };
}

/**
 * Flies the pane between its slot in the margin and its expanded box over
 * the column (FLIP on the box itself, not a scale, so the text never
 * squashes): measure where it was and where it lands, pin it `fixed`, and
 * animate top/left/width/height between the two. Toggling mid-flight starts
 * from wherever it is on screen at that moment. `place` sets the expanded
 * box on the element; collapsing clears it.
 */
function useFlight(
  ref: React.RefObject<HTMLDivElement | null>,
  expanded: boolean,
  leaving: boolean,
  place: (el: HTMLElement) => void,
) {
  const was = useRef(expanded);
  const flight = useRef<Animation | null>(null);

  const land = (el: HTMLElement) => {
    flight.current?.cancel();
    flight.current = null;
    el.style.removeProperty("position");
    el.style.removeProperty("z-index");
    el.style.removeProperty("margin");
  };

  const settle = (el: HTMLElement) => (expanded ? place(el) : clearBox(el));

  useLayoutEffect(() => {
    if (was.current === expanded) return;
    was.current = expanded;
    const el = ref.current;
    if (!el) return;
    if (leaving || prefersReducedMotion() || typeof el.animate !== "function") {
      land(el);
      settle(el);
      return;
    }
    let from: DOMRect;
    if (flight.current) {
      from = el.getBoundingClientRect();
      land(el);
    } else {
      el.classList.toggle("is-expanded", !expanded);
      from = el.getBoundingClientRect();
      el.classList.toggle("is-expanded", expanded);
    }
    settle(el);
    const to = el.getBoundingClientRect();
    if (Math.abs(from.left - to.left) + Math.abs(from.top - to.top) + Math.abs(from.width - to.width) < 1) return;

    // The expanded shadow, read once from the stylesheet.
    if (!expanded) el.classList.add("is-expanded");
    const shadow = getComputedStyle(el).boxShadow;
    if (!expanded) el.classList.remove("is-expanded");
    const flat = "0 0 0 rgba(0, 0, 0, 0)";

    el.style.position = "fixed";
    el.style.zIndex = "6";
    el.style.margin = "0";
    const box = (r: DOMRect) => ({ top: `${r.top}px`, left: `${r.left}px`, width: `${r.width}px`, height: `${r.height}px` });
    const anim = el.animate(
      [
        { ...box(from), boxShadow: expanded ? flat : shadow },
        { ...box(to), boxShadow: expanded ? shadow : flat },
      ],
      { duration: expanded ? FLIGHT_MS.grow : FLIGHT_MS.settle, easing: "cubic-bezier(0.16, 1, 0.3, 1)", fill: "forwards" },
    );
    flight.current = anim;
    anim.onfinish = () => {
      if (flight.current === anim) land(el);
    };
  }, [ref, expanded, leaving]);

  useEffect(() => () => flight.current?.cancel(), []);
  return flight;
}

type Grip = "move" | "e" | "w" | "s" | "se" | "sw";
const GRIPS: Exclude<Grip, "move">[] = ["e", "w", "s", "se", "sw"];

/**
 * Moving and resizing the expanded pane: the header drags it, the edges and
 * bottom corners resize it, all kept inside the window and below the
 * masthead. A box the reader has shaped is kept for that facet until it
 * changes; a double-click on the header fits it to the content again.
 */
function useExpandedBox(ref: React.RefObject<HTMLDivElement | null>, facetKey: string, expanded: boolean) {
  const custom = useRef<Box | null>(null);
  const minTop = useRef(0);

  useEffect(() => {
    custom.current = null;
  }, [facetKey]);

  const place = (el: HTMLElement) => {
    const fit = fitBox(el);
    minTop.current = fit.minTop;
    setBox(el, custom.current ? contain(custom.current, minTop.current) : fit.box);
  };

  // Keep the box in the window as it resizes; an unshaped one refits.
  useEffect(() => {
    if (!expanded) return;
    const onResize = () => {
      const el = ref.current;
      if (el?.classList.contains("is-expanded")) place(el);
    };
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  });

  const refit = () => {
    const el = ref.current;
    if (!el) return;
    custom.current = null;
    place(el);
  };

  const start = (e: React.PointerEvent, grip: Grip, flying: boolean) => {
    const el = ref.current;
    if (!el || !expanded || flying || e.button !== 0) return;
    if (grip === "move" && (e.target as Element).closest("button")) return;
    e.preventDefault();
    const r = el.getBoundingClientRect();
    const b0: Box = { left: r.left, top: r.top, width: r.width, height: r.height };
    const x0 = e.clientX;
    const y0 = e.clientY;
    const handle = e.currentTarget as HTMLElement;
    handle.setPointerCapture(e.pointerId);
    el.classList.add("is-shaping");

    const move = (ev: PointerEvent) => {
      const dx = ev.clientX - x0;
      const dy = ev.clientY - y0;
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      let b = { ...b0 };
      if (grip === "move") {
        b.left = clamp(b0.left + dx, EDGE, vw - EDGE - b0.width);
        b.top = clamp(b0.top + dy, minTop.current, vh - EDGE - b0.height);
      } else {
        if (grip.includes("e")) b.width = clamp(b0.width + dx, MIN_W, vw - EDGE - b0.left);
        if (grip.includes("w")) {
          const right = b0.left + b0.width;
          b.width = clamp(b0.width - dx, MIN_W, right - EDGE);
          b.left = right - b.width;
        }
        if (grip.includes("s")) b.height = clamp(b0.height + dy, MIN_H, vh - EDGE - b0.top);
      }
      custom.current = b;
      setBox(el, b);
    };
    const end = () => {
      el.classList.remove("is-shaping");
      handle.removeEventListener("pointermove", move);
      handle.removeEventListener("pointerup", end);
      handle.removeEventListener("pointercancel", end);
    };
    handle.addEventListener("pointermove", move);
    handle.addEventListener("pointerup", end);
    handle.addEventListener("pointercancel", end);
  };

  return { place, refit, start };
}

/**
 * A section's facet, pinned in the margin beside the prose. It can expand
 * over the reading column for long code; a click beside it, or Escape, puts
 * it back.
 */
export function FacetPane({
  facet,
  expanded: expandedNow,
  leaving = false,
  onExpand,
  onClose,
  onGoToSection,
}: {
  facet: OpenFacet;
  expanded: boolean;
  leaving?: boolean;
  onExpand: (v: boolean) => void;
  onClose: () => void;
  onGoToSection: () => void;
}) {
  // Closing clears the expanded flag with the facet, but a pane closed while
  // expanded leaves from where it is: it keeps its last shape as it fades,
  // rather than flying back to the margin first.
  const lastExpanded = useRef(expandedNow);
  if (!leaving) lastExpanded.current = expandedNow;
  const expanded = leaving ? lastExpanded.current : expandedNow;
  // The CSS entrance plays only on first arrival in the margin; expanding
  // and collapsing are flown from wherever the pane sits.
  const everExpanded = useRef(false);
  if (expanded) everExpanded.current = true;
  const motion = leaving ? "out" : everExpanded.current ? "moved" : "in";
  const paneRef = useRef<HTMLDivElement>(null);
  const shape = useExpandedBox(paneRef, `${facet.section}:${facet.name}`, expanded);
  const flight = useFlight(paneRef, expanded, leaving, shape.place);
  const grab = (grip: Grip) => (e: React.PointerEvent) => shape.start(e, grip, !!flight.current);

  return (
    <>
      {expanded && !leaving && <div className="dd-facet-scrim" onClick={() => onExpand(false)} aria-hidden="true" />}
      <div
        ref={paneRef}
        className={`dd-facet-pane${expanded ? " is-expanded" : ""}`}
        data-motion={motion}
        role="region"
        aria-label={facet.title}
      >
        <Header
          facet={facet}
          onGoToSection={onGoToSection}
          {...(expanded && {
            onPointerDown: grab("move"),
            onDoubleClick: (e: React.MouseEvent) => {
              if (!(e.target as Element).closest("button")) shape.refit();
            },
            title: "Drag to move · double-click to fit",
          })}
        >
          <button
            type="button"
            className="dd-icon-btn"
            onClick={() => onExpand(!expanded)}
            aria-label={expanded ? "Back to the margin" : "Expand"}
            title={expanded ? "Back to the margin" : "Expand"}
          >
            {expanded ? <Collapse size={14} /> : <Expand size={14} />}
          </button>
          <button type="button" className="dd-icon-btn" onClick={onClose} aria-label="Close" title="Close">
            <Close size={15} />
          </button>
        </Header>
        <div className={`dd-facet-body${facet.bare ? " is-bare" : ""}`} key={`${facet.section}:${facet.name}`} tabIndex={0}>
          {facet.body}
        </div>
        {expanded &&
          !leaving &&
          GRIPS.map((g) => <div key={g} className="dd-facet-grip" data-edge={g} onPointerDown={grab(g)} aria-hidden="true" />)}
      </div>
    </>
  );
}

const SHEET_MS = 280;

/** The same, on a phone: a sheet that slides up and is dragged down (or tapped above) to close. */
export function FacetSheet({
  facet,
  zIndex,
  onClose,
  onGoToSection,
}: {
  facet: OpenFacet;
  zIndex: number;
  onClose: () => void;
  onGoToSection: () => void;
}) {
  const id = useOverlay(true, "facet-sheet");
  const [shown, setShown] = useState(false);
  const [drag, setDrag] = useState<number | null>(null);
  const start = useRef<{ y: number; t: number } | null>(null);
  const closing = useRef(false);
  const reduced = prefersReducedMotion();
  const themeAttrs = useThemeAttrs();

  useEffect(() => {
    const r = requestAnimationFrame(() => requestAnimationFrame(() => setShown(true)));
    return () => cancelAnimationFrame(r);
  }, []);

  const close = () => {
    if (closing.current) return;
    closing.current = true;
    setDrag(null);
    setShown(false);
    window.setTimeout(onClose, reduced ? 0 : SHEET_MS);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && isTopOverlay(id)) {
        e.stopPropagation();
        close();
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  });

  const onTouchStart = (e: React.TouchEvent) => {
    start.current = { y: e.touches[0].clientY, t: performance.now() };
  };
  const onTouchMove = (e: React.TouchEvent) => {
    if (start.current) setDrag(Math.max(0, e.touches[0].clientY - start.current.y));
  };
  const onTouchEnd = () => {
    if (!start.current) return;
    const d = drag ?? 0;
    const v = d / Math.max(1, performance.now() - start.current.t);
    start.current = null;
    if (d > 120 || v > 0.6) close();
    else setDrag(null);
  };

  const transform = drag !== null ? `translateY(${drag}px)` : shown ? "translateY(0)" : "translateY(100%)";

  return createPortal(
    <div className="dd-root dd-sheet-layer" {...withTheme(themeAttrs, { zIndex })} {...STOP_EVENTS}>
      <div
        className="dd-sheet-scrim"
        style={{ opacity: shown ? 1 : 0, transition: reduced ? "none" : `opacity ${SHEET_MS}ms ease-out` }}
        onClick={close}
        aria-hidden="true"
      />
      <div
        className="dd-facet-sheet"
        role="dialog"
        aria-modal="true"
        aria-label={facet.title}
        style={{
          transform,
          transition: drag !== null || reduced ? "none" : `transform ${SHEET_MS}ms cubic-bezier(0.2, 0, 0, 1)`,
        }}
      >
        <div onTouchStart={onTouchStart} onTouchMove={onTouchMove} onTouchEnd={onTouchEnd} onTouchCancel={onTouchEnd}>
          <div className="dd-sheet-handle" aria-hidden="true" />
          <Header
            facet={facet}
            onGoToSection={() => {
              close();
              onGoToSection();
            }}
          >
            <button type="button" className="dd-icon-btn" onClick={close} aria-label="Close" title="Close">
              <Close size={16} />
            </button>
          </Header>
        </div>
        <div className={`dd-facet-body${facet.bare ? " is-bare" : ""}`} key={`${facet.section}:${facet.name}`} tabIndex={0}>
          {facet.body}
        </div>
      </div>
    </div>,
    document.body,
  );
}
