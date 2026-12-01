#!/usr/bin/env node
// npm create dimensional-docs [folder] [--title "Team docs"] [--yes]
//
// Copies template/ into a new folder: a Vite site that shows docs/ in the
// dimensional-docs reader, two starter pages, a lint script, and workflows
// for GitHub Pages and for checking pages on pull requests. No dependencies.

import { cpSync, existsSync, readdirSync, readFileSync, renameSync, statSync, writeFileSync } from "node:fs";
import { basename, dirname, join, relative, resolve } from "node:path";
import { createInterface } from "node:readline/promises";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

const here = dirname(fileURLToPath(import.meta.url));
const TEMPLATE = join(here, "template");
/** Files whose {{name}} and {{title}} are filled in. */
const FILLED = ["package.json", "index.html", "README.md", "src/main.tsx", "docs/collection.json", "docs/welcome.md"];

function usage() {
  return `Usage: npm create dimensional-docs [folder] [--title "Team docs"] [--yes]

Makes a docs site in <folder>: Markdown pages in docs/, shown in the
dimensional-docs reader, with lint and a GitHub Pages workflow.
`;
}

/** A package name from a folder name: lowercase, dashes, nothing npm refuses. */
export function packageName(folder) {
  const n = basename(resolve(folder))
    .toLowerCase()
    .replace(/[^a-z0-9._~-]+/g, "-")
    .replace(/^[._-]+|-+$/g, "");
  return n || "docs";
}

/** A site title from a folder name: `team-docs` → `Team docs`. */
export function titleOf(folder) {
  const words = basename(resolve(folder)).replace(/[-_.]+/g, " ").trim();
  return words ? words[0].toUpperCase() + words.slice(1) : "Docs";
}

function isEmpty(dir) {
  return !existsSync(dir) || readdirSync(dir).filter((f) => f !== ".git").length === 0;
}

/** The command that ran this one, for the next steps: npm, pnpm, yarn or bun. */
function manager() {
  const agent = process.env.npm_config_user_agent ?? "";
  for (const m of ["pnpm", "yarn", "bun"]) if (agent.startsWith(m)) return m;
  return "npm";
}

export function create(target, { title, name } = {}) {
  const dir = resolve(target);
  if (!isEmpty(dir)) throw new Error(`${relative(process.cwd(), dir) || "."} isn't empty. Pick a new folder.`);
  cpSync(TEMPLATE, dir, { recursive: true });
  // npm drops .gitignore from published packages, so the template keeps it as _gitignore.
  if (existsSync(join(dir, "_gitignore"))) renameSync(join(dir, "_gitignore"), join(dir, ".gitignore"));
  const values = { name: name ?? packageName(dir), title: title ?? titleOf(dir) };
  for (const f of FILLED) {
    const p = join(dir, f);
    if (!existsSync(p) || !statSync(p).isFile()) continue;
    const text = readFileSync(p, "utf8");
    // JSON strings take the title escaped; everywhere else it's plain text.
    const fill = (k) => (f.endsWith(".json") ? JSON.stringify(values[k]).slice(1, -1) : values[k]);
    writeFileSync(p, text.replace(/\{\{(name|title)\}\}/g, (_, k) => fill(k)));
  }
  return { dir, ...values };
}

async function main() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: { title: { type: "string" }, yes: { type: "boolean", short: "y" }, help: { type: "boolean", short: "h" } },
  });
  if (values.help) {
    process.stdout.write(usage());
    return;
  }
  let folder = positionals[0];
  let title = values.title;
  if (!folder && !values.yes && process.stdin.isTTY) {
    const rl = createInterface({ input: process.stdin, output: process.stdout });
    folder = (await rl.question("Folder for the site (docs): ")).trim() || "docs";
    title = (await rl.question(`Site title (${titleOf(folder)}): `)).trim() || undefined;
    rl.close();
  }
  folder ??= "docs";
  const made = create(folder, { title });
  const m = manager();
  const run = (s) => (m === "npm" ? `npm run ${s}` : `${m} ${s}`);
  // Relative when it's under here; a folder elsewhere reads better as itself.
  const rel = relative(process.cwd(), made.dir) || ".";
  const cd = rel.startsWith("..") ? made.dir : rel;
  process.stdout.write(`
Made "${made.title}" in ${cd}.

  cd ${cd}
  ${m} install
  ${run("dev")}

The pages are in docs/. ${run("check")} lints them; the site's own
"Add a page" explains the rest, including the writing skill for agents.
`);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((e) => {
    process.stderr.write(`${e instanceof Error ? e.message : String(e)}\n`);
    process.exit(1);
  });
}
