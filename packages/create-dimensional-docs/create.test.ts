import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { lintCollection, lintDimensional } from "../../src/tools/index";
// @ts-expect-error: a plain .mjs with no types
import { create, packageName, titleOf } from "./index.mjs";

const TEMPLATE = join(import.meta.dirname, "template");
const BIN = join(import.meta.dirname, "index.mjs");

describe("create-dimensional-docs", () => {
  const dir = mkdtempSync(join(tmpdir(), "create-dd-"));
  afterAll(() => rmSync(dir, { recursive: true, force: true }));

  it("names the package and the site from the folder", () => {
    expect(packageName("/x/Team Docs!")).toBe("team-docs");
    expect(packageName("/x/__")).toBe("docs");
    expect(titleOf("/x/team-docs")).toBe("Team docs");
  });

  it("copies the template and fills in the name and title", () => {
    const made = create(join(dir, "team-docs"), { title: 'Ops "runbooks"' });
    expect(made.name).toBe("team-docs");
    const at = (f: string) => readFileSync(join(made.dir, f), "utf8");
    expect(existsSync(join(made.dir, ".gitignore"))).toBe(true);
    expect(existsSync(join(made.dir, "_gitignore"))).toBe(false);
    expect(existsSync(join(made.dir, ".github/workflows/pages.yml"))).toBe(true);
    expect(JSON.parse(at("package.json")).name).toBe("team-docs");
    // A title with quotes stays valid JSON in the manifest, and plain in the page.
    expect(JSON.parse(at("docs/collection.json")).title).toBe('Ops "runbooks"');
    expect(at("docs/welcome.md")).toContain('# Ops "runbooks"');
    expect(at("src/main.tsx")).toContain('localStore("team-docs")');
    const left = ["package.json", "index.html", "README.md", "src/main.tsx", "docs/collection.json", "docs/welcome.md"].filter((f) => at(f).includes("{{"));
    expect(left).toEqual([]);
  });

  it("refuses a folder that isn't empty", () => {
    mkdirSync(join(dir, "full"));
    writeFileSync(join(dir, "full", "x.txt"), "x");
    expect(() => create(join(dir, "full"))).toThrow(/isn't empty/);
  });

  it("runs as a command", () => {
    const r = spawnSync(process.execPath, [BIN, "cli-made", "--yes"], { cwd: dir, encoding: "utf8", env: { ...process.env, npm_config_user_agent: "pnpm/9.0.0" } });
    expect(r.status).toBe(0);
    expect(r.stdout).toContain('Made "Cli made" in cli-made.');
    expect(r.stdout).toContain("pnpm dev");
  });

  it("starts with pages that lint clean", () => {
    const read = (f: string) => readFileSync(join(TEMPLATE, "docs", f), "utf8");
    for (const f of ["welcome.md", "writing.md"]) expect(lintDimensional(read(f))).toEqual([]);
    expect(lintCollection(read("collection.json"), (f) => (existsSync(join(TEMPLATE, "docs", f)) ? read(f) : null))).toEqual([]);
  });
});
