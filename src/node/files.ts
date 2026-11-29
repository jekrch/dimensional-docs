import { existsSync, readFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import type { SourceReader } from "../tools/extract";

/**
 * The repo a document's code bindings are read against: `root` if given
 * (relative to `cwd`), else the nearest directory above `file` with a
 * `.git`, else `cwd`.
 */
export function repoRoot(file: string, root: string | undefined, cwd: string): string {
  if (root) return resolve(cwd, root);
  for (let dir = dirname(resolve(cwd, file)); ; dir = dirname(dir)) {
    if (existsSync(join(dir, ".git"))) return dir;
    if (dirname(dir) === dir) return cwd;
  }
}

/** Reads repo-relative paths under `root`, and nothing outside it. */
export function fileReader(root: string, onRead?: (absolute: string) => void): SourceReader {
  return (path) => {
    const full = resolve(root, path);
    // A binding names a file in the repo, never one outside it.
    if (relative(root, full).startsWith("..")) return null;
    onRead?.(full);
    return existsSync(full) ? readFileSync(full, "utf8") : null;
  };
}
