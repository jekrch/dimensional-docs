import { createElement } from "react";
import { describe, expect, it } from "vitest";
import { parseDimensional } from "../parse/parse";
import { Layer, Section } from "../react/Section";
import { nodeText, reactPageRecords } from "../react/searchRecords";
import { createSearchIndex, fold, parsedDocRecords, queryTerms, snippet, type SearchRecord } from "./search";

const rec = (text: string, extra: Partial<SearchRecord> = {}): SearchRecord => ({
  page: "p",
  section: "s",
  layer: 0,
  kind: "text",
  text,
  ...extra,
});

describe("fold", () => {
  it("drops case and accents and keeps a map to the original", () => {
    const f = fold("Café Ünïcode");
    expect(f.text).toBe("cafe unicode");
    expect(f.map[f.text.length]).toBe("Café Ünïcode".length);
  });

  it("makes curly quotes and dashes plain", () => {
    expect(fold("it’s — “so”").text).toBe(`it's - "so"`);
  });
});

describe("queryTerms", () => {
  it("splits words, keeps quoted phrases whole, drops words a phrase already holds", () => {
    expect(queryTerms(`bloom "false positive" positive`)).toEqual(["false positive", "bloom"]);
    expect(queryTerms("  ")).toEqual([]);
  });
});

describe("search", () => {
  const index = createSearchIndex([
    rec("A Bloom filter answers maybe or no."),
    rec("Bloom filters", { kind: "heading", layer: -1 }),
    rec("const bloom = new Bloom(1024);", { kind: "code", layer: 1 }),
    rec("Hash functions blooming everywhere", { layer: 2 }),
    rec("Nothing to see here"),
  ]);

  it("finds every word, in any order, folding case", () => {
    const hits = index.search("FILTER bloom");
    expect(hits.map((h) => h.record.text)).toEqual(["Bloom filters", "A Bloom filter answers maybe or no."]);
  });

  it("ranks a heading over prose over code, and whole words over parts", () => {
    const hits = index.search("bloom");
    expect(hits[0].record.kind).toBe("heading");
    expect(hits[hits.length - 1].record.text).toContain("blooming");
  });

  it("gives the ranges of the matches in the original text", () => {
    const [hit] = index.search("answers");
    const [a, b] = hit.ranges[0];
    expect(hit.record.text.slice(a, b)).toBe("answers");
  });

  it("filters and limits", () => {
    expect(index.search("bloom", { filter: (r) => r.layer === 1 }).map((h) => h.record.kind)).toEqual(["code"]);
    expect(index.search("bloom", { limit: 2 })).toHaveLength(2);
  });

  it("finds nothing for nothing", () => {
    expect(index.search("")).toEqual([]);
    expect(index.search("zebra")).toEqual([]);
  });
});

describe("snippet", () => {
  it("cuts a window round the first match at word breaks, with the match in it", () => {
    const text = `${"lorem ipsum ".repeat(30)}needle ${"dolor sit ".repeat(30)}`;
    const at = text.indexOf("needle");
    const s = snippet(text, [[at, at + 6]], 80);
    expect(s.before && s.after).toBe(true);
    expect(s.text.length).toBeLessThanOrEqual(80);
    const [a, b] = s.ranges[0];
    expect(s.text.slice(a, b)).toBe("needle");
  });

  it("collapses whitespace and keeps the ranges on the right words", () => {
    const s = snippet("one\n\n  two   three", [[13, 18]]);
    expect(s.text).toBe("one two three");
    expect(s.text.slice(...s.ranges[0])).toBe("three");
  });
});

describe("records", () => {
  it("indexes a parsed document's every layer, facet and heading, numbered as the rail counts", () => {
    const doc = parseDimensional(
      [
        "---",
        "dimensional: 0.5",
        "---",
        "",
        "# Title",
        "",
        "Layers: short · explanation",
        "",
        "The lede.",
        "",
        "## First section says something",
        "",
        "Short version.",
        "",
        "<details>",
        "<summary>Explanation</summary>",
        "",
        "> Longer version with detail.",
        "",
        "</details>",
        "",
        "<details>",
        "<summary><code>code</code></summary>",
        "",
        "> ```ts",
        "> const x = 1;",
        "> ```",
        "",
        "</details>",
        "",
      ].join("\n"),
    );
    const rs = parsedDocRecords(doc, "pg");
    expect(rs.find((r) => r.text === "The lede.")).toMatchObject({ section: null, layer: -1 });
    expect(rs.find((r) => r.kind === "heading")).toMatchObject({ num: 1, text: "First section says something" });
    expect(rs.find((r) => r.text === "Short version.")).toMatchObject({ layer: 0 });
    expect(rs.find((r) => r.text === "Longer version with detail.")).toMatchObject({ layer: 1 });
    expect(rs.find((r) => r.kind === "facet")).toMatchObject({ label: "code", text: "const x = 1;" });
  });

  it("reads a hand-written page's element tree: sections, layers, code, the lede", () => {
    const page = {
      id: "pg",
      gist: createElement("span", null, "A gist."),
      children: [
        createElement(
          Section,
          { key: "a", id: "a", title: "Alpha", code: { title: "f", body: createElement("pre", null, "let y = 2;") } },
          createElement(Layer, null, createElement("p", null, "First ", createElement("em", null, "layer"), " text.")),
          createElement(Layer, null, createElement("p", null, "Second layer."), createElement("ul", null, createElement("li", null, "An item"))),
        ),
      ],
    };
    const rs = reactPageRecords(page);
    expect(rs.map((r) => [r.kind, r.layer, r.text])).toEqual([
      ["text", -1, "A gist."],
      ["heading", -1, "Alpha"],
      ["text", 0, "First layer text."],
      ["text", 1, "Second layer."],
      ["text", 1, "An item"],
      ["facet", -1, "let y = 2;"],
    ]);
  });

  it("finds a host's own section wrapper by its layers", () => {
    function Step(_: { step: string; children?: React.ReactNode }) {
      return null;
    }
    const rs = reactPageRecords({
      id: "pg",
      children: createElement(Step, { step: "s1" }, createElement(Layer, null, "One"), createElement(Layer, null, "Two")),
    });
    expect(rs.map((r) => [r.section, r.layer, r.text])).toEqual([
      ["s1", 0, "One"],
      ["s1", 1, "Two"],
    ]);
  });

  it("takes the text out of any tree", () => {
    expect(nodeText(createElement("p", null, "a ", createElement("b", null, "b"), ["c", 1]))).toBe("a bc1");
  });
});
