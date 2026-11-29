import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { run } from "../cli/main";
import { deferredTerms, flattenManifest } from "../collection";
import { parseDimensional } from "../parse/parse";
import { checkManifest, lintCollection, loadCollection } from "./collection";
import { fillSnippets } from "./fill";

const doc = (title: string, body: string, terms = "") =>
  `---\ndimensional: 0.4\nlayers: explain\n---\n\n# ${title}\n\nDraft · Levels: L1 overview · L2 explanation\n\n${body}\n${terms}`;

const ALPHA = doc(
  "Alpha",
  "## Alpha says one thing\n\nA layer[^layer] is one telling.\n\nSee [the beta step](beta.md#beta-says-another) and [nowhere](beta.md#missing).\n",
  "\n[^layer]: One complete telling of a section.\n",
);
const BETA = doc(
  "Beta",
  "## Beta says another\n\nA layer[^layer] again, and a facet[^facet].\n",
  "\n[^layer]: One complete telling of a section.\n[^facet]: Something beside a section.\n",
);
const FILES: Record<string, string> = { "alpha.md": ALPHA, "beta.md": BETA };
const read = (f: string) => FILES[f] ?? null;

describe("checkManifest", () => {
  it("accepts a title and pages, defaulting ids to file names", () => {
    const { manifest, diagnostics } = checkManifest(JSON.stringify({ title: "Set", pages: [{ file: "alpha.md" }, { file: "beta.md", buildsOn: ["alpha"] }] }));
    expect(diagnostics).toEqual([]);
    expect(manifest?.pages).toHaveLength(2);
  });

  it("rejects bad JSON, a missing title, duplicate ids and unknown builds-on", () => {
    expect(checkManifest("{ nope").diagnostics[0].rule).toBe("manifest-json");
    const src = JSON.stringify({ pages: [{ file: "a/x.md" }, { file: "b/x.md", buildsOn: ["zed"] }] }, null, 2);
    const { manifest, diagnostics } = checkManifest(src);
    expect(manifest).toBeNull();
    expect(diagnostics.map((d) => d.rule).sort()).toEqual(["builds-on", "manifest-title", "page-id"]);
    // With the text in hand, a diagnostic points at its line.
    expect(diagnostics.find((d) => d.rule === "builds-on")!.line).toBeGreaterThan(1);
  });

  it("warns when a page builds on one after it", () => {
    const { manifest, diagnostics } = checkManifest({ title: "Set", pages: [{ file: "alpha.md", buildsOn: ["beta"] }, { file: "beta.md" }] });
    expect(manifest).not.toBeNull();
    expect(diagnostics).toMatchObject([{ rule: "builds-on", severity: "warning" }]);
  });
});

