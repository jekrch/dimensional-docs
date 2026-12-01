import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { run } from "../cli/main";
import { parseInline } from "../parse/markdown";
import {
  DimensionalSyntaxError,
  cutVersion,
  extractSnippet,
  findInDocs,
  hitPlace,
  formatDimensional,
  lintDimensional,
  parseCodeRef,
  parseDimensional,
  refreshSnippets,
  type Diagnostic,
  type SourceReader,
} from "./index";

const SEARCH_TS = `import { x } from "y";

/** Finds a panel. */
export function findPanel(series: string, issue: number) {
  const hit = all.find((p) => p.series === series && p.issue === issue);
  return hit ?? null;
}

export const OTHER = 1;
`;

const PY = `import os

@cache
def load(path):
    """Reads it.

    def not_a_def(): }
    """
    with open(path) as f:
        return f.read()

def other():
    pass
`;

const FILES: Record<string, string> = { "src/utils/search.ts": SEARCH_TS, "scripts/load.py": PY };
const read: SourceReader = (p) => FILES[p] ?? null;

const AUTHORING = `---
layers: procedure
---

# Restore a panel

Guide · Layers: steps · with reasons · troubleshooting

## Find the panel by series and issue

Search the gallery for it.

::: figure search-box
*The search box.*
:::

::: with reasons
Search by series, then issue[^issue], because ids are long.
:::

::: troubleshooting
The id is the series slug, the issue and a timestamp.
:::

::: code src/utils/search.ts#findPanel
Matches series first.
:::

## Open it in the editor

Press E.

[^issue]: One numbered comic book.
`;

/** The same document in the older form: level codes, each layer nested in the one before. */
const LEGACY = AUTHORING.replace("Guide · Layers: steps · with reasons · troubleshooting", "Guide · Levels: L1 steps · L2 with reasons · L3 troubleshooting").replace(
  "::: with reasons\nSearch by series, then issue[^issue], because ids are long.\n:::\n\n::: troubleshooting\nThe id is the series slug, the issue and a timestamp.\n:::",
  ":::: L2\nSearch by series, then issue[^issue], because ids are long.\n\n::: L3\nThe id is the series slug, the issue and a timestamp.\n:::\n::::",
);

const rules = (ds: Diagnostic[]) => ds.map((d) => d.rule);
const errors = (ds: Diagnostic[]) => ds.filter((d) => d.severity === "error");

// --- format ------------------------------------------------------------------

