import { execFileSync } from "node:child_process";
import { dirname, relative, resolve, sep } from "node:path";

function git(cwd: string, args: string[]): string {
  return execFileSync("git", args, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], maxBuffer: 64 * 1024 * 1024 });
}

const slash = (p: string) => p.split(sep).join("/");

/** The work tree `path` is in; throws outside one. */
export function gitTop(path: string): string {
  try {
    return git(dirname(path), ["rev-parse", "--show-toplevel"]).trim();
  } catch {
    throw new Error(`${path} isn't in a git work tree.`);
  }
}

/** Throws unless `ref` names a commit. */
export function checkRef(top: string, ref: string): void {
  try {
    git(top, ["rev-parse", "--verify", "--quiet", `${ref}^{commit}`]);
  } catch {
    throw new Error(`"${ref}" isn't a commit here. In CI, check out with fetch-depth: 0, or fetch the base first.`);
  }
}

/** A file as it was at `ref`; null if it didn't exist there. */
export function showAt(top: string, ref: string, absolute: string): string | null {
  try {
    return git(top, ["show", `${ref}:${slash(relative(top, absolute))}`]);
  } catch {
    return null;
  }
}

/**
 * The files that differ between `ref` and the work tree (committed or not),
 * as absolute paths.
 */
export function changedSince(top: string, ref: string): string[] {
  return git(top, ["diff", "--name-only", "-z", ref])
    .split("\0")
    .filter(Boolean)
    .map((p) => resolve(top, p));
}
