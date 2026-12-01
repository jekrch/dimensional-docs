/**
 * Themes: the `--dd-*` tokens a document is drawn with.
 *
 * Cobalt is the default: `COBALT`, following the reader's colour scheme,
 * when no theme is given, and `cobalt` on a `.dd-root` that names none. A
 * theme changes the tokens in one of two ways:
 *
 * - **By name**: a theme written in CSS under `.dd-root[data-dd-theme="name"]`.
 *   Five families ship with the stylesheet, each light and dark: `cobalt`
 *   (light) with `cobalt-dark`, `ember` (dark) with `ember-light`, `teal`
 *   (light) with `teal-dark`, `rfc` (light) with `rfc-dark`, and `draft`
 *   (light) with `draft-dark`. A host can write its own the same way; it
 *   starts from the stylesheet's base tokens, which are ember's.
 *   Editor palettes (Solarized, Catppuccin, Nord) ship as theme objects
 *   from `@jekrch/dimensional-docs/themes`.
 * - **As tokens**: `{ tokens: { accent: "#486f7c", radiusSm: 2 } }`, written
 *   onto each `.dd-root` as inline custom properties. `extends` starts from a
 *   named theme or another object (cobalt, if the chain names none);
 *   `masthead` sets tokens for the bar alone.
 *
 * Either can be given as a `{ light, dark }` pair, which follows the
 * reader's colour scheme.
 *
 * Free of React, so a server or another renderer can use it.
 */

/** The themes that ship in the stylesheet. Any other name selects a host's own CSS theme. */
export type BuiltInTheme =
  | "ember"
  | "ember-light"
  | "teal"
  | "teal-dark"
  | "cobalt"
  | "cobalt-dark"
  | "rfc"
  | "rfc-dark"
  | "draft"
  | "draft-dark";

/** Ember on the reader's colour scheme: `theme={EMBER}`. */
export const EMBER = { light: "ember-light", dark: "ember" } as const satisfies { light: BuiltInTheme; dark: BuiltInTheme };

/** Teal on the reader's colour scheme: `theme={TEAL}`. */
export const TEAL = { light: "teal", dark: "teal-dark" } as const satisfies { light: BuiltInTheme; dark: BuiltInTheme };

/** Cobalt on the reader's colour scheme: `theme={COBALT}`. */
export const COBALT = { light: "cobalt", dark: "cobalt-dark" } as const satisfies { light: BuiltInTheme; dark: BuiltInTheme };

/** RFC on the reader's colour scheme: `theme={RFC}`. */
export const RFC = { light: "rfc", dark: "rfc-dark" } as const satisfies { light: BuiltInTheme; dark: BuiltInTheme };

/** Draft on the reader's colour scheme: `theme={DRAFT}`. */
export const DRAFT = { light: "draft", dark: "draft-dark" } as const satisfies { light: BuiltInTheme; dark: BuiltInTheme };

/** The theme a document gets when it names none: cobalt, on the reader's colour scheme. */
export const DEFAULT_THEME = COBALT;

/** A token's value: CSS text, or a number (px for lengths; as-is for times, ratios and weights). */
export type TokenValue = string | number;

/**
 * Every token a theme can set. Keys are the token names without `--dd-`,
 * in camelCase: `inkMuted` is `--dd-ink-muted`.
 */
