// Fails when a built file's gzipped size passes its budget in package.json
// ("sizeBudget": { "<file>": <bytes> }). A file is weighed with the chunks it
// imports (the build shares code between entries), since a consumer loads
// them all. Run after `bun run build`.
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { gzipSync } from "node:zlib";

const root = new URL("..", import.meta.url).pathname;
const pkg = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
const budgets = pkg.sizeBudget ?? {};
const kb = (n) => `${(n / 1024).toFixed(1)} KB`;

/** The file and every relative module it imports, each once. */
function withImports(file, seen = new Set()) {
  if (seen.has(file)) return seen;
  seen.add(file);
  if (!file.endsWith(".js")) return seen;
  const src = readFileSync(file, "utf8");
  for (const m of src.matchAll(/(?:import|export)\s*(?:[^"';]*?from\s*)?["'](\.\.?\/[^"']+\.js)["']/g)) withImports(join(dirname(file), m[1]), seen);
  return seen;
}

let over = false;
for (const [file, budget] of Object.entries(budgets)) {
  let gz;
  let parts;
  try {
    parts = [...withImports(join(root, file))];
    gz = gzipSync(Buffer.concat(parts.map((p) => readFileSync(p))), { level: 9 }).length;
  } catch {
    console.error(`${file}: missing, run the build first`);
    over = true;
    continue;
  }
  const ok = gz <= budget;
  if (!ok) over = true;
  const with_ = parts.length > 1 ? ` (with ${parts.length - 1} chunk${parts.length > 2 ? "s" : ""})` : "";
  console.log(`${ok ? "ok  " : "OVER"} ${file.padEnd(18)} ${kb(gz).padStart(8)} gz of ${kb(budget)}${with_}`);
}
if (over) {
  console.error("\nOver budget. If the growth is meant, raise sizeBudget in package.json in the same change.");
  process.exit(1);
}
