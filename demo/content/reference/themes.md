---
dimensional: 0.5
layers:
  - name: Overview
    holds: what it is and when to reach for it
  - name: Usage
    holds: the code to copy, and what it does
  - name: Details
    holds: every option, edge case and limit
---

# Themes

Reference · Layers: overview · usage · details

Everything the document draws with is a `--dd-*` token: palette, type, shape (radii), elevation (shadows), the section mark and divider, layout and timing. `theme` picks a set of them. Five families ship with the stylesheet, three editor palettes ship as theme objects, a theme object can change any token, and a CSS theme can restyle a decoration outright. The framework doesn't load fonts: a theme names them and the host loads them.

## The theme prop takes a name, object or pair

`theme` takes the name of a theme in the stylesheet, a theme object, or a `{ light, dark }` pair of either, which follows the reader's system scheme.

<details>
<summary>Usage</summary>

> <br>
>
> ```tsx
> <DimDoc theme="teal" …>                                // a theme in the stylesheet
> <DimDoc theme={TEAL} …>                                // teal, following the OS: { light: "teal", dark: "teal-dark" }
> <DimDoc theme={{ extends: "teal", tokens: { accent: "#7a4a8c" } }} …>
> <DimDoc theme={{ light: "teal", dark: "ember" }} …>   // any two, following the OS
> ```
>
> <br>

</details>

## Five theme families ship, each light and dark

`cobalt`, the default, reads like a reference manual: cool greys and one blue. `ember` is warm greys with an orange-red accent; `teal` a teal bar over a white page, after jacobkrch.com; `rfc` a plain-text spec in black ink; `draft` an engineering drawing in blueprint blue. Each comes light and dark, paired as `COBALT`, `EMBER`, `TEAL`, `RFC` and `DRAFT`, and with no `theme` a document gets `COBALT`. Every text colour meets 4.5:1, except three in dark `ember`.

<details>
<summary>Usage</summary>

