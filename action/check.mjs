// The GitHub Action's one step: runs dmdoc lint, refresh --check and drift
// over a repo's dimensional documents, annotates the lines, writes the job
// summary, and optionally keeps one pull request comment up to date.
//
// Node 20, no dependencies. It runs the CLI bundle committed beside the
// writing skill (skill/dimensional-docs/dmdoc.mjs), which CI keeps in step
// with the source, so the action needs no install.

import { execFileSync, spawnSync } from "node:child_process";
import { appendFileSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const env = process.env;
const DMDOC = env.DMDOC ?? join(here, "..", "skill", "dimensional-docs", "dmdoc.mjs");
const cwd = env.GITHUB_WORKSPACE ?? process.cwd();
const MARK = "<!-- dmdoc-check -->";

const input = (name, fallback = "") => (env[`INPUT_${name}`] ?? "").trim() || fallback;
const choice = (name, ok, fallback) => {
  const v = input(name, fallback).toLowerCase();
  if (!ok.includes(v)) fail(`The ${name.toLowerCase()} input takes ${ok.join(", ")}, not "${v}".`);
  return v;
};

function fail(message) {
  console.log(`::error title=dmdoc::${data(message)}`);
  process.exit(1);
}

const data = (s) => String(s).replace(/%/g, "%25").replace(/\r/g, "%0D").replace(/\n/g, "%0A");
const prop = (s) => data(s).replace(/:/g, "%3A").replace(/,/g, "%2C");

function git(...args) {
  return execFileSync("git", args, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], maxBuffer: 64 * 1024 * 1024 });
}