describe("formatDimensional", () => {
  const { text, diagnostics } = formatDimensional(AUTHORING, { read });

  it("writes the published form the spec describes", () => {
    expect(diagnostics).toEqual([]);
    expect(text).toContain(
      [
        "<details>",
        "<summary>With reasons</summary>",
        "",
        "> <br>",
        ">",
        "> Search by series, then issue[^issue], because ids are long.",
        ">",
        "> <br>",
        "",
        "</details>",
        "",
        "<details>",
        "<summary>Troubleshooting</summary>",
        "",
        "> <br>",
        ">",
        "> The id is the series slug, the issue and a timestamp.",
        ">",
        "> <br>",
        "",
        "</details>",
        "",
        "<details>",
        "<summary><code>code</code></summary>",
      ].join("\n"),
    );
    expect(text).toContain("<!-- dd:figure search-box -->\n*The search box.*\n<!-- /dd:figure -->");
  });

  it("fills a code facet from the repo", () => {
    expect(text).toContain("> <!-- dd:code src/utils/search.ts#findPanel -->\n> ```ts\n> /** Finds a panel. */\n> export function findPanel(");
    expect(text).toContain("> }\n> ```\n> <!-- /dd:code -->\n>\n> Matches series first.");
  });

  it("puts footnotes last and lints clean", () => {
    expect(text.trimEnd().endsWith("[^issue]: One numbered comic book.")).toBe(true);
    expect(text.indexOf("## Open it in the editor")).toBeLessThan(text.indexOf("[^issue]:"));
    expect(errors(lintDimensional(text, { read }))).toEqual([]);
  });

  it("is idempotent, and keeps the content model", () => {
    expect(formatDimensional(text, { read }).text).toBe(text);
    const before = parseDimensional(AUTHORING);
    const after = parseDimensional(text);
    expect(after.sections.map((s) => s.layers)).toEqual(before.sections.map((s) => s.layers));
    expect(after.terms).toEqual(before.terms);
    // The snippet gains its code; the facet is otherwise the same.
    const facet = after.sections[0].facets[0];
    expect(facet.name).toBe("code");
    expect(facet.blocks[0]).toMatchObject({ t: "snippet", ref: "src/utils/search.ts#findPanel" });
    expect(facet.blocks[1]).toEqual(before.sections[0].facets[0].blocks[1]);
  });

  it("leaves a code facet empty, with a warning, when it can't read the repo", () => {
    const r = formatDimensional(AUTHORING);
    expect(r.text).toContain("> <!-- dd:code src/utils/search.ts#findPanel -->\n> <!-- /dd:code -->");
    expect(rules(r.diagnostics)).toEqual(["binding"]);
    expect(r.diagnostics[0].severity).toBe("warning");
  });

  it("brings the older form up to date: names for level codes, nested layers side by side", () => {
    expect(LEGACY).not.toBe(AUTHORING);
    expect(formatDimensional(LEGACY, { read }).text).toBe(text);
    expect(parseDimensional(LEGACY).sections).toEqual(parseDimensional(AUTHORING).sections);
  });

  it("keeps CRLF line endings", () => {
    expect(formatDimensional(AUTHORING.replace(/\n/g, "\r\n")).text).toContain("\r\n<details>\r\n");
  });
});

// --- lint --------------------------------------------------------------------

const CLEAN = formatDimensional(AUTHORING, { read }).text;

describe("a leftover dd:agent comment", () => {
  // Agent notes were dropped from the format (2026-11-29); an old note is now an ordinary comment.
  const noted = formatDimensional(AUTHORING.replace("## Find the panel by series and issue\n\n", "## Find the panel by series and issue\n\n<!-- dd:agent `findPanel`, ids -->\n\n"), { read }).text;

  it("is kept by format, rendered nowhere, and left out of the outline and lint", () => {
    expect(noted).toContain("<!-- dd:agent `findPanel`, ids -->");
    expect(JSON.stringify(parseDimensional(noted).sections[0])).not.toContain("dd:agent");
    expect(cutVersion(noted, "outline")).not.toContain("findPanel");
    expect(lintDimensional(noted, { read })).toEqual([]);
  });
});

describe("figures in the authoring form", () => {
  it("close with as many colons as they open with", () => {
    const four = AUTHORING.replace("::: figure search-box\n*The search box.*\n:::", "::::: figure search-box\n*The search box.*\n:::::");
    expect(errors(lintDimensional(four, { read }))).toEqual([]);
    expect(formatDimensional(four, { read }).text).toBe(CLEAN);
  });
});

