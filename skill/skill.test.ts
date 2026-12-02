import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { formatDimensional, lintDimensional, parseDimensional } from "../src/tools";
import { outDir, skillFiles, WRITER } from "./build";

const skills = skillFiles({ cli: false });
const frontOf = (skill: string) => /^---\nname: (.+)\ndescription: (.+)\n---\n/.exec(skill);

describe("the skills", () => {
  it("are built from their sources, each with the CLI", () => {
    for (const [skill, files] of Object.entries(skills)) {
      for (const [name, text] of Object.entries(files)) {
        const p = join(outDir(skill), name);
        expect(existsSync(p), `${skill}/${name} missing; run bun run skill`).toBe(true);
        expect(readFileSync(p, "utf8"), `${skill}/${name} is stale; run bun run skill`).toBe(text);
      }
      expect(existsSync(join(outDir(skill), "dmdoc.mjs")), `${skill}/dmdoc.mjs`).toBe(true);
    }
  });

  it("are all in the plugin, and the marketplace lists the plugin by the same name", () => {
    const here = join(import.meta.dirname);
    const plugin = JSON.parse(readFileSync(join(here, ".claude-plugin/plugin.json"), "utf8"));
    const market = JSON.parse(readFileSync(join(here, "../.claude-plugin/marketplace.json"), "utf8"));
    // A skill added to the build but not the plugin would never reach anyone who installs it.
    expect([...plugin.skills].sort()).toEqual(Object.keys(skills).map((s) => `./${s}`).sort());
    for (const p of plugin.skills) expect(existsSync(join(here, p, "SKILL.md")), p).toBe(true);
    const entry = market.plugins.find((e: { name: string }) => e.name === plugin.name);
    expect(entry?.source).toBe("./skill");
    // No version: the commit SHA of skill/ is the version, so every change is an update.
    expect(plugin.version).toBeUndefined();
    expect(entry?.version).toBeUndefined();
  });

  it("has the front matter a skill needs, and stays short enough to load whole", () => {
    const text = skills[WRITER]["SKILL.md"];
    const front = frontOf(text);
    expect(front?.[1]).toBe(WRITER);
    expect(front?.[2].length).toBeGreaterThan(200);
    expect(text.split("\n").length).toBeLessThan(500);
  });
});

describe("the writing skill", () => {
  const files = skills[WRITER];

  it("carries the spec's first layer and the spec", () => {
    const skill = files["SKILL.md"];
    expect(files["PROTOCOL.md"]).toBe(readFileSync(join(__dirname, "../docs/dimensional-docs.md"), "utf8").replace(/\r\n/g, "\n"));
    expect(skill).not.toContain("dimensional:protocol-short");
    // Each section of the spec contributes its first layer.
    for (const s of parseDimensional(files["PROTOCOL.md"]).sections) expect(skill).toContain(`### ${s.heading}`);
    expect(skill).not.toMatch(/^## Reading/m);
  });

  it("ships the preferences guide it points to, with the same file paths", () => {
    const skill = files["SKILL.md"];
    const prefs = files["PREFERENCES.md"];
    expect(skill).toContain("`PREFERENCES.md`");
    for (const path of ["~/.claude/dimensional-docs/preferences.md", ".dimensional-docs/preferences.md"]) {
      expect(skill, path).toContain(path);
      expect(prefs, path).toContain(path);
    }
  });

  it("ships the figures guide it points to, naming only what the kit exports", async () => {
    expect(files["SKILL.md"]).toContain("`FIGURES.md`");
    const kit = await import("../src/figures/index");
    const named = /import \{([^}]+)\} from "@jekrch\/dimensional-docs\/figures"/.exec(files["FIGURES.md"])![1].split(",").map((s) => s.trim());
    for (const name of named) expect(kit, name).toHaveProperty(name);
    // A step-through is read at the reader's pace: no play button in its recipe.
    const stepThrough = files["FIGURES.md"].split("### Step-through")[1].split("###")[0];
    expect(stepThrough).not.toContain("PlayPause");
  });

  it("teaches syntax that formats and lints clean", () => {
    const example = /````markdown\n(---\n[\s\S]*?)````/.exec(files["SKILL.md"])![1];
    const published = formatDimensional(example).text;
    expect(lintDimensional(example)).toEqual([]);
    expect(lintDimensional(published)).toEqual([]);
    const doc = parseDimensional(published);
    expect(doc.levels).toEqual(["Overview", "Explanation", "Reference"]);
  });
});
