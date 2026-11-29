import { useMemo } from "react";
import { useDocState } from "../src/index";
import { latestTag, objKey, reconcile, rollout, setImage, type Change, type Kustomization, type Live, type Node, type Obj, type Policy } from "./flux";

// --- reconcile: apply, drift and prune ------------------------------------

type GitOp = "bump" | "dropConfig" | "dropReplicas";
type KubectlOp = "scale" | "label" | "deleteSvc" | "stray";
type FluxEvent = { t: "git"; op: GitOp } | { t: "kubectl"; op: KubectlOp } | { t: "reconcile" } | { t: "prune"; on: boolean };

const VERSIONS = ["1.4.0", "1.5.0", "1.6.0", "1.7.0"];

/** The directory in Git after the reader's commits. */
function gitSource(c: { version: number; dropConfig: boolean; dropReplicas: boolean }): Obj[] {
  const deploy: Obj = { kind: "Deployment", name: "web", fields: { image: `web:${VERSIONS[c.version % VERSIONS.length]}`, replicas: "2" } };
  if (c.dropReplicas) delete deploy.fields.replicas;
  const out: Obj[] = [deploy, { kind: "Service", name: "web", fields: { port: "80" } }];
  if (!c.dropConfig) out.push({ kind: "ConfigMap", name: "web-config", fields: { LOG_LEVEL: "info" } });
  return out;
}

/** Replays the reader's commits, hand edits and runs over a freshly synced cluster. */
function replayFlux(log: FluxEvent[]) {
  const commits = { version: 0, dropConfig: false, dropReplicas: false };
  const cluster = new Map<string, Live>();
  const ks: Kustomization = { prune: true, inventory: [] };
  reconcile(ks, cluster, gitSource(commits));
  let changes = new Map<string, Change>();
  let note = "Git and the cluster agree. Commit a change, or edit the cluster by hand, then reconcile.";
  let runs = 0;
  for (const e of log) {
    if (e.t === "reconcile") {
      runs++;
      changes = reconcile(ks, cluster, gitSource(commits));
      const counts = (c: Change) => [...changes.values()].filter((x) => x === c).length;
      const parts = (["created", "configured", "pruned"] as Change[]).map((c) => (counts(c) ? `${counts(c)} ${c}` : "")).filter(Boolean);
      note = parts.length ? `Run ${runs}: ${parts.join(", ")}, ${counts("unchanged")} unchanged.` : `Run ${runs}: everything unchanged.`;
      continue;
    }
    changes = new Map();
    if (e.t === "prune") {
      ks.prune = e.on;
      note = e.on ? "prune: true. Objects removed from Git are deleted on the next run." : "prune: false. Objects removed from Git stay in the cluster.";
    } else if (e.t === "git") {
      if (e.op === "bump") commits.version++;
      if (e.op === "dropConfig") commits.dropConfig = !commits.dropConfig;
      if (e.op === "dropReplicas") commits.dropReplicas = !commits.dropReplicas;
      note = "Committed. The cluster won't change until the next run.";
    } else {
      const deploy = cluster.get("Deployment/web");
      if (e.op === "scale" && deploy) {
        deploy.obj.fields.replicas = "5";
        note = "kubectl scale set replicas to 5 in the cluster.";
      } else if (e.op === "label" && deploy) {
        deploy.obj.fields["labels.team"] = "shop";
        note = "kubectl label added a field Git doesn't mention.";
      } else if (e.op === "deleteSvc") {
        cluster.delete("Service/web");
        note = "kubectl delete removed the Service from the cluster.";
      } else if (e.op === "stray") {
        cluster.set("ConfigMap/scratch", { obj: { kind: "ConfigMap", name: "scratch", fields: { note: "debug" } }, owned: new Set() });
        note = "kubectl create added a ConfigMap that isn't in Git.";
      }
    }
  }
  return { commits, cluster, ks, changes, note, source: gitSource(commits) };
}

function ObjCard({ obj, tag, state, fieldState }: { obj: Obj; tag?: string; state?: string; fieldState?: (f: string) => string | undefined }) {
  return (
    <li className="flux-obj" data-state={state}>
      <span className="flux-obj-head">
        <span className="flux-kind">{obj.kind}</span>
        <span className="flux-name">{obj.name}</span>
        {tag && <span className="flux-tag">{tag}</span>}
      </span>
      <span className="flux-fields">
        {Object.entries(obj.fields).map(([f, v]) => (
          <span key={f} className="flux-field" data-state={fieldState?.(f)}>
            {f}: {v}
          </span>
        ))}
      </span>
    </li>
  );
}