describe("lintDimensional", () => {
  it("passes a clean document", () => {
    expect(lintDimensional(CLEAN, { read })).toEqual([]);
  });

  it("needs front matter, a title and a legend", () => {
    expect(rules(lintDimensional("## A heading\n\nText.\n"))).toEqual(["not-dimensional"]);
    const ds = lintDimensional("---\ndimensional: 0.5\n---\n\n## A heading\n\nText.\n");
    expect(rules(errors(ds))).toEqual(expect.arrayContaining(["front-matter", "title", "legend"]));
    expect(rules(lintDimensional(CLEAN.replace("layers: procedure", "layers: memo").replace(/ · Layers:.*/, "")))).toContain("model");
  });

  it("checks the frame of a published block", () => {
    const broken = CLEAN.replace("<summary>With reasons</summary>\n\n> <br>", "<summary>With reasons</summary>\n> <br>");
    expect(rules(lintDimensional(broken))).toContain("blank-lines");
    const unquoted = CLEAN.replace("> Search by series", "Search by series");
    expect(rules(lintDimensional(unquoted))).toContain("quote-depth");
    const noSpacer = CLEAN.replace("> <br>\n>\n> Search", "> Search");
    expect(rules(lintDimensional(noSpacer))).toContain("spacer");
  });

  it("wants handles that name a layer or are facet words", () => {
    expect(rules(lintDimensional(CLEAN.replace("<summary>With reasons</summary>", "<summary>More detail</summary>")))).toContain("handle");
    expect(rules(lintDimensional(AUTHORING.replace("::: code src", "::: Code src")))).toContain("handle");
  });

  it("catches layers that skip, repeat, go out of order or past the model", () => {
    const skip = AUTHORING.replace("::: with reasons\nSearch by series, then issue[^issue], because ids are long.\n:::\n\n", "");
    expect(rules(lintDimensional(skip))).toContain("level-order");
    const swapped = AUTHORING.replace("::: with reasons", "::: tmp").replace("::: troubleshooting", "::: with reasons").replace("::: tmp", "::: troubleshooting");
    expect(rules(lintDimensional(swapped))).toContain("level-order");
    const twice = AUTHORING.replace("## Open it in the editor\n\nPress E.", "## Open it in the editor\n\nPress E.\n\n::: with reasons\nA\n:::\n\n::: with reasons\nB\n:::");
    expect(rules(lintDimensional(twice))).toContain("one-block");
    const first = AUTHORING.replace("Press E.", "Press E.\n\n::: steps\nA\n:::");
    expect(rules(lintDimensional(first))).toContain("level-order");
    // A name the legend doesn't list reads as a facet, so only a level code can overrun the model.
    const deep = LEGACY.replace(" · L3 troubleshooting", "").replace("layers: procedure", "layers: custom");
    expect(rules(lintDimensional(deep))).toContain("max-depth");
  });

  it("reads the older form, with warnings that format would update it", () => {
    const ds = lintDimensional(formatDimensional(AUTHORING, { read }).text.replace("<summary>With reasons</summary>", "<summary><code>L2</code></summary>"), { read });
    expect(rules(ds)).toEqual(["level-code"]);
    expect(errors(lintDimensional(LEGACY, { read }))).toEqual([]);
    expect(rules(lintDimensional(LEGACY, { read }))).toEqual(expect.arrayContaining(["level-code", "nested-layer"]));
    expect(() => parseDimensional(LEGACY, { strict: true })).not.toThrow();
  });

  it("reports unclosed blocks and fences", () => {
    expect(rules(lintDimensional(AUTHORING.replace("Matches series first.\n:::", "Matches series first.")))).toContain("unclosed");
    expect(rules(lintDimensional(CLEAN.replace("\n</details>\n\n<details>", "\n\n<details>")))).toContain("unclosed");
    expect(rules(lintDimensional(AUTHORING.replace("Press E.", "Press E.\n\n```ts\nopen()")))).toContain("unclosed");
  });

  it("keeps headings and blockquotes out of blocks", () => {
    const ds = lintDimensional(AUTHORING.replace("The id is the series", "### Ids\n\n> quoted\n\nThe id is the series"));
    expect(rules(ds)).toEqual(expect.arrayContaining(["heading-in-block", "blockquote"]));
  });

  it("reads a # line indented four or more as code, not a heading", () => {
    const ds = lintDimensional(AUTHORING.replace("The id is the series", "- set it:\n\n      otlp:\n        # keep UTF-8 names\n        strategy: none\n\nThe id is the series"));
    expect(rules(ds)).not.toContain("heading-in-block");
    expect(rules(lintDimensional(AUTHORING.replace("The id is the series", "   ### Ids\n\nThe id is the series")))).toContain("heading-in-block");
  });

  it("reports Markdown the parser would drop, but not inside code", () => {
    const ds = lintDimensional(AUTHORING.replace("Press E.", "Press <u>E</u>.\n\n<table>hi</table>\n\n- a\n  - b\n\n`<span>` is fine\n\n```html\n<span>also fine</span>\n```"));
    const unsupported = ds.filter((d) => d.rule === "unsupported");
    expect(unsupported.map((d) => d.message)).toEqual([
      expect.stringContaining("<u>"),
      expect.stringContaining("<table>"),
      expect.stringContaining("Nested lists"),
    ]);
  });

  it("checks the writing rules a script can", () => {
    const long = "word ".repeat(90);
    const ds = lintDimensional(
      AUTHORING.replace("Search the gallery for it.", long)
        .replace("## Open it in the editor", "## Open it in the editor and then do all the other things too")
        .replace("Press E.", "Press E[^key] or F[^nope].\n\n::: figure empty\n:::")
        .concat("[^key]: A key.\n[^key]: Again.\n[^spare]: Unused.\n"),
    );
    expect(rules(ds)).toEqual(
      expect.arrayContaining(["word-budget", "heading-length", "footnote-undefined", "footnote-duplicate", "footnote-unused", "figure-fallback"]),
    );
    expect(ds.find((d) => d.rule === "footnote-undefined")!.severity).toBe("error");
    expect(ds.find((d) => d.rule === "word-budget")!.section).toBe("find-the-panel-by-series-and-issue");
  });

  it("takes word budgets from front matter", () => {
    const ds = lintDimensional(AUTHORING.replace("layers: procedure", "layers: procedure\nbudgets: [3, 400]"));
    expect(ds.filter((d) => d.rule === "word-budget")).toHaveLength(1);
  });

  it("checks bindings when it can read the repo", () => {
    const stale = CLEAN.replace("return hit ?? null;", "return hit;");
    expect(rules(lintDimensional(stale, { read }))).toEqual(["stale-snippet"]);
    expect(rules(lintDimensional(stale))).toEqual([]);
    const missing = AUTHORING.replace("#findPanel", "#nothere");
    const b = lintDimensional(missing, { read }).find((d) => d.rule === "binding")!;
    expect(b.message).toContain("no top-level `nothere`");
  });
});

