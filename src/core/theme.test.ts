import { readdirSync, readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { memoryRoute } from "./adapters";
import { DimDoc, Page } from "../react/DimDoc";
import { CATPPUCCIN, NORD, PALETTES, SOLARIZED } from "../themes";
import { COBALT, DRAFT, EMBER, RFC, TEAL, defineTheme, resolveTheme, themeAttrs, tokenProperty, type BuiltInTheme, type ThemeChoice } from "./theme";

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

  it("sets tokens that name no theme on cobalt, on the side their scheme says", () => {
    expect(resolveTheme({ tokens: { accent: "gold" } }).name).toBe("cobalt");
    expect(resolveTheme({ scheme: "dark", tokens: { accent: "gold" } }).name).toBe("cobalt-dark");
    expect(resolveTheme({ extends: "ember", tokens: { accent: "gold" } }).name).toBe("ember");
    expect(resolveTheme(undefined).name).toBeUndefined();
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

  it("draws in cobalt when given no theme", () => {
    expect(render(undefined as never)).toContain('class="dd-root dd-doc is-page" data-dd-theme="cobalt"');
  });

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

  for (const name of ["ember-light", "teal", "teal-dark", "cobalt", "cobalt-dark", "rfc", "rfc-dark", "draft", "draft-dark"]) {
    it(`sets every palette and shadow token in ${name}, and its color-scheme`, () => {
      // Cobalt, the default, also draws a .dd-root that names no theme.
      const open = name === "cobalt" ? `.dd-root:is(:not([data-dd-theme]), [data-dd-theme="cobalt"]) {` : `.dd-root[data-dd-theme="${name}"] {`;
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
    expect(resolveTheme(RFC, true).name).toBe("rfc-dark");
    expect(resolveTheme(DRAFT, false).name).toBe("draft");
  });

  it("imports every part, so none is left out of the build", () => {
    const parts = readdirSync("src/styles/parts").filter((f) => f.endsWith(".css")).sort();
    const imported = [...index.matchAll(/@import "\.\/parts\/([a-z-]+\.css)";/g)].map((m) => m[1]).sort();
    expect(imported).toEqual(parts);
  });
});

// Contrast, worked out from the tokens: every text colour on the surface it's
// set on. Translucent tokens are laid over what they sit on first. The a11y
// e2e suite checks the rendered page; this checks every theme, palette
// included, without a browser.
describe("contrast", () => {
  type Rgba = [number, number, number, number];
  const parse = (v: string): Rgba => {
    const s = v.trim().toLowerCase();
    if (s === "#fff") return [255, 255, 255, 1];
    if (s === "#000") return [0, 0, 0, 1];
    let m = /^#([0-9a-f]{6})$/.exec(s);
    if (m) return [0, 2, 4].map((i) => parseInt(m![1].slice(i, i + 2), 16)).concat(1) as Rgba;
    m = /^rgba?\(([^)]+)\)$/.exec(s);
    if (m) {
      const [r, g, b, a = "1"] = m[1].split(",").map((x) => x.trim());
      return [+r, +g, +b, +a];
    }
    throw new Error(`not a colour: ${v}`);
  };
  const over = (fg: Rgba, bg: Rgba): Rgba => [0, 1, 2].map((i) => fg[i] * fg[3] + bg[i] * (1 - fg[3])).concat(1) as Rgba;
  const lum = (c: Rgba) => {
    const [r, g, b] = c.slice(0, 3).map((x) => x / 255).map((x) => (x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const ratio = (a: Rgba, b: Rgba) => {
    const [x, y] = [lum(a), lum(b)];
    return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
  };

  /** Text token, the surface under it, and where that surface sits (when it's translucent). */
  const PAIRS: [string, string, string?][] = [
    ["ink", "bg"],
    ["ink-prose", "bg"],
    ["ink-muted", "bg"],
    ["ink-faint", "bg"],
    ["ink-faint", "surface"],
    ["accent", "bg"],
    ["quiet-accent", "bg"],
    ["ink-prose", "pop-bg"],
    ["on-accent", "accent"],
    ["mono-ink", "mono-bg", "bg"],
    ...["ink", "keyword", "string", "function", "constant", "comment", "punct"].map((k): [string, string, string] => [`code-${k}`, "code-bg", "bg"]),
  ];
  // On the bar: its text, the home link (in the quiet accent), and the
  // search button's key, which sits on two washes of tint (4% on
  // the button, 5% on the key) unless the theme gives the bar's search
  // button a background of its own, as teal does.
  const MAST: [string, string][] = [
    ["ink", "bg"],
    ["ink-muted", "bg"],
    ["ink-faint", "bg"],
    ["quiet-accent", "bg"],
  ];

  type Tokens = Record<string, string>;
  function failures(t: Tokens, mast: Tokens, min: number, ownSearch = false): string[] {
    const out: string[] = [];
    const page = parse(t.bg);
    const check = (fg: string, bg: string, under: Rgba, label: string) => {
      const b = over(parse(bg), under);
      const r = ratio(over(parse(fg), b), b);
      if (r < min) out.push(`${label} ${r.toFixed(2)}`);
    };
    for (const [fg, bg, under] of PAIRS) check(t[fg], t[bg], under ? over(parse(t[under]), page) : page, `${fg} on ${bg}`);
    const m = { ...t, ...mast };
    for (const [fg, bg] of MAST) check(m[fg], m[bg], page, `masthead ${fg} on ${bg}`);
    if (!ownSearch) {
      const tint = parse(m.tint);
      const wash = (a: number, under: Rgba) => over([tint[0], tint[1], tint[2], a], under);
      const key = wash(0.05, wash(0.04, over(parse(m.bg), page)));
      const r = ratio(over(parse(m["ink-muted"]), key), key);
      if (r < min) out.push(`masthead search key ${r.toFixed(2)}`);
    }
    return out;
  }

  // The sheet's rules, as selector and body.
  const index = readFileSync("src/styles/dimensional.css", "utf8");
  const css = [...index.matchAll(/@import "\.\/(parts\/[a-z-]+\.css)";/g)].map((m) => readFileSync(`src/styles/${m[1]}`, "utf8")).join("\n");
  const rules = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((m) => ({ sel: m[1].replace(/\/\*[\s\S]*?\*\//g, "").trim(), body: m[2] }));
  const decls = (body: string): Tokens =>
    Object.fromEntries([...body.matchAll(/--dd-([a-z0-9-]+):\s*([^;]+);/g)].map((m) => [m[1], m[2].trim()]));
  /** A named theme's tokens: the base (ember's), then every rule that names it, in order. */
  function sheetTheme(name: string): { root: Tokens; mast: Tokens; ownSearch: boolean } {
    const names = (sel: string) => sel.includes(`"${name}"`) || (name === "cobalt" && sel.includes(":not([data-dd-theme])"));
    let root: Tokens = {};
    let mast: Tokens = {};
    let ownSearch = false;
    for (const r of rules) {
      if (names(r.sel) && r.sel.includes(".dd-masthead") && r.sel.includes(".dd-search-btn")) ownSearch = true;
      if (r.sel === ".dd-root") root = { ...root, ...decls(r.body) };
      else if (names(r.sel) && /\]\)?$/.test(r.sel)) root = { ...root, ...decls(r.body) };
      else if (names(r.sel) && r.sel.endsWith(".dd-masthead")) mast = { ...mast, ...decls(r.body) };
    }
    return { root, mast, ownSearch };
  }

  // Ember keeps comic-snaps' Guide colours, which are under 4.5:1; the
  // themes reference says where. Nothing else may be.
  const KNOWN: Record<string, string[]> = {
    ember: ["ink-faint on bg", "ink-faint on surface", "quiet-accent on bg", "on-accent on accent", "masthead ink-faint on bg", "masthead quiet-accent on bg"],
  };
  const SHEET: BuiltInTheme[] = ["ember", "ember-light", "teal", "teal-dark", "cobalt", "cobalt-dark", "rfc", "rfc-dark", "draft", "draft-dark"];

  for (const name of SHEET) {
    const min = name.startsWith("rfc") ? 7 : 4.5;
    it(`${name}: every text colour at least ${min}:1`, () => {
      const { root, mast, ownSearch } = sheetTheme(name);
      const known = KNOWN[name] ?? [];
      const found = failures(root, mast, min, ownSearch);
      expect(found.filter((f) => !known.some((k) => f.startsWith(`${k} `)))).toEqual([]);
      // A known pair that now passes comes off the list.
      expect(known.filter((k) => !found.some((f) => f.startsWith(`${k} `)))).toEqual([]);
    });
  }

  for (const [id, pair] of Object.entries(PALETTES)) {
    for (const side of ["light", "dark"] as const) {
      it(`${id} ${side}: every text colour at least 4.5:1`, () => {
        const t = pair[side];
        const kebab = (o: object = {}): Tokens => Object.fromEntries(Object.entries(o).map(([k, v]) => [tokenProperty(k).slice(5), String(v)]));
        const base = sheetTheme(side === "light" ? "cobalt" : "cobalt-dark").root;
        expect(t.extends).toBe(side === "light" ? "cobalt" : "cobalt-dark");
        expect(t.scheme).toBe(side);
        expect(failures({ ...base, ...kebab(t.tokens) }, kebab(t.masthead), 4.5)).toEqual([]);
      });
    }
  }

  it("sets the whole palette in each editor palette, so nothing of cobalt's shows through", () => {
    const palette = ["bg", "surface", "popBg", "popFootBg", "ink", "inkProse", "inkMuted", "inkFaint", "accent", "quietAccent", "quietRule", "onAccent", "border", "line", "tint", "scrim", "rule", "scrollbar",
      ...["Bg", "Ink", "Keyword", "String", "Function", "Constant", "Comment", "Punct"].map((k) => `code${k}`), "monoBg", "monoInk"];
    for (const pair of [SOLARIZED, CATPPUCCIN, NORD]) for (const side of [pair.light, pair.dark]) {
      expect(Object.keys(side.tokens ?? {}).sort()).toEqual(expect.arrayContaining(palette));
      expect(resolveTheme(pair, side === pair.dark).name).toBe(side === pair.dark ? "cobalt-dark" : "cobalt");
    }
  });
});