/** Commits and hand edits, and what a run of the Kustomization does with them. */
export function FluxReconcile() {
  const [log, setLog] = useDocState<FluxEvent[]>("flux.log", []);
  const { commits, cluster, ks, changes, note, source } = useMemo(() => replayFlux(log), [log]);
  const push = (e: FluxEvent) => setLog([...log, e]);
  const want = new Map(source.map((o) => [objKey(o), o]));
  const has = (key: string) => cluster.has(key);

  const liveState = (key: string) => {
    if (changes.has(key)) return changes.get(key);
    if (!ks.inventory.includes(key)) return "foreign";
    if (!want.has(key)) return ks.prune ? "doomed" : "orphan";
    return undefined;
  };
  const liveTag = (key: string) => {
    const c = changes.get(key);
    if (c && c !== "unchanged") return c;
    if (!ks.inventory.includes(key)) return "not in inventory";
    if (!want.has(key)) return ks.prune ? "pruned next run" : "kept, prune off";
    return undefined;
  };
  const fieldState = (key: string, live: Live) => (f: string) => {
    const w = want.get(key);
    if (!live.owned.has(f) && !(w && f in w.fields)) return "theirs";
    if (w && f in w.fields && w.fields[f] !== live.obj.fields[f]) return "drift";
    if (w && !(f in w.fields) && live.owned.has(f)) return "drift";
    return undefined;
  };
  const pruned = [...changes].filter(([, c]) => c === "pruned").map(([k]) => k);

  return (
    <div className="flux">
      <div className="flux-panes">
        <section className="flux-pane" aria-label="Git">
          <h4 className="gin-label">Git · apps/production</h4>
          <ul className="flux-objs">
            {source.map((o) => (
              <ObjCard key={objKey(o)} obj={o} tag={!has(objKey(o)) ? "not in cluster" : undefined} state={!has(objKey(o)) ? "missing" : undefined} />
            ))}
          </ul>
          <div className="flux-actions" role="group" aria-label="Commit to Git">
            <button type="button" className="bloom-btn is-quiet" onClick={() => push({ t: "git", op: "bump" })}>
              Bump image
            </button>
            <button type="button" className="bloom-btn is-quiet" aria-pressed={commits.dropConfig} onClick={() => push({ t: "git", op: "dropConfig" })}>
              {commits.dropConfig ? "Restore ConfigMap" : "Delete ConfigMap"}
            </button>
            <button type="button" className="bloom-btn is-quiet" aria-pressed={commits.dropReplicas} onClick={() => push({ t: "git", op: "dropReplicas" })}>
              {commits.dropReplicas ? "Set replicas again" : "Stop setting replicas"}
            </button>
          </div>
        </section>
        <section className="flux-pane" aria-label="Cluster">
          <h4 className="gin-label">Cluster</h4>
          <ul className="flux-objs">
            {[...cluster].map(([key, live]) => (
              <ObjCard key={key} obj={live.obj} tag={liveTag(key)} state={liveState(key)} fieldState={fieldState(key, live)} />
            ))}
            {pruned.map((key) => (
              <li key={key} className="flux-obj" data-state="pruned">
                <span className="flux-obj-head">
                  <span className="flux-kind">{key.split("/")[0]}</span>
                  <span className="flux-name">{key.split("/")[1]}</span>
                  <span className="flux-tag">pruned</span>
                </span>
              </li>
            ))}
          </ul>
          <div className="flux-actions" role="group" aria-label="Change the cluster by hand">
            <button type="button" className="bloom-btn is-quiet" disabled={!has("Deployment/web")} onClick={() => push({ t: "kubectl", op: "scale" })}>
              kubectl scale
            </button>
            <button type="button" className="bloom-btn is-quiet" disabled={!has("Deployment/web")} onClick={() => push({ t: "kubectl", op: "label" })}>
              kubectl label
            </button>
            <button type="button" className="bloom-btn is-quiet" disabled={!has("Service/web")} onClick={() => push({ t: "kubectl", op: "deleteSvc" })}>
              Delete Service
            </button>
            <button type="button" className="bloom-btn is-quiet" disabled={has("ConfigMap/scratch")} onClick={() => push({ t: "kubectl", op: "stray" })}>
              Create ConfigMap
            </button>
          </div>
        </section>
      </div>
      <div className="flux-run">
        <button type="button" className="bloom-btn" onClick={() => push({ t: "reconcile" })}>
          Reconcile
        </button>
        <label className="flux-check">
          <input type="checkbox" checked={ks.prune} onChange={(e) => push({ t: "prune", on: e.target.checked })} /> prune
        </label>
        <button type="button" className="bloom-btn is-quiet" disabled={!log.length} onClick={() => setLog([])}>
          Start over
        </button>
      </div>
      <p className="gin-note" aria-live="polite">
        {note}
      </p>
      <p className="gist-stats">
        inventory: {ks.inventory.join(", ") || "empty"} · <span className="flux-key" data-state="drift">differs from Git</span> ·{" "}
        <span className="flux-key" data-state="theirs">set by someone else</span>
      </p>
    </div>
  );
}

