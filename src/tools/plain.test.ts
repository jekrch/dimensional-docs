import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { run } from "../cli/main";
import { mcpHandler } from "../node/mcp";
import { parseBlocks, parseInline } from "../parse/markdown";
import { cutVersion, formatDimensional, initDimensional, isDimensional, lintDimensional, parseDimensional, refreshSnippets, type Diagnostic } from "./index";

const SRC = `---
dimensional: 0.5
layers: explain
---

# Retries

Guide · Layers: overview · explanation · reference

## Failed deliveries retry for up to a day

A failed delivery is retried after 30 seconds, then after twice as long
each time.

::: explanation
Doubling the gap backs off through a long outage.

---

A rule, a list and code that shows a block:

- one
- two

\`\`\`markdown
## Not a heading
</details>
\`\`\`
:::

::: reference
| Setting | Value |
|---|---|
| First retry | 30 seconds |
:::

## Receivers acknowledge with a 2xx

Anything else counts as a failure.

::: explanation
A redirect is a failure too.
:::
`;

const rules = (ds: Diagnostic[]) => ds.map((d) => d.rule);

describe("blocks: plain", () => {
  const quoted = formatDimensional(SRC).text;
  const plain = formatDimensional(SRC, { blocks: "plain" }).text;

  it("writes every block unquoted, without spacers, and says so in the front matter", () => {
    expect(plain).toContain("layers: explain\nblocks: plain\n---");
    expect(plain).toContain(
      ["<details>", "<summary>Reference</summary>", "", "| Setting | Value |", "|---|---|", "| First retry | 30 seconds |", "", "</details>"].join("\n"),
    );
    expect(plain).not.toMatch(/^>/m);
    expect(plain).not.toContain("<br>");
  });

  it("reads as the same document as the quoted form, and lints just as clean", () => {
    const a = parseDimensional(quoted);
    const b = parseDimensional(plain);
    expect(b.sections).toEqual(a.sections);
    expect(b.title).toBe(a.title);
    expect(lintDimensional(plain)).toEqual(lintDimensional(quoted));
    expect(lintDimensional(plain)).toEqual([]);
  });

  it("keeps a rule, a heading and a </details> inside a block's code in the block", () => {
    const doc = parseDimensional(plain);
    expect(doc.sections).toHaveLength(2);
    expect(doc.sections[0].layers[1].map((b) => b.t)).toEqual(["p", "hr", "p", "list", "code"]);
    expect(doc.sources).toEqual([]);
  });

  it("formats to itself, and back to the quoted form", () => {
    expect(formatDimensional(plain).text).toBe(plain);
    expect(formatDimensional(plain, { blocks: "quoted" }).text).toBe(quoted);
    expect(formatDimensional(quoted, { blocks: "plain" }).text).toBe(plain);
  });

  it("cuts the same versions", () => {
    for (const spec of ["short", "full", "outline", { layer: "reference" }, { path: "1" }] as const)
      expect(cutVersion(plain, spec).replace("blocks: plain\n", "")).toBe(cutVersion(quoted, spec));
  });

  it("warns when a block doesn't match the front matter's style, and rejects an unknown one", () => {
    const mixed = plain.replace("A redirect is a failure too.", "> <br>\n>\n> A redirect is a failure too.\n>\n> <br>");
    expect(rules(lintDimensional(mixed))).toEqual(["block-style"]);
    // A quoted block missing one line's `>` is still an error, not a plain block.
    expect(rules(lintDimensional(quoted.replace("> A redirect is a failure too.", "A redirect is a failure too.")))).toContain("quote-depth");
    const allPlainNoKey = plain.replace("blocks: plain\n", "");
    expect(new Set(rules(lintDimensional(allPlainNoKey)))).toEqual(new Set(["block-style"]));
    expect(rules(lintDimensional(plain.replace("blocks: plain", "blocks: loose")))).toEqual(["block-style"]);
  });

  it("keeps a plain block that never closes from swallowing the sections after it", () => {
    const broken = plain.replace("\nA redirect is a failure too.\n\n</details>", "\nA redirect is a failure too.\n");
    const unclosed = plain.replace(/(Doubling the gap[\s\S]*?```\n)\n<\/details>/, "$1");
    expect(parseDimensional(unclosed).sections).toHaveLength(2);
    expect(rules(lintDimensional(unclosed))).toContain("unclosed");
    expect(rules(lintDimensional(broken))).toContain("unclosed");
  });

  it("refreshes a snippet in place, its own > lines included", () => {
    const doc = `---\nlayers: explain\nblocks: plain\n---\n\n# T\n\nGuide · Layers: overview · explanation\n\n## A\n\nText.\n\n<details>\n<summary><code>code</code></summary>\n\n<!-- dd:code notes.md -->\n\`\`\`markdown\n> quoted\n\`\`\`\n<!-- /dd:code -->\n\n</details>\n`;
    const r = refreshSnippets(doc, () => "> quoted\n");
    expect(r.bindings.map((b) => b.status)).toEqual(["current"]);
    expect(r.text).toBe(doc);
  });
});

describe("plain Markdown, before and after init", () => {
  const README = `<h1 align="center">Widget</h1>

<p align="center">
  <a href="https://example.com"><img alt="badge" src="https://img.example/b.svg"></a>
  <strong>Fast</strong> &middot; <kbd>Ctrl</kbd>+<kbd>K</kbd>
</p>

> A note,
> over two lines.

## Install it with one command

Run the installer.
`;

  it("lints as one message, not one per difference", () => {
    expect(isDimensional(README)).toBe(false);
    const ds = lintDimensional(README);
    expect(ds).toHaveLength(1);
    expect(ds[0]).toMatchObject({ rule: "not-dimensional", severity: "error" });
    expect(ds[0].message).toContain("dmdoc init");
  });

  it("starts a document: front matter, the <h1> as its title, a legend; twice changes nothing", () => {
    const doc = initDimensional(README);
    expect(doc.startsWith("---\ndimensional: 0.5\nlayers: explain\n---\n\n# Widget\n\nGuide · Layers: overview · explanation · reference\n")).toBe(true);
    expect(initDimensional(doc)).toBe(doc);
    expect(isDimensional(doc)).toBe(true);
    expect(initDimensional("Some text.\n", { layers: "procedure", blocks: "plain" })).toBe(
      "---\ndimensional: 0.5\nlayers: procedure\nblocks: plain\n---\n\n# Untitled\n\nGuide · Layers: steps · with reasons · troubleshooting\n\nSome text.\n",
    );
    expect(() => initDimensional(README, { layers: "memo" })).toThrow(/starter model/);
  });

  it("reports a blockquote once, and none of the HTML a README uses", () => {
    const ds = lintDimensional(initDimensional(README));
    expect(ds.filter((d) => d.rule === "blockquote")).toHaveLength(1);
    expect(ds.filter((d) => d.rule === "unsupported")).toEqual([]);
    expect(ds.filter((d) => d.severity === "error")).toEqual([]);
  });

  it("still reports HTML it drops, once a line", () => {
    const ds = lintDimensional(initDimensional("Text <u>under</u> and <del>gone</del>.\n\n<table><tr><td>x</td></tr></table>\n"));
    expect(ds.filter((d) => d.rule === "unsupported").map((d) => d.message)).toEqual([expect.stringContaining("<u>"), expect.stringContaining("<table>")]);
  });
});

describe("README HTML in the prose", () => {
  it("reads <a href>, <b>, <i>, <strong>, <em> and <kbd> as Markdown", () => {
    expect(parseInline('<a href="https://x.dev/?a=1&amp;b=2">the <b>site</b></a>')).toEqual([
      { t: "link", href: "https://x.dev/?a=1&b=2", c: [{ t: "text", v: "the " }, { t: "strong", c: [{ t: "text", v: "site" }] }] },
    ]);
    expect(parseInline("<i>a</i> <em>b</em> <strong>c</strong> <kbd>Esc</kbd>")).toEqual([
      { t: "em", c: [{ t: "text", v: "a" }] },
      { t: "text", v: " " },
      { t: "em", c: [{ t: "text", v: "b" }] },
      { t: "text", v: " " },
      { t: "strong", c: [{ t: "text", v: "c" }] },
      { t: "text", v: " " },
      { t: "code", v: "Esc" },
    ]);
  });

  it("puts an image inside a link, keeps a link without href as its text", () => {
    expect(parseInline('<a href="https://x.dev"><img src="b.svg" alt="b"></a>')).toEqual([{ t: "link", href: "https://x.dev", c: [{ t: "img", src: "b.svg", alt: "b", width: undefined }] }]);
    expect(parseInline('<a name="top">Top</a>')).toEqual([{ t: "text", v: "Top" }]);
  });

  it("decodes character references, leaving unknown ones alone", () => {
    expect(parseInline("a&nbsp;&middot;&nbsp;b &#169; &#x2192; &bogus; AT&T")).toEqual([{ t: "text", v: "a · b © → &bogus; AT&T" }]);
  });

  it("reads wrappers as if they weren't there, and a one-line <h1> as a heading", () => {
    expect(parseBlocks(['<p align="center">', "  Centered text.", "</p>", '<div align="right"><b>Bold</b></div>', '<h2 id="x">Two</h2>'])).toEqual([
      { t: "p", c: [{ t: "text", v: "Centered text." }] },
      { t: "p", c: [{ t: "strong", c: [{ t: "text", v: "Bold" }] }] },
      { t: "h", level: 2, c: [{ t: "text", v: "Two" }] },
    ]);
  });
});

describe("dmdoc init, format --blocks and mcp", () => {
  const dir = mkdtempSync(join(tmpdir(), "dmdoc-plain-"));
  afterAll(() => rmSync(dir, { recursive: true, force: true }));
  mkdirSync(join(dir, ".git"));
  mkdirSync(join(dir, "docs/guides"), { recursive: true });
  mkdirSync(join(dir, "node_modules/pkg"), { recursive: true });
  writeFileSync(join(dir, "docs/retries.md"), formatDimensional(SRC).text);
  writeFileSync(join(dir, "docs/guides/acks.md"), formatDimensional(SRC.replace("# Retries", "# Acks"), { blocks: "plain" }).text);
  writeFileSync(join(dir, "docs/plain.md"), "# Not one\n\nText.\n");
  writeFileSync(join(dir, "node_modules/pkg/retries.md"), SRC);
  writeFileSync(join(dir, "README.md"), "# Widget\n\nText.\n");

  const cli = (...argv: string[]) => {
    let out = "";
    let err = "";
    const code = run(argv, { out: (s) => (out += s), err: (s) => (err += s), cwd: dir });
    return { code, out, err };
  };

  it("init starts a file in place; format --blocks switches its style", () => {
    expect(cli("lint", "README.md")).toMatchObject({ code: 1 });
    expect(cli("init", "README.md", "--write").code).toBe(0);
    expect(readFileSync(join(dir, "README.md"), "utf8")).toContain("layers: explain");
    expect(cli("init", "README.md", "--blocks", "loose").code).toBe(2);
    expect(cli("format", "docs/retries.md", "--blocks", "plain", "-o", "out.md").code).toBe(0);
    expect(readFileSync(join(dir, "out.md"), "utf8")).toBe(readFileSync(join(dir, "docs/guides/acks.md"), "utf8").replace("# Acks", "# Retries"));
    expect(cli("format", "docs/retries.md", "--blocks", "nope").code).toBe(2);
  });

  it("--version prints a version", () => {
    expect(cli("--version")).toMatchObject({ code: 0, out: "dev\n" });
  });

  describe("mcp", () => {
    const handle = mcpHandler({ paths: ["docs"], cwd: dir, version: "9.9.9" });
    const call = (name: string, args: Record<string, unknown>) =>
      handle({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args } }) as { result: { content: { text: string }[]; isError?: boolean } };

    it("shakes hands, lists its tools, and ignores notifications", () => {
      expect(handle({ jsonrpc: "2.0", id: 0, method: "initialize", params: { protocolVersion: "2025-03-26" } })).toMatchObject({
        id: 0,
        result: { protocolVersion: "2025-03-26", capabilities: { tools: {} }, serverInfo: { name: "dmdoc", version: "9.9.9" } },
      });
      expect(handle({ jsonrpc: "2.0", method: "notifications/initialized" })).toBeNull();
      const list = handle({ jsonrpc: "2.0", id: 2, method: "tools/list" }) as { result: { tools: { name: string }[] } };
      expect(list.result.tools.map((t) => t.name)).toEqual(["outline", "find", "open", "read"]);
      expect(handle({ jsonrpc: "2.0", id: 3, method: "resources/list" })).toMatchObject({ error: { code: -32601 } });
    });

    it("outlines only the dimensional documents under the paths it serves", () => {
      const text = call("outline", {}).result.content[0].text;
      expect(text).toContain("docs/guides/acks.md: Acks\nLayers: Overview · Explanation · Reference\n  1. Failed deliveries retry for up to a day\n  2. Receivers acknowledge with a 2xx");
      expect(text).toContain("docs/retries.md: Retries");
      expect(text).not.toContain("plain.md");
      expect(text).not.toContain("node_modules");
    });

    it("finds, opens a section at one layer, and reads a document at its first", () => {
      expect(call("find", { query: "redirect" }).result.content[0].text).toContain("§2 Receivers acknowledge with a 2xx");
      const opened = call("open", { file: "retries.md", section: "1", layers: ["reference"] }).result.content[0].text;
      expect(opened).toContain("| First retry | 30 seconds |");
      expect(opened).not.toContain("Doubling the gap");
      const short = call("read", { file: "docs/guides/acks.md" }).result.content[0].text;
      expect(short).toContain("A failed delivery is retried");
      expect(short).not.toContain("Doubling");
      expect(call("read", { file: "acks.md", layer: "2" }).result.content[0].text).toContain("Doubling the gap");
    });

    it("refuses files it doesn't serve, and says what went wrong", () => {
      for (const file of ["README.md", "../etc/passwd", "plain.md", "node_modules/pkg/retries.md"]) {
        const r = call("read", { file }).result;
        expect(r.isError).toBe(true);
        expect(r.content[0].text).toMatch(/^No document/);
      }
      expect(call("open", { file: "retries.md", section: "99" }).result.isError).toBe(true);
      expect(call("find", {}).result.isError).toBe(true);
      expect(call("nope", {}).result.isError).toBe(true);
    });
  });
});