describe("nested groups", () => {
  const TREE = {
    title: "Set",
    pages: [
      { file: "alpha.md" },
      {
        group: "Examples",
        dir: "examples",
        pages: [
          { group: "Indexes", dir: "indexes", pages: [{ file: "gin.md" }, { file: "../bloom.md", group: "Probabilistic" }] },
          { file: "flux.md", buildsOn: ["alpha"] },
        ],
      },
      { file: "beta.md", group: ["Appendix", "Notes"] },
    ],
  };

  it("works each group's folder into its files and its heading into their group paths", () => {
    expect(flattenManifest(TREE.pages)).toEqual([
      { file: "alpha.md" },
      { file: "examples/indexes/gin.md", group: ["Examples", "Indexes"] },
      { file: "examples/bloom.md", group: ["Examples", "Indexes", "Probabilistic"] },
      { file: "examples/flux.md", buildsOn: ["alpha"], group: ["Examples"] },
      { file: "beta.md", group: ["Appendix", "Notes"] },
    ]);
  });

  it("leaves a flat list as it is", () => {
    const flat = [{ file: "./a.md", group: "G" }, { file: "b.md" }];
    expect(flattenManifest(flat)).toEqual([{ file: "./a.md", group: ["G"] }, { file: "b.md" }]);
  });

  it("checks a tree and hands back its pages flat", () => {
    const { manifest, diagnostics } = checkManifest(JSON.stringify(TREE));
    expect(diagnostics).toEqual([]);
    expect(manifest!.pages.map((p) => ("file" in p ? p.file : null))).toEqual([
      "alpha.md",
      "examples/indexes/gin.md",
      "examples/bloom.md",
      "examples/flux.md",
      "beta.md",
    ]);
  });

  it("rejects a group without a heading or pages, a bad dir, and a bad group path", () => {
    const { manifest, diagnostics } = checkManifest({
      title: "Set",
      pages: [
        { group: "", pages: [{ file: "a.md" }] },
        { group: "Empty", pages: [] },
      ],
    });
    expect(manifest).toBeNull();
    expect(diagnostics.map((d) => [d.rule, d.message])).toEqual([
      ["manifest-group", "Group 1 needs a `group`: its heading, a non-empty string."],
      ["manifest-group", "The group `Empty` needs `pages`: its documents, in reading order."],
    ]);
    const rooted = checkManifest({ title: "Set", pages: [{ group: "Rooted", dir: "/abs", pages: [{ file: "b.md", group: ["ok", ""] }] }] });
    expect(rooted.diagnostics.map((d) => d.message)).toEqual([
      "`Rooted`'s `dir` is a folder, relative to the group around it: a non-empty string.",
      "`b`'s `group` is a heading, or a list of them: non-empty strings.",
    ]);
  });

  it("finds duplicate ids across groups", () => {
    const { diagnostics } = checkManifest({ title: "Set", pages: [{ file: "x.md" }, { group: "G", dir: "g", pages: [{ file: "x.md" }] }] });
    expect(diagnostics).toMatchObject([{ rule: "page-id" }]);
  });

  it("loads a tree as it stands, with each page's headings", () => {
    const files: Record<string, string> = { "alpha.md": ALPHA, "more/beta.md": BETA };
    const { collection, diagnostics } = loadCollection(
      { title: "Set", pages: [{ file: "alpha.md" }, { group: "More", dir: "more", pages: [{ file: "beta.md" }] }] },
      (f) => files[f] ?? null,
    );
    expect(diagnostics).toEqual([]);
    expect(collection.pages.map((p) => [p.id, p.file, p.group])).toEqual([
      ["alpha", "alpha.md", undefined],
      ["beta", "more/beta.md", ["More"]],
    ]);
  });
});

describe("loadCollection", () => {
  it("reads every page in order, with labels from titles and levels from the first", () => {
    const { collection, diagnostics } = loadCollection(
      { title: "Set", glossary: "Glossary", pages: [{ file: "alpha.md" }, { file: "beta.md", label: "B", buildsOn: ["alpha"] }] },
      read,
    );
    expect(diagnostics).toEqual([]);
    expect(collection.pages.map((p) => [p.id, p.label, p.buildsOn])).toEqual([
      ["alpha", "Alpha", []],
      ["beta", "B", ["alpha"]],
    ]);
    expect(collection.levels).toEqual(["Overview"]);
    expect(collection.glossary).toBe("Glossary");
  });

  it("leaves out a file it can't read, with an error", () => {
    const { collection, diagnostics } = loadCollection({ title: "Set", pages: [{ file: "alpha.md" }, { file: "gone.md" }] }, read);
    expect(collection.pages).toHaveLength(1);
    expect(diagnostics).toMatchObject([{ rule: "page-file", severity: "error" }]);
  });

  it("defers a term defined word for word on an earlier page", () => {
    const { collection } = loadCollection({ title: "Set", pages: [{ file: "alpha.md" }, { file: "beta.md" }] }, read);
    const d = deferredTerms(collection.pages);
    expect([...d.get("alpha")!]).toEqual([]);
    expect([...d.get("beta")!]).toEqual(["layer"]);
  });
});

