// A miniature of three things Flux does: a Kustomization's apply and prune,
// the order dependsOn gives a set of Kustomizations, and an ImagePolicy
// choosing a tag. The example's code facets quote it and its figures run it.

/** A Kubernetes object, cut down to a kind, a name and flat fields. */
export interface Obj {
  kind: string;
  name: string;
  fields: Record<string, string>;
}

/** What the cluster holds for one object, and which fields Flux owns. */
export interface Live {
  obj: Obj;
  /** Fields whose field manager is Flux. The rest belong to someone else. */
  owned: Set<string>;
}

/** `Kind/name`, the miniature's stand-in for Flux's inventory entries. */
export const objKey = (o: Pick<Obj, "kind" | "name">) => `${o.kind}/${o.name}`;

// --- apply and prune ------------------------------------------------------

export interface Kustomization {
  prune: boolean;
  /** Every object the last apply wrote, as Flux keeps in `.status.inventory`. */
  inventory: string[];
}

export type Change = "created" | "configured" | "unchanged" | "pruned";

/**
 * One server-side apply of one object. Flux takes back every field its
 * manifest sets, drops the fields it set last time and no longer does, and
 * leaves alone the fields other managers own.
 */
export function apply(cluster: Map<string, Live>, want: Obj): Change {
  const key = objKey(want);
  const live = cluster.get(key);
  if (!live) {
    cluster.set(key, { obj: structuredClone(want), owned: new Set(Object.keys(want.fields)) });
    return "created";
  }
  const before = JSON.stringify(live.obj.fields);
  for (const f of live.owned) if (!(f in want.fields)) delete live.obj.fields[f];
  Object.assign(live.obj.fields, want.fields);
  live.owned = new Set(Object.keys(want.fields));
  return JSON.stringify(live.obj.fields) === before ? "unchanged" : "configured";
}

/**
 * One reconciliation: apply everything the source holds, then, with `prune`
 * on, delete what the last inventory listed and the source no longer does.
 * Objects Flux never applied are never touched.
 */
export function reconcile(ks: Kustomization, cluster: Map<string, Live>, source: Obj[]) {
  const changes = new Map<string, Change>();
  for (const want of source) changes.set(objKey(want), apply(cluster, want));
  const now = source.map(objKey);
  if (ks.prune) {
    for (const key of ks.inventory) {
      if (now.includes(key) || !cluster.has(key)) continue;
      cluster.delete(key);
      changes.set(key, "pruned");
    }
  }
  ks.inventory = now;
  return changes;
}

// --- dependsOn ------------------------------------------------------------

export interface Node {
  name: string;
  dependsOn: string[];
}

export type Phase = { state: "ready"; wave: number } | { state: "failed"; wave: number } | { state: "waiting"; on: string };

/**
 * Which Kustomizations come up, and in what order. A Kustomization starts
 * only once everything it depends on is ready; one that fails its health
 * checks holds back everything downstream of it.
 */
export function rollout(nodes: Node[], failing: Set<string>): Map<string, Phase> {
  const phase = new Map<string, Phase>();
  for (let wave = 1, moved = true; moved; wave++) {
    moved = false;
    const started: string[] = [];
    for (const n of nodes) {
      if (phase.has(n.name)) continue;
      if (!n.dependsOn.every((d) => phase.get(d)?.state === "ready")) continue;
      started.push(n.name);
    }
    for (const name of started) {
      phase.set(name, { state: failing.has(name) ? "failed" : "ready", wave });
      moved = true;
    }
  }
  for (const n of nodes) {
    if (phase.has(n.name)) continue;
    const on = n.dependsOn.find((d) => phase.get(d)?.state !== "ready")!;
    phase.set(n.name, { state: "waiting", on });
  }
  return phase;
}

// --- image policies -------------------------------------------------------

export interface SemVer {
  major: number;
  minor: number;
  patch: number;
  pre: string[];
}

