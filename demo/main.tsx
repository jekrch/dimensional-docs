import { StrictMode, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { CSSProperties, ReactNode } from "react";
import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import {
  DimDoc,
  COBALT,
  DRAFT,
  EMBER,
  RFC,
  TEAL,
  hashRoute,
  localStore,
  markdownCollection,
  transitionTheme,
  usePrefersDark,
  type ThemeInput,
} from "../src/index";
import { CATPPUCCIN, NORD, SOLARIZED } from "../src/themes";
import "../src/styles/dimensional.css";
import "./demo.css";
import { FIGURES } from "./figures";
// The pages, their order and "builds on" links: parsed, and the example's
// code facet filled from demo/bloom.ts, at build time.
import docs from "./content/collection.json?dimensional";

/** The stylesheet's families, then the editor palettes (theme objects). */
const THEMES = ["cobalt", "teal", "ember", "rfc", "draft"] as const;
const PALETTES = ["solarized", "catppuccin", "nord"] as const;
type Family = (typeof THEMES)[number] | (typeof PALETTES)[number];
type Mode = "light" | "dark" | "auto";
const VARIANT: Record<Family, { light: ThemeInput; dark: ThemeInput }> = {
  cobalt: COBALT,
  teal: TEAL,
  ember: EMBER,
  rfc: RFC,
  draft: DRAFT,
  solarized: SOLARIZED,
  catppuccin: CATPPUCCIN,
  nord: NORD,
};
const NAME: Record<Family | Mode, string> = {
  cobalt: "Cobalt",
  teal: "Teal",
  ember: "Ember",
  rfc: "RFC",
  draft: "Draft",
  solarized: "Solarized",
  catppuccin: "Catppuccin",
  nord: "Nord",
  light: "Light",
  dark: "Dark",
  auto: "Auto",
};
/** The look in force, for the page's background and the switcher's colours: a stylesheet theme's name, or a palette's family and side. */
function lookOf(family: Family, dark: boolean): string {
  const t = VARIANT[family][dark ? "dark" : "light"];
  return typeof t === "string" ? t : dark ? `${family}-dark` : family;
}
const BG: Record<string, string> = {
  teal: "#ffffff",
  "teal-dark": "#0e1416",
  ember: "#0a0a0a",
  "ember-light": "#fbfaf8",
  cobalt: "#ffffff",
  "cobalt-dark": "#0e1014",
  rfc: "#ffffff",
  "rfc-dark": "#0b0b0b",
  draft: "#ffffff",
  "draft-dark": "#0f3563",
  solarized: "#fdf6e3",
  "solarized-dark": "#002b36",
  catppuccin: "#eff1f5",
  "catppuccin-dark": "#1e1e2e",
  nord: "#eceff4",
  "nord-dark": "#2e3440",
};

/** Each look's page and accent, for its swatch: what the page will be, at a glance. */
const SWATCH: Record<string, [string, string]> = {
  teal: ["#ffffff", "#486f7c"],
  "teal-dark": ["#0e1416", "#86b8c5"],
  ember: ["#0a0a0a", "#e85d3a"],
  "ember-light": ["#fbfaf8", "#bf4426"],
  cobalt: ["#ffffff", "#1f56d6"],
  "cobalt-dark": ["#0e1014", "#7ea6ff"],
  rfc: ["#ffffff", "#000000"],
  "rfc-dark": ["#0b0b0b", "#ffffff"],
  draft: ["#ffffff", "#3140b4"],
  "draft-dark": ["#0f3563", "#9fdcff"],
  solarized: ["#fdf6e3", "#1d6aa3"],
  "solarized-dark": ["#002b36", "#4aa3e6"],
  catppuccin: ["#eff1f5", "#7a2fdb"],
  "catppuccin-dark": ["#1e1e2e", "#cba6f7"],
  nord: ["#eceff4", "#3b6290"],
  "nord-dark": ["#2e3440", "#88c0d0"],
};

function swatchStyle(look: string): CSSProperties {
  const [bg, accent] = SWATCH[look];
  // A pixel's blend at the seam, so the diagonal isn't a staircase.
  return { background: `linear-gradient(135deg, ${bg} calc(50% - 0.6px), ${accent} calc(50% + 0.6px))` };
}

const glyph = { width: 15, height: 15, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": true } as const;
const MODE_ICON: Record<Mode, ReactNode> = {
  light: (
    <svg {...glyph}>
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2.5v2M12 19.5v2M4.6 4.6l1.4 1.4M18 18l1.4 1.4M2.5 12h2M19.5 12h2M4.6 19.4L6 18M18 6l1.4-1.4" />
    </svg>
  ),
  dark: (
    <svg {...glyph}>
      <path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z" />
    </svg>
  ),
  auto: (
    <svg {...glyph}>
      <rect x="3" y="4" width="18" height="12.5" rx="2" />
      <path d="M8.5 20.5h7M12 16.5v4" />
    </svg>
  ),
};

function read<T extends string>(key: string, ok: readonly T[], fallback: T): T {
  try {
    const v = localStorage.getItem(key) as T | null;
    if (v && ok.includes(v)) return v;
  } catch {
    /* storage may be blocked */
  }
  return fallback;
}

function save(key: string, v: string) {
  try {
    localStorage.setItem(key, v);
  } catch {
    /* fine without it */
  }
}

/**
 * A segmented control whose pressed fill slides between its buttons. A
 * press changes the look through `transitionTheme`, so the new look spreads
 * out from the button.
 */
function Segmented<T extends string>(props: {
  label: string;
  /** Value, name, and an icon to show in place of the name. */
  items: [T, string, ReactNode?][];
  value: T;
  onChange: (v: T) => void;
}) {
  const { label, items, value, onChange } = props;
  const group = useRef<HTMLDivElement>(null);
  const thumb = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const g = group.current;
    const t = thumb.current;
    if (!g || !t) return;
    const place = () => {
      const on = g.querySelector<HTMLElement>('button[aria-pressed="true"]');
      // The look is in another group (a palette, not a theme): no fill here.
      t.style.opacity = on ? "" : "0";
      if (!on) return;
      t.style.width = `${on.offsetWidth}px`;
      t.style.transform = `translateX(${on.offsetLeft}px)`;
    };
    place();
    // Slide only once it has a place: the first one is where it starts.
    requestAnimationFrame(() => t.setAttribute("data-ready", ""));
    // The fonts differ between the looks and may load late.
    const ro = new ResizeObserver(place);
    for (const b of g.querySelectorAll("button")) ro.observe(b);
    return () => ro.disconnect();
  }, [value]);
  return (
    <div ref={group} className="look-group" role="group" aria-label={label}>
      <span ref={thumb} className="look-thumb" aria-hidden="true" />
      {items.map(([v, text, icon]) => (
        <button
          key={v}
          type="button"
          className={icon ? "is-icon" : undefined}
          aria-pressed={value === v}
          aria-label={icon ? text : undefined}
          title={icon ? text : undefined}
          onClick={(e) => {
            if (v === value) return;
            const origin = e.currentTarget;
            void transitionTheme(() => flushSync(() => onChange(v)), { origin });
          }}
        >
          {icon ?? text}
        </button>
      ))}
    </div>
  );
}

