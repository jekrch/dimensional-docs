import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { run, snippetDiff } from "../cli/main";
import { driftDimensional, formatDimensional, type SourceReader } from "./index";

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

## Receivers sign every request

Each request carries an HMAC of its body.

::: explanation
The receiver recomputes it with the shared secret.
:::
`;

const reader = (files: Record<string, string>): SourceReader => (p) => files[p] ?? null;
const publish = (src: string, code = RETRY_TS) => formatDimensional(src, { read: reader({ "src/retry.ts": code }) }).text;
const rules = (ds: { rule: string }[]) => ds.map((d) => d.rule);

describe("driftDimensional", () => {
  const before = publish(SRC);

  it("finds nothing when nothing changed, or there's no older version", () => {
    expect(driftDimensional(before, before)).toEqual([]);
    expect(driftDimensional(null, before)).toEqual([]);
  });

  it("flags a new number in a deeper layer under an unchanged first layer, and not a rewording", () => {
    const reworded = publish(SRC.replace("keeps a receiver that is down from being flooded", "spreads retries out over an outage"));
    expect(driftDimensional(before, reworded)).toEqual([]);
    const after = publish(SRC.replace("| Gives up | 24 hours |", "| Gives up | 48 hours |"));
    const ds = driftDimensional(before, after, { base: "main" });
    expect(rules(ds)).toEqual(["first-layer-stale"]);
    expect(ds[0].message).toBe("The Reference layer now says 48 where it said 24 since main, and the first layer didn't change. Check that it still holds.");
    expect(ds[0].section).toBe("failed-deliveries-retry-for-up-to-a-day");
    // Detail only taken out isn't flagged.
    expect(driftDimensional(before, publish(SRC.replace("| Gives up | 24 hours |\n", "")))).toEqual([]);
  });

  it("leaves it alone when the first layer changed too", () => {
    const after = publish(SRC.replace("| Gives up | 24 hours |", "| Gives up | 48 hours |").replace("twice as long each time", "twice as long each time, for two days"));
    expect(driftDimensional(before, after)).toEqual([]);
  });

  it("flags a renamed `name` one layer missed, and not one that moved between layers", () => {
    const named = SRC.replace("Doubling the gap", "`nextGap` doubles the gap, which").replace("| Gives up | 24 hours |", "| Gives up | 24 hours |\n| Function | `nextGap` |");
    const renamed = named.replace("`nextGap` doubles", "`backoff` doubles");
    const ds = driftDimensional(publish(named), publish(renamed));
    expect(rules(ds)).toEqual(["fact-drift"]);
    expect(ds[0].message).toContain("no longer says `nextGap`, and the Reference layer still does");
    const moved = SRC.replace("Doubling the gap", "`nextGap` doubles the gap, which");
    const movedOn = SRC.replace("| Gives up | 24 hours |", "| Gives up | 24 hours |\n| Function | `nextGap` |");
    expect(rules(driftDimensional(publish(moved), publish(movedOn)))).not.toContain("fact-drift");
    // Cut from one layer, not replaced: detail trimmed, not a value changed.
    const cut = named.replace("`nextGap` doubles the gap, which", "Doubling the gap");
    expect(rules(driftDimensional(publish(named), publish(cut)))).not.toContain("fact-drift");
  });

  it("flags a number one layer dropped and another still states", () => {
    const after = publish(SRC.replace("retried after 30 seconds", "retried after 60 seconds"));
    const ds = driftDimensional(before, after);
    expect(rules(ds)).toEqual(["fact-drift"]);
    expect(ds[0].message).toBe("The Overview layer no longer says 30, and the Reference layer still does. Check which is right.");
  });

  it("doesn't count a number every layer dropped", () => {
    const after = publish(SRC.replace("retried after 30 seconds", "retried after 60 seconds").replace("| First retry | 30 seconds |", "| First retry | 60 seconds |"));
    expect(driftDimensional(before, after)).toEqual([]);
  });

  it("flags quoted code that changed under unchanged prose, and not once the prose moves", () => {
    const after = publish(SRC, RETRY_TS.replace("6 * 3600", "12 * 3600"));
    expect(after).not.toBe(before);
    const ds = driftDimensional(before, after, { changed: ["src/retry.ts"] });
    expect(rules(ds)).toEqual(["code-drift"]);
    expect(ds[0].message).toContain("`src/retry.ts` changed");
    // The authoring form names the file on the facet's fence.
    expect(rules(driftDimensional(SRC, SRC, { changed: ["src/retry.ts"] }))).toEqual(["code-drift"]);
    const reviewed = publish(SRC.replace("| Gives up | 24 hours |", "| Gives up | 24 hours |\n| Longest gap | 12 hours |"), RETRY_TS.replace("6 * 3600", "12 * 3600"));
    // Reviewed: no code-drift, though the Reference's new number under an unchanged first layer still asks for a look.
    expect(rules(driftDimensional(before, reviewed, { changed: ["src/retry.ts"] }))).toEqual(["first-layer-stale"]);
  });

  it("ignores files no section quotes, new sections and renamed ones", () => {
    expect(driftDimensional(before, before, { changed: ["src/other.ts"] })).toEqual([]);
    const added = publish(SRC + "\n## Events are kept a week\n\nThen deleted.\n");
    expect(driftDimensional(before, added)).toEqual([]);
    const renamed = publish(SRC.replace("## Receivers sign every request", "## Every request is signed").replace("with the shared secret", "with its copy of the secret"));
    expect(driftDimensional(before, renamed)).toEqual([]);
  });

  it("reads the older form's level codes as the same layers", () => {
    const legacy = SRC.replace("Guide · Layers: overview · explanation · reference", "Guide · Levels: L1 overview · L2 explanation · L3 reference")
      .replace("::: explanation", "::: L2")
      .replace("::: reference", "::: L3");
    const edited = legacy.replace("| Gives up | 24 hours |", "| Gives up | 48 hours |");
    expect(rules(driftDimensional(legacy, edited))).toEqual(["first-layer-stale"]);
  });
});

describe("snippetDiff", () => {
  it("keeps two lines of context each side and marks what changed", () => {
    const a = ["```ts", "a", "b", "c", "d", "e", "```"];
    const b = ["```ts", "a", "b", "C", "d", "e", "```"];
    expect(snippetDiff(a, b)).toBe("    …\n    a\n    b\n  - c\n  + C\n    d\n    e\n    …\n");
  });
});

describe("dmdoc drift", () => {
  const dir = mkdtempSync(join(tmpdir(), "dmdoc-drift-"));
  afterAll(() => rmSync(dir, { recursive: true, force: true }));
  const git = (...args: string[]) => execFileSync("git", args, { cwd: dir, stdio: "pipe" });
  const cli = (args: string[]) => {
    let out = "";
    let err = "";
    const code = run(args, { out: (s) => (out += s), err: (s) => (err += s), cwd: dir });
    return { code, out, err };
  };

  git("init", "-q", "-b", "main");
  git("config", "user.email", "test@example.com");
  git("config", "user.name", "test");
  mkdirSync(join(dir, "src"));
  mkdirSync(join(dir, "docs"));
  writeFileSync(join(dir, "src/retry.ts"), RETRY_TS);
  writeFileSync(join(dir, "docs/webhooks.md"), publish(SRC));
  git("add", ".");
  git("commit", "-q", "-m", "base");

  it("is quiet when nothing changed", () => {
    expect(cli(["drift", "docs/webhooks.md"])).toEqual({ code: 0, out: "", err: "" });
  });

  it("reads the older version and the changed files from git", () => {
    writeFileSync(join(dir, "src/retry.ts"), RETRY_TS.replace("6 * 3600", "12 * 3600"));
    const r = cli(["drift", "docs/webhooks.md", "--since", "main"]);
    expect(r.code).toBe(0);
    expect(r.out).toContain("docs/webhooks.md:10  warning  `src/retry.ts` changed since main");
    expect(r.out).toContain("1 warning since main");
    expect(cli(["drift", "docs/webhooks.md", "--strict"]).code).toBe(1);
  });

  it("writes GitHub annotations and JSON", () => {
    const gh = cli(["drift", "docs/webhooks.md", "--format", "github"]).out;
    expect(gh).toMatch(/^::warning file=docs\/webhooks.md,line=10,title=dmdoc code-drift::`src\/retry.ts` changed since HEAD/);
    const json = JSON.parse(cli(["drift", "docs/webhooks.md", "--json"]).out);
    expect(json["docs/webhooks.md"][0].rule).toBe("code-drift");
  });

  it("refuses a ref that isn't a commit", () => {
    const r = cli(["drift", "docs/webhooks.md", "--since", "nope"]);
    expect(r.code).toBe(2);
    expect(r.err).toContain('"nope" isn\'t a commit');
  });

  it("refresh --check --diff shows the stale snippet", () => {
    const r = cli(["refresh", "docs/webhooks.md", "--check", "--diff"]);
    expect(r.code).toBe(1);
    expect(r.out).toContain("stale  src/retry.ts#nextGap");
    expect(r.out).toContain("  - ");
    expect(r.out).toContain("  + ");
    expect(cli(["refresh", "docs/webhooks.md", "--check", "--format", "github"]).out).toMatch(/^::error file=docs\/webhooks.md,line=\d+,title=dmdoc stale-snippet::/);
  });
});