export interface ThemeTokens {
  // Palette
  /** The page. */
  bg?: TokenValue;
  /** Panes and sheets: facets, the contents sheet, the toast. */
  surface?: TokenValue;
  /** Term popovers and the phone's inline term notes. */
  popBg?: TokenValue;
  /** A popover's footer row (the way onward). */
  popFootBg?: TokenValue;
  /** Headings, names, emphasis. */
  ink?: TokenValue;
  /** Running text. */
  inkProse?: TokenValue;
  /** Secondary text: ledes, notes, source lists. */
  inkMuted?: TokenValue;
  /** Labels and metadata. */
  inkFaint?: TokenValue;
  /** Links, the progress bar, the rail's marker, section numbers. */
  accent?: TokenValue;
  /** Eyebrows, sidenote labels, the masthead's lit pips. */
  quietAccent?: TokenValue;
  /** The rule beside a sidenote. */
  quietRule?: TokenValue;
  /** Text and icons on a solid accent fill. */
  onAccent?: TokenValue;
  /** Dividers between rows and around controls. */
  border?: TokenValue;
  /** The edge of popovers and notes. */
  line?: TokenValue;
  /** Faint washes and hairlines over a surface: white on a dark theme, ink on a light one. */
  tint?: TokenValue;
  /** Behind sheets and the expanded facet (dimmed by percentage). */
  scrim?: TokenValue;
  codeBg?: TokenValue;
  codeInk?: TokenValue;
  /** Highlighted code, by kind (plain runs take `codeInk`). */
  codeKeyword?: TokenValue;
  codeString?: TokenValue;
  codeFunction?: TokenValue;
  codeConstant?: TokenValue;
  codeComment?: TokenValue;
  codePunct?: TokenValue;
  /** Inline code. */
  monoBg?: TokenValue;
  monoInk?: TokenValue;
  /** The depth switch's rule, filled to the chosen level; by default the accent. */
  thumb?: TokenValue;
  /** The chosen level's name; by default `ink`. */
  thumbInk?: TokenValue;
  /** Scrollbar thumbs; by default `inkFaint` mixed into `bg`. */
  scrollbar?: TokenValue;
  /** Scrollbar tracks; by default transparent. */
  scrollbarTrack?: TokenValue;
  /**
   * The colour of the ruled marks: cobalt's ruler, rfc's dashes and draft's
   * dimension lines, over each section and (rfc) in the divider. Other
   * themes don't use it.
   */
  rule?: TokenValue;
  /** The page head's divider: a CSS background; by default an accent hatch. */
  divider?: TokenValue;
  /** The mark over each section heading: a CSS background, 72px wide (40px for a section folded short). */
  sectionMark?: TokenValue;
  /** Its height; the heading stays 24px below its top. */
  sectionMarkH?: TokenValue;
  /**
   * How far the mark turns for a section at the third level or deeper: an
   * angle (a number is degrees). -45° by default, which stands the default
   * hatch up into ticks and sets teal's diamonds down on their sides; 0
   * keeps it still. A background image doesn't turn: give it
   * `sectionMarkDeep` instead.
   */
  sectionMarkTurn?: TokenValue;
  /** The mark at the third level and deeper: a CSS background; by default `sectionMark`. */
  sectionMarkDeep?: TokenValue;
  /**
   * A fill for five stepped pieces drawn in the mark, diamonds that
   * `sectionMarkTurn` turns (teal's mark, with `sectionMark: "none"`).
   * Unset by default; "none" clears teal's.
   */
  sectionMarkPiece?: TokenValue;

  // Type
  fontBody?: TokenValue;
  /** Titles, headings, names and the uppercase labels. */
  fontDisplay?: TokenValue;
  fontMono?: TokenValue;
  /** The page title, section headings and source headings. */
  displayWeight?: TokenValue;
  textSize?: TokenValue;
  textSizeDesktop?: TokenValue;
  titleSize?: TokenValue;
  titleSizeDesktop?: TokenValue;
  headingSize?: TokenValue;

  // Shape
  /** Buttons and code. */
  radiusSm?: TokenValue;
  /** Cards and panes. */
  radiusMd?: TokenValue;
  /** Popovers and notes. */
  radiusPop?: TokenValue;
  /** The top of a phone sheet. */
  radiusSheet?: TokenValue;
  /** Switches. */
  radiusPill?: TokenValue;

  // Elevation (CSS box-shadow lists)
  shadowPop?: TokenValue;
  shadowNote?: TokenValue;
  /** The expanded facet. */
  shadowFloat?: TokenValue;
  /** The overlay sheet's leading edge. */
  shadowEdge?: TokenValue;
  /** A phone sheet rising from the bottom. */
  shadowRise?: TokenValue;
  /** The inset well the depth switch sits in. */
  shadowWell?: TokenValue;

  // Layout. Set here, they hold at every width; the defaults narrow below 1300px.
  mastH?: TokenValue;
  railW?: TokenValue;
  colW?: TokenValue;
  marginW?: TokenValue;
  gap?: TokenValue;

  // Motion. Script reads these too (core/motion), so the glide and slide follow.
  slideMs?: TokenValue;
  ease?: TokenValue;
  easeOut?: TokenValue;
  glideMinMs?: TokenValue;
  glideMaxMs?: TokenValue;
  glideEase?: TokenValue;
  fadeMs?: TokenValue;
  appShift?: TokenValue;
  appDim?: TokenValue;
}

/** A theme as tokens, optionally on top of another. */
export interface DimTheme {
  /** Where it starts: a named CSS theme, or another theme object. Cobalt by default. */
  extends?: BuiltInTheme | (string & {}) | DimTheme;
  /** Sets `color-scheme`, so scrollbars and form controls match. */
  scheme?: "light" | "dark";
  tokens?: ThemeTokens;
  /** Tokens for the masthead alone (a bar in a colour of its own). */
  masthead?: ThemeTokens;
}

/** A theme by name or as tokens. */
export type ThemeInput = BuiltInTheme | (string & {}) | DimTheme;

/**
 * Which side of a `{ light, dark }` theme a document shows: one of them
 * always, or `"auto"` for the reader's colour scheme.
 */
