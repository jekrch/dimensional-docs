import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createServer, type ViteDevServer } from "vite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Collection } from "../collection";
import type { ParsedDoc } from "../model";
import { dimensional } from "./index";

/**
 * The plugin in a real Vite server, loading modules the way a docs site's
 * server render would (`ssrLoadModule`).
 */
const dir = mkdtempSync(join(tmpdir(), "dd-vite-"));
let server: ViteDevServer;
const warnings: string[] = [];

const GUIDE = `---
dimensional: 0.4
layers: explain
---

# Guide

Draft · Levels: L1 overview · L2 explanation

## The function returns one

It's short. ![a dot](./dot.png)

:::: L2
The longer telling.
::::

::: code src/lib.ts#one
:::

See [the other page](other.md#the-other-page-says-two).
`;

const OTHER = `---
dimensional: 0.4
layers: explain
---

# Other

## The other page says two

Plain.
`;

beforeAll(async () => {
  mkdirSync(join(dir, "src"));
  mkdirSync(join(dir, "docs"));
  writeFileSync(join(dir, "src", "lib.ts"), "export function one() {\n  return 1;\n}\n");
  writeFileSync(join(dir, "docs", "guide.md"), GUIDE);
  writeFileSync(join(dir, "docs", "other.md"), OTHER);
  writeFileSync(join(dir, "docs", "dot.png"), Buffer.from("89504e470d0a1a0a", "hex"));
  writeFileSync(join(dir, "docs", "set.json"), JSON.stringify({ title: "Set", glossary: "Glossary", pages: [{ file: "guide.md" }, { file: "other.md", buildsOn: ["guide"] }] }));
  writeFileSync(join(dir, "docs", "broken.json"), JSON.stringify({ pages: [] }));
  server = await createServer({
    root: dir,
    configFile: false,
    logLevel: "silent",
    appType: "custom",
    server: { middlewareMode: true, hmr: false, watch: null },
    plugins: [
      dimensional({ root: dir }),
      // Catch the plugin's warnings, which Vite would otherwise print.
      {
        name: "catch-warnings",
        configResolved(c) {
          const warn = c.logger.warn;
          c.logger.warn = (m, o) => {
            warnings.push(m);
            warn(m, o);
          };
        },
      },
    ],
  });
});

afterAll(async () => {
  await server?.close();
  rmSync(dir, { recursive: true, force: true });
});

describe("the dimensional Vite plugin", () => {
  it("gives a parsed document, its code filled from the repo and its images bundled", async () => {
    const doc = (await server.ssrLoadModule("/docs/guide.md?dimensional")).default as ParsedDoc;
    expect(doc.title).toBe("Guide");
    const s = doc.sections[0];
    expect(s.layers).toHaveLength(2);
    expect(s.facets[0].blocks[0]).toMatchObject({
      t: "snippet",
      ref: "src/lib.ts#one",
      fallback: [{ t: "code", lang: "ts", v: "export function one() {\n  return 1;\n}" }],
    });
    const img = s.layers[0].flatMap((b) => (b.t === "p" ? b.c : [])).find((n) => n.t === "img");
    // Vite's own asset handling: an address for the file, not the path as written.
    expect(img).toMatchObject({ t: "img", alt: "a dot" });
    expect((img as { src: string }).src).toMatch(/dot\.png$/);
    expect((img as { src: string }).src).not.toBe("./dot.png");
  });

  it("colours the code it fills by language", async () => {
    const doc = (await server.ssrLoadModule("/docs/guide.md?dimensional")).default as ParsedDoc;
    const snippet = doc.sections[0].facets[0].blocks[0];
    const code = snippet.t === "snippet" ? snippet.fallback[0] : null;
    expect(code?.t === "code" && code.tokens?.[0]).toEqual([["export", "keyword"], " ", ["function", "keyword"], " ", ["one", "function"], "() {"]);
  });

  it("gives a collection for a manifest", async () => {
    const c = (await server.ssrLoadModule("/docs/set.json?dimensional")).default as Collection;
    expect(c.title).toBe("Set");
    expect(c.glossary).toBe("Glossary");
    expect(c.pages.map((p) => [p.id, p.label, p.buildsOn])).toEqual([
      ["guide", "Guide", []],
      ["other", "Other", ["guide"]],
    ]);
    // Each page is filled the same way as a document on its own.
    expect(c.pages[0].doc.sections[0].facets[0].blocks[0]).toMatchObject({ fallback: [{ t: "code" }] });
  });

  it("fails on a manifest it can't read", async () => {
    await expect(server.ssrLoadModule("/docs/broken.json?dimensional")).rejects.toThrow(/title|pages/);
  });

  it("warns about a binding it can't fill", async () => {
    writeFileSync(join(dir, "docs", "gone.md"), GUIDE.replace("src/lib.ts#one", "src/nope.ts#one"));
    const doc = (await server.ssrLoadModule("/docs/gone.md?dimensional")).default as ParsedDoc;
    expect(doc.sections[0].facets[0].blocks[0]).toMatchObject({ fallback: [] });
    expect(warnings.join("\n")).toMatch(/docs\/gone\.md {2}`src\/nope\.ts#one`: no file src\/nope\.ts/);
  });

  it("reloads a document when a file it quotes changes", async () => {
    const plugin = server.config.plugins.find((p) => p.name === "dimensional-docs")!;
    const hot = plugin.handleHotUpdate as (ctx: { file: string; server: ViteDevServer }) => unknown[] | undefined;
    await server.ssrLoadModule("/docs/guide.md?dimensional");
    const touched = hot.call({}, { file: join(dir, "src", "lib.ts"), server });
    expect(touched?.length).toBe(2); // guide.md and the manifest that holds it
    expect(hot.call({}, { file: join(dir, "src", "unrelated.ts"), server })).toBeUndefined();

    writeFileSync(join(dir, "src", "lib.ts"), "export function one() {\n  return 2;\n}\n");
    const doc = (await server.ssrLoadModule("/docs/guide.md?dimensional")).default as ParsedDoc;
    expect(doc.sections[0].facets[0].blocks[0]).toMatchObject({ fallback: [{ v: "export function one() {\n  return 2;\n}" }] });
  });
});
