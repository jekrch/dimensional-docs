import { readFileSync } from "node:fs";
import { join } from "node:path";

/**
 * The bundled web fonts (src/styles/fonts.css) as text a page can carry:
 * each face's file written in as data, so a page made by `dmdoc html`
 * needs no font service. The build writes `fonts.inline.css` with this,
 * and `dmdoc html` takes from it the faces its theme uses.
 */
export function inlineFontCss(css: string, dir: string): string {
  return css
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/url\("\.\/fonts\/([^"]+)"\)/g, (_, f: string) => `url(data:font/woff2;base64,${readFileSync(join(dir, f)).toString("base64")})`)
    .replace(/\n\s*\n/g, "\n")
    .trim();
}

/** The `@font-face` rules in `css` for any of `families`, in order. */
export function facesFor(css: string, families: readonly string[]): string {
  const faces = css.match(/@font-face\s*\{[^}]*\}/g) ?? [];
  return faces.filter((f) => families.some((name) => new RegExp(`font-family:\\s*["']?${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}["']?\\s*;`).test(f))).join("\n");
}

/** The bundled families each built-in theme names (cobalt and teal use the system's fonts). */
export const THEME_FONTS: Record<string, string[]> = {
  ember: ["DM Sans", "Space Mono"],
  rfc: ["JetBrains Mono"],
  draft: ["IBM Plex Sans", "IBM Plex Sans Condensed", "IBM Plex Mono"],
};

/** The bundled families a theme uses, by its name or family (`ember-light` is ember's). */
export function themeFonts(name: string): string[] {
  const family = name.replace(/-(light|dark)$/, "");
  return THEME_FONTS[family] ?? [];
}
