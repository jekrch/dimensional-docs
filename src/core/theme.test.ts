import { readdirSync, readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { memoryRoute } from "./adapters";
import { DimDoc, Page } from "../react/DimDoc";
import { COBALT, EMBER, TEAL, defineTheme, resolveTheme, themeAttrs, tokenProperty, type ThemeChoice } from "./theme";

describe("resolveTheme", () => {
  it("names tokens in CSS, numbers as px except times, ratios, weights and angles", () => {
    const r = resolveTheme({ tokens: { inkMuted: "#555", radiusSm: 2, fadeMs: 200, appDim: 0.4, displayWeight: 600, sectionMarkTurn: -45 } });
    expect(r.root).toEqual({
      "--dd-ink-muted": "#555",
      "--dd-radius-sm": "2px",
      "--dd-fade-ms": "200",
      "--dd-app-dim": "0.4",
      "--dd-display-weight": "600",
      "--dd-section-mark-turn": "-45deg",
    });
    expect(tokenProperty("--dd-custom")).toBe("--dd-custom");
  });

  it("follows extends to a named theme, the nearer tokens winning", () => {
    const base = defineTheme({ extends: "teal", scheme: "light", tokens: { accent: "red", bg: "white" }, masthead: { bg: "navy" } });
    const r = resolveTheme({ extends: base, tokens: { accent: "blue" } });
    expect(r.name).toBe("teal");
    expect(r.root).toEqual({ "--dd-accent": "blue", "--dd-bg": "white", "color-scheme": "light" });
    expect(r.masthead).toEqual({ "--dd-bg": "navy" });
  });

  it("picks a side of a light/dark pair", () => {
    const pair: ThemeChoice = { light: "teal", dark: { tokens: { bg: "#000" } } };
    expect(resolveTheme(pair, false).name).toBe("teal");
    expect(resolveTheme(pair, true).root).toEqual({ "--dd-bg": "#000" });
  });

  it("gives React attributes: the name, and color-scheme as colorScheme", () => {
    expect(themeAttrs("teal")).toEqual({ "data-dd-theme": "teal" });
    expect(themeAttrs(undefined)).toEqual({});
    expect(themeAttrs({ scheme: "dark", tokens: { accent: "gold" } }).style).toEqual({ "--dd-accent": "gold", colorScheme: "dark" });
  });

  it("doesn't loop on a theme that extends itself", () => {
    const t: { extends?: unknown; tokens: { bg: string } } = { tokens: { bg: "x" } };
    t.extends = t;
    expect(resolveTheme(t as never).root).toEqual({ "--dd-bg": "x" });
  });
});

describe("a themed DimDoc on the server", () => {
  const render = (theme: ThemeChoice) =>
    renderToStaticMarkup(
      createElement(DimDoc, {
        title: "Docs",
        levels: ["One"],
        route: memoryRoute({ page: "a", step: null }),
        theme,
        children: createElement(Page, { id: "a", title: "Alpha" }),
      }),
    );

  it("marks the root with a named theme", () => {
    expect(render("teal")).toContain('class="dd-root dd-doc is-page" data-dd-theme="teal"');
  });

  it("writes a theme object's tokens on the root and the masthead", () => {
    const html = render({ extends: "teal", tokens: { accent: "#123456" }, masthead: { bg: "#654321" } });
    expect(html).toContain('data-dd-theme="teal"');
    expect(html).toContain("--dd-accent:#123456");
    expect(html).toMatch(/<header class="dd-masthead[^"]*" style="--dd-bg:#654321"/);
  });
});

describe("the stylesheet", () => {
  // dimensional.css imports its parts, in order: read them as one sheet.
  const index = readFileSync("src/styles/dimensional.css", "utf8");
  const css = [...index.matchAll(/@import "\.\/(parts\/[a-z-]+\.css)";/g)].map((m) => readFileSync(`src/styles/${m[1]}`, "utf8")).join("\n");
  const declared = new Set([...css.matchAll(/(--dd-[a-z0-9-]+)\s*:/g)].map((m) => m[1]));
  // Tokens a theme may leave unset: each use carries its own fallback.
  const optional = new Set(["--dd-thumb", "--dd-thumb-ink", "--dd-scrollbar", "--dd-scrollbar-track", "--dd-divider", "--dd-section-mark", "--dd-section-mark-deep", "--dd-section-mark-turn", "--dd-section-mark-piece", "--dd-view-h", "--dd-glide-fade", "--dd-enter-x"]);

  it("uses no token without declaring it or giving a fallback", () => {
    const bare = [...css.matchAll(/var\((--dd-[a-z0-9-]+)\)/g)].map((m) => m[1]);
    const missing = [...new Set(bare)].filter((t) => !declared.has(t) && !optional.has(t));
    expect(missing).toEqual([]);
  });

  it("knows every token a theme object can set", () => {
    const src = readFileSync("src/core/theme.ts", "utf8");
    const body = src.slice(src.indexOf("export interface ThemeTokens"), src.indexOf("export interface DimTheme"));
    const keys = [...body.matchAll(/^\s+(\w+)\?: TokenValue;/gm)].map((m) => tokenProperty(m[1]));
    expect(keys.length).toBeGreaterThan(50);
    const unknown = keys.filter((k) => !declared.has(k) && !optional.has(k));
    expect(unknown).toEqual([]);
  });

  const palette = ["bg", "surface", "pop-bg", "pop-foot-bg", "ink", "ink-prose", "ink-muted", "ink-faint", "accent", "quiet-accent",
    "quiet-rule", "border", "line", "code-bg", "code-ink",
    ...["keyword", "string", "function", "constant", "comment", "punct"].map((k) => `code-${k}`), "mono-bg", "mono-ink", "on-accent", "tint", "scrim"];
  const shadows = ["pop", "note", "float", "edge", "rise", "well"].map((s) => `shadow-${s}`);

  for (const name of ["ember-light", "teal", "teal-dark", "cobalt", "cobalt-dark"]) {
    it(`sets every palette and shadow token in ${name}, and its color-scheme`, () => {
      const open = `.dd-root[data-dd-theme="${name}"] {`;
      const at = css.indexOf(open);
      expect(at, open).toBeGreaterThan(-1);
      const block = css.slice(at, css.indexOf("\n  }\n", at));
      for (const t of [...palette, ...shadows]) expect(block, `${name} --dd-${t}`).toMatch(new RegExp(`--dd-${t}:`));
      expect(block).toMatch(/color-scheme: (light|dark);/);
    });
  }

  it("pairs each family's light and dark", () => {
    expect(resolveTheme(TEAL, true).name).toBe("teal-dark");
    expect(resolveTheme(EMBER, false).name).toBe("ember-light");
    expect(resolveTheme(COBALT, true).name).toBe("cobalt-dark");
  });

  it("imports every part, so none is left out of the build", () => {
    const parts = readdirSync("src/styles/parts").filter((f) => f.endsWith(".css")).sort();
    const imported = [...index.matchAll(/@import "\.\/parts\/([a-z-]+\.css)";/g)].map((m) => m[1]).sort();
    expect(imported).toEqual(parts);
  });
});
