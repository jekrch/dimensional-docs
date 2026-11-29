import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { memoryRoute } from "../core/adapters";
import { exportMarkdown } from "../exportMarkdown";
import type { Block } from "../model";
import { DimDoc } from "../react/DimDoc";
import { markdownPage, tabName } from "../react/Markdown";
import { formatDimensional } from "../tools/format";
import { lintDimensional } from "../tools/lint";
import { cutVersion } from "../tools/versions";
import { parseBlocks } from "./markdown";
import { parseDimensional } from "./parse";

const GROUP = ["<!-- dd:tabs -->", "```go", "batch := &pgx.Batch{}", "```", "", "```ts", "await sql.batch(qs)", "```", "<!-- /dd:tabs -->"];

const doc = (group: string[]) => `---
layers: explain
---

# Batching

Example · Layers: overview · explanation

Sending rows together saves round trips.

## A batch sends many statements at once

Drivers pipeline statements.

::: explanation
Each driver has a batch call:

${group.join("\n")}

The server still runs every statement.
:::
`;

const tabsIn = (blocks: Block[]) => blocks.find((b): b is Extract<Block, { t: "tabs" }> => b.t === "tabs");

describe("code tabs (dd:tabs)", () => {
  it("parse into one block holding each language's code", () => {
    const tabs = tabsIn(parseBlocks(["Before.", "", ...GROUP, "", "After."]));
    expect(tabs?.items.map((b) => (b.t === "code" ? [b.lang, b.v] : b.t))).toEqual([
      ["go", "batch := &pgx.Batch{}"],
      ["ts", "await sql.batch(qs)"],
    ]);
  });

  it("don't close at a closing comment quoted inside a code block", () => {
    const tabs = tabsIn(parseBlocks(["<!-- dd:tabs -->", "```markdown", "<!-- /dd:tabs -->", "```", "```go", "x", "```", "<!-- /dd:tabs -->"]));
    expect(tabs?.items.map((b) => b.t === "code" && b.lang)).toEqual(["markdown", "go"]);
  });

  it("read inside a layer, survive formatting, and lint clean", () => {
    const src = formatDimensional(doc(GROUP)).text;
    expect(src).toContain("> <!-- dd:tabs -->");
    const layer = parseDimensional(src).sections[0].layers[1];
    expect(tabsIn(layer)?.items).toHaveLength(2);
    expect(lintDimensional(src).filter((d) => d.rule === "tabs")).toEqual([]);
    expect(formatDimensional(src).text).toBe(src);
  });

  it("lint a group that can't show as tabs", () => {
    const rules = (group: string[]) => lintDimensional(formatDimensional(doc(group)).text).filter((d) => d.rule === "tabs").map((d) => d.severity);
    expect(rules(GROUP.slice(0, -1))).toEqual(["error"]);
    expect(rules(["<!-- dd:tabs -->", "```go", "x", "```", "<!-- /dd:tabs -->"])).toEqual(["warning"]);
    expect(rules(["<!-- dd:tabs -->", "```go", "x", "```", "Prose.", "```ts", "y", "```", "<!-- /dd:tabs -->"])).toEqual(["warning"]);
    expect(rules(["<!-- dd:tabs -->", "```go", "x", "```", "```go", "y", "```", "<!-- /dd:tabs -->"])).toEqual(["warning"]);
    expect(rules(["<!-- dd:tabs -->", "```go", "x", "```", "```", "y", "```", "<!-- /dd:tabs -->"])).toEqual(["warning"]);
  });

  it("render as a tab list with the first language showing", () => {
    const parsed = parseDimensional(formatDimensional(doc(GROUP)).text);
    const html = renderToStaticMarkup(
      createElement(DimDoc, { title: "Docs", levels: parsed.levels, allLayers: true, route: memoryRoute({ page: "b", step: null }) }, markdownPage(parsed, { id: "b" })),
    );
    expect(html).toMatch(/role="tablist"[^>]*aria-label="Language"/);
    expect(html).toMatch(/role="tab"[^>]*aria-selected="true"[^>]*>Go</);
    expect(html).toMatch(/role="tab"[^>]*aria-selected="false"[^>]*>TypeScript</);
    expect(html).toContain("batch := &amp;pgx.Batch{}");
    expect(html).not.toContain("await sql.batch(qs)");
  });

  it("name tabs for their languages", () => {
    expect(["ts", "go", "java", "py", "CSharp", "sql"].map(tabName)).toEqual(["TypeScript", "Go", "Java", "Python", "C#", "SQL"]);
  });

  it("stay stacked, every language, in exported Markdown and cut versions", () => {
    const src = formatDimensional(doc(GROUP)).text;
    for (const out of [exportMarkdown(parseDimensional(src)), cutVersion(src, "full"), cutVersion(src, { layer: 2 })]) {
      expect(out).toContain("batch := &pgx.Batch{}");
      expect(out).toContain("await sql.batch(qs)");
    }
  });
});
