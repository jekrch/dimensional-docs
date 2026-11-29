/*
 * Opening a Markdown file from GitHub, and the files its code bindings
 * quote from the same repo and ref, so `dd:code` and `::: code` resolve as
 * they would in CI. Public repos only: raw.githubusercontent.com serves
 * them to any origin.
 */

export interface GitHubFile {
  owner: string;
  repo: string;
  ref: string;
  path: string;
}

const RAW = "https://raw.githubusercontent.com";

/** A github.com blob link, or a raw.githubusercontent.com one. */
export function parseGitHubUrl(input: string): GitHubFile | null {
  let u: URL;
  try {
    u = new URL(input.trim());
  } catch {
    return null;
  }
  const parts = u.pathname.split("/").filter(Boolean).map(decodeURIComponent);
  if (u.hostname === "github.com" && parts.length >= 5 && (parts[2] === "blob" || parts[2] === "raw")) {
    return { owner: parts[0], repo: parts[1], ref: parts[3], path: parts.slice(4).join("/") };
  }
  if (u.hostname === "raw.githubusercontent.com" && parts.length >= 4) {
    // Branch names with slashes are ambiguous here; the first segment is the usual case.
    const refs = parts[2] === "refs" && (parts[3] === "heads" || parts[3] === "tags") ? 3 : 1;
    return { owner: parts[0], repo: parts[1], ref: parts.slice(2, 2 + refs).join("/"), path: parts.slice(2 + refs).join("/") };
  }
  return null;
}

function rawUrl(f: GitHubFile): string {
  return `${RAW}/${[f.owner, f.repo, f.ref, ...f.path.split("/")].map(encodeURIComponent).join("/")}`;
}

async function fetchText(url: string): Promise<string | null> {
  const r = await fetch(url);
  if (r.status === 404) return null;
  if (!r.ok) throw new Error(`GitHub answered ${r.status}.`);
  return r.text();
}

const BINDING = /<!--\s*dd:code\s+([^\s#]+)[^>]*-->|^\s*(?:>\s*)*:{3,}\s*code\s+([^\s#]+)/gm;
/** At most this many quoted files are fetched, so a big document can't fire off hundreds of requests. */
const MAX_QUOTED = 24;

export interface Opened {
  text: string;
  /** Repo-relative path → its text, for every quoted file found. */
  files: Record<string, string>;
  /** The quoted paths that weren't there. */
  missing: string[];
  name: string;
}

export async function openFromGitHub(f: GitHubFile): Promise<Opened> {
  const text = await fetchText(rawUrl(f));
  if (text === null) throw new Error(`There's no ${f.path} at ${f.owner}/${f.repo}@${f.ref}, or the repo is private.`);
  const paths = new Set<string>();
  for (const m of text.matchAll(BINDING)) paths.add(m[1] ?? m[2]);
  const wanted = [...paths].slice(0, MAX_QUOTED);
  const got = await Promise.all(wanted.map(async (path) => [path, await fetchText(rawUrl({ ...f, path })).catch(() => null)] as const));
  const files: Record<string, string> = {};
  const missing: string[] = [];
  for (const [path, body] of got) {
    if (body === null) missing.push(path);
    else files[path] = body;
  }
  return { text, files, missing, name: f.path.split("/").pop() ?? "doc.md" };
}
