import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { resolveConfig } from "vite";
import { afterAll, describe, expect, it } from "vitest";
import { dimensional } from "./index";
import { buildRuntime } from "./runtime";

/**
 * The page runtime, built for real: a classic script that sets
 * `DimensionalRuntime`, with production React and the host's figures.
 */
// Inside the repo, so the figures resolve React from its node_modules.
const cache = resolve(__dirname, "../../node_modules/.cache");
mkdirSync(cache, { recursive: true });
const dir = mkdtempSync(join(cache, "dd-runtime-"));
afterAll(() => rmSync(dir, { recursive: true, force: true }));

describe("the page runtime", () => {
  it("bundles the framework and the figures as one script", async () => {
    writeFileSync(
      join(dir, "figures.tsx"),
      `export const FIGURES = { dot: () => <svg data-figure-marker-xyzzy="" /> };\n`,
    );
    const config = await resolveConfig({ root: dir, configFile: false, logLevel: "silent" }, "build");
    const code = await buildRuntime(config, { figures: "./figures.tsx", framework: resolve(__dirname, "../index.ts") });
    expect(code).toMatch(/^var DimensionalRuntime=/);
    expect(code).toContain("data-figure-marker-xyzzy");
    expect(code).toContain("mount");
    // Production JSX: development React's jsxDEV isn't in a production build.
    expect(code).not.toContain("jsxDEV");
    expect(code).not.toMatch(/<\/script/i);
  }, 60_000);

  it("gives the figures the app's plugins, so one can import a document", async () => {
    writeFileSync(join(dir, "doc.md"), "# Doc\n\nGuide · Layers: overview\n\n## The marker is plugh-quux\n\nIt reads through.\n");
    writeFileSync(
      join(dir, "figures.tsx"),
      `import doc from "./doc.md?dimensional";\nexport const FIGURES = { doc: () => <p>{doc.sections[0].heading}</p> };\n`,
    );
    const config = await resolveConfig({ root: dir, configFile: false, logLevel: "silent" }, "build");
    const code = await buildRuntime(config, { figures: "./figures.tsx", framework: resolve(__dirname, "../index.ts") }, [dimensional({ highlight: false })]);
    expect(code).toContain("The marker is plugh-quux");
  }, 60_000);
});
