/**
 * Editor palettes as theme objects: `theme={SOLARIZED}`.
 *
 * Each is a `{ light, dark }` pair that follows the reader's colour scheme,
 * built on cobalt (its type, shape, ruler and motion) with the palette in
 * place of cobalt's. They're objects rather than stylesheet themes because
 * they change colour only, so a site that doesn't import one carries none
 * of it.
 *
 * The originals were made for code on a screen, not running text, and in
 * places miss 4.5:1. The ports keep every hue and move lightness where they
 * have to: every text colour here is at least 4.5:1 on the surface it's set
 * on (theme.test.ts checks).
 *
 * - Solarized, by Ethan Schoonover (MIT): https://ethanschoonover.com/solarized/
 * - Catppuccin Latte and Mocha, by the Catppuccin org (MIT): https://catppuccin.com/palette
 * - Nord, by Arctic Ice Studio and Sven Greb (MIT): https://www.nordtheme.com/
 *
 * Free of React and the DOM: plain data.
 */

import type { DimTheme, ThemeTokens } from "../core/theme";

/** A palette pair: what `DimDoc`'s `theme` takes. */
export interface ThemePair {
  light: DimTheme;
  dark: DimTheme;
}

/** The scrollbar thumb as the stylesheet works it out, for themes built on cobalt, which sets its own. */
const SCROLLBAR = "color-mix(in srgb, var(--dd-ink-faint) 55%, var(--dd-bg))";

function side(scheme: "light" | "dark", tokens: ThemeTokens, masthead: ThemeTokens, radius: number): DimTheme {
  return {
    extends: scheme === "light" ? "cobalt" : "cobalt-dark",
    scheme,
    tokens: { scrollbar: SCROLLBAR, ...tokens, radiusMd: radius, radiusPop: radius },
    masthead,
  };
}

/**
 * Solarized: base3 and base03 under one set of accents. Running text in
 * light is a step past base01 (base00 is 4.1:1 on base3); links, green and
 * red darken on the light side and lift on the dark.
 */
export const SOLARIZED: ThemePair = {
  light: side(
    "light",
    {
      bg: "#fdf6e3",
      surface: "#eee8d5",
      popBg: "#fdf6e3",
      popFootBg: "#f5efdc",
      ink: "#073642",
      inkProse: "#3f565e",
      inkMuted: "#485e65",
      inkFaint: "#55696f",
      accent: "#1d6aa3",
      quietAccent: "#5b5fa8",
      quietRule: "#c9c4a8",
      onAccent: "#fdf6e3",
      border: "#e2dcc6",
      line: "#d8d1b8",
      tint: "#073642",
      scrim: "#073642",
      rule: "#55696f",
      codeBg: "#eee8d5",
      codeInk: "#3f565e",
      codeKeyword: "#5a6600",
      codeString: "#1b7069",
      codeFunction: "#1d6aa3",
      codeConstant: "#a8312a",
      codeComment: "#55696f",
      codePunct: "#55696f",
      monoBg: "#eee8d5",
      monoInk: "#073642",
    },
    { bg: "#eee8d5", ink: "#073642" },
    4,
  ),
  dark: side(
    "dark",
    {
      bg: "#002b36",
      surface: "#073642",
      popBg: "#073642",
      popFootBg: "#0b3d4a",
      ink: "#eee8d5",
      inkProse: "#a7b3b3",
      inkMuted: "#9aa8a8",
      inkFaint: "#8d9d9e",
      accent: "#4aa3e6",
      quietAccent: "#9093d8",
      quietRule: "#2a5560",
      onAccent: "#002b36",
      border: "#0e4050",
      line: "#164b59",
      tint: "#fdf6e3",
      scrim: "#00151b",
      rule: "#839496",
      codeBg: "#00222b",
      codeInk: "#93a1a1",
      codeKeyword: "#a3b318",
      codeString: "#2aa198",
      codeFunction: "#4aa3e6",
      codeConstant: "#e0645f",
      codeComment: "#839496",
      codePunct: "#839496",
      monoBg: "#073642",
      monoInk: "#eee8d5",
    },
    { bg: "#002b36", ink: "#eee8d5" },
    4,
  ),
};

/**
 * Catppuccin: Latte by day, Mocha by night, mauve leading. Mocha's labels
 * move from overlay1 to overlay2; Latte's green, peach and blue darken to
 * read as text on Mantle. Softer corners, to match its look.
 */
