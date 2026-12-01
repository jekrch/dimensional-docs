import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { basename, dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

/**
 * `dmdoc new`: a docs site in a new folder, from the starter in the repo's
 * `starter/`: a Vite site that shows docs/ in the dimensional-docs reader,
 * two starter pages, a lint script, and workflows for GitHub Pages and for
 * checking pages on pull requests.
 *
 * The build puts the starter into the CLI bundle (`__DMDOC_STARTER__`, as
 * JSON: path → text), so the command needs no files beside it. Run from
 * source, it reads `starter/` from disk.
 */

declare const __DMDOC_STARTER__: string | undefined;

/** Files whose {{name}}, {{title}} and {{range}} are filled in. */
const FILLED = ["package.json", "index.html", "README.md", "src/main.tsx", "docs/collection.json", "docs/welcome.md"];

/** Every file under a folder, by its path relative to the folder (forward slashes). */
export function readStarter(dir: string): Record<string, string> {
  const files: Record<string, string> = {};
  const walk = (d: string) => {
    for (const f of readdirSync(d).sort()) {
      const p = join(d, f);
      if (statSync(p).isDirectory()) walk(p);
      else files[relative(dir, p).split("\\").join("/")] = readFileSync(p, "utf8");
    }
  };
  walk(dir);
  return files;
}

/** The starter's files: built into the bundle, or read from the repo. */
export function starterFiles(): Record<string, string> {
  if (typeof __DMDOC_STARTER__ === "string") return JSON.parse(__DMDOC_STARTER__);
  return readStarter(resolve(dirname(fileURLToPath(import.meta.url)), "../../starter"));
}

/** A package name from a folder name: lowercase, dashes, nothing npm refuses. */
export function packageName(folder: string): string {
  const n = basename(resolve(folder))
    .toLowerCase()
    .replace(/[^a-z0-9._~-]+/g, "-")
    .replace(/^[._-]+|-+$/g, "");
  return n || "docs";
}

/** A site title from a folder name: `team-docs` → `Team docs`. */
export function titleOf(folder: string): string {
  const words = basename(resolve(folder)).replace(/[-_.]+/g, " ").trim();
  return words ? words[0].toUpperCase() + words.slice(1) : "Docs";
}

/** The dependency range for a dmdoc version: `0.3.2` → `^0.3.0`; from source, `latest`. */
export function rangeFor(version: string): string {
  const m = /^(\d+)\.(\d+)\.\d+$/.exec(version);
  return m ? `^${m[1]}.${m[2]}.0` : "latest";
}

function isEmpty(dir: string): boolean {
  return !existsSync(dir) || readdirSync(dir).filter((f) => f !== ".git").length === 0;
}

export interface Made {
  dir: string;
  name: string;
  title: string;
}

export function createSite(
  target: string,
  opts: { title?: string; name?: string; range: string; files?: Record<string, string> },
): Made {
  const dir = resolve(target);
  if (!isEmpty(dir)) throw new Error(`new: ${basename(dir)} isn't empty. Pick a new folder.`);
  const values: Record<string, string> = { name: opts.name ?? packageName(dir), title: opts.title ?? titleOf(dir), range: opts.range };
  for (const [path, text] of Object.entries(opts.files ?? starterFiles())) {
    // The repo keeps it as _gitignore, so its rules don't apply to the repo.
    const out = join(dir, path === "_gitignore" ? ".gitignore" : path);
    // JSON strings take the values escaped; everywhere else they're plain text.
    const fill = (k: string) => (path.endsWith(".json") ? JSON.stringify(values[k]).slice(1, -1) : values[k]);
    mkdirSync(dirname(out), { recursive: true });
    writeFileSync(out, FILLED.includes(path) ? text.replace(/\{\{(name|title|range)\}\}/g, (_, k: string) => fill(k)) : text);
  }
  return { dir, name: values.name, title: values.title };
}

/** The command that ran dmdoc, for the next steps: npm, pnpm, yarn or bun. */
export function manager(agent = process.env.npm_config_user_agent ?? ""): string {
  for (const m of ["pnpm", "yarn", "bun"]) if (agent.startsWith(m)) return m;
  return "npm";
}