// --- strict parsing ----------------------------------------------------------

describe("parseDimensional, strict", () => {
  it("throws on a syntax error and passes a clean document", () => {
    expect(() => parseDimensional(AUTHORING.replace("Matches series first.\n:::", "Matches series first."), { strict: true })).toThrow(DimensionalSyntaxError);
    expect(() => parseDimensional(CLEAN, { strict: true })).not.toThrow();
  });

  it("hands every diagnostic to onDiagnostic without throwing", () => {
    const seen: Diagnostic[] = [];
    parseDimensional(AUTHORING.replace("Press E.", "Press <u>E</u>."), { onDiagnostic: (d) => seen.push(d) });
    expect(rules(seen)).toEqual(["unsupported"]);
  });

  it("reads <sup> and <sub> instead of dropping them", () => {
    expect(parseInline("2<sup>k</sup> and x<sub>i</sub>")).toEqual([
      { t: "text", v: "2" },
      { t: "sup", c: [{ t: "text", v: "k" }] },
      { t: "text", v: " and x" },
      { t: "sub", c: [{ t: "text", v: "i" }] },
    ]);
  });

  it("splits a code facet's ref from its attributes", () => {
    const doc = parseDimensional(AUTHORING.replace("#findPanel", "#findPanel through=OTHER"));
    expect(doc.sections[0].facets[0].blocks[0]).toEqual({ t: "snippet", ref: "src/utils/search.ts#findPanel", attrs: { through: "OTHER" }, fallback: [] });
  });
});

// --- versions ----------------------------------------------------------------