export const CATPPUCCIN: ThemePair = {
  light: side(
    "light",
    {
      bg: "#eff1f5",
      surface: "#e6e9ef",
      popBg: "#ffffff",
      popFootBg: "#e6e9ef",
      ink: "#4c4f69",
      inkProse: "#4c4f69",
      inkMuted: "#5c5f77",
      inkFaint: "#5f6278",
      accent: "#7a2fdb",
      quietAccent: "#5157bf",
      quietRule: "#c6c9f5",
      onAccent: "#ffffff",
      border: "#ccd0da",
      line: "#ccd0da",
      tint: "#4c4f69",
      scrim: "#4c4f69",
      rule: "#5f6278",
      codeBg: "#e6e9ef",
      codeInk: "#4c4f69",
      codeKeyword: "#7a2fdb",
      codeString: "#2a6c1b",
      codeFunction: "#1957d6",
      codeConstant: "#b0420b",
      codeComment: "#5f6278",
      codePunct: "#5f6278",
      monoBg: "#dce0e8",
      monoInk: "#4c4f69",
    },
    { bg: "#e6e9ef", ink: "#4c4f69" },
    10,
  ),
  dark: side(
    "dark",
    {
      bg: "#1e1e2e",
      surface: "#181825",
      popBg: "#313244",
      popFootBg: "#292a3c",
      ink: "#cdd6f4",
      inkProse: "#bac2de",
      inkMuted: "#a6adc8",
      inkFaint: "#9399b2",
      accent: "#cba6f7",
      quietAccent: "#b4befe",
      quietRule: "#45475a",
      onAccent: "#1e1e2e",
      border: "#313244",
      line: "#45475a",
      tint: "#cdd6f4",
      scrim: "#11111b",
      rule: "#9399b2",
      codeBg: "#181825",
      codeInk: "#cdd6f4",
      codeKeyword: "#cba6f7",
      codeString: "#a6e3a1",
      codeFunction: "#89b4fa",
      codeConstant: "#fab387",
      codeComment: "#9399b2",
      codePunct: "#9399b2",
      monoBg: "#313244",
      monoInk: "#cdd6f4",
    },
    { bg: "#181825", ink: "#cdd6f4" },
    10,
  ),
};

/**
 * Nord: Polar Night, Snow Storm and Frost. Dark-first; the light side is
 * Snow Storm with Polar Night ink. Frost's nord10 darkens for links on
 * Snow Storm, and comments lift well past nord3.
 */
export const NORD: ThemePair = {
  light: side(
    "light",
    {
      bg: "#eceff4",
      surface: "#e5e9f0",
      popBg: "#ffffff",
      popFootBg: "#e5e9f0",
      ink: "#2e3440",
      inkProse: "#3b4252",
      inkMuted: "#434c5e",
      inkFaint: "#4c566a",
      accent: "#3b6290",
      quietAccent: "#4f5f7a",
      quietRule: "#b9c7d8",
      onAccent: "#eceff4",
      border: "#d8dee9",
      line: "#d8dee9",
      tint: "#2e3440",
      scrim: "#2e3440",
      rule: "#4c566a",
      codeBg: "#e5e9f0",
      codeInk: "#2e3440",
      codeKeyword: "#3b6290",
      codeString: "#4e6b31",
      codeFunction: "#2d6b78",
      codeConstant: "#8a4f6d",
      codeComment: "#4c566a",
      codePunct: "#4c566a",
      monoBg: "#d8dee9",
      monoInk: "#2e3440",
    },
    { bg: "#e5e9f0", ink: "#2e3440" },
    6,
  ),
  dark: side(
    "dark",
    {
      bg: "#2e3440",
      surface: "#3b4252",
      popBg: "#3b4252",
      popFootBg: "#434c5e",
      ink: "#eceff4",
      inkProse: "#d8dee9",
      inkMuted: "#c2cad8",
      inkFaint: "#aeb7c7",
      accent: "#88c0d0",
      quietAccent: "#a6c8de",
      quietRule: "#4c566a",
      onAccent: "#2e3440",
      border: "#3b4252",
      line: "#4c566a",
      tint: "#eceff4",
      scrim: "#1c2028",
      rule: "#aeb7c7",
      codeBg: "#272c36",
      codeInk: "#d8dee9",
      codeKeyword: "#81a1c1",
      codeString: "#a3be8c",
      codeFunction: "#88c0d0",
      codeConstant: "#d8a0c8",
      codeComment: "#a0aab9",
      codePunct: "#aeb7c7",
      monoBg: "#3b4252",
      monoInk: "#eceff4",
    },
    { bg: "#3b4252", ink: "#eceff4" },
    6,
  ),
};

/** Every palette here, by the name `dmdoc html --theme` takes. */
export const PALETTES = { solarized: SOLARIZED, catppuccin: CATPPUCCIN, nord: NORD } as const satisfies Record<string, ThemePair>;
