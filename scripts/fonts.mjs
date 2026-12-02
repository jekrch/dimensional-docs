/**
 * Copies the web fonts the built-in themes name into src/styles/fonts/,
 * Latin subsets from Fontsource (all SIL Open Font License). Run after
 * bumping a @fontsource package; the copies are committed, so a build
 * needs none of them. src/styles/fonts.css declares them.
 */
import { copyFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";

const require = createRequire(import.meta.url);
const out = join(dirname(new URL(import.meta.url).pathname), "../src/styles/fonts");
const FILES = {
  "@fontsource-variable/dm-sans": ["dm-sans-latin-opsz-normal.woff2", "dm-sans-latin-wght-italic.woff2"],
  "@fontsource/space-mono": ["space-mono-latin-400-normal.woff2"],
  "@fontsource-variable/jetbrains-mono": ["jetbrains-mono-latin-wght-normal.woff2"],
  "@fontsource/ibm-plex-sans": ["ibm-plex-sans-latin-400-normal.woff2", "ibm-plex-sans-latin-400-italic.woff2", "ibm-plex-sans-latin-600-normal.woff2"],
  "@fontsource/ibm-plex-sans-condensed": ["ibm-plex-sans-condensed-latin-600-normal.woff2"],
  "@fontsource/ibm-plex-mono": ["ibm-plex-mono-latin-400-normal.woff2"],
};
for (const [pkg, files] of Object.entries(FILES)) {
  const dir = join(dirname(require.resolve(`${pkg}/package.json`)), "files");
  for (const f of files) copyFileSync(join(dir, f), join(out, f));
}