function dmdoc(args) {
  const r = spawnSync(process.execPath, [DMDOC, ...args, "--json"], { cwd, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
  // 0 clean, 1 found something; anything else is the tool failing.
  if (r.status !== 0 && r.status !== 1) fail(`dmdoc ${args[0]} failed: ${(r.stderr || r.stdout).trim()}`);
  try {
    return JSON.parse(r.stdout || "{}");
  } catch {
    fail(`dmdoc ${args[0]} printed no JSON: ${(r.stderr || r.stdout).trim()}`);
  }
}

/** Whether a Markdown file's front matter says it's a dimensional document. */
function isDimensional(f) {
  try {
    return /^---\r?\n(?:(?!---)[^\n]*\n)*?dimensional:/.test(readFileSync(resolve(cwd, f), "utf8").slice(0, 2000));
  } catch {
    return false; // deleted in the work tree
  }
}

/**
 * The documents to check: tracked Markdown that's dimensional, from the
 * named pathspecs (`docs`, `docs/**\/*.md`) or the whole repo, plus any
 * collection manifests (.json) named. A name that matches nothing is kept,
 * so dmdoc says it's missing.
 */
function files() {
  const named = input("FILES").split(/\s+/).filter(Boolean);
  const tracked = git("ls-files", "-z", "--", ...(named.length ? named : ["*.md"])).split("\0").filter(Boolean);
  const picked = tracked.filter((f) => (/\.md$/i.test(f) && isDimensional(f)) || (named.length && /\.json$/i.test(f) && named.includes(f)));
  return picked.length || !named.length ? picked : named;
}

function event() {
  try {
    return env.GITHUB_EVENT_PATH ? JSON.parse(readFileSync(env.GITHUB_EVENT_PATH, "utf8")) : {};
  } catch {
    return {};
  }
}

function hasCommit(ref) {
  try {
    git("rev-parse", "--verify", "--quiet", `${ref}^{commit}`);
    return true;
  } catch {
    return false;
  }
}

/** The commit to compare against, fetched if the checkout was shallow; null when there isn't one. */
function base(ev) {
  const named = input("SINCE");
  const sha = named || ev.pull_request?.base?.sha || (ev.before && !/^0+$/.test(ev.before) ? ev.before : "") || "HEAD~1";
  if (hasCommit(sha)) return shortRef(sha);
  try {
    git("fetch", "--no-tags", "--depth=1", "origin", sha);
  } catch {
    /* not on the remote, or no remote */
  }
  return hasCommit(sha) ? shortRef(sha) : null;
}

/** A full commit id as git abbreviates it, for messages; any other ref as it is. */
function shortRef(ref) {
  if (!/^[0-9a-f]{40}$/.test(ref)) return ref;
  try {
    return git("rev-parse", "--short", ref).trim();
  } catch {
    return ref.slice(0, 7);
  }
}

const annotate = (file, d) => console.log(`::${d.severity} file=${prop(file)}${d.line > 0 ? `,line=${d.line}` : ""},title=${prop(`dmdoc ${d.rule}`)}::${data(d.message)}`);

function fenced(lines) {
  const body = lines.join("\n");
  const ticks = "`".repeat(Math.max(3, ...[...body.matchAll(/`+/g)].map((m) => m[0].length + 1)));
  return `${ticks}diff\n${body}\n${ticks}`;
}

function snippetDiff(before = [], after = []) {
  // Same shape as dmdoc refresh --check --diff, in unified-diff marks.
  let head = 0;
  while (head < before.length && head < after.length && before[head] === after[head]) head++;
  let tail = 0;
  while (tail < before.length - head && tail < after.length - head && before[before.length - 1 - tail] === after[after.length - 1 - tail]) tail++;
  return [
    ...before.slice(Math.max(0, head - 2), head).map((l) => ` ${l}`),
    ...before.slice(head, before.length - tail).map((l) => `-${l}`),
    ...after.slice(head, after.length - tail).map((l) => `+${l}`),
    ...before.slice(before.length - tail, before.length - tail + 2).map((l) => ` ${l}`),
  ];
}

async function comment(ev, body, clean) {
  const pr = ev.pull_request?.number;
  const repo = env.GITHUB_REPOSITORY;
  const token = input("TOKEN");
  if (!pr || !repo || !token) return;
  const api = env.GITHUB_API_URL ?? "https://api.github.com";
  const headers = { authorization: `Bearer ${token}`, accept: "application/vnd.github+json", "content-type": "application/json", "user-agent": "dmdoc-check" };
  const call = async (method, path, json) => {
    const r = await fetch(`${api}${path}`, { method, headers, body: json ? JSON.stringify(json) : undefined });
    if (!r.ok) console.log(`::warning title=dmdoc::Couldn't ${method} the pull request comment (${r.status}). Does the job have pull-requests: write?`);
    return r.ok && r.status !== 204 ? r.json() : null;
  };
  let mine = null;
  for (let page = 1; page < 20 && !mine; page++) {
    const list = await call("GET", `/repos/${repo}/issues/${pr}/comments?per_page=100&page=${page}`);
    if (!list?.length) break;
    mine = list.find((c) => c.body?.includes(MARK)) ?? null;
  }
  if (clean) {
    if (mine) await call("DELETE", `/repos/${repo}/issues/comments/${mine.id}`);
  } else if (mine) await call("PATCH", `/repos/${repo}/issues/comments/${mine.id}`, { body });
  else await call("POST", `/repos/${repo}/issues/${pr}/comments`, { body });
}

async function main() {
  const lint = choice("LINT", ["true", "false"], "true") === "true";
  const refresh = choice("REFRESH", ["check", "write", "off"], "check");
  const driftMode = choice("DRIFT", ["warn", "fail", "off"], "warn");
  const root = input("ROOT", ".");
  const ev = event();
  const docs = files();
  const out = (k, v) => env.GITHUB_OUTPUT && appendFileSync(env.GITHUB_OUTPUT, `${k}=${v}\n`);

  if (!docs.length) {
    console.log("No dimensional documents found (no tracked .md with `dimensional:` in its front matter).");
    out("errors", 0);
    out("warnings", 0);
    out("refreshed", "");
    return;
  }
  const mdDocs = docs.filter((f) => /\.md$/i.test(f));
  const report = { lint: [], stale: [], drift: [] };
  let errors = 0;
  let warnings = 0;

  if (lint) {
    // A manifest's lint covers its pages, which may be named too: report each finding once.
    const seen = new Set();
    for (const [file, ds] of Object.entries(dmdoc(["lint", ...docs, "--root", root]))) {
      for (const d of ds) {
        const key = `${file}:${d.line}:${d.rule}:${d.message}`;
        if (seen.has(key)) continue;
        seen.add(key);
        // The refresh step reports a stale snippet, with its diff.
        if (d.rule === "stale-snippet" && refresh !== "off") continue;
        annotate(file, d);
        report.lint.push({ file, ...d });
        if (d.severity === "error") errors++;
        else warnings++;
      }
    }
  }

  const refreshed = [];
  if (refresh !== "off" && mdDocs.length) {
    const r = dmdoc(["refresh", ...mdDocs, "--root", root, ...(refresh === "check" ? ["--check"] : [])]);
    for (const [file, { bindings, diagnostics }] of Object.entries(r)) {
      // A binding that can't be read is lint's to report.
      if (!lint) for (const d of diagnostics) {
        annotate(file, d);
        report.lint.push({ file, ...d });
        errors++;
      }
      const updated = bindings.filter((b) => b.status === "updated");
      if (refresh === "write") {
        if (updated.length) refreshed.push(file);
        continue;
      }
      for (const b of updated) {
        annotate(file, { severity: "error", rule: "stale-snippet", line: b.line, message: `The snippet from ${b.ref} no longer matches the code. Run dmdoc refresh ${file}.` });
        report.stale.push({ file, ...b });
        errors++;
      }
    }
  }

  let since = null;
  if (driftMode !== "off" && mdDocs.length) {
    since = base(ev);
    if (!since) console.log("::notice title=dmdoc::No base commit to compare against, so drift wasn't checked. Check out with fetch-depth: 0, or set the since input.");
    else {
      for (const [file, ds] of Object.entries(dmdoc(["drift", ...mdDocs, "--since", since, "--root", root]))) {
        for (const d of ds) {
          annotate(file, driftMode === "fail" ? { ...d, severity: "error" } : d);
          report.drift.push({ file, ...d });
          if (driftMode === "fail") errors++;
          else warnings++;
        }
      }
    }
  }

  // The report, for the job summary and the comment.
  const n = (k, word) => `${k} ${word}${k === 1 ? "" : "s"}`;
  const lines = [MARK, "### Dimensional docs", ""];
  lines.push(errors || warnings ? `${n(errors, "error")}, ${n(warnings, "warning")} in ${n(docs.length, "document")}.` : `${n(docs.length, "document")} checked: clean.`);
  if (refreshed.length) lines.push("", `Snippets rewritten in ${refreshed.map((f) => `\`${f}\``).join(", ")}.`);
  if (report.lint.length) {
    lines.push("", "#### Lint", "", "| File | Line | | Rule | |", "|---|---|---|---|---|");
    for (const d of report.lint) lines.push(`| \`${d.file}\` | ${d.line} | ${d.severity} | \`${d.rule}\` | ${d.message.replace(/\|/g, "\\|")} |`);
  }
  if (report.stale.length) {
    lines.push("", "#### Snippets that no longer match the code", "", "Run `dmdoc refresh <file>` and check that the prose around each one still holds.");
    for (const b of report.stale) lines.push("", `\`${b.file}\` line ${b.line}, from \`${b.ref}\`:`, "", fenced(snippetDiff(b.before, b.after)));
  }
  if (report.drift.length) {
    lines.push("", `#### Layers to check, since ${since}`, "", "Heuristics: each names something changed in one place that another may need to follow.", "", "| File | Line | Check | |", "|---|---|---|---|");
    for (const d of report.drift) lines.push(`| \`${d.file}\` | ${d.line} | \`${d.rule}\` | ${d.message.replace(/\|/g, "\\|")} |`);
  }
  const body = lines.join("\n") + "\n";
  if (env.GITHUB_STEP_SUMMARY) appendFileSync(env.GITHUB_STEP_SUMMARY, body.replace(MARK + "\n", ""));
  else console.log(body);

  out("errors", errors);
  out("warnings", warnings);
  out("refreshed", refreshed.join(" "));
  if (input("COMMENT", "false") === "true") await comment(ev, body, !errors && !warnings);
  if (errors) process.exitCode = 1;
}

await main();