export type ColorMode = "light" | "dark" | "auto";

/** What `DimDoc`'s `theme` takes: one theme, or one for each colour scheme. */
export type ThemeChoice = ThemeInput | { light: ThemeInput; dark: ThemeInput };

/** The attributes that put a theme on a `.dd-root`, for spreading onto a JSX element. */
export interface ThemeAttrs {
  "data-dd-theme"?: string;
  /** Custom properties, plus `colorScheme` (React's name for `color-scheme`). */
  style?: Record<string, string>;
}

/** A theme resolved to a name to select and the tokens to write. */
export interface ResolvedTheme {
  name?: string;
  scheme?: "light" | "dark";
  /** Inline properties for each `.dd-root`, keyed `--dd-*` (and `color-scheme`). */
  root: Record<string, string>;
  /** Inline properties for the masthead. */
  masthead: Record<string, string>;
}

/** Identity, for type-checking a theme object written apart from its use. */
export function defineTheme(theme: DimTheme): DimTheme {
  return theme;
}

const UNITLESS = new Set(["slideMs", "glideMinMs", "glideMaxMs", "fadeMs", "appShift", "appDim", "displayWeight"]);

/** `inkMuted` → `--dd-ink-muted`; a name already starting `--` is kept. */
export function tokenProperty(key: string): string {
  if (key.startsWith("--")) return key;
  return `--dd-${key.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)}`;
}

const DEGREES = new Set(["sectionMarkTurn"]);

function tokenValue(key: string, v: TokenValue): string {
  if (typeof v === "number") return UNITLESS.has(key) ? String(v) : DEGREES.has(key) ? `${v}deg` : `${v}px`;
  return v;
}

function properties(tokens: ThemeTokens | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!tokens) return out;
  for (const [k, v] of Object.entries(tokens)) {
    if (v === undefined || v === null || v === "") continue;
    out[tokenProperty(k)] = tokenValue(k, v as TokenValue);
  }
  return out;
}

export function isSchemePair(t: ThemeChoice | undefined): t is { light: ThemeInput; dark: ThemeInput } {
  return typeof t === "object" && t !== null && "light" in t && "dark" in t;
}

/**
 * Flattens a theme: follows `extends` down to a named theme (cobalt if none),
 * merging tokens on the way, nearer ones winning. A pair picks the side for
 * `dark`.
 */
export function resolveTheme(theme: ThemeChoice | undefined, dark = false): ResolvedTheme {
  const out: ResolvedTheme = { root: {}, masthead: {} };
  let t: ThemeInput | undefined = isSchemePair(theme) ? (dark ? theme.dark : theme.light) : theme;
  // Outermost first; merge so that the outermost wins.
  const chain: DimTheme[] = [];
  const seen = new Set<DimTheme>();
  while (t !== undefined) {
    if (typeof t === "string") {
      out.name = t;
      break;
    }
    if (seen.has(t)) break;
    seen.add(t);
    chain.push(t);
    t = t.extends;
  }
  for (let i = chain.length - 1; i >= 0; i--) {
    const c = chain[i];
    if (c.scheme) out.scheme = c.scheme;
    Object.assign(out.root, properties(c.tokens));
    Object.assign(out.masthead, properties(c.masthead));
  }
  // Tokens with nothing named beneath them sit on the default, on the side
  // their scheme says (light unless it says dark).
  if (!out.name && chain.length > 0) out.name = out.scheme === "dark" ? DEFAULT_THEME.dark : DEFAULT_THEME.light;
  if (out.scheme) out.root["color-scheme"] = out.scheme;
  return out;
}

/**
 * The attributes for a `.dd-root` in a theme: `data-dd-theme` for a named
 * one, inline tokens for an object. For a host's own `.dd-root`, such as a
 * `Rail` rendered in its sidebar: `<div className="dd-root" {...themeAttrs(theme)}>`.
 * Inside a `DimDoc`, `useThemeAttrs()` gives the document's.
 */
export function themeAttrs(theme: ThemeChoice | undefined, dark = false): ThemeAttrs {
  const r = resolveTheme(theme, dark);
  const attrs: ThemeAttrs = {};
  if (r.name) attrs["data-dd-theme"] = r.name;
  const style = reactStyle(r.root);
  if (style) attrs.style = style;
  return attrs;
}

/** Inline properties in React's keys: custom properties as they are, `color-scheme` as `colorScheme`. */
export function reactStyle(props: Record<string, string>): Record<string, string> | undefined {
  const keys = Object.keys(props);
  if (keys.length === 0) return undefined;
  const out: Record<string, string> = {};
  for (const k of keys) out[k === "color-scheme" ? "colorScheme" : k] = props[k];
  return out;
}