describe("lintCollection", () => {
  it("lints each page and what spans them", () => {
    const manifest = JSON.stringify({ title: "Set", pages: [{ file: "alpha.md" }, { file: "beta.md" }] });
    const conflicting: Record<string, string> = { ...FILES, "beta.md": BETA.replace("One complete telling of a section.", "Something else.") };
    const ds = lintCollection(manifest, (f) => conflicting[f] ?? null);
    const rules = ds.map((d) => `${d.file}:${d.rule}`);
    expect(rules).toContain("beta.md:term-conflict");
    expect(rules).toContain("alpha.md:link-step");
    // The good link isn't reported.
    expect(ds.filter((d) => d.rule === "link-step")).toHaveLength(1);
    expect(ds.find((d) => d.rule === "term-conflict")!.line).toBeGreaterThan(1);
  });

  it("stops at the manifest when it can't be read", () => {
    expect(lintCollection("[]", read)).toMatchObject([{ file: "", rule: "manifest-shape" }]);
  });
});

describe("fillSnippets", () => {
  const SRC = "export function f() {\n  return 1;\n}\n\nexport const g = 2;\n";
  it("fills authoring-form and published bindings, in layers and facets, and reports the rest", () => {
    const parsed = parseDimensional(
      [
        "---",
        "dimensional: 0.4",
        "layers: explain",
        "---",
        "",
        "# T",
        "",
        "## One thing",
        "",
        "Prose.",
        "",
        "::: code src/a.ts#f",
        ":::",
        "",
        "<!-- dd:code src/a.ts#g -->",
        "```ts",
        "stale",
        "```",
        "<!-- /dd:code -->",
        "",
        "<!-- dd:code src/missing.ts#h -->",
        "```ts",
        "kept",
        "```",
        "<!-- /dd:code -->",
        "",
      ].join("\n"),
    );
    const r = fillSnippets(parsed, (p) => (p === "src/a.ts" ? SRC : null));
    expect(r.filled).toBe(2);
    expect(r.failures).toEqual([{ ref: "src/missing.ts#h", section: "one-thing", reason: "no file src/missing.ts" }]);
    const facet = r.doc.sections[0].facets[0].blocks[0];
    expect(facet).toMatchObject({ t: "snippet", fallback: [{ t: "code", lang: "ts", v: "export function f() {\n  return 1;\n}" }] });
    const inLayer = r.doc.sections[0].layers[0].filter((b) => b.t === "snippet");
    expect(inLayer[0]).toMatchObject({ fallback: [{ t: "code", v: "export const g = 2;" }] });
    expect(inLayer[1]).toMatchObject({ fallback: [{ t: "code", v: "kept" }] });
    // The original is untouched.
    expect(parsed.sections[0].facets[0].blocks[0]).toMatchObject({ fallback: [] });
  });
});

describe("dmdoc lint, on a manifest", () => {
  const dir = mkdtempSync(join(tmpdir(), "dd-collection-"));
  afterAll(() => rmSync(dir, { recursive: true, force: true }));

  it("reports by file and exits 1 on an error", () => {
    mkdirSync(join(dir, "docs"));
    writeFileSync(join(dir, "docs", "alpha.md"), ALPHA);
    writeFileSync(join(dir, "docs", "beta.md"), BETA);
    writeFileSync(join(dir, "docs", "set.json"), JSON.stringify({ title: "Set", pages: [{ file: "alpha.md" }, { file: "beta.md", buildsOn: ["gamma"] }] }));
    let out = "";
    const code = run(["lint", "docs/set.json"], { out: (s) => (out += s), err: (s) => (out += s), cwd: dir });
    expect(code).toBe(1);
    expect(out).toContain("docs/set.json");
    expect(out).toContain("builds on `gamma`");

    writeFileSync(join(dir, "docs", "set.json"), JSON.stringify({ title: "Set", pages: [{ file: "alpha.md" }, { file: "beta.md" }] }));
    out = "";
    expect(run(["lint", "docs/set.json"], { out: (s) => (out += s), err: (s) => (out += s), cwd: dir })).toBe(0);
    expect(out).toContain("docs/alpha.md:");
    expect(out).toContain("link-step");
  });
});
