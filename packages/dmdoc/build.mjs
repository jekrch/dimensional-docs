/**
 * Fills this package from the library's build: dmdoc.mjs is dist/cli.js,
 * the CLI bundled into one Node file (run `tsup` first; `bun run
 * cli:package` at the repo root does both), with runtime.js, runtime-artifact.js,
 * styles.css, figures.css and prerender.js beside it, which `dmdoc html` uses to write a page.
 * None of them is committed; prepublishOnly rebuilds them.
 *
 * The package's version must match the library's, so the command means the
 * same thing under either name.
 */
import { chmodSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, "../..");
const json = (p) => JSON.parse(readFileSync(p, "utf8"));

const lib = json(join(root, "package.json"));
const pkg = json(join(here, "package.json"));
if (pkg.version !== lib.version) {
  console.error(`packages/dmdoc is ${pkg.version} but the library is ${lib.version}; set them the same.`);
  process.exit(1);
}
const cli = join(root, "dist/cli.js");
if (!existsSync(cli)) {
  console.error("No dist/cli.js; run `tsup` first (`bun run cli:package` does).");
  process.exit(1);
}
const out = join(here, "dmdoc.mjs");
writeFileSync(out, readFileSync(cli, "utf8"));
chmodSync(out, 0o755);
for (const f of ["runtime.js", "runtime-artifact.js", "styles.css", "figures.css", "prerender.js", "fonts.inline.css"]) writeFileSync(join(here, f), readFileSync(join(root, "dist", f), "utf8"));
console.log(`packages/dmdoc: wrote dmdoc.mjs for ${pkg.name}@${pkg.version}.`);
