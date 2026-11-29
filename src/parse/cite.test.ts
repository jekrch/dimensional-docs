import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { memoryRoute } from "../core/adapters";
import { sourceKey } from "../model";
import { DimDoc } from "../react/DimDoc";
import { markdownPage } from "../react/Markdown";
import { lintDimensional } from "../tools/lint";
import { parseInline } from "./markdown";
import { parseDimensional } from "./parse";

const DOC = (body: string, trailer: string) =>
  `---\ndimensional: 0.5\nlayers: explain\n---\n\n# Filters\n\nLayers: overview · explanation · reference\n\n## Filters trade certainty for space\n\n${body}\n\n---\n\n${trailer}\n`;

const TRAILER = `Start here:

- [Bloom filter](https://en.wikipedia.org/wiki/Bloom_filter), Wikipedia.

Papers:

- Burton H. Bloom, "Space/Time Trade-offs in Hash Coding with Allowable Errors", Communications of the ACM 13(7), 1970.
- Adam Kirsch and Michael Mitzenmacher, "Less Hashing, Same Performance", ESA 2006.
- *An Untitled Survey*, 2001.`;

describe("citations", () => {
  it("reads Pandoc's bracketed form: one key, a locator, several keys", () => {
    expect(parseInline("It holds.[@bloom1970]")).toEqual([{ t: "text", v: "It holds." }, { t: "cite", key: "bloom1970" }]);
    expect(parseInline("[@bloom1970, p. 423]")).toEqual([{ t: "cite", key: "bloom1970", locator: "p. 423" }]);
    expect(parseInline("[@a; @b-2, §3]")).toEqual([
      { t: "cite", key: "a" },
      { t: "cite", key: "b-2", locator: "§3" },
    ]);
  });

  it("leaves links, footnotes and other brackets alone", () => {
    expect(parseInline("[@someone](https://x.y)")[0].t).toBe("link");
    expect(parseInline("[@ not a key]")).toEqual([{ t: "text", v: "[@ not a key]" }]);
    expect(parseInline("[see @a]")).toEqual([{ t: "text", v: "[see @a]" }]);
    expect(parseInline('they "cheated"[@davis2005]: so')[1]).toEqual({ t: "cite", key: "davis2005" });
  });

  it("works out a key from the first author and year, or a link's words", () => {
    const key = (s: string) => sourceKey(parseInline(s));
    expect(key(`Burton H. Bloom, "Space/Time…", CACM 13(7), 1970.`)).toBe("bloom1970");
    expect(key(`J. Kevin O'Regan and Alva Noë, "A Sensorimotor Account", BBS 24(5), 2001.`)).toBe("oregan2001");
    expect(key(`Christopher Chabris et al., "Two Failures to Replicate Williams and Bargh (2008)", Social Psychology 50(2), 2019.`)).toBe("chabris2019");
    expect(key(`Rafael Núñez and Eve Sweetser, "With the Future Behind Them", 2006.`)).toBe("nunez2006");
    expect(key(`[GiST Indexes](https://postgresql.org), PostgreSQL documentation.`)).toBe("gist-indexes");
    expect(key(`*An Untitled Survey*, 2001.`)).toBeNull();
    expect(key(`"A Title First", 2001.`)).toBeNull();
  });

  it("keys the sources, named or worked out, and drops a key two items share", () => {
    const doc = parseDimensional(DOC("Text.", `${TRAILER}\n- Burton Bloom, a second paper, 1970.\n- [@survey] *An Untitled Survey*, 2001.`));
    expect(doc.sources.map((g) => g.keys)).toEqual([["bloom-filter"], [null, "kirsch2006", null, null, "survey"]]);
    // The named key comes off the item.
    expect(doc.sources[1].items[4][0]).toEqual({ t: "em", c: [{ t: "text", v: "An Untitled Survey" }] });
  });

  it("lints citations that name no source, or more than one", () => {
    const rules = (src: string) => lintDimensional(src).map((d) => d.rule);
    expect(rules(DOC("Filters err one way.[@bloom1970]", TRAILER))).not.toContain("cite-undefined");
    const typo = lintDimensional(DOC("Filters err one way.[@bloom1907]", TRAILER)).find((d) => d.rule === "cite-undefined");
    expect(typo?.message).toContain("`bloom1970`");
    expect(rules(DOC("Two of them.[@bloom1970]", `${TRAILER}\n- Burton Bloom, a second paper, 1970.`))).toContain("cite-ambiguous");
    expect(rules(DOC("Named twice.[@x]", `${TRAILER}\n- [@x] One, 2001.\n- [@x] Two, 2002.`))).toContain("source-key");
  });

  it("renders a raised number, and numbers the sources on a page that cites them", () => {
    const render = (src: string) =>
      renderToStaticMarkup(
        createElement(DimDoc, { title: "Docs", levels: parseDimensional(src).levels, route: memoryRoute({ page: "f", step: null }) }, markdownPage(parseDimensional(src), { id: "f" })),
      );
    const html = render(DOC("Filters err one way.[@bloom1970, p. 423]", TRAILER));
    expect(html).toContain('data-cite="bloom1970"');
    expect(html).toContain('aria-label="Source 2, p. 423"');
    expect(html).toMatch(/<sup class="dd-cite"><span aria-hidden="true">\[<\/span>2<span aria-hidden="true">\]<\/span><\/sup>/);
    expect(html).toContain('<ol class="dd-sources-list is-numbered" start="2">');
    expect(html).toContain('<li id="source-bloom1970"><span class="dd-source-n">2</span>');
    expect(render(DOC("Nothing cited.", TRAILER))).not.toContain("is-numbered");
    expect(render(DOC("A typo.[@nope]", TRAILER))).toContain('data-cite-unknown="nope"');
  });
});