// --- dependsOn ------------------------------------------------------------

const KS: Node[] = [
  { name: "infra-crds", dependsOn: [] },
  { name: "infra-controllers", dependsOn: ["infra-crds"] },
  { name: "monitoring", dependsOn: ["infra-crds"] },
  { name: "infra-configs", dependsOn: ["infra-controllers"] },
  { name: "apps", dependsOn: ["infra-configs", "monitoring"] },
];
/** Rows of the drawing: each Kustomization one row below its deepest dependency. */
const DEPTH = (() => {
  const d = new Map<string, number>();
  for (const n of KS) d.set(n.name, Math.max(-1, ...n.dependsOn.map((x) => d.get(x)!)) + 1);
  return d;
})();
const ROWS = [...new Set(DEPTH.values())].sort((a, b) => a - b).map((r) => KS.filter((n) => DEPTH.get(n.name) === r));

/** Which Kustomizations start, in which wave, with the reader's choice failing. */
export function FluxDepends() {
  const [failing, setFailing] = useDocState<string[]>("flux.failing", ["infra-controllers"]);
  const phase = rollout(KS, new Set(failing));
  const toggle = (name: string) => setFailing(failing.includes(name) ? failing.filter((f) => f !== name) : [...failing, name]);
  const ready = [...phase.values()].filter((p) => p.state === "ready").length;
  const waves = Math.max(0, ...[...phase.values()].map((p) => (p.state === "waiting" ? 0 : p.wave)));

  return (
    <div className="flux">
      <ol className="flux-dag" aria-label="Kustomizations, top to bottom in dependency order">
        {ROWS.map((row, i) => (
          <li key={i} className="flux-dag-row">
            {row.map((n) => {
              const p = phase.get(n.name)!;
              return (
                <button key={n.name} type="button" className="flux-ks" data-state={p.state} aria-pressed={failing.includes(n.name)} onClick={() => toggle(n.name)}>
                  <span className="flux-name">{n.name}</span>
                  <span className="flux-deps">{n.dependsOn.length ? `dependsOn ${n.dependsOn.join(", ")}` : "no dependencies"}</span>
                  <span className="flux-tag">
                    {p.state === "ready" ? `ready, wave ${p.wave}` : p.state === "failed" ? `health check failed, wave ${p.wave}` : `waiting on ${p.on}`}
                  </span>
                </button>
              );
            })}
          </li>
        ))}
      </ol>
      <p className="gist-stats" aria-live="polite">
        {ready} of {KS.length} ready after {waves} wave{waves === 1 ? "" : "s"} · click a Kustomization to make its health checks fail
      </p>
    </div>
  );
}

// --- image policy ---------------------------------------------------------

const IMAGE = "ghcr.io/example/web";
const TAGS = [
  "6.4.1",
  "6.5.0",
  "6.5.4",
  "6.6.0",
  "6.7.0",
  "6.7.1",
  "6.10.0",
  "7.0.0-rc.1",
  "latest",
  "main-0b77e15-1729910000",
  "main-3f9c2ab-1730003000",
  "main-a41d7e0-1730090000",
];
const RANGES = ["6.x", "~6.5.0", "<6.7.0", ">=7.0.0-0", "*"];
type PolicyState = { kind: Policy["kind"]; range: string; pattern: string; extract: string; order: "asc" | "desc" };
const START_POLICY: PolicyState = { kind: "semver", range: "6.x", pattern: "^main-[a-f0-9]+-(?P<ts>[0-9]+)", extract: "$ts", order: "asc" };
const BEFORE = `        image: ${IMAGE}:6.4.1 # {"$imagepolicy": "flux-system:web"}`;

