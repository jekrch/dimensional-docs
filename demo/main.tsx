import { StrictMode, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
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
  items: [T, string][];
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
      {items.map(([v, text]) => (
        <button
          key={v}
          type="button"
          aria-pressed={value === v}
          onClick={(e) => {
            if (v === value) return;
            const origin = e.currentTarget;
            void transitionTheme(() => flushSync(() => onChange(v)), { origin });
          }}
        >
          {text}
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
function LookMenu({ name, children }: { name: string; children: ReactNode }) {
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
        aria-label={`Look: ${name}`}
        onClick={() => setOpen((o) => !o)}
      >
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
  const shown = lookOf(family, mode === "auto" ? osDark : mode === "dark");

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

  // Wide: a menu in the masthead, off the page's margin. On a phone: the
  // end of the contents list, scrolling with it, so nothing floats over the
  // page.
  const looks = (inSheet: boolean) => (
    <div className={`look-switch${inSheet ? " is-sheet" : " is-menu"}`}>
      <Segmented label="Theme" items={THEMES.map((f): [Family, string] => [f, NAME[f]])} value={family} onChange={pick<Family>("family", setFamily)} />
      <Segmented label="Palette" items={PALETTES.map((f): [Family, string] => [f, NAME[f]])} value={family} onChange={pick<Family>("family", setFamily)} />
      <Segmented
        label="Mode"
        items={[["light", "Light"], ["dark", "Dark"], ["auto", "Auto"]]}
        value={mode}
        onChange={pick<Mode>("mode", setMode)}
      />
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
          masthead: () => <LookMenu name={`${NAME[family]} · ${NAME[mode]}`}>{looks(false)}</LookMenu>,
          contents: () => looks(true),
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
