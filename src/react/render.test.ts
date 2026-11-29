import { existsSync, readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { memoryRoute, memoryStore } from "../core/adapters";
import { parseDimensional } from "../parse/parse";
import { DimDoc, Page, type EmbeddedHost } from "./DimDoc";
import { loadCollection } from "../tools/collection";
import { Figure } from "./Figure";
import { Rail, railTree } from "./Rail";
import { markdownCollection, markdownPage } from "./Markdown";
import { Layer, Section } from "./Section";
import { Term } from "./Term";
import { DocContext, createDocStore, type DocContextValue } from "./context";

/**
 * Server rendering, without a DOM: what a docs site would send before
 * scripts load. Effects don't run, so sections haven't registered and the
 * rail is empty; the page, its sections at the default depth, and the
 * prose must all be there.
 */
function render(children: React.ReactNode, page = "") {
  return renderToStaticMarkup(
    createElement(DimDoc, { title: "Docs", levels: ["Essentials", "In depth"], route: memoryRoute({ page, step: null }), children }),
  );
}

describe("DimDoc on the server", () => {
  it("renders a page's sections at the first level, with their switches", () => {
    const html = render(
      createElement(
        Page,
        { id: "a", title: "A page", gist: "The gist." },
        createElement(
          Section,
          { id: "one", title: "The first section says one thing", code: { title: "f", body: "code" } },
          createElement(Layer, null, "Short ", createElement(Term, { id: "x", first: true }, "word"), "."),
          createElement(Layer, null, "Long."),
        ),
      ),
    );
    expect(html).toContain("A page");
    expect(html).toContain("The gist.");
    expect(html).toContain("The first section says one thing");
    expect(html).toContain("Short ");
    expect(html).not.toContain("Long.");
    expect(html).toContain("In depth");
    // The page's switch too: nothing registers on the server, so it can't
    // tell a page with sections from one without, and keeps every level.
    expect(html).toContain('aria-label="Layer"');
    expect(html).toContain("&lt;/&gt; code");
    // An undefined term still renders its words, marked.
    expect(html).toContain('data-term-unknown="x"');
  });

  it("keeps the gist past the first level when the page has no lede", () => {
    const at = (depth: number, lede?: React.ReactNode) => {
      const storage = memoryStore();
      storage.set("depth", { page: "a", depth });
      return renderToStaticMarkup(
        createElement(DimDoc, {
          title: "Docs",
          levels: ["Essentials", "In depth"],
          route: memoryRoute({ page: "", step: null }),
          storage,
          children: createElement(Page, { id: "a", title: "A page", gist: "The gist.", lede }),
        }),
      );
    };
    expect(at(0, "The lede.")).toContain("The gist.");
    expect(at(1, "The lede.")).toContain("The lede.");
    expect(at(1, "The lede.")).not.toContain("The gist.");
    for (const empty of [undefined, null, false, ""]) expect(at(1, empty)).toContain("The gist.");
  });

  it("puts search in the masthead unless it's turned off", () => {
    const page = createElement(Page, { id: "a", title: "A" });
    expect(render(page)).toContain('aria-label="Search"');
    const off = renderToStaticMarkup(
      createElement(DimDoc, { title: "Docs", levels: ["One"], route: memoryRoute({ page: "", step: null }), search: false, children: page }),
    );
    expect(off).not.toContain('aria-label="Search"');
  });

  it("shows the route's page", () => {
    const pages = [createElement(Page, { key: "a", id: "a", title: "Alpha" }), createElement(Page, { key: "b", id: "b", title: "Beta" })];
    expect(render(pages, "b")).toContain("<h1 class=\"dd-title\">Beta</h1>");
    expect(render(pages, "nope")).toContain("<h1 class=\"dd-title\">Alpha</h1>");
  });

  it("sits inline when embedded: no masthead, the host's top offset, the pager only on request", () => {
    const pages = [createElement(Page, { key: "a", id: "a", title: "Alpha" }), createElement(Page, { key: "b", id: "b", title: "Beta" })];
    const embed = (host: EmbeddedHost) =>
      renderToStaticMarkup(
        createElement(DimDoc, { title: "Docs", levels: ["One"], route: memoryRoute({ page: "a", step: null }), host, children: pages }),
      );
    const plain = embed({ mode: "embedded", top: 56 });
    expect(plain).toContain("dd-doc is-embedded");
    expect(plain).toContain("--dd-mast-h:56px");
    expect(plain).not.toContain("dd-masthead");
    expect(plain).not.toContain("dd-prevnext");
    expect(embed({ mode: "embedded", pager: true })).toContain("dd-prevnext");
  });
});

describe("allLayers on the server", () => {
  const LiveFigure = () => createElement("canvas", { className: "live" });
  const section = createElement(
    Section,
    { id: "one", title: "The first section says one thing" },
    createElement(Layer, null, "Short. ", createElement(Figure, { id: "live" }, "Fallback words.")),
    createElement(Layer, null, "Long. ", createElement(Figure, { id: "live" }, "Fallback words.")),
    createElement(Layer, null, "Longest."),
  );
  const html = (allLayers: boolean) =>
    renderToStaticMarkup(
      createElement(DimDoc, {
        title: "Docs",
        levels: ["Overview", "Explanation", "Reference"],
        route: memoryRoute({ page: "a", step: null }),
        figures: { live: LiveFigure },
        allLayers,
        children: createElement(Page, { id: "a", title: "A" }, section),
      }),
    );

  it("ships every layer, the deeper ones folded under their level names", () => {
    const out = html(true);
    expect(out).toContain("Short. ");
    expect(out).toContain('<div class="dd-section-layer" data-layer="1" data-folded="" data-level="Explanation">Long. ');
    expect(out).toContain('data-layer="2" data-folded="" data-level="Reference">Longest.');
    // React can't write hidden="until-found"; the client sets it after hydrating.
    expect(out).not.toMatch(/\shidden[=\s>]/);
  });

  it("mounts live figures only in the shown layer", () => {
    const out = html(true);
    expect(out.match(/<canvas class="live">/g)).toHaveLength(1);
    expect(out).toContain('<div class="dd-figure-fallback">Fallback words.</div>');
  });

  it("shows the folded layers to a reader without scripts", () => {
    expect(html(true)).toMatch(/<noscript><style>\.dd-section-layer\[data-folded\]\{display:block\}/);
  });

  it("is off by default", () => {
    const out = html(false);
    expect(out).not.toContain("Long.");
    expect(out).not.toContain("noscript");
  });
});

describe("markdownCollection", () => {
  const head = (title: string) => `---\ndimensional: 0.4\nlayers: explain\n---\n\n# ${title}\n\nDraft · Levels: L1 overview · L2 explanation\n\n`;
  const FILES: Record<string, string> = {
    "intro.md": `${head("Intro")}## Layers come first\n\nA layer[^layer] is one telling.\n\n[^layer]: One complete telling.\n`,
    "guide/next.md": `${head("Next")}## Next builds on layers\n\nEach layer[^layer] again; see [the intro](../intro.md#layers-come-first).\n\n[^layer]: One complete telling.\n`,
  };
  const { collection } = loadCollection(
    { title: "Set", glossary: "Glossary", pages: [{ file: "intro.md" }, { file: "guide/next.md", label: "Next steps", buildsOn: ["intro"] }] },
    (f) => FILES[f] ?? null,
  );
  const render = (page: string) =>
    renderToStaticMarkup(createElement(DimDoc, { ...markdownCollection(collection), route: memoryRoute({ page, step: null }) }));

  it("gives DimDoc the collection's title, pages and glossary", () => {
    const out = render("intro");
    expect(out).toContain('<h1 class="dd-title">Intro</h1>');
    expect(out).toContain('<span class="dd-card-title">Next steps</span>');
    expect(out).toContain('data-term-define="layer"');
    expect(render("glossary")).toContain("<dt>Layer</dt>");
    // One shared definition, listed once.
    expect(render("glossary").match(/<dt>Layer<\/dt>/g)).toHaveLength(1);
  });

  it("links a page to what it builds on, and leaves a shared term to the page that introduced it", () => {
    const out = render("next");
    expect(out).toContain("builds on ");
    expect(out).toContain(">Intro</a>");
    expect(out).not.toContain('data-term-define="layer"');
    expect(out).toContain('data-term="layer"');
    expect(out).toContain("Introduced in Intro");
  });

  it("turns a link to another page's file into a link to that page", () => {
    const out = render("next");
    expect(out).toMatch(/<a data-x-page="intro" data-x-step="layers-come-first" href="\.\.\/intro\.md#layers-come-first" class="dd-link">the intro<\/a>/);
  });
});

describe("rail groups", () => {
  const PAGES = [
    { id: "intro", label: "Intro" },
    { id: "bloom", label: "Bloom", group: ["Examples", "Data"] },
    { id: "gin", label: "GIN", group: ["Examples", "Data"] },
    { id: "flux", label: "Flux", group: ["Examples", "Ops"] },
    { id: "loose", label: "Loose", group: "Examples" },
    { id: "after", label: "After", group: "Appendix" },
  ];

  it("nests runs of neighbours by each heading in turn", () => {
    const shape = (nodes: ReturnType<typeof railTree<(typeof PAGES)[number]>>): unknown =>
      nodes.map((n) => ("page" in n ? n.page.id : { [n.group]: shape(n.children) }));
    expect(shape(railTree(PAGES))).toEqual(["intro", { Examples: [{ Data: ["bloom", "gin"] }, { Ops: ["flux"] }, "loose"] }, { Appendix: ["after"] }]);
  });

  it("splits a heading that comes back after another", () => {
    const tree = railTree([{ group: "A" }, { group: "B" }, { group: "A" }]);
    expect(tree.map((n) => ("group" in n ? n.group : null))).toEqual(["A", "B", "A"]);
  });

  it("renders a nested group under its outer heading, each labelling its list", () => {
    const out = renderToStaticMarkup(
      createElement(Rail, { pages: PAGES, page: "gin", sections: [], sources: [], step: null, finished: new Set<string>(), onGo: () => {}, href: (p: string) => `#${p}` }),
    );
    expect(out).toMatch(/<li class="dd-rail-group holds-current"><p class="dd-rail-section" id="([^"]+)">Examples<\/p><ol class="dd-rail-list" aria-labelledby="\1"><li class="dd-rail-group is-nested holds-current"><p class="dd-rail-section" id="([^"]+)">Data<\/p>/);
    expect(out).toContain('<li class="dd-rail-group is-nested"><p class="dd-rail-section"');
    expect(out).toContain('<li class="dd-rail-group"><p class="dd-rail-section"');
    expect(out.indexOf(">Loose<")).toBeGreaterThan(out.indexOf(">Ops<"));
    expect(out.indexOf(">Loose<")).toBeLessThan(out.indexOf(">Appendix<"));
  });
});

describe("inline code in a heading", () => {
  it("shows as code in the section and the rail, never as backticks", () => {
    const html = render(
      createElement(Page, { id: "a", title: "A" }, createElement(Section, { id: "s", title: "Call `refresh` after a change" }, createElement(Layer, null, "Body."))),
      "a",
    );
    expect(html).toContain('<span class="dd-section-title">Call <code class="dd-mono">refresh</code> after a change<a href=');
    expect(html).toContain("Copy a link to “Call refresh after a change”");
    expect(html).not.toContain("`");
    const rail = renderToStaticMarkup(
      createElement(Rail, {
        pages: [{ id: "a", label: "A" }],
        page: "a",
        sections: [{ id: "s", label: "Call `refresh` after a change" }],
        sources: [],
        step: null,
        finished: new Set<string>(),
        onGo: () => {},
        href: (p: string) => `#${p}`,
      }),
    );
    expect(rail).toContain('Call <code class="dd-mono">refresh</code> after a change');
    expect(rail).not.toContain("`");
  });
});

describe("markdownPage, named layers", () => {
  const SRC = `---\ndimensional: 0.5\nlayers: audience\n---\n\n# Ports\n\nDraft · Layers: for everyone · for operators · for auditors\n\n## Ports open on demand\n\nA port opens when a service asks.\n\n<details>\n<summary>For operators</summary>\n\n> <br>\n>\n> Run \\\`open-port\\\`.\n>\n> <br>\n\n</details>\n\n<details>\n<summary>For auditors</summary>\n\n> <br>\n>\n> Every opening is logged.\n>\n> <br>\n\n</details>\n`;
  const out = renderToStaticMarkup(createElement(DimDoc, { title: "Docs", route: memoryRoute({ page: "ports", step: null }), levels: parseDimensional(SRC).levels }, markdownPage(parseDimensional(SRC), { id: "ports" })));

  it("keeps the layer list out of the eyebrow and names the switch's layers", () => {
    expect(out).toContain('<p class="dd-eyebrow">Draft</p>');
    expect(out).toContain(">For operators</button>");
    expect(out).toContain(">For auditors</button>");
  });
});

const PHASH = "docs/phash.md";
// phash.md stays local (it needs comic-snaps' figures), so CI skips this. A
// skipped describe's body still runs at collection, so nothing reads the file
// until a test does.
describe.runIf(existsSync(PHASH))("phash.md through markdownPage", () => {
  let cached: { doc: ReturnType<typeof parseDimensional>; html: string } | undefined;
  const load = () => {
    if (!cached) {
      const doc = parseDimensional(readFileSync(PHASH, "utf8"));
      cached = { doc, html: render(markdownPage(doc, { id: "phash", resolveUrl: (s) => `/x/${s.split("/").pop()}` }), "phash") };
    }
    return cached;
  };

  it("renders every section heading, the L1 prose and the sources", () => {
    const { doc, html } = load();
    for (const s of doc.sections) expect(html).toContain(s.heading);
    expect(html).toContain("Start here");
    expect(html).toContain("Hamming (1950)");
  });

  it("shows figure fallbacks with resolved images, and terms as definitions", () => {
    const { html } = load();
    expect(html).toContain('data-figure="phash-pair"');
    expect(html).toContain('src="/x/bijou-funnies-6-1792968043-before.jpg"');
    expect(html).toContain('data-term-define="hamming"');
    expect(html).toContain("Numbers as of 2026-11-23");
  });
});

describe("highlighted code", () => {
  const doc = parseDimensional("---\ndimensional: 0.4\nlayers: explain\n---\n\n# C\n\n## It shows code\n\n```ts\nconst a = 1; // b\nx\n```\n");
  const withTokens = (tokens: import("../model").CodeLine[] | undefined) => ({
    ...doc,
    sections: doc.sections.map((s) => ({ ...s, layers: s.layers.map((l) => l.map((b) => (b.t === "code" ? { ...b, tokens } : b))) })),
  });
  const pre = (html: string) => /<pre class="dd-codeblock"[^>]*><code>([\s\S]*?)<\/code><\/pre>/.exec(html)?.[1];

  it("colours its runs in spans and keeps its text", () => {
    const tokens: import("../model").CodeLine[] = [[["const", "keyword"], " a = ", ["1", "constant"], "; ", ["// b", "comment"]], ["x"]];
    const html = pre(render(markdownPage(withTokens(tokens), { id: "c" }), "c"))!;
    expect(html).toBe(
      '<span class="dd-code-line"><span class="dd-tok-keyword">const</span> a = <span class="dd-tok-constant">1</span>; <span class="dd-tok-comment">// b</span>\n</span><span class="dd-code-line">x</span>',
    );
    const text = (h: string) => h.replace(/<[^>]+>/g, "");
    expect(text(html)).toBe(text(pre(render(markdownPage(doc, { id: "c" }), "c"))!));
    expect(text(html)).toBe("const a = 1; // b\nx");
  });
});

describe("a page rendered for the HTML export", () => {
  const ctx = (exporting: boolean): DocContextValue => ({
    page: "a",
    levels: ["Essentials", "In depth"],
    desktop: false,
    reduced: true,
    scroller: null,
    requestedDepth: () => 0,
    setSectionDepth: () => {},
    swapped: new Set(),
    sectionNumber: () => 1,
    register: () => () => {},
    openFacet: null,
    toggleFacet: () => {},
    goTo: () => {},
    copyLink: () => {},
    term: (id) => (id === "x" ? { label: "word", body: "What it means.", text: "What it means.", page: "a", section: "one" } : null),
    figures: { live: () => createElement("svg", { "data-drawn": "" }) },
    store: createDocStore(),
    exporting,
  });
  const section = createElement(
    Section,
    { id: "one", title: "The first section says one thing", code: { title: "f", body: "the code" } },
    createElement(Layer, null, "Short ", createElement(Term, { id: "x", first: true }, "word"), "."),
    createElement(Layer, null, "Long.", createElement(Figure, { id: "live" }, "fallback")),
  );
  const render = (exporting: boolean) => renderToStaticMarkup(createElement(DocContext.Provider, { value: ctx(exporting) }, section));

  it("opens every layer, with its figures live", () => {
    const html = render(true);
    expect(html).toContain('data-layer="0"');
    expect(html).toMatch(/<div class="dd-section-body" data-layer="1">Long\./);
    expect(html).toContain("data-drawn");
    expect(html).not.toContain("data-folded");
  });

  it("writes terms as sidenotes and puts facets in the section", () => {
    const html = render(true);
    expect(html).toContain('<span class="dd-sidenote" role="note">');
    expect(html).not.toContain("dd-term-toggle");
    expect(html).toMatch(/<div class="dd-x-facets"><div class="dd-facet-pane dd-x-facet" data-x-facet="code"[^>]*>.*the code/);
  });

  it("leaves the live page as it was", () => {
    const html = render(false);
    expect(html).not.toContain("Long.");
    expect(html).not.toContain("dd-x-facets");
    expect(html).toContain("dd-term-toggle");
  });
});

describe("a page saved as a web page that still works", () => {
  const head = (title: string) => `---\ndimensional: 0.4\nlayers: explain\n---\n\n# ${title}\n\nDraft · Levels: L1 overview · L2 explanation\n\n`;
  it("carries its document with links made to work outside the site", () => {
    const docs = loadCollection(
      { title: "Docs", pages: [{ file: "intro.md" }, { file: "next.md" }] },
      (f) =>
        f === "intro.md"
          ? `${head("Intro")}## Layers come first\n\nSee [below](#layers-come-first), [next](next.md#next-builds-on-layers), [a path](src/x.ts) and [the web](https://example.org).\n\n![a dot](dot.png)\n`
          : `${head("Next")}## Next builds on layers\n\nMore.\n`,
    ).collection;
    const { children } = markdownCollection(docs, { resolveUrl: (s) => `/assets/${s}` });
    const page = (children as React.ReactElement<{ standalone: (h: (p: string, s?: string | null) => string) => import("../model").ParsedDoc }>[])[0];
    const doc = page.props.standalone((p, s) => `https://docs.example/#/${p}/${s ?? ""}`);
    const links: string[] = [];
    let img = "";
    const walk = (c: import("../model").Inline[]) =>
      c.forEach((n) => {
        if (n.t === "link") links.push(n.href);
        if (n.t === "img") img = n.src;
        if ("c" in n) walk(n.c);
      });
    for (const b of doc.sections[0].layers[0]) if (b.t === "p") walk(b.c);
    expect(links).toEqual(["#layers-come-first", "https://docs.example/#/next/next-builds-on-layers", "src/x.ts", "https://example.org"]);
    expect(img).toMatch(/\/assets\/dot\.png$/);
  });
});
