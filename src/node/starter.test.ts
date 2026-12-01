import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { run } from "../cli/main";
import { lintCollection, lintDimensional } from "../tools/index";
import { createSite, manager, packageName, rangeFor, starterFiles, titleOf } from "./starter";

const STARTER = resolve(import.meta.dirname, "../../starter");
const BUNDLE = resolve(import.meta.dirname, "../../dist/cli.js");

describe("dmdoc new", () => {
  const dir = mkdtempSync(join(tmpdir(), "dmdoc-new-"));
  afterAll(() => rmSync(dir, { recursive: true, force: true }));

  it("names the package and the site from the folder", () => {
    expect(packageName("/x/Team Docs!")).toBe("team-docs");
    expect(packageName("/x/__")).toBe("docs");
    expect(titleOf("/x/team-docs")).toBe("Team docs");
  });

  it("asks for the minor it was released at", () => {
    expect(rangeFor("0.3.2")).toBe("^0.3.0");
    expect(rangeFor("dev")).toBe("latest");
  });

  it("names the package manager that ran it", () => {
    expect(manager("pnpm/9.0.0 npm/? node/v22")).toBe("pnpm");
    expect(manager("")).toBe("npm");
  });

  it("writes the starter and fills in the name, title and range", () => {
    const made = createSite(join(dir, "team-docs"), { title: 'Ops "runbooks"', range: "^0.3.0" });
    expect(made.name).toBe("team-docs");
    const at = (f: string) => readFileSync(join(made.dir, f), "utf8");
    expect(existsSync(join(made.dir, ".gitignore"))).toBe(true);
    expect(existsSync(join(made.dir, "_gitignore"))).toBe(false);
    expect(existsSync(join(made.dir, ".github/workflows/pages.yml"))).toBe(true);
    const pkg = JSON.parse(at("package.json"));
    expect(pkg.name).toBe("team-docs");
    expect(pkg.dependencies["@jekrch/dimensional-docs"]).toBe("^0.3.0");
    expect(pkg.devDependencies["@jekrch/dmdoc"]).toBe("^0.3.0");
    // A title with quotes stays valid JSON in the manifest, and plain in the page.
    expect(JSON.parse(at("docs/collection.json")).title).toBe('Ops "runbooks"');
    expect(at("docs/welcome.md")).toContain('# Ops "runbooks"');
    expect(at("src/main.tsx")).toContain('localStore("team-docs")');
    const left = Object.keys(starterFiles()).filter((f) => !f.startsWith(".github/") && at(f === "_gitignore" ? ".gitignore" : f).includes("{{"));
    expect(left).toEqual([]);
  });

  it("refuses a folder that isn't empty", () => {
    mkdirSync(join(dir, "full"));
    writeFileSync(join(dir, "full", "x.txt"), "x");
    expect(() => createSite(join(dir, "full"), { range: "latest" })).toThrow(/isn't empty/);
  });

  it("runs as a command", () => {
    let out = "";
    const io = { out: (s: string) => (out += s), err: () => {}, cwd: dir };
    expect(run(["new", "cli-made"], io)).toBe(0);
    expect(out).toContain('Made "Cli made" in cli-made.');
    // `bun run test` sets the user agent to bun, so the steps say bun dev.
    expect(out).toContain(manager() === "npm" ? "npm run dev" : `${manager()} dev`);
    expect(run(["new", "cli-made"], { ...io, err: (s: string) => (out = s) })).toBe(2);
  });

  it("carries the starter in the bundle", () => {
    if (!existsSync(BUNDLE)) return; // built by `bun run build`; CI builds before it tests
    const r = spawnSync(process.execPath, [BUNDLE, "new", "bundled", "--title", "From the bundle"], {
      cwd: dir,
      encoding: "utf8",
      env: { ...process.env, npm_config_user_agent: "pnpm/9.0.0" },
    });
    expect(r.status, r.stderr).toBe(0);
    expect(r.stdout).toContain("pnpm dev");
    const files = Object.keys(starterFiles());
    for (const f of files) expect(existsSync(join(dir, "bundled", f === "_gitignore" ? ".gitignore" : f)), f).toBe(true);
    expect(JSON.parse(readFileSync(join(dir, "bundled/package.json"), "utf8")).dependencies["@jekrch/dimensional-docs"]).toMatch(/^\^\d+\.\d+\.0$/);
  });

  it("starts with pages that lint clean", () => {
    const read = (f: string) => readFileSync(join(STARTER, "docs", f), "utf8");
    for (const f of ["welcome.md", "writing.md"]) expect(lintDimensional(read(f))).toEqual([]);
    expect(lintCollection(read("collection.json"), (f) => (existsSync(join(STARTER, "docs", f)) ? read(f) : null))).toEqual([]);
  });
});
