import { describe, expect, it } from "vitest";
import type { Collection } from "../collection";
import type { Block, CodeLine, ParsedDoc } from "../model";
import { parseDimensional } from "../parse/parse";
import { highlightCode } from "./highlight";

const DOC = `---
dimensional: 0.4
layers: explain
---

# Code

## It shows code

\`\`\`ts
// one
export const n = await f("a", 1);
\`\`\`

\`\`\`json
{ "a": [true, null] }
\`\`\`

\`\`\`nosuchlang
keep me plain
\`\`\`

\`\`\`
no fence name
\`\`\`
`;

const codeBlocks = (d: ParsedDoc) => d.sections[0].layers[0].filter((b): b is Extract<Block, { t: "code" }> => b.t === "code");
const spell = (lines: CodeLine[]) => lines.map((l) => l.map((t) => (typeof t === "string" ? t : t[0])).join("")).join("\n");

describe("highlightCode", () => {
  it("colours each block in a language Shiki knows, spelling its text exactly", async () => {
    const [ts, json, odd, bare] = codeBlocks(await highlightCode(parseDimensional(DOC)));
    expect(spell(ts.tokens!)).toBe(ts.v);
    expect(spell(json.tokens!)).toBe(json.v);
    expect(ts.tokens![0]).toEqual([["// one", "comment"]]);
    expect(ts.tokens![1]).toContainEqual(["export", "keyword"]);
    expect(ts.tokens![1]).toContainEqual(['"a"', "string"]);
    expect(ts.tokens![1]).toContainEqual(["1", "constant"]);
    expect(json.tokens![0]).toContainEqual(["true", "constant"]);
    expect(odd.tokens).toBeUndefined();
    expect(bare.tokens).toBeUndefined();
  });

  it("makes whitespace plain and merges neighbours of one kind", async () => {
    const [ts] = codeBlocks(await highlightCode(parseDimensional(DOC)));
    for (const line of ts.tokens!) {
      for (let i = 1; i < line.length; i++) {
        const kind = (t: CodeLine[number]) => (typeof t === "string" ? null : t[1]);
        expect(kind(line[i]), JSON.stringify(line)).not.toBe(kind(line[i - 1]));
      }
      for (const t of line) if (typeof t !== "string") expect(t[0].trim()).not.toBe("");
    }
  });

  it("colours every page of a collection", async () => {
    const doc = parseDimensional(DOC);
    const c: Collection = { title: "C", levels: [], pages: [{ id: "a", file: "a.md", label: "A", buildsOn: [], doc }] };
    const out = await highlightCode(c);
    expect(codeBlocks(out.pages[0].doc)[0].tokens).toBeDefined();
    expect(codeBlocks(doc)[0].tokens).toBeUndefined(); // a copy, not in place
  });
});