export function parseSemver(tag: string): SemVer | null {
  const m = /^v?(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?(?:\+[0-9A-Za-z.-]+)?$/.exec(tag);
  if (!m) return null;
  return { major: +m[1], minor: +m[2], patch: +m[3], pre: m[4] ? m[4].split(".") : [] };
}

export function compareSemver(a: SemVer, b: SemVer): number {
  const core = a.major - b.major || a.minor - b.minor || a.patch - b.patch;
  if (core) return Math.sign(core);
  if (!a.pre.length || !b.pre.length) return Math.sign(b.pre.length - a.pre.length);
  for (let i = 0; i < Math.max(a.pre.length, b.pre.length); i++) {
    const x = a.pre[i];
    const y = b.pre[i];
    if (x === undefined) return -1;
    if (y === undefined) return 1;
    const nx = /^\d+$/.test(x);
    const ny = /^\d+$/.test(y);
    if (nx && ny && +x !== +y) return Math.sign(+x - +y);
    if (nx !== ny) return nx ? -1 : 1;
    if (x !== y) return x < y ? -1 : 1;
  }
  return 0;
}

type Test = { op: string; v: SemVer };

/** `1.2.x`, `^1.2`, `~1.2.3` and the like as plain comparisons. */
function comparators(part: string): Test[] | null {
  const m = /^(\^|~|>=|<=|>|<|=|!=)?\s*v?(\d+|x|\*)(?:\.(\d+|x|\*))?(?:\.(\d+|x|\*))?(-[0-9A-Za-z.-]+)?$/.exec(part);
  if (!m) return null;
  const [, op = "", a, b, c, pre] = m;
  const wild = (s?: string) => s === undefined || s === "x" || s === "*";
  const v = (x: number, y: number, z: number, p = ""): SemVer => ({ major: x, minor: y, patch: z, pre: p ? p.slice(1).split(".") : [] });
  if (wild(a)) return [];
  const x = +a;
  const y = wild(b) ? 0 : +b!;
  const z = wild(c) ? 0 : +c!;
  if (op === "^") {
    const upper = x > 0 ? v(x + 1, 0, 0) : y > 0 || wild(c) ? v(0, y + 1, 0) : v(0, 0, z + 1);
    return [{ op: ">=", v: v(x, y, z, pre) }, { op: "<", v: upper }];
  }
  if (op === "~" || ((op === "" || op === "=") && (wild(b) || wild(c)))) {
    if (op !== "~" && wild(b)) return [{ op: ">=", v: v(x, 0, 0) }, { op: "<", v: v(x + 1, 0, 0) }];
    const upper = op === "~" && wild(b) ? v(x + 1, 0, 0) : v(x, y + 1, 0);
    return [{ op: ">=", v: v(x, y, z, pre) }, { op: "<", v: upper }];
  }
  return [{ op: op || "=", v: v(x, y, z, pre) }];
}

/**
 * A semver range as ImagePolicy reads one: comparisons joined by spaces or
 * commas must all hold, and `||` joins alternatives. A pre-release passes
 * only a range that names one itself, such as `>=1.0.0-0`.
 */
export function semverRange(range: string): ((v: SemVer) => boolean) | null {
  const alternatives: { tests: Test[]; pre: boolean }[] = [];
  for (const alt of range.split("||")) {
    const parts = alt.trim().replace(/(\^|~|>=|<=|>|<|!=|=)\s+/g, "$1").split(/[\s,]+/).filter(Boolean);
    const tests: Test[] = [];
    for (const p of parts) {
      const t = comparators(p);
      if (!t) return null;
      tests.push(...t);
    }
    alternatives.push({ tests, pre: tests.some((t) => t.v.pre.length > 0) });
  }
  const holds = (t: Test, v: SemVer) => {
    const c = compareSemver(v, t.v);
    return { "=": c === 0, "!=": c !== 0, ">": c > 0, ">=": c >= 0, "<": c < 0, "<=": c <= 0 }[t.op] ?? false;
  };
  return (v) => alternatives.some((a) => (a.pre || !v.pre.length) && a.tests.every((t) => holds(t, v)));
}

export type Policy =
  | { kind: "semver"; range: string }
  | { kind: "alphabetical" | "numerical"; order: "asc" | "desc"; pattern: string; extract: string };

export interface Choice {
  /** The tag the policy picks, or null when none qualifies. */
  latest: string | null;
  /** Each tag the policy considered, with the value it ranked by. */
  ranked: { tag: string; by: string }[];
  error?: string;
}

/**
 * The tag an ImagePolicy picks from those the registry scan found. Semver
 * keeps the highest version in range; the other two rank the value
 * `filterTags` extracts, `asc` taking the last one in order.
 */
export function latestTag(tags: string[], policy: Policy): Choice {
  if (policy.kind === "semver") {
    const inRange = semverRange(policy.range);
    if (!inRange) return { latest: null, ranked: [], error: `invalid semver range '${policy.range}'` };
    const ranked = tags
      .map((tag) => ({ tag, v: parseSemver(tag) }))
      .filter((t): t is { tag: string; v: SemVer } => t.v !== null && inRange(t.v))
      .sort((a, b) => compareSemver(a.v, b.v))
      .map(({ tag }) => ({ tag, by: tag }));
    return { latest: ranked.length ? ranked[ranked.length - 1].tag : null, ranked };
  }
  let re: RegExp;
  try {
    // Go writes named groups as (?P<name>…); JavaScript as (?<name>…).
    re = new RegExp(policy.pattern.replace(/\(\?P</g, "(?<") || ".*");
  } catch {
    return { latest: null, ranked: [], error: `invalid pattern '${policy.pattern}'` };
  }
  const ranked: { tag: string; by: string }[] = [];
  for (const tag of tags) {
    const m = re.exec(tag);
    if (!m) continue;
    const by = (policy.extract || "$0").replace(/\$(\w+)|\$\{(\w+)\}/g, (_, a, b) => {
      const name = a ?? b;
      return (/^\d+$/.test(name) ? m[+name] : m.groups?.[name]) ?? "";
    });
    if (policy.kind === "numerical" && (by === "" || Number.isNaN(Number(by)))) continue;
    ranked.push({ tag, by });
  }
  const cmp = (a: { by: string }, b: { by: string }) =>
    policy.kind === "numerical" ? Number(a.by) - Number(b.by) : a.by < b.by ? -1 : a.by > b.by ? 1 : 0;
  ranked.sort((a, b) => (policy.order === "asc" ? cmp(a, b) : cmp(b, a)));
  return { latest: ranked.length ? ranked[ranked.length - 1].tag : null, ranked };
}

/**
 * What ImageUpdateAutomation does to one line of YAML: a line ending in a
 * setter marker gets the policy's image, tag or name written into it.
 */
export function setImage(line: string, policies: Record<string, { image: string; tag: string }>): string {
  const m = /^(\s*(?:-\s+)?[\w.-]+:\s*)(\S+)(\s*#\s*\{"\$imagepolicy":\s*"([^"]+)"\}\s*)$/.exec(line);
  if (!m) return line;
  const [, head, , marker, ref] = m;
  const [ns, name, part] = ref.split(":");
  const p = policies[`${ns}:${name}`];
  if (!p) return line;
  const value = part === "tag" ? p.tag : part === "name" ? p.image : `${p.image}:${p.tag}`;
  return head + value + marker;
}
