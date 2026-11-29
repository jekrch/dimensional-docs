import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

// The action's script, run as GitHub runs it: env inputs, an event file,
// the summary and output files, in a repo with a base commit and a change.
const CHECK = join(import.meta.dirname, "check.mjs");
const DMDOC = join(import.meta.dirname, "..", "skill", "dimensional-docs", "dmdoc.mjs");

const RETRY_TS = `export function nextGap(gap: number) {
  return Math.min(gap * 2, 6 * 3600);
}
`;
const SRC = `---
dimensional: 0.5
layers: explain
---

# Webhooks

Guide · Layers: overview · explanation · reference

## Failed deliveries retry for up to a day

A failed delivery is retried after 30 seconds, then after twice as long each time.

::: explanation
Doubling the gap keeps a receiver that is down from being flooded.
:::

::: reference
| Setting | Value |
|---|---|
| First retry | 30 seconds |
| Gives up | 24 hours |
:::

::: code src/retry.ts#nextGap
:::
`;

describe("the GitHub Action", () => {
  const dir = mkdtempSync(join(tmpdir(), "dmdoc-action-"));
  const repo = join(dir, "repo");
  afterAll(() => rmSync(dir, { recursive: true, force: true }));
  const git = (...args: string[]) => execFileSync("git", args, { cwd: repo, encoding: "utf8", stdio: "pipe" }).trim();
  let baseSha = "";

  beforeAll(() => {
    mkdirSync(join(repo, "src"), { recursive: true });
    mkdirSync(join(repo, "docs"));
    git("init", "-q", "-b", "main");
    git("config", "user.email", "test@example.com");
    git("config", "user.name", "test");
    writeFileSync(join(repo, "src/retry.ts"), RETRY_TS);
    writeFileSync(join(repo, "docs/webhooks.src.md"), SRC);
    execFileSync(process.execPath, [DMDOC, "format", "docs/webhooks.src.md", "-o", "docs/webhooks.md"], { cwd: repo });
    rmSync(join(repo, "docs/webhooks.src.md"));
    writeFileSync(join(repo, "README.md"), "# Not a dimensional doc\n");
    git("add", ".");
    git("commit", "-q", "-m", "base");
    baseSha = git("rev-parse", "HEAD");
  });

  const action = (inputs: Record<string, string> = {}, event: object = { pull_request: { number: 3, base: { sha: baseSha } } }) => {
    const summary = join(dir, "summary.md");
    const output = join(dir, "output.txt");
    const eventPath = join(dir, "event.json");
    rmSync(summary, { force: true });
    rmSync(output, { force: true });
    writeFileSync(eventPath, JSON.stringify(event));
    const env: Record<string, string> = { PATH: process.env.PATH ?? "", HOME: process.env.HOME ?? "", GITHUB_WORKSPACE: repo, GITHUB_EVENT_PATH: eventPath, GITHUB_STEP_SUMMARY: summary, GITHUB_OUTPUT: output };
    for (const [k, v] of Object.entries(inputs)) env[`INPUT_${k.toUpperCase()}`] = v;
    const r = spawnSync(process.execPath, [CHECK], { cwd: repo, env, encoding: "utf8" });
    const outputs = Object.fromEntries(
      (existsSync(output) ? readFileSync(output, "utf8") : "")
        .split("\n")
        .filter(Boolean)
        .map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1)]),
    );
    return { code: r.status, stdout: r.stdout, summary: existsSync(summary) ? readFileSync(summary, "utf8") : "", outputs };
  };

  it("passes a clean repo, finding only the dimensional documents", () => {
    const r = action();
    expect(r.code).toBe(0);
    expect(r.stdout).toBe("");
    expect(r.summary).toContain("1 document checked: clean.");
    expect(r.outputs).toEqual({ errors: "0", warnings: "0", refreshed: "" });
  });

  it("fails on a stale snippet with its diff, and annotates drift", () => {
    writeFileSync(join(repo, "src/retry.ts"), RETRY_TS.replace("6 * 3600", "12 * 3600"));
    const doc = join(repo, "docs/webhooks.md");
    writeFileSync(doc, readFileSync(doc, "utf8").replace("| Gives up | 24 hours |", "| Gives up | 48 hours |"));
    git("commit", "-q", "-am", "change");
    const r = action();
    expect(r.code).toBe(1);
    expect(r.stdout).toMatch(/^::error file=docs\/webhooks.md,line=\d+,title=dmdoc stale-snippet::The snippet from src\/retry.ts#nextGap/m);
    expect(r.stdout).toMatch(new RegExp(`^::warning file=docs/webhooks.md,line=10,title=dmdoc first-layer-stale::The Reference layer now says 48 where it said 24 since ${baseSha.slice(0, 7)}`, "m"));
    expect(r.summary).toContain("-  return Math.min(gap * 2, 6 * 3600);\n+  return Math.min(gap * 2, 12 * 3600);");
    expect(r.outputs).toEqual({ errors: "1", warnings: "1", refreshed: "" });
  });

  it("drift: fail turns warnings into errors; off skips them", () => {
    const fail = action({ refresh: "off", drift: "fail" });
    expect(fail.code).toBe(1);
    expect(fail.stdout).toMatch(/^::error file=docs\/webhooks.md,line=10,title=dmdoc first-layer-stale/m);
    // lint still sees the stale snippet when refresh is off, as a warning.
    const off = action({ refresh: "off", drift: "off" });
    expect(off.code).toBe(0);
    expect(off.stdout).toMatch(/title=dmdoc stale-snippet/);
    expect(off.outputs.warnings).toBe("1");
  });

  it("refresh: write rewrites the snippets and names the files", () => {
    const r = action({ refresh: "write", drift: "off" });
    expect(r.code).toBe(0);
    expect(r.outputs.refreshed).toBe("docs/webhooks.md");
    expect(readFileSync(join(repo, "docs/webhooks.md"), "utf8")).toContain("12 * 3600");
    git("checkout", "--", "docs/webhooks.md");
  });

  it("takes named files as pathspecs, and says so when there's nothing to check", () => {
    expect(action({ files: "docs/*.md", drift: "off", refresh: "off" }).code).toBe(0);
    const none = action({ files: "nothing/*.md" });
    expect(none.code).toBe(1);
    expect(none.stdout).toContain("No such file");
  });

  it("skips drift with a notice when the base commit isn't there", () => {
    const r = action({ refresh: "off" }, { pull_request: { number: 3, base: { sha: "f".repeat(40) } } });
    expect(r.stdout).toContain("::notice title=dmdoc::No base commit to compare against");
    expect(r.code).toBe(0);
  });

  it("rejects an input it doesn't know", () => {
    const r = action({ drift: "loud" });
    expect(r.code).toBe(1);
    expect(r.stdout).toContain('The drift input takes warn, fail, off, not "loud".');
  });
});