> <br>
>
> - **`ember`** and **`ember-light`**: warm greys, an orange-red accent, DM Sans and Space Mono. `ember` is near-black and is what comic-snaps' Guide uses. `ember-light` is a warm white, with the accent darkened to `#bf4426` to hold contrast. `EMBER` pairs them.
> - **`teal`** and **`teal-dark`**: after jacobkrch.com. A teal bar with white on top, Helvetica, teal-tinted greys, 2px corners, term notes with a shadow that falls down and to the right, and stepped diamonds over each section. `teal` is a white page with notes on paper. In `teal-dark` the page is a teal-tinted near-black, the bar and the layer switch stay solid teal, and the diamonds and bands turn pale teal. `TEAL` pairs them.
> - **`cobalt`** and **`cobalt-dark`**, the default: a reference manual. Neutral cool greys and one cobalt blue, the system's own fonts (nothing to load, and at home on any machine), 6px corners, hairline edges in place of most shadow, code a size up, and quicker motion. A ruler sits over each section, finer at the third level and deeper, and the page head's divider is a ticked hairline. `cobalt` is a white page; `cobalt-dark` is a cool near-black with the blue lifted to `#7ea6ff`. `COBALT` pairs them.
> - **`rfc`** and **`rfc-dark`**: a plain-text spec, for API references, RFCs and anything printed. No colour at all: the accent is ink, so links keep only their underline and the progress bar is black. Headings, labels and section numbers in mono (JetBrains Mono if the host loads it, else the system's), running text in the system sans. Dashes over each section, dots at the third level, a double rule for the divider, square corners, and no shadows: popovers and notes are edged in ink. Every text colour is at least 7:1 (WCAG AAA), so it's also the high-contrast choice. `rfc` is black on white, `rfc-dark` white on near-black. `RFC` pairs them.
> - **`draft`** and **`draft-dark`**: an engineering drawing, for architecture docs and design records. `draft` is a whiteprint, indigo line work on white; `draft-dark` a cyanotype, white on blueprint blue, with the bar a step deeper. The mark over each section is a dimension line with an architect's oblique ticks, drawn dashed at the third level as a hidden line is, and the divider is a dimension line that keeps its ends. IBM Plex Sans, Plex Sans Condensed for headings and Plex Mono, which the host loads, and square corners. `DRAFT` pairs them.
>
> <br>

</details>

<details>
<summary>Details</summary>

> <br>
>
> In every theme but `ember`, every text colour is at least 4.5:1 on its surface, and in `rfc` and `rfc-dark` at least 7:1. `ember` falls short in three places, all kept as comic-snaps' Guide has them: the faint text (`#686563`, 3.4:1), used for the unselected layer labels, rail numbers, counts and read times; the quiet accent (`#af533c`, 3.9:1), used for eyebrows, the masthead's home link and term-note labels; and white on a solid accent fill (3.5:1). The unit tests work these out from the stylesheet for every theme and palette, laying translucent colours over what they sit on, so a new shortfall fails the build.
>
> <br>

</details>

## Editor palettes ship as theme objects

Solarized, Catppuccin and Nord come from `@jekrch/dimensional-docs/themes` as `SOLARIZED`, `CATPPUCCIN` and `NORD`, each a `{ light, dark }` pair. They're built on cobalt, its type, shape, ruler and motion, with the palette in place of cobalt's. They change colour only, so they're objects rather than stylesheet themes, and a site that doesn't import one carries none of it.

<details>
<summary>Usage</summary>

> <br>
>
> ```tsx
> import { CATPPUCCIN, SOLARIZED } from "@jekrch/dimensional-docs/themes";
>
> <DimDoc theme={SOLARIZED} …>                             // base3 by day, base03 by night
> <DimDoc theme={SOLARIZED.dark} …>                        // one side only
> <DimDoc theme={{ extends: CATPPUCCIN.dark, tokens: { accent: "#f5c2e7" } }} …>
> ```
>
> `dmdoc html --theme solarized` (or `catppuccin`, `nord`) uses the same pairs. A palette is a theme object like any other, so `extends` can start from one side of it.
>
> - **`SOLARIZED`**: Ethan Schoonover's sixteen colours, one set of accents on two bases. Corners at 4px.
> - **`CATPPUCCIN`**: Latte by day and Mocha by night, mauve leading. Corners at 10px, to match its soft look.
> - **`NORD`**: Snow Storm by day and Polar Night by night, Frost leading. Nord is dark-first; its light side is Snow Storm with Polar Night ink.
>
> <br>

</details>

<details>
<summary>Details</summary>

> <br>
>
> The originals were made for code on a screen, not running text, and in places miss 4.5:1. The ports keep every hue and move lightness where they have to, so every text colour is at least 4.5:1 on its surface:
>
> - Solarized light sets running text a step past base01, since base00 is 4.1:1 on base3. Links (blue, 3.4:1), keywords (green, 2.6:1 on base2) and constants (red) darken; on the dark side, links lift to `#4aa3e6` and comments move from base01 to base0.
> - Catppuccin Latte's green, peach and blue darken to read as text on Mantle, and its labels move from subtext0 (4.4:1) to `#5f6278`. Mocha's labels use overlay2 rather than overlay1.
> - Nord's nord10 darkens to `#3b6290` for links on Snow Storm (3.5:1 as published), and comments lift from nord3's bright variant (2.4:1 on Polar Night) to `#a0aab9`.
>
> Each sets the whole palette, `rule` and the scrollbar included, so nothing of cobalt's colour shows through. The three are MIT-licensed: Solarized by Ethan Schoonover, Catppuccin by the Catppuccin org, Nord by Arctic Ice Studio and Sven Greb.
>
> <br>

</details>

## A theme object changes tokens on top of a theme

A theme object starts from a named theme or another object and changes the tokens it lists. It's written onto each `.dd-root` as inline custom properties, so it needs no stylesheet of its own. `ThemeTokens` lists every token and what it colours.

<details>
<summary>Usage</summary>

> <br>
>
> ```ts
> import { defineTheme } from "@jekrch/dimensional-docs";
>
> export const plum = defineTheme({
>   extends: "teal",             // a named theme or another object; cobalt if left out
>   scheme: "light",             // sets color-scheme
>   tokens: {
>     accent: "#7a4a8c",
>     quietAccent: "#5e3a6c",
>     radiusPop: 6,              // numbers are px, except times, ratios and weights
>     fontBody: "'Inter', sans-serif",
>   },
>   masthead: { bg: "#5e3a6c" }, // tokens for the bar alone
> });
> ```
>
> <br>

</details>

<details>
<summary>Details</summary>

> <br>
>
> A theme that leaves these unset gets values worked out where each is used: `thumb` and `thumbInk` (the layer switch's rule and its chosen level), and `divider` and `sectionMark` (both CSS backgrounds). Every token is in the code facet.
>
> <br>

</details>

<details>
<summary><code>code</code></summary>

> <br>
>
> <!-- dd:code src/core/theme.ts#ThemeTokens -->
> ```ts
> /**
>  * Every token a theme can set. Keys are the token names without `--dd-`,
>  * in camelCase: `inkMuted` is `--dd-ink-muted`.
>  */
> export interface ThemeTokens {
>   // Palette
>   /** The page. */
>   bg?: TokenValue;
>   /** Panes and sheets: facets, the contents sheet, the toast. */
>   surface?: TokenValue;
>   /** Term popovers and the phone's inline term notes. */
>   popBg?: TokenValue;
>   /** A popover's footer row (the way onward). */
>   popFootBg?: TokenValue;
>   /** Headings, names, emphasis. */
>   ink?: TokenValue;
>   /** Running text. */
>   inkProse?: TokenValue;
>   /** Secondary text: ledes, notes, source lists. */
>   inkMuted?: TokenValue;
>   /** Labels and metadata. */
>   inkFaint?: TokenValue;
>   /** Links, the progress bar, the rail's marker, section numbers. */
>   accent?: TokenValue;
>   /** Eyebrows, sidenote labels, the masthead's lit pips. */
>   quietAccent?: TokenValue;
>   /** The rule beside a sidenote. */
>   quietRule?: TokenValue;
>   /** Text and icons on a solid accent fill. */
>   onAccent?: TokenValue;
>   /** Dividers between rows and around controls. */
>   border?: TokenValue;
>   /** The edge of popovers and notes. */
>   line?: TokenValue;
>   /** Faint washes and hairlines over a surface: white on a dark theme, ink on a light one. */
>   tint?: TokenValue;
>   /** Behind sheets and the expanded facet (dimmed by percentage). */
>   scrim?: TokenValue;
>   codeBg?: TokenValue;
>   codeInk?: TokenValue;
>   /** Highlighted code, by kind (plain runs take `codeInk`). */
>   codeKeyword?: TokenValue;
>   codeString?: TokenValue;
>   codeFunction?: TokenValue;
>   codeConstant?: TokenValue;
>   codeComment?: TokenValue;
>   codePunct?: TokenValue;
>   /** Inline code. */
>   monoBg?: TokenValue;
>   monoInk?: TokenValue;
>   /** The depth switch's rule, filled to the chosen level; by default the accent. */
>   thumb?: TokenValue;
>   /** The chosen level's name; by default `ink`. */
>   thumbInk?: TokenValue;
>   /** Scrollbar thumbs; by default `inkFaint` mixed into `bg`. */
>   scrollbar?: TokenValue;
>   /** Scrollbar tracks; by default transparent. */
>   scrollbarTrack?: TokenValue;
>   /**
>    * The colour of the ruled marks: cobalt's ruler, rfc's dashes and draft's
>    * dimension lines, over each section and (rfc) in the divider. Other
>    * themes don't use it.
>    */
>   rule?: TokenValue;
>   /** The page head's divider: a CSS background; by default an accent hatch. */
>   divider?: TokenValue;
>   /** The mark over each section heading: a CSS background, 72px wide (40px for a section folded short). */
>   sectionMark?: TokenValue;
>   /** Its height; the heading stays 24px below its top. */
>   sectionMarkH?: TokenValue;
>   /**
>    * How far the mark turns for a section at the third level or deeper: an
>    * angle (a number is degrees). -45° by default, which stands the default
>    * hatch up into ticks and sets teal's diamonds down on their sides; 0
>    * keeps it still. A background image doesn't turn: give it
>    * `sectionMarkDeep` instead.
>    */
>   sectionMarkTurn?: TokenValue;
>   /** The mark at the third level and deeper: a CSS background; by default `sectionMark`. */
>   sectionMarkDeep?: TokenValue;
>   /**
>    * A fill for five stepped pieces drawn in the mark, diamonds that
>    * `sectionMarkTurn` turns (teal's mark, with `sectionMark: "none"`).
>    * Unset by default; "none" clears teal's.
>    */
>   sectionMarkPiece?: TokenValue;
>
>   // Type
>   fontBody?: TokenValue;
>   /** Titles, headings, names and the uppercase labels. */
>   fontDisplay?: TokenValue;
>   fontMono?: TokenValue;
>   /** The page title, section headings and source headings. */
>   displayWeight?: TokenValue;
>   textSize?: TokenValue;
>   textSizeDesktop?: TokenValue;
>   titleSize?: TokenValue;
>   titleSizeDesktop?: TokenValue;
>   headingSize?: TokenValue;
>
>   // Shape
>   /** Buttons and code. */
>   radiusSm?: TokenValue;
>   /** Cards and panes. */
>   radiusMd?: TokenValue;
>   /** Popovers and notes. */
>   radiusPop?: TokenValue;
>   /** The top of a phone sheet. */
>   radiusSheet?: TokenValue;
>   /** Switches. */
>   radiusPill?: TokenValue;
>
>   // Elevation (CSS box-shadow lists)
>   shadowPop?: TokenValue;
>   shadowNote?: TokenValue;
>   /** The expanded facet. */
>   shadowFloat?: TokenValue;
>   /** The overlay sheet's leading edge. */
>   shadowEdge?: TokenValue;
>   /** A phone sheet rising from the bottom. */
>   shadowRise?: TokenValue;
>   /** The inset well the depth switch sits in. */
>   shadowWell?: TokenValue;
>
>   // Layout. Set here, they hold at every width; the defaults narrow below 1300px.
>   mastH?: TokenValue;
>   railW?: TokenValue;
>   colW?: TokenValue;
>   marginW?: TokenValue;
>   gap?: TokenValue;
>
>   // Motion. Script reads these too (core/motion), so the glide and slide follow.
>   slideMs?: TokenValue;
>   ease?: TokenValue;
>   easeOut?: TokenValue;
>   glideMinMs?: TokenValue;
>   glideMaxMs?: TokenValue;
>   glideEase?: TokenValue;
>   fadeMs?: TokenValue;
>   appShift?: TokenValue;
>   appDim?: TokenValue;
> }
>
> /** A theme as tokens, optionally on top of another. */
> export interface DimTheme {
>   /** Where it starts: a named CSS theme, or another theme object. Cobalt by default. */
>   extends?: BuiltInTheme | (string & {}) | DimTheme;
>   /** Sets `color-scheme`, so scrollbars and form controls match. */
>   scheme?: "light" | "dark";
>   tokens?: ThemeTokens;
>   /** Tokens for the masthead alone (a bar in a colour of its own). */
>   masthead?: ThemeTokens;
> }
>
> /** A theme by name or as tokens. */
> export type ThemeInput = BuiltInTheme | (string & {}) | DimTheme;
>
> /**
>  * Which side of a `{ light, dark }` theme a document shows: one of them
>  * always, or `"auto"` for the reader's colour scheme.
>  */
> export type ColorMode = "light" | "dark" | "auto";
>
> /** What `DimDoc`'s `theme` takes: one theme, or one for each colour scheme. */
> export type ThemeChoice = ThemeInput | { light: ThemeInput; dark: ThemeInput };
>
> /** The attributes that put a theme on a `.dd-root`, for spreading onto a JSX element. */
> export interface ThemeAttrs {
>   "data-dd-theme"?: string;
>   /** Custom properties, plus `colorScheme` (React's name for `color-scheme`). */
>   style?: Record<string, string>;
> }
>
> /** A theme resolved to a name to select and the tokens to write. */
> export interface ResolvedTheme {
>   name?: string;
>   scheme?: "light" | "dark";
>   /** Inline properties for each `.dd-root`, keyed `--dd-*` (and `color-scheme`). */
>   root: Record<string, string>;
>   /** Inline properties for the masthead. */
>   masthead: Record<string, string>;
> }
>
> /** Identity, for type-checking a theme object written apart from its use. */
> export function defineTheme(theme: DimTheme): DimTheme {
>   return theme;
> }
>
> const UNITLESS = new Set(["slideMs", "glideMinMs", "glideMaxMs", "fadeMs", "appShift", "appDim", "displayWeight"]);
>
> /** `inkMuted` → `--dd-ink-muted`; a name already starting `--` is kept. */
> export function tokenProperty(key: string): string {
>   if (key.startsWith("--")) return key;
>   return `--dd-${key.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)}`;
> }
>
> const DEGREES = new Set(["sectionMarkTurn"]);
>
> function tokenValue(key: string, v: TokenValue): string {
>   if (typeof v === "number") return UNITLESS.has(key) ? String(v) : DEGREES.has(key) ? `${v}deg` : `${v}px`;
>   return v;
> }
>
> function properties(tokens: ThemeTokens | undefined): Record<string, string> {
>   const out: Record<string, string> = {};
>   if (!tokens) return out;
>   for (const [k, v] of Object.entries(tokens)) {
>     if (v === undefined || v === null || v === "") continue;
>     out[tokenProperty(k)] = tokenValue(k, v as TokenValue);
>   }
>   return out;
> }
>
> export function isSchemePair(t: ThemeChoice | undefined): t is { light: ThemeInput; dark: ThemeInput } {
>   return typeof t === "object" && t !== null && "light" in t && "dark" in t;
> }
>
> /**
>  * Flattens a theme: follows `extends` down to a named theme (cobalt if none),
>  * merging tokens on the way, nearer ones winning. A pair picks the side for
>  * `dark`.
>  */
> export function resolveTheme(theme: ThemeChoice | undefined, dark = false): ResolvedTheme {
>   const out: ResolvedTheme = { root: {}, masthead: {} };
>   let t: ThemeInput | undefined = isSchemePair(theme) ? (dark ? theme.dark : theme.light) : theme;
>   // Outermost first; merge so that the outermost wins.
>   const chain: DimTheme[] = [];
>   const seen = new Set<DimTheme>();
>   while (t !== undefined) {
>     if (typeof t === "string") {
>       out.name = t;
>       break;
>     }
>     if (seen.has(t)) break;
>     seen.add(t);
>     chain.push(t);
>     t = t.extends;
>   }
>   for (let i = chain.length - 1; i >= 0; i--) {
>     const c = chain[i];
>     if (c.scheme) out.scheme = c.scheme;
>     Object.assign(out.root, properties(c.tokens));
>     Object.assign(out.masthead, properties(c.masthead));
>   }
>   // Tokens with nothing named beneath them sit on the default, on the side
>   // their scheme says (light unless it says dark).
>   if (!out.name && chain.length > 0) out.name = out.scheme === "dark" ? DEFAULT_THEME.dark : DEFAULT_THEME.light;
>   if (out.scheme) out.root["color-scheme"] = out.scheme;
>   return out;
> }
>
> /**
>  * The attributes for a `.dd-root` in a theme: `data-dd-theme` for a named
>  * one, inline tokens for an object. For a host's own `.dd-root`, such as a
>  * `Rail` rendered in its sidebar: `<div className="dd-root" {...themeAttrs(theme)}>`.
>  * Inside a `DimDoc`, `useThemeAttrs()` gives the document's.
>  */
> export function themeAttrs(theme: ThemeChoice | undefined, dark = false): ThemeAttrs {
>   const r = resolveTheme(theme, dark);
>   const attrs: ThemeAttrs = {};
>   if (r.name) attrs["data-dd-theme"] = r.name;
>   const style = reactStyle(r.root);
>   if (style) attrs.style = style;
>   return attrs;
> }
>
> /** Inline properties in React's keys: custom properties as they are, `color-scheme` as `colorScheme`. */
> export function reactStyle(props: Record<string, string>): Record<string, string> | undefined {
>   const keys = Object.keys(props);
>   if (keys.length === 0) return undefined;
>   const out: Record<string, string> = {};
>   for (const k of keys) out[k === "color-scheme" ? "colorScheme" : k] = props[k];
>   return out;
> }
> ```
> <!-- /dd:code -->
>
> <br>

</details>

## The section mark turns at deeper levels

The mark over each section also says how deep the section is. Folded to the first level it's shorter, and at the third level and deeper it turns.

<details>
<summary>Usage</summary>

> <br>
>
> The turn is `sectionMarkTurn`: -45° by default, a number is degrees, and 0 keeps it still. Ember's hatch stands up into ticks, and teal's diamonds, drawn as five `sectionMarkPiece` pieces rather than a background, set down on their sides one after another.
>
> <br>

</details>

<details>
<summary>Details</summary>

> <br>
>
> A mark that's a background image can't turn, so give it a second image for those levels with `sectionMarkDeep`. Cobalt's ruler goes finer there, `rfc`'s dashes become dots, and `draft`'s dimension line is drawn dashed. All three are drawn in `rule`, which a theme object can set.
>
> <br>

</details>

## Scrollbars follow the theme

The scrollbar's thumb and track are tokens too, and `scheme` sets `color-scheme` for browsers that ignore `scrollbar-color`. The scrollbar starts under the masthead rather than running beside it, and an embedded document's scroller is the host's to style.

<details>
<summary>Usage</summary>

> <br>
>
> `scrollbar` is the thumb, by default `inkFaint` mixed into `bg`. `scrollbarTrack` is transparent by default.
>
> <br>

</details>

<details>
<summary>Details</summary>

> <br>
>
> The masthead sits above a scroller of the document's own (always in overlay mode; in page mode wherever scrollbars take room beside the page, at any width, or once the window is desktop-wide), so the scrollbar starts under the bar instead of running beside it. Where scrollbars float over the page (a phone), page mode scrolls the window, so the browser's toolbar still collapses. The document copies its scrollbar colours onto `<html>` while it's mounted, so that scrollbar matches too.
>
> <br>

</details>

## A CSS theme can restyle decorations outright

A CSS theme is the other way to write one. It's the only way to restyle a decoration outright or to scope tokens to one region. Every `.dd-root` needs the theme: the document's own roots carry it, and a host's `.dd-root`, such as a rail in its sidebar, takes it from `themeAttrs`.

<details>
<summary>Usage</summary>

> <br>
>
> ```css
> @layer dd {
>   .dd-root[data-dd-theme="plum"] { --dd-accent: #7a4a8c; … }
>   .dd-root[data-dd-theme="plum"] .dd-masthead { --dd-bg: #5e3a6c; --dd-ink: #fff; }
> }
> ```
>
> For a rail in the host's sidebar, use `<div className="dd-root" {...themeAttrs(theme)}>`.
>
> <br>

</details>

<details>
<summary>Details</summary>

> <br>
>
> The document, its overlay layer and its phone sheets each carry the theme. Inside the document, such as a picker in the `layer` slot, use `useThemeAttrs()`.
>
> <br>

</details>

## Theme changes can animate

`transitionTheme` keeps the old page on screen and reveals the new one over it, in a circle that grows from a button or a point. Without one it crossfades. It captures the page with the browser's view transitions, so colours, fonts and radii all change together. A `{ light, dark }` pair crossfades on its own when the OS changes scheme.

<details>
<summary>Usage</summary>

> <br>
>
> `update` has to finish the change before it returns, so from React, set the state in `flushSync`:
>
> ```tsx
> import { flushSync } from "react-dom";
> import { transitionTheme } from "@jekrch/dimensional-docs";
>
> <button onClick={(e) => transitionTheme(() => flushSync(() => setTheme(TEAL)), { origin: e.currentTarget })}>
> ```
>
> <br>

</details>

<details>
<summary>Details</summary>

> <br>
>
> `origin` is an element or a point. `usePrefersDark()` is the value a `{ light, dark }` document follows. Chrome a host draws to match the scheme should read it from there, so it flips in the same render, inside the crossfade. With reduced motion either change is a 150ms fade. Where view transitions aren't supported, the change is instant.
>
> <br>

</details>

## Readers can pick light, dark or auto

With a `{ light, dark }` pair, `colorModeSwitch` puts a button in the masthead that flips between light and dark, the new look spreading out from it. The document starts on auto, the reader's system scheme, until the first press, and remembers the choice.

<details>
<summary>Usage</summary>

> <br>
>
> The choice is kept in `storage`. To hold it in the host instead, for instance to drive a picker of your own as well, pass `colorMode` and `onColorModeChange`:
>
> ```tsx
> <DimDoc theme={TEAL} colorModeSwitch colorMode={mode} onColorModeChange={setMode} />
> ```
>
> <br>

</details>

## The stylesheet sits in one cascade layer

The stylesheet is in `@layer dd`. A host whose base layer colours every element, as Tailwind's preflight does, should fix the layer order before anything else loads, so `dd` sits above the reset and below its components and utilities.

<details>
<summary>Usage</summary>

> <br>
>
> ```css
> @layer theme, base, dd, components, utilities;
> ```
>
> <br>

</details>
