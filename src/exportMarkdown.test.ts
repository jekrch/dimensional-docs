import { describe, expect, it } from "vitest";
import { exportMarkdown } from "./exportMarkdown";
import { parseDimensional } from "./parse/parse";

const DOC = `---
dimensional: 0.5
layers: explain
---

# Bloom Filters

Example · Layers: overview · explanation

A filter that answers "no" or "probably".

## Bits stand in for the items

A row of bits[^bits], as [the rule](#errors) says.[@bloom1970]

<!-- dd:figure bloom-bits -->
*The bits, drawn.*
<!-- /dd:figure -->

<details>
<summary>Explanation</summary>

> <br>
>
> An array of *m* bits and \`k\` hashes.[@bloom1970, p. 2]
>
> | k | p |
> | ---: | --- |
> | 1 | a \\| b |
>
> <br>

</details>

## Errors climb as the bits fill

They fill_up. See [the paper](https://example.org/x).

<details>
<summary>Explanation</summary>

> <br>
>
> \`\`\`text
> p = (1 - e^(-kn/m))^k
> \`\`\`
>
> <br>

</details>

---

## Sources

- [@bloom1970] Burton H. Bloom, "Space/Time Trade-offs", 1970.

[^bits]: Ones and zeros, with a [link](https://example.org).
`;

const doc = parseDimensional(DOC);

describe("exportMarkdown", () => {
  it("writes every layer by default, each after the first under its name", () => {
    const md = exportMarkdown(doc);
    expect(md).toMatch(/^# Bloom Filters\n\n\*Every layer: Overview · Explanation\.\*\n\n/);
    expect(md).toContain("## Bits stand in for the items");
    expect(md).toContain("### Explanation\n\nAn array of *m* bits and `k` hashes.[1, p. 2]");
    expect(md).toContain("They fill_up. See");
    expect(md).toContain("### Explanation\n\n```text\np = (1 - e^(-kn/m))^k\n```");
    // The figure once, at the first layer, as its fallback.
    expect(md.match(/The bits, drawn/g)).toHaveLength(1);
    expect(md).not.toMatch(/<details>|dd:|\[@/);
  });

  it("numbers citations into the sources and turns terms into footnotes", () => {
    const md = exportMarkdown(doc);
    expect(md).toContain("A row of bits[^bits], as [the rule](#errors) says.[1]");
    expect(md).toContain('## Sources\n\n1. Burton H. Bloom, "Space/Time Trade-offs", 1970.');
    expect(md.trimEnd().endsWith("[^bits]: Ones and zeros, with a [link](https://example.org).")).toBe(true);
  });

  it("writes one layer, with the section-level figures beside the deeper ones", () => {
    const md = exportMarkdown(doc, { depth: 1 });
    expect(md).toContain("*At the Explanation layer, of Overview · Explanation.*");
    expect(md).not.toContain("A row of bits");
    expect(md).not.toContain("They fill");
    expect(md).toContain("An array of *m* bits");
    expect(md).toContain("The bits, drawn");
    expect(md).not.toContain("### ");
  });

  it("follows a reader's mix of layers and names each section's", () => {
    const md = exportMarkdown(doc, { depth: (id) => (id === "errors-climb-as-the-bits-fill" ? 1 : 0) });
    expect(md).toContain("*As shown: each section at the layer it was open to.*");
    expect(md).toContain("## Errors climb as the bits fill\n\n*Explanation*\n\n```text");
    expect(md).toContain("## Bits stand in for the items\n\n*Overview*\n\nA row of bits");
  });

  it("leaves out the footnotes of terms it doesn't write", () => {
    const md = exportMarkdown(doc, { depth: 1 });
    expect(md).not.toContain("[^bits]");
    expect(md).toContain("## Sources\n\n1. Burton H. Bloom");
  });

  it("maps links and escapes table pipes and stray markup", () => {
    const md = exportMarkdown(doc, { link: (h) => (h.startsWith("#") ? `https://docs.example/${h}` : null) });
    expect(md).toContain("as [the rule](https://docs.example/#errors) says");
    expect(md).toContain("See the paper.");
    expect(md).toContain("| 1 | a \\| b |");
    expect(md).toContain("| ---: | --- |");
  });
});