describe("cutVersion", () => {
  it("cuts the short version", () => {
    const v = cutVersion(CLEAN, "short");
    expect(v).toContain("version: steps\n---");
    expect(v).toContain("Guide · Version: steps");
    expect(v).toContain("## Find the panel by series and issue\n\nSearch the gallery for it.\n\n<!-- dd:figure search-box -->");
    expect(v).not.toMatch(/<details>|Search by series|\[\^issue\]/);
  });

  it("cuts each section at one layer, by name or number, keeping section-level figures", () => {
    const v2 = cutVersion(CLEAN, { layer: "with reasons" });
    expect(cutVersion(CLEAN, { layer: 2 })).toBe(v2);
    expect(cutVersion(CLEAN, { depth: 2 })).toBe(v2);
    expect(v2).toContain("version: with reasons\n---");
    expect(() => cutVersion(CLEAN, { layer: "nope" })).toThrow(/Steps, With reasons, Troubleshooting/);
    expect(v2).toContain("## Find the panel by series and issue\n\nSearch by series, then issue[^issue], because ids are long.\n\n<!-- dd:figure search-box -->");
    expect(v2).toContain("## Open it in the editor\n\nPress E.");
    expect(v2).toContain("[^issue]: One numbered comic book.");
    expect(v2).not.toMatch(/^>/m);
    expect(cutVersion(CLEAN, "full")).toContain("The id is the series slug");
    // The same from the authoring form.
    expect(cutVersion(AUTHORING, "full")).toContain("## Find the panel by series and issue\n\nThe id is the series slug, the issue and a timestamp.\n\n::: figure search-box");
  });

  it("adds facets on request", () => {
    expect(cutVersion(CLEAN, "short")).not.toContain("Matches series first");
    expect(cutVersion(CLEAN, "short", { facets: true })).toContain("**Code**\n\n<!-- dd:code src/utils/search.ts#findPanel -->");
    expect(cutVersion(AUTHORING, "short", { facets: true })).toContain("**Code** · `src/utils/search.ts#findPanel`\n\nMatches series first.");
  });

  it("cuts an outline and a path", () => {
    expect(cutVersion(CLEAN, "outline")).toContain("1. Find the panel by series and issue\n2. Open it in the editor");
    const p = cutVersion(CLEAN, { path: "1" });
    expect(p).toMatch(/### Steps\n\nSearch the gallery[\s\S]*### With reasons\n\nSearch by series[\s\S]*### Troubleshooting\n\nThe id is[\s\S]*\*\*Code\*\*/);
    expect(cutVersion(LEGACY, { path: "1" })).toBe(cutVersion(AUTHORING, { path: "1" }).replace("Layers: steps · with reasons · troubleshooting", "Levels: L1 steps · L2 with reasons · L3 troubleshooting"));
    expect(cutVersion(CLEAN, { path: "open" })).toContain("## Open it in the editor");
    expect(() => cutVersion(CLEAN, { path: "nope" })).toThrow(/open-it-in-the-editor/);
  });

  it("narrows a path to some of its layers", () => {
    const p = cutVersion(CLEAN, { path: "1", layers: ["troubleshooting"] });
    expect(p).toContain("version: path find-the-panel-by-series-and-issue · troubleshooting");
    expect(p).toMatch(/### Troubleshooting\n\nThe id is the series slug[\s\S]*<!-- dd:figure search-box -->[\s\S]*\*\*Code\*\*/);
    expect(p).not.toMatch(/### Steps|### With reasons|Search by series/);
    expect(cutVersion(CLEAN, { path: "1", layers: [3, "with reasons"] })).toMatch(/### With reasons[\s\S]*### Troubleshooting/);
    expect(cutVersion(CLEAN, { path: "2", layers: ["troubleshooting"] })).toContain("_This section has no Troubleshooting layer._");
    expect(() => cutVersion(CLEAN, { path: "1", layers: ["nope"] })).toThrow(/Steps, With reasons, Troubleshooting/);
  });

  it("opens the intro as path 0", () => {
    const withIntro = AUTHORING.replace("## Find the panel", "Before you start.\n\n::: with reasons\nIt helps to know the id.\n:::\n\n## Find the panel");
    const p = cutVersion(withIntro, { path: "0" });
    expect(p).toContain("version: path intro");
    expect(p).toMatch(/### Steps\n\nBefore you start\.\n\n### With reasons\n\nIt helps to know the id\./);
    expect(p).not.toContain("## Find the panel");
    expect(cutVersion(withIntro, { path: "intro" })).toBe(p);
  });
});

// --- find ----------------------------------------------------------------------

describe("findInDocs", () => {
  const docs = [{ file: "doc.md", src: CLEAN }];

  it("names the section, its number for --path, and the layer each hit is in", () => {
    const [s] = findInDocs(docs, "series slug");
    expect(s).toMatchObject({ file: "doc.md", section: 1, id: "find-the-panel-by-series-and-issue", heading: "Find the panel by series and issue" });
    expect(s.hits[0]).toMatchObject({ where: "Troubleshooting", kind: "text" });
    expect(s.hits[0].text).toContain("The id is the series slug");
    expect(findInDocs(docs, "press")[0]).toMatchObject({ section: 2, hits: [{ where: "Steps" }] });
    const prose = findInDocs(docs, "matches series")[0].hits[0];
    expect(prose).toMatchObject({ where: "code", kind: "facet" });
    expect(prose.ref).toBeUndefined();
    const code = findInDocs(docs, "hit null")[0].hits[0];
    expect(code).toMatchObject({ where: "code", kind: "facet", ref: "src/utils/search.ts#findPanel" });
    expect(hitPlace(code)).toBe("code (src/utils/search.ts#findPanel)");
  });

  it("groups hits by section across documents, best first", () => {
    const two = [...docs, { file: "other.md", src: AUTHORING.replace("Press E.", "Press E to open the editor.") }];
    const found = findInDocs(two, "editor");
    expect(found.map((s) => `${s.file} §${s.section}`).sort()).toEqual(["doc.md §2", "other.md §2"]);
    expect(found[0].hits.length).toBeGreaterThan(0);
    expect(findInDocs(two, "editor", { limit: 1 })).toHaveLength(1);
    expect(findInDocs(docs, "zzqx")).toEqual([]);
  });

  it("shows each layer's and facet's best hit before a second from any", () => {
    const all = findInDocs(docs, "series", { perSection: 9 })[0].hits.map((h) => h.where);
    expect(all.length).toBeGreaterThan(new Set(all).size);
    const two = findInDocs(docs, "series", { perSection: 2 })[0].hits.map((h) => h.where);
    expect(two).toHaveLength(2);
    expect(new Set(two).size).toBe(2);
  });

  it("finds the intro as section 0", () => {
    const withIntro = CLEAN.replace("## Find the panel", "Before you start.\n\n## Find the panel");
    expect(findInDocs([{ file: "d.md", src: withIntro }], "before you start")[0]).toMatchObject({ section: 0, id: null });
  });
});

// --- refresh and extract -----------------------------------------------------

describe("refreshSnippets", () => {
  it("leaves a current snippet alone and updates a stale one at its depth", () => {
    expect(refreshSnippets(CLEAN, read).bindings.map((b) => b.status)).toEqual(["current"]);
    const stale = CLEAN.replace("  return hit ?? null;", "  return 0;");
    const r = refreshSnippets(stale, read);
    expect(r.bindings.map((b) => b.status)).toEqual(["updated"]);
    expect(r.text).toBe(CLEAN);
  });

  it("skips bindings shown in a code fence, and keeps a snippet it can't read", () => {
    const example = "```markdown\n<!-- dd:code src/utils/search.ts#findPanel -->\nold\n<!-- /dd:code -->\n```\n";
    expect(refreshSnippets(example, read)).toMatchObject({ text: example, bindings: [] });
    const gone = CLEAN.replace("#findPanel", "#gone");
    const r = refreshSnippets(gone, read);
    expect(r.text).toBe(gone);
    expect(r.bindings[0]).toMatchObject({ status: "failed" });
    expect(rules(r.diagnostics)).toEqual(["binding"]);
  });
});

describe("extractSnippet", () => {
  const cut = (src: string, ref: string, attrs = {}) => {
    const r = extractSnippet(src, parseCodeRef(ref, attrs));
    return r.ok ? r.snippet.code : r.reason;
  };

  it("quotes a TypeScript symbol with its doc comment", () => {
    expect(cut(SEARCH_TS, "src/utils/search.ts#findPanel")).toBe(SEARCH_TS.split("\n").slice(2, 7).join("\n"));
    expect(cut(SEARCH_TS, "a.ts#OTHER")).toBe("export const OTHER = 1;");
  });

  it("quotes a Python def past its docstring, with its decorator", () => {
    const code = cut(PY, "scripts/load.py#load");
    expect(code.startsWith("@cache\ndef load(path):")).toBe(true);
    expect(code.endsWith("return f.read()")).toBe(true);
    expect(extractSnippet(PY, parseCodeRef("x.py#load")).ok && extractSnippet(PY, parseCodeRef("x.py#load"))).toMatchObject({ snippet: { lang: "python" } });
  });

  it("takes line ranges, whole files, through, from and to", () => {
    expect(cut(SEARCH_TS, "a.ts#L5-L6")).toBe("const hit = all.find((p) => p.series === series && p.issue === issue);\nreturn hit ?? null;");
    expect(cut(SEARCH_TS, "a.ts")).toBe(SEARCH_TS.trimEnd());
    expect(cut(SEARCH_TS, "a.ts#findPanel", { through: "OTHER" }).endsWith("export const OTHER = 1;")).toBe(true);
    expect(cut(SEARCH_TS, "a.ts#findPanel", { from: "const hit", to: "return" })).toBe(
      "const hit = all.find((p) => p.series === series && p.issue === issue);\nreturn hit ?? null;",
    );
    expect(cut(SEARCH_TS, "a.ts#L40")).toContain("outside");
  });
});

// --- the CLI -----------------------------------------------------------------

describe("dimensional CLI", () => {
  const dir = mkdtempSync(join(tmpdir(), "dimensional-"));
  afterAll(() => rmSync(dir, { recursive: true, force: true }));
  mkdirSync(join(dir, ".git"));
  mkdirSync(join(dir, "src/utils"), { recursive: true });
  writeFileSync(join(dir, "src/utils/search.ts"), SEARCH_TS);
  writeFileSync(join(dir, "doc.src.md"), AUTHORING);

  const cli = (...argv: string[]) => {
    let out = "";
    let err = "";
    const code = run(argv, { out: (s) => (out += s), err: (s) => (err += s), cwd: dir });
    return { code, out, err };
  };

  it("formats, checks, lints, refreshes and cuts versions", () => {
    expect(cli("format", "doc.src.md", "-o", "doc.md").code).toBe(0);
    expect(readFileSync(join(dir, "doc.md"), "utf8")).toBe(CLEAN);
    expect(cli("format", "doc.src.md", "-o", "doc.md", "--check").code).toBe(0);
    // Alone, --check checks the file in place.
    expect(cli("format", "doc.md", "--check")).toMatchObject({ code: 0, err: "" });
    expect(cli("format", "doc.src.md", "--check")).toMatchObject({ code: 1, err: "doc.src.md isn't formatted. Run dmdoc format doc.src.md --write.\n" });

    expect(cli("lint", "doc.md", "--root", ".")).toMatchObject({ code: 0, out: "" });

    writeFileSync(join(dir, "src/utils/search.ts"), SEARCH_TS.replace("hit ?? null", "hit"));
    const lint = cli("lint", "doc.md", "--root", ".");
    expect(lint.code).toBe(0);
    const at = CLEAN.split("\n").findIndex((l) => l.includes("<!-- dd:code")) + 1;
    expect(lint.out).toContain(`doc.md:${at}  warning  The snippet for \`src/utils/search.ts#findPanel\` no longer matches`);
    expect(cli("refresh", "doc.md", "--check").code).toBe(1);
    expect(cli("refresh", "doc.md").out).toBe("doc.md: 1 snippet updated\n");
    expect(cli("refresh", "doc.md", "--check").code).toBe(0);
    expect(cli("format", "doc.src.md", "-o", "doc.md", "--check").code).toBe(0);

    expect(cli("versions", "doc.md", "--outline").out).toContain("1. Find the panel");
    expect(cli("versions", "doc.md", "--layer", "troubleshooting").out).toContain("The id is the series slug");
    expect(cli("versions", "doc.md", "--write", "--check").code).toBe(1);
    expect(cli("versions", "doc.md", "--write").code).toBe(0);
    for (const v of ["short", "full", "outline"]) expect(existsSync(join(dir, `doc.${v}.md`))).toBe(true);
    expect(cli("versions", "doc.md", "--write", "--check")).toMatchObject({ code: 0, out: "", err: "" });
    writeFileSync(join(dir, "doc.md"), CLEAN.replace("Find the panel", "Find a panel"));
    const stale = cli("versions", "doc.md", "--write", "--check");
    expect(stale.code).toBe(1);
    expect(stale.err).toContain("doc.outline.md is out of date");

    const found = cli("find", "series slug", "doc.md");
    expect(found.code).toBe(0);
    expect(found.out).toMatch(/^doc\.md {2}§1 Find a panel by series and issue\n {2}Troubleshooting: The id is the series slug/);
    expect(JSON.parse(cli("find", "series slug", "doc.md", "--json").out)[0]).toMatchObject({ section: 1 });
    expect(cli("find", "zzqx", "doc.md")).toMatchObject({ code: 1, err: 'No section mentions "zzqx".\n' });
  });

  it("fails on errors and bad arguments", () => {
    writeFileSync(join(dir, "bad.md"), AUTHORING.replace("Matches series first.\n:::", "Matches series first."));
    const r = cli("lint", "bad.md", "--json");
    expect(r.code).toBe(1);
    expect(JSON.parse(r.out)["bad.md"].some((d: Diagnostic) => d.rule === "unclosed")).toBe(true);
    expect(cli("versions", "doc.md", "--short", "--full").code).toBe(2);
    expect(cli("versions", "doc.md", "--depth", "0").code).toBe(2);
    expect(cli("versions", "doc.md", "--layer", "nope").code).toBe(2);
    expect(cli("lint", "missing.md").err).toContain("No such file");
    expect(cli("versions", "doc.md", "--path", "1", "--layer", "troubleshooting,2").out).toMatch(/### With reasons[\s\S]*### Troubleshooting/);
    expect(cli("versions", "doc.md", "--path", "1", "--outline").code).toBe(2);
    expect(cli("find", "series slug").code).toBe(2);
    expect(cli("find", "series slug", "doc.md", "--limit", "0").code).toBe(2);
    expect(cli("nope").code).toBe(2);
    expect(cli("--help")).toMatchObject({ code: 0, out: expect.stringContaining("dmdoc lint") });
  });
});

// --- the real documents ------------------------------------------------------

const DOCS = ["docs/dimensional-docs.md", "docs/phash.md", "docs/portable.md", "docs/framework.md", "demo/content/intro.md", "demo/content/writing.md", "demo/content/framework.md", "demo/content/reference/format.md", "demo/content/reference/components.md", "demo/content/reference/sites.md", "demo/content/reference/themes.md", "demo/content/reference/cli.md", "demo/content/examples/data-structures/example.md", "demo/content/examples/data-structures/gist.md", "demo/content/examples/data-structures/gin.md", "demo/content/examples/databases/batching.md", "demo/content/examples/infrastructure/flux.md", "demo/content/examples/infrastructure/oidc.md", "demo/content/examples/mind/extended.md", "demo/content/examples/literature/fid.md"];

describe.each(DOCS.filter((f) => existsSync(f)))("toolchain on %s", (file) => {
  const src = readFileSync(file, "utf8");

  it("formats to itself and lints without errors", () => {
    expect(formatDimensional(src).text).toBe(src);
    expect(errors(lintDimensional(src))).toEqual([]);
    expect(() => parseDimensional(src, { strict: true })).not.toThrow();
  });

  it("cuts versions with no folding left in them", () => {
    for (const spec of ["short", "full", { layer: 2 }] as const) {
      const v = cutVersion(src, spec).replace(/(`+)[\s\S]*?\1/g, "");
      expect(v).not.toMatch(/^\s*<\/?details>|^\s*<summary>|^>/m);
    }
  });
});