/**
 * The looks as swatches, each split between its page and its accent on the
 * side the mode shows. A press changes the look through `transitionTheme`,
 * spreading out from the swatch. `named` puts each name under its swatch;
 * without it, a single row for a narrow place.
 */
function Swatches(props: { families: readonly Family[]; value: Family; dark: boolean; named: boolean; onChange: (v: Family) => void }) {
  const { families, value, dark, named, onChange } = props;
  return (
    <div className={`look-swatches${named ? " is-named" : ""}`}>
      {families.map((f) => (
        <button
          key={f}
          type="button"
          className="look-swatch"
          aria-pressed={value === f}
          aria-label={NAME[f]}
          title={named ? undefined : NAME[f]}
          onClick={(e) => {
            if (f === value) return;
            const origin = e.currentTarget;
            void transitionTheme(() => flushSync(() => onChange(f)), { origin });
          }}
        >
          <span className="look-swatch-dot" style={swatchStyle(lookOf(f, dark))} aria-hidden="true" />
          {named && <span className="look-swatch-name">{NAME[f]}</span>}
        </button>
      ))}
    </div>
  );
}

/**
 * On a wide screen: one button in the masthead naming the look, which opens
 * the two switches under it. Closes on Escape, a click away, or focus
 * leaving it.
 */
