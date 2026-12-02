import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const root = join(__dirname, "../..");
const json = (p: string) => JSON.parse(readFileSync(join(root, p), "utf8"));

describe("@jekrch/dmdoc", () => {
  const pkg = json("packages/dmdoc/package.json");
  const lib = json("package.json");

  it("moves in step with the library", () => {
    expect(pkg.version).toBe(lib.version);
    expect(lib.bin.dmdoc).toBe("dist/cli.js");
  });

  it("ships the command and nothing it needs at runtime", () => {
    expect(pkg.bin).toEqual({ dmdoc: "dmdoc.mjs" });
    expect(pkg.files).toContain("dmdoc.mjs");
    // `dmdoc html` reads them from beside itself.
    expect(pkg.files).toEqual(expect.arrayContaining(["runtime.js", "styles.css", "figures.css", "prerender.js"]));
    expect(pkg.dependencies ?? {}).toEqual({});
    expect(pkg.peerDependencies ?? {}).toEqual({});
  });

  it("is what the docs tell people to run without installing", () => {
    // npx runs the bin named after the package's unscoped part.
    expect(pkg.name.split("/")[1]).toBe(Object.keys(pkg.bin)[0]);
    const readme = readFileSync(join(root, "README.md"), "utf8");
    expect(readme).toContain(`npx ${pkg.name} `);
    expect(readme).not.toMatch(/npx dmdoc /);
  });
});
