import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { run } from "../cli/main";
import { buildHtml } from "./html";

// The prebuilt runtime is a build output, so these use a stand-in for it;
// e2e/html.spec.ts runs the real one in browsers.
const dir = mkdtempSync(join(tmpdir(), "dmdoc-html-"));
const assets = join(dir, "assets");
mkdirSync(assets);
writeFileSync(join(assets, "runtime.js"), 'var DimensionalRuntime={addFigures(){},mount(){}};var re=/^<!--x/,s="<script><\\/script>";');
writeFileSync(join(assets, "styles.css"), ".dd-root{color:red}");
writeFileSync(join(assets, "figures.css"), ".dd-kit-frame{color:blue}");
afterAll(() => rmSync(dir, { recursive: true, force: true }));

const DOC = `---
layers: explain
---

# Retries

Guide · Layers: overview · explanation

## Failed deliveries retry for a day

A failed delivery is retried with growing gaps <script>alert(1)</script> for a day.

::: figure retry-gaps
Gaps double up to six hours.
:::

::: figure not-drawn
A figure nobody wrote.
:::

::: explanation
Doubling backs off through a long outage. ![gap](gap.svg)
:::
`;

writeFileSync(join(dir, "retries.md"), DOC);
writeFileSync(join(dir, "gap.svg"), '<svg xmlns="http://www.w3.org/2000/svg"/>');
writeFileSync(
  join(dir, "retries.figures.tsx"),
  `import { useDocState, type FigureRegistry } from "@jekrch/dimensional-docs";
import { useState } from "react";
import "./retries.figures.css";
function RetryGaps() {
  const [cap] = useDocState<number>("cap", 6);
  const [n] = useState(1);
  return <p className="rg">{cap * n} h</p>;
}
export const FIGURES: FigureRegistry = { "retry-gaps": RetryGaps };
`,
);
writeFileSync(join(dir, "retries.figures.css"), ".rg{color:var(--dd-accent)}");
writeFileSync(
  join(dir, "kit.figures.tsx"),
  `import { Frame, Toggle } from "@jekrch/dimensional-docs/figures";
import "@jekrch/dimensional-docs/figures.css";
function RetryGaps() {
  return <Frame controls={<Toggle label="Jitter" value={false} onChange={() => {}} />}>6 h</Frame>;
}
export const FIGURES = { "retry-gaps": RetryGaps };
`,
);

/** The text inside each script element, as an HTML parser would end it at the first `</script`. */
const scripts = (html: string) => [...html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script/gi)].map((m) => m[1]);
const data = (html: string) => JSON.parse(scripts(html).find((s) => s.startsWith("{"))!);

describe("dmdoc html", () => {
  it("writes the stylesheet, the document as data and the runtime, and nothing a parser could misread", async () => {
    const r = await buildHtml({ file: join(dir, "retries.md"), repo: dir, assets });
    expect(r.diagnostics.filter((d) => d.severity === "error")).toEqual([]);
    expect(r.figureIds).toEqual(["retry-gaps", "not-drawn"]);
    expect(r.html).toContain("<title>Retries</title>");
    expect(r.html).toContain(".dd-root{color:red}");
    for (const s of scripts(r.html)) expect(s).not.toMatch(/<!--|<script/i);
    const d = data(r.html);
    expect(d).toMatchObject({ version: 1, id: "retries", title: "Retries", levels: ["Overview", "Explanation"], allLayers: true });
    expect(JSON.stringify(d.doc)).toContain("data:image/svg+xml;base64,");
    expect(scripts(r.html).at(-1)).toContain("DimensionalRuntime.mount");
    expect(d.exportMarkdown).toBe(true);
    expect(d.hostScheme).toBe(true);
    // No prerenderer among these assets: the first layers as text, for a reader without scripts.
    expect(r.html).toContain('<noscript><pre class="dd-x-plain">');
    const artifact = await buildHtml({ file: join(dir, "retries.md"), repo: dir, assets, artifact: true });
    expect(data(artifact.html).exportMarkdown).toBe(false);
  });

  it("gives an artifact page the runtime with no download code, where the assets have one", async () => {
    const plain = await buildHtml({ file: join(dir, "retries.md"), repo: dir, assets, artifact: true });
    // An older asset folder has no artifact runtime: the usual one, with the control hidden.
    expect(plain.html).toContain("var re=/^");
    const withArtifact = join(dir, "assets-artifact");
    mkdirSync(withArtifact, { recursive: true });
    for (const f of ["runtime.js", "styles.css", "figures.css"]) writeFileSync(join(withArtifact, f), readFileSync(join(assets, f), "utf8"));
    writeFileSync(join(withArtifact, "runtime-artifact.js"), "var DimensionalRuntime={addFigures(){},mount(){}};var noSave=1;");
    const artifact = await buildHtml({ file: join(dir, "retries.md"), repo: dir, assets: withArtifact, artifact: true });
    expect(artifact.html).toContain("var noSave=1;");
    expect(artifact.html).not.toContain("var re=/^");
    const ordinary = await buildHtml({ file: join(dir, "retries.md"), repo: dir, assets: withArtifact });
    expect(ordinary.html).not.toContain("var noSave=1;");
  });

  it("builds the figures against the runtime's React and framework, with the CSS they import", async () => {
    const r = await buildHtml({ file: join(dir, "retries.md"), repo: dir, assets, figures: join(dir, "retries.figures.tsx") });
    expect(r.missingFigures).toEqual(["not-drawn"]);
    expect(r.html).toContain(".rg{color:var(--dd-accent)}");
    const figures = scripts(r.html).find((s) => s.includes("addFigures(") && !s.startsWith("var DimensionalRuntime"))!;
    expect(figures).toContain("DimensionalRuntime.React");
    expect(figures).toContain("DimensionalRuntime.dd");
    // Neither React nor the framework is bundled a second time.
    expect(figures.length).toBeLessThan(4000);
    // No kit in these figures, so none of its styles.
    expect(r.html).not.toContain(".dd-kit-frame{color:blue}");
  });

  it("takes the figure kit from the runtime and adds its styles only to pages that use it", async () => {
    const r = await buildHtml({ file: join(dir, "retries.md"), repo: dir, assets, figures: join(dir, "kit.figures.tsx") });
    const figures = scripts(r.html).find((s) => s.includes("addFigures(") && !s.startsWith("var DimensionalRuntime"))!;
    expect(figures).toContain("DimensionalRuntime.figures");
    expect(figures.length).toBeLessThan(4000);
    expect(r.html.split(".dd-kit-frame{color:blue}").length - 1).toBe(1);
  });

  it("runs from the CLI, with diagnostics and notes on stderr so the page can go to stdout", async () => {
    let out = "";
    let err = "";
    const io = { out: (s: string) => (out += s), err: (s: string) => (err += s), cwd: dir };
    // The CLI finds the runtime beside itself; from source that's dist/, which may not be built yet.
    const code = await run(["html", "retries.md"], io);
    if (code === 2 && /no runtime\.js/.test(err)) return;
    expect(code).toBe(0);
    expect(out.startsWith("<!doctype html>")).toBe(true);
    expect(err).toMatch(/2 figures show their fallback; --figures/);
  });
});