function LookMenu({ name, label, look, children }: { name: string; label: string; look: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => {
      if (!box.current?.contains(e.target as Node)) setOpen(false);
    };
    const key = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.stopPropagation();
      setOpen(false);
      button.current?.focus();
    };
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", key, true);
    return () => {
      document.removeEventListener("pointerdown", away);
      document.removeEventListener("keydown", key, true);
    };
  }, [open]);
  return (
    <div
      ref={box}
      className="look-menu"
      onBlur={(e) => {
        if (open && !box.current?.contains(e.relatedTarget as Node | null)) setOpen(false);
      }}
    >
      <button
        ref={button}
        type="button"
        className="look-menu-btn"
        aria-expanded={open}
        aria-controls="look-menu-panel"
        aria-label={`Look: ${label}`}
        onClick={() => setOpen((o) => !o)}
      >
        <span className="look-swatch-dot is-small" style={swatchStyle(look)} aria-hidden="true" />
        {name}
        <span className="look-menu-caret" aria-hidden="true" />
      </button>
      {/* Mounted on opening, so each switch's fill starts where it is
          rather than sliding in from where it was measured while hidden. */}
      <div id="look-menu-panel" hidden={!open}>
        {open && children}
      </div>
    </div>
  );
}

function App() {
  const [family, setFamily] = useState<Family>(() => read<Family>("dd-demo.family", [...THEMES, ...PALETTES], "cobalt"));
  const [mode, setMode] = useState<Mode>(() => read("dd-demo.mode", ["light", "dark", "auto"] as const, "dark"));
  const osDark = usePrefersDark();
  const route = useMemo(() => hashRoute(), []);
  const storage = useMemo(() => localStore("dd-demo"), []);
  const collection = useMemo(() => markdownCollection(docs), []);
  const pair = VARIANT[family];
  const dark = mode === "auto" ? osDark : mode === "dark";
  const shown = lookOf(family, dark);

  useLayoutEffect(() => {
    document.documentElement.dataset.look = shown;
    // index.html set the first look before paint; these keep it current.
    document.documentElement.style.background = BG[shown];
    document.body.style.background = BG[shown];
  }, [shown]);

  const pick = <T extends string>(key: string, set: (v: T) => void) => (v: T) => {
    set(v);
    save(`dd-demo.${key}`, v);
  };

  const setLook = pick<Family>("family", setFamily);
  const modes: [Mode, string, ReactNode][] = (["light", "dark", "auto"] as const).map((m) => [m, NAME[m], MODE_ICON[m]]);

  // Wide: a menu in the masthead, off the page's margin. On a phone: one
  // row of swatches at the top of the contents sheet, scrolling with it, so
  // nothing floats over the page and nothing has to be dug for. The sheet's
  // own colour switch sits just above it.
  const menu = (
    <div className="look-switch is-menu">
      <p className="look-label">Themes</p>
      <Swatches families={THEMES} value={family} dark={dark} named onChange={setLook} />
      <p className="look-label">Editor palettes</p>
      <Swatches families={PALETTES} value={family} dark={dark} named onChange={setLook} />
      <div className="look-row">
        <p className="look-label">Appearance</p>
        <Segmented label="Mode" items={modes} value={mode} onChange={pick<Mode>("mode", setMode)} />
      </div>
    </div>
  );
  const sheet = (
    <div className="look-switch is-sheet">
      <p className="look-label">
        Theme <span className="look-current">{NAME[family]}</span>
      </p>
      <Swatches families={[...THEMES, ...PALETTES]} value={family} dark={dark} named={false} onChange={setLook} />
    </div>
  );

  return (
    <>
      <DimDoc
        {...collection}
        route={route}
        storage={storage}
        theme={pair}
        colorMode={mode}
        onColorModeChange={pick<Mode>("mode", setMode)}
        colorModeSwitch
        figures={FIGURES}
        allLayers
        exportMarkdown
        exportHtml
        slots={{
          masthead: () => (
            <LookMenu name={NAME[family]} label={`${NAME[family]}, ${NAME[mode]}`} look={shown}>
              {menu}
            </LookMenu>
          ),
          contentsTop: () => sheet,
        }}
      />
    </>
  );
}

createRoot(document.getElementById("app")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
