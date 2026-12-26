/**
 * Builds the writing skill from its sources, so it can't drift from them:
 *
 * skill/dimensional-docs, for writing, revising and converting:
 * - SKILL.md: writer.template.md with the spec's first layer (its short
 *   version, headings one level down) where the template marks it. The
 *   spec says SKILL.md is "this page's first layer plus the procedure".
 * - PROTOCOL.md: the spec, docs/dimensional-docs.md, as it is.
 * - PREFERENCES.md: preferences.md as it is, how to interview a person
 *   for how their documents should read and keep that saved.
 * - FIGURES.md: figures.md as it is, the figure kit and its recipes,
 *   read only when a document gets a live figure.
 *
 * It also gets dmdoc.mjs, the CLI bundle, dist/cli.js (run `tsup`
 * first), and a `dmdoc` shell wrapper for it, with runtime.js, styles.css,
 * figures.css and prerender.js beside it for `dmdoc html`.
 *
 * `--check` writes nothing and exits 1 when any file is missing or stale.
 */
import { chmodSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { cutVersion } from "../src/tools/versions";

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, "..");
export const WRITER = "dimensional-docs";
export const outDir = (skill: string) => join(here, skill);
const MARK = "<!-- dimensional:protocol-short -->";

const read = (p: string) => readFileSync(p, "utf8").replace(/\r\n/g, "\n");

export function skillFiles(opts: { cli?: boolean } = {}): Record<string, Record<string, string>> {
  const spec = read(join(root, "docs/dimensional-docs.md"));
  const short = cutVersion(spec, "short")
    .replace(/^---\n[\s\S]*?\n---\n+/, "") // front matter
    .replace(/^# .*\n+/, "") // title
    .replace(/^.*·.*\n+/, "") // legend
    .replace(/^## /gm, "### ")
    .trim();
  const writer = read(join(here, "writer.template.md"));
  if (!writer.includes(MARK)) throw new Error(`writer.template.md has no ${MARK}.`);
  const skills: Record<string, Record<string, string>> = {
    [WRITER]: {
      "SKILL.md": writer.replace(MARK, short),
      "PROTOCOL.md": spec,
      "PREFERENCES.md": read(join(here, "preferences.md")),
      "FIGURES.md": read(join(here, "figures.md")),
    },
  };
  if (opts.cli === false) return skills;
  const cli = join(root, "dist/cli.js");
  if (!existsSync(cli)) throw new Error("No dist/cli.js; run `tsup` first (`bun run skill` does).");
  const tools = {
    "dmdoc.mjs": readFileSync(cli, "utf8"),
    dmdoc: '#!/bin/sh\nexec node "$(dirname "$0")/dmdoc.mjs" "$@"\n',
    // What `dmdoc html` writes into a page, read from beside the CLI.
    "runtime.js": readFileSync(join(root, "dist/runtime.js"), "utf8"),
    // The same without download code, for `dmdoc html --artifact`.
    "runtime-artifact.js": readFileSync(join(root, "dist/runtime-artifact.js"), "utf8"),
    "styles.css": readFileSync(join(root, "dist/styles.css"), "utf8"),
    "figures.css": readFileSync(join(root, "dist/figures.css"), "utf8"),
    "prerender.js": readFileSync(join(root, "dist/prerender.js"), "utf8"),
    "fonts.inline.css": readFileSync(join(root, "dist/fonts.inline.css"), "utf8"),
  };
  for (const files of Object.values(skills)) Object.assign(files, tools);
  return skills;
}

if (import.meta.main) {
  const check = process.argv.includes("--check");
  let failed = false;
  for (const [skill, files] of Object.entries(skillFiles())) {
    const out = outDir(skill);
    const stale = Object.entries(files).filter(([name, text]) => {
      const p = join(out, name);
      return !existsSync(p) || readFileSync(p, "utf8") !== text;
    });
    const names = stale.map(([n]) => n).join(", ");
    if (check) {
      if (stale.length) {
        console.error(`skill/${skill} is out of date: ${names}. Run bun run skill.`);
        failed = true;
      } else console.log(`skill/${skill} is current.`);
    } else {
      mkdirSync(out, { recursive: true });
      for (const [name, text] of Object.entries(files)) writeFileSync(join(out, name), text);
      for (const x of ["dmdoc", "dmdoc.mjs"]) chmodSync(join(out, x), 0o755);
      console.log(`skill/${skill}: ${stale.length ? `wrote ${names}` : "already current"}.`);
    }
  }
  if (failed) process.exit(1);
}