/** The tag each kind of ImagePolicy picks, and the line automation would commit. */
export function FluxPolicy() {
  const [s, setS] = useDocState<PolicyState>("flux.policy", START_POLICY);
  const policy: Policy = s.kind === "semver" ? { kind: "semver", range: s.range } : { kind: s.kind, order: s.order, pattern: s.kind === "alphabetical" ? "" : s.pattern, extract: s.kind === "alphabetical" ? "" : s.extract };
  const choice = latestTag(TAGS, policy);
  const considered = new Set(choice.ranked.map((r) => r.tag));
  const after = choice.latest ? setImage(BEFORE, { "flux-system:web": { image: IMAGE, tag: choice.latest } }) : BEFORE;
  const yaml =
    s.kind === "semver"
      ? `semver:\n  range: ${JSON.stringify(s.range)}`
      : s.kind === "alphabetical"
        ? `alphabetical:\n  order: ${s.order}`
        : `numerical:\n  order: ${s.order}\nfilterTags:\n  pattern: '${s.pattern}'\n  extract: '${s.extract}'`;

  return (
    <div className="flux">
      <div className="gin-tabs" role="group" aria-label="Policy">
        {(["semver", "alphabetical", "numerical"] as const).map((k) => (
          <button key={k} type="button" className="bloom-btn is-quiet" aria-pressed={s.kind === k} onClick={() => setS({ ...s, kind: k })}>
            {k}
          </button>
        ))}
      </div>
      {s.kind === "semver" ? (
        <div className="flux-controls">
          <input className="bloom-input" value={s.range} onChange={(e) => setS({ ...s, range: e.target.value })} aria-label="Semver range" spellCheck={false} autoComplete="off" />
          <div className="flux-actions" role="group" aria-label="Example ranges">
            {RANGES.map((r) => (
              <button key={r} type="button" className="bloom-btn is-quiet" aria-pressed={s.range === r} onClick={() => setS({ ...s, range: r })}>
                {r}
              </button>
            ))}
          </div>
        </div>
      ) : (
        <div className="flux-controls">
          {s.kind === "numerical" && (
            <>
              <input className="bloom-input" value={s.pattern} onChange={(e) => setS({ ...s, pattern: e.target.value })} aria-label="filterTags pattern" spellCheck={false} autoComplete="off" />
              <input className="bloom-input flux-extract" value={s.extract} onChange={(e) => setS({ ...s, extract: e.target.value })} aria-label="filterTags extract" spellCheck={false} autoComplete="off" />
            </>
          )}
          <div className="gin-tabs" role="group" aria-label="Order">
            {(["asc", "desc"] as const).map((o) => (
              <button key={o} type="button" className="bloom-btn is-quiet" aria-pressed={s.order === o} onClick={() => setS({ ...s, order: o })}>
                {o}
              </button>
            ))}
          </div>
        </div>
      )}
      <pre className="flux-yaml" aria-label="The policy as YAML">
        {yaml}
      </pre>
      <ul className="flux-tags" aria-label="Tags in the registry">
        {TAGS.map((t) => (
          <li key={t} className="gin-chip" data-hit={t === choice.latest || undefined} data-out={!considered.has(t) || undefined}>
            {t}
            {s.kind === "numerical" && considered.has(t) && <span className="flux-by"> {choice.ranked.find((r) => r.tag === t)!.by}</span>}
          </li>
        ))}
      </ul>
      <p className="gin-note" aria-live="polite">
        {choice.error
          ? `ImagePolicy not ready: ${choice.error}.`
          : choice.latest
            ? `${considered.size} of ${TAGS.length} tags qualify; the policy picks ${choice.latest}.`
            : "No tag qualifies, so the policy has no latest image and nothing is written."}
      </p>
      <div className="flux-diff" aria-label="The line image automation commits">
        <code data-line="before">{BEFORE.trim()}</code>
        <code data-line="after" data-same={after === BEFORE || undefined}>
          {after.trim()}
        </code>
      </div>
    </div>
  );
}
