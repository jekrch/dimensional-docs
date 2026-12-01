import { createContext, useContext, useEffect, useMemo, useSyncExternalStore } from "react";
import { flushSync } from "react-dom";
import { reactStyle, resolveTheme, themeAttrs, type ColorMode, type ThemeAttrs, type ThemeChoice } from "../core/theme";
import { isSchemePair } from "../core/theme";
import { transitionTheme } from "../core/themeTransition";

/** A document's theme, as the elements it renders need it. */
export interface ThemeValue {
  /** For every `.dd-root`: the document, its overlay layer, its sheets. */
  root: ThemeAttrs;
  /** Inline tokens for the masthead, if the theme sets any. */
  masthead?: Record<string, string>;
}

/** Outside any document. */
const NO_DOCUMENT: ThemeValue = { root: {} };

export const ThemeContext = createContext<ThemeValue>(NO_DOCUMENT);

/** The theme of the document this one is rendered inside (a figure's embedded reader), or null at the top. */
export function useOuterTheme(): ThemeValue | null {
  const t = useContext(ThemeContext);
  return t === NO_DOCUMENT ? null : t;
}

/**
 * The document's theme as attributes for a `.dd-root` of the host's own
 * inside it, such as a picker rendered in the `layer` slot:
 * `<div className="dd-root" {...useThemeAttrs()}>`.
 */
export function useThemeAttrs(): ThemeAttrs {
  return useContext(ThemeContext).root;
}

// The reader's colour scheme, one store for every reader of it, so a
// document and its host flip in the same render (and so inside one
// transition when a document is following it).
const DARK = "(prefers-color-scheme: dark)";
const listeners = new Set<() => void>();
let query: MediaQueryList | null = null;
let dark = false;
/** Documents whose theme is a `{ light, dark }` pair: while any is mounted, a flip crossfades. */
let following = 0;

function onSchemeChange() {
  const next = query!.matches;
  if (next === dark) return;
  const notify = () => {
    dark = next;
    for (const l of listeners) l();
  };
  if (following > 0) void transitionTheme(() => flushSync(notify));
  else notify();
}

function subscribeScheme(listener: () => void): () => void {
  if (!query) {
    query = window.matchMedia(DARK);
    dark = query.matches;
    query.addEventListener("change", onSchemeChange);
  }
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0 && query) {
      query.removeEventListener("change", onSchemeChange);
      query = null;
    }
  };
}

function schemeSnapshot(): boolean {
  return query ? dark : typeof window !== "undefined" && window.matchMedia(DARK).matches;
}

/**
 * Whether the reader's colour scheme is dark, kept current. The same value
 * `DimDoc` follows a `{ light, dark }` theme with, changing in the same
 * render, so a host's own chrome that follows the scheme flips with the
 * document (inside the document's crossfade) rather than a frame apart.
 */
export function usePrefersDark(): boolean {
  return useSyncExternalStore(subscribeScheme, schemeSnapshot, () => false);
}

/**
 * Resolves `DimDoc`'s `theme`. A `{ light, dark }` pair shows the side
 * `mode` asks for, or with `"auto"` (the default) follows the reader's
 * colour scheme.
 */
export function useTheme(theme: ThemeChoice | undefined, mode: ColorMode = "auto"): ThemeValue {
  const dark = usePrefersDark();
  const pair = isSchemePair(theme);
  const follows = pair && mode === "auto";
  useEffect(() => {
    if (!follows) return;
    following++;
    return () => {
      following--;
    };
  }, [follows]);
  const side = pair && (mode === "auto" ? dark : mode === "dark");
  return useMemo(() => {
    const r = resolveTheme(theme, side);
    return { root: themeAttrs(theme, side), masthead: reactStyle(r.masthead) };
  }, [theme, side]);
}

/** Theme attributes merged with an element's own inline style (its own winning). */
export function withTheme(attrs: ThemeAttrs, style?: React.CSSProperties): { "data-dd-theme"?: string; style?: React.CSSProperties } {
  if (!attrs.style && !style) return attrs["data-dd-theme"] ? { "data-dd-theme": attrs["data-dd-theme"] } : {};
  return { ...attrs, style: { ...(attrs.style as React.CSSProperties), ...style } };
}
