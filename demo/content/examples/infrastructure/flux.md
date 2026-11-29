---
dimensional: 0.5
layers:
  - name: Overview
    holds: what Flux does for a cluster and the team running it, in plain words
  - name: In YAML
    holds: the resources, fields and flux commands someone running Flux writes and types
  - name: Internals
    holds: how the controllers, artifacts, inventory and applies work, and why Flux is built that way
---

# Flux and GitOps on Kubernetes

Example · Layers: overview · in YAML · internals

A Kubernetes cluster runs whatever it was last told to run, and nothing in it remembers why. Flux makes a Git repository the place where that is decided. It is a set of controllers that run inside the cluster, read the repository, and keep changing the cluster until the two agree, for as long as Flux runs. Flux is a graduated CNCF project; 2.9, from June 2026, is the latest minor release as this is written.

## Flux pulls the cluster toward what Git says

Flux watches a repository, or an OCI registry, that holds the cluster's manifests. On a timer it compares them with the cluster and changes the cluster to match. Nobody runs `kubectl apply` from a laptop or a CI job, so no credentials to the cluster are handed out. To change what runs, you merge a commit; to undo a change, you revert one, and the history of the repository is the history of the cluster.

<details>
<summary>In YAML</summary>

> <br>
>
> Two resources are the smallest working setup: a source that says where the manifests are, and a Kustomization[^kustomization] that says which directory of it to apply.
>
> ```yaml
> apiVersion: source.toolkit.fluxcd.io/v1
> kind: GitRepository
> metadata:
>   name: fleet
>   namespace: flux-system
> spec:
>   url: https://github.com/example/fleet
>   ref:
>     branch: main
>   interval: 1m
> ---
> apiVersion: kustomize.toolkit.fluxcd.io/v1
> kind: Kustomization
> metadata:
>   name: apps
>   namespace: flux-system
> spec:
>   sourceRef:
>     kind: GitRepository
>     name: fleet
>   path: ./apps/production
>   interval: 10m
>   prune: true
> ```
>
> The two intervals are separate clocks. The source polls Git every minute; the Kustomization applies its directory whenever the source has a new revision, and again every ten minutes regardless, which is what undoes changes made by hand. `flux get kustomizations` shows each one's revision and whether it is ready, and `flux reconcile kustomization apps --with-source` runs both now instead of waiting.
>
> To skip the polling delay, a `Receiver` gives the cluster a webhook URL that GitHub, GitLab or a registry calls on push, and Flux reconciles the sources it names straight away.
>
> <br>

</details>

<details>
<summary>Internals</summary>

> <br>
>
> Each Flux resource is handled by a controller[^controller], a program that watches one kind of Kubernetes object and, for each, works out what should exist and makes it so. Flux's controllers reconcile when a resource changes, when something it depends on reports new state, and on its `interval`. A reconcile ends by writing a `Ready` condition and the revision it applied into the resource's status, which is where `flux get` reads from.
>
> Weaveworks named the approach GitOps in 2017, and the OpenGitOps project later wrote it down as four principles: the desired state is declarative, versioned and immutable, pulled automatically, and continuously reconciled. Pulling is the part that changes security. A CI system that pushes with `kubectl` needs credentials for every cluster it deploys to, and anyone who takes CI takes the clusters; with Flux, CI needs only to write to Git, and each cluster's credentials never leave it.
>
> The original Flux, from 2016, was one daemon that synced one repository. Flux 2 was rebuilt from 2020 as separate controllers sharing a few APIs, called the GitOps Toolkit, and reached 2.0 in July 2023, when its core APIs went to `v1`.
>
> <br>

</details>

## Sources turn a repository into a versioned artifact

Fetching is one controller's job. The source controller polls each repository it is told about, packs the files at the current revision into an archive, its artifact[^artifact], and serves it inside the cluster together with the revision it came from. Every other controller reads artifacts and never talks to Git or a registry itself, so credentials, signature checks and polling live in one place.

<details>
<summary>In YAML</summary>

> <br>
>
> Four kinds of source cover where manifests come from:
>
> | Kind | Fetches | Picks a revision by |
> |---|---|---|
> | `GitRepository` | a Git repository over HTTPS or SSH | `ref.branch`, `ref.tag`, `ref.semver`, `ref.name` or `ref.commit` |
> | `OCIRepository` | an OCI artifact from a container registry | `ref.tag`, `ref.semver` or `ref.digest` |
> | `HelmRepository` | a Helm chart index, or a registry with `type: oci` | the version a `HelmChart` or `HelmRelease` asks for |
> | `Bucket` | an S3-compatible, GCS or Azure bucket | its current contents |
>
> Credentials go in a Secret named by `spec.secretRef`. A `GitRepository` can check commit or tag signatures against trusted PGP or SSH keys with `spec.verify`, and `spec.ignore` takes `.gitignore` patterns for files to leave out of the artifact.
>
> `kubectl get gitrepository fleet -n flux-system -o yaml` shows what was fetched under `status.artifact`: a `revision` such as `main@sha1:` followed by the commit, the archive's `digest` and `size`, and the in-cluster `url` other controllers download it from. `flux get sources git` gives the same in one line per source.
>
> A pipeline that would rather not let the cluster read Git at all can publish manifests to a registry instead, with `flux push artifact oci://ghcr.io/example/manifests:$(git rev-parse --short HEAD) --path=./deploy --source="$(git config --get remote.origin.url)" --revision="main@sha1:$(git rev-parse HEAD)"`, sign them with cosign, and point an `OCIRepository` at the tag.
>
> <br>

</details>

<details>
<summary>Internals</summary>

> <br>
>
> The split is the main design decision in Flux 2. In the original Flux one process cloned, built and applied, so every new kind of input or output meant changing it. Now the source controller turns many kinds of input into one kind of output, a `.tar.gz` archive named after the revision with a SHA-256 digest, and the consuming controllers know only how to download a URL and check a digest. The kustomize and helm controllers hold no Git or registry credentials, and a new kind of source works with all of them at once.
>
> The archive is served over plain HTTP from the source controller's own Service inside the `flux-system` namespace, and kept until a newer one replaces it. A branch is fetched with a shallow clone of its tip, so the cost of a large history is paid once; a fetch by `ref.commit` clones deeper to find it. Source controllers report a new revision through the resource's status, and the controllers that consume it are watching that status, so a commit flows on within seconds of being fetched.
>
> OCI sources went generally available in Flux 2.6, in May 2025. They move the trust boundary: the registry, its signatures and its access logs become the record of what was released, and Git keeps the record of why.
>
> <br>

</details>

## A Kustomization applies a path and prunes what left it

The kustomize controller takes a directory from an artifact, builds it with Kustomize, and applies what it builds. It keeps a list of every object it applied, its inventory[^inventory], so when a file is deleted from Git the next run deletes that object from the cluster too. Objects it never applied are left alone. Despite the name, the directory doesn't need a `kustomization.yaml`; a folder of plain manifests works.

<details>
<summary>In YAML</summary>

> <br>
>
> The fields beyond the minimal pair decide where objects go and when a run counts as finished:
>
> ```yaml
> spec:
>   sourceRef:
>     kind: GitRepository
>     name: fleet
>   path: ./apps/production
>   interval: 10m
>   retryInterval: 2m
>   timeout: 3m
>   prune: true
>   targetNamespace: shop
>   deletionPolicy: MirrorPrune
> ```
>
> `targetNamespace` sets the namespace of everything the directory builds. `retryInterval` is how soon a failed run is tried again, defaulting to `interval`. `prune: true` turns on deletion of objects removed from Git. With `deletionPolicy: MirrorPrune`, the default, deleting the Kustomization itself deletes its objects only if `prune` is on; `Delete` and `WaitForTermination` always do, and `Orphan` never does.
>
> Two commands show what a change will do before it merges. `flux diff kustomization apps --path ./apps/production` builds a local checkout and diffs it against the cluster, and `flux tree kustomization apps` lists the objects in the inventory, nesting the Kustomizations and HelmReleases it applied.
>
> A single object can be kept from deletion with the label or annotation `kustomize.toolkit.fluxcd.io/prune: disabled`, which suits a PersistentVolumeClaim whose data should outlive a mistaken delete in Git.
>
> <br>

</details>

<details>
<summary>Internals</summary>

> <br>
>
> A run has three steps. The controller downloads the artifact and checks its digest. It builds the path in memory, writing a `kustomization.yaml` that lists every manifest if the directory lacks one, so plain folders and Kustomize overlays are handled alike. Then it applies the result in stages: CustomResourceDefinitions and Namespaces first, waiting for them to be accepted, then everything else. That is why one directory can hold a CRD and the resources of that type.
>
> Every applied object is labelled `kustomize.toolkit.fluxcd.io/name` and `kustomize.toolkit.fluxcd.io/namespace` with its Kustomization's name and namespace, and recorded in `.status.inventory`, one entry per object made of its namespace, name, group, kind and version. Pruning works from the inventory, not the labels. After an apply, every entry in the old inventory that the new build no longer has is deleted, and the new inventory replaces the old. An object created by hand, or by another Kustomization, is never in this one's inventory, so `prune` can't touch it, however its labels read.
>
> Deletion goes through the Kubernetes API with background propagation, so a pruned Deployment takes its ReplicaSets and Pods with it, and finalizers still run.
>
> <br>

</details>

<details>
<summary><code>code</code></summary>

> <br>
>
> <!-- dd:code demo/flux.ts#reconcile -->
> ```ts
> /**
>  * One reconciliation: apply everything the source holds, then, with `prune`
>  * on, delete what the last inventory listed and the source no longer does.
>  * Objects Flux never applied are never touched.
>  */
> export function reconcile(ks: Kustomization, cluster: Map<string, Live>, source: Obj[]) {
>   const changes = new Map<string, Change>();
>   for (const want of source) changes.set(objKey(want), apply(cluster, want));
>   const now = source.map(objKey);
>   if (ks.prune) {
>     for (const key of ks.inventory) {
>       if (now.includes(key) || !cluster.has(key)) continue;
>       cluster.delete(key);
>       changes.set(key, "pruned");
>     }
>   }
>   ks.inventory = now;
>   return changes;
> }
> ```
> <!-- /dd:code -->
>
> <br>

</details>

## Changes made by hand are undone on the next run

Each run applies the whole directory, not only what changed, so a field someone altered with `kubectl` goes back to what Git says. Flux uses server-side apply[^ssa], which records the fields each manifest sets as Flux's. A field the manifests never mention stays as whoever set it left it, which is how an autoscaler can own a Deployment's replica count while Git owns the rest. A Kustomization can be suspended during an incident and resumed after.

<!-- dd:figure flux-reconcile -->
*A small app in Git and the cluster it runs on. Commit to Git, or change the cluster by hand, then reconcile: Flux takes back the fields its manifests set, keeps what others added, and prunes only what its inventory lists.*
<!-- /dd:figure -->

<details>
<summary>In YAML</summary>

> <br>
>
> `kubectl scale deployment web --replicas=5` on a Deployment whose manifest says `replicas: 2` lasts until the next run, at most `interval` later. To give replicas to a HorizontalPodAutoscaler, leave the field out of the manifest; Flux then never sets it.
>
> Annotations on an object in Git change how Flux applies that one object:
>
> | Annotation | Effect |
> |---|---|
> | `kustomize.toolkit.fluxcd.io/reconcile: disabled` | neither applied nor pruned until set back to `enabled` |
> | `kustomize.toolkit.fluxcd.io/ssa: IfNotPresent` | created if missing, never updated after |
> | `kustomize.toolkit.fluxcd.io/ssa: Ignore` | never applied |
> | `kustomize.toolkit.fluxcd.io/ssa: Merge` | applied without removing fields other managers set with `kubectl apply` |
> | `kustomize.toolkit.fluxcd.io/force: enabled` | recreated when a change touches an immutable field |
>
> `IfNotPresent` suits a Secret that a later job fills in. `force` handles fields Kubernetes won't change in place, such as a Job's template or a Service's `clusterIP`; `spec.force: true` sets it for the whole Kustomization.
>
> For an incident, `flux suspend kustomization apps` stops the runs, so a hotfix made by hand stays, and `flux resume kustomization apps` starts them again and puts Git's version back. Suspending is recorded on the resource as `spec.suspend: true`, so it shows up in `flux get` for whoever looks next.
>
> <br>

</details>

<details>
<summary>Internals</summary>

> <br>
>
> Server-side apply keeps, on every object, a list of which manager set which fields. The kustomize controller applies as its own manager and forces conflicts, so a field it sets is taken back even if `kubectl edit` changed it since. A field it set last time and the new manifest leaves out is removed, because Flux no longer claims it. A field only another manager has set is not Flux's to change.
>
> Before applying anything, the controller makes the same request as a server-side dry run and compares the result with the live object. Objects that would not change are skipped, so a run over a large directory writes only what drifted, and the events and logs list each object as `created`, `configured` or `unchanged`.
>
> A field that `kubectl apply` set on the client side belongs to a manager Flux would otherwise leave alone. The controller takes those over, which is why an object first deployed by hand can be adopted into Flux without first being deleted. `ssa: Merge` turns that off for one object.
>
> <br>

</details>

<details>
<summary><code>code</code></summary>

> <br>
>
> <!-- dd:code demo/flux.ts#apply -->
> ```ts
> /**
>  * One server-side apply of one object. Flux takes back every field its
>  * manifest sets, drops the fields it set last time and no longer does, and
>  * leaves alone the fields other managers own.
>  */
> export function apply(cluster: Map<string, Live>, want: Obj): Change {
>   const key = objKey(want);
>   const live = cluster.get(key);
>   if (!live) {
>     cluster.set(key, { obj: structuredClone(want), owned: new Set(Object.keys(want.fields)) });
>     return "created";
>   }
>   const before = JSON.stringify(live.obj.fields);
>   for (const f of live.owned) if (!(f in want.fields)) delete live.obj.fields[f];
>   Object.assign(live.obj.fields, want.fields);
>   live.owned = new Set(Object.keys(want.fields));
>   return JSON.stringify(live.obj.fields) === before ? "unchanged" : "configured";
> }
> ```
> <!-- /dd:code -->
>
> <br>

</details>

## Dependencies and health checks put rollouts in order

A cluster usually comes in layers: custom resource definitions before the resources that use them, controllers before their configuration, infrastructure before apps. Each layer gets its own Kustomization, and `dependsOn` makes one wait until another is ready. Ready can mean more than applied. With health checks on, Flux waits for the Deployments it applied to finish rolling out, fails the Kustomization if they don't in time, and everything that depends on it keeps waiting.

<!-- dd:figure flux-depends -->
*Five Kustomizations and what each depends on. Mark one unhealthy to see which start, in which wave, and which wait on it.*
<!-- /dd:figure -->

<details>
<summary>In YAML</summary>

> <br>
>
> A common layout splits infrastructure into a few Kustomizations and makes the apps wait on all of it:
>
> ```yaml
> apiVersion: kustomize.toolkit.fluxcd.io/v1
> kind: Kustomization
> metadata:
>   name: apps
>   namespace: flux-system
> spec:
>   dependsOn:
>     - name: infra-configs
>   sourceRef:
>     kind: GitRepository
>     name: fleet
>   path: ./apps/production
>   interval: 10m
>   prune: true
>   wait: true
>   timeout: 5m
> ```
>
> `wait: true` checks the health of everything the Kustomization applied. `healthChecks` checks only the objects it lists, by `apiVersion`, `kind`, `name` and `namespace`, and is ignored when `wait` is on. Either way the run fails if they aren't healthy within `timeout`.
>
> Flux knows what healthy means for built-in kinds and for any resource that reports a `Ready` condition. For one that reports health its own way, `healthCheckExprs` gives CEL expressions per kind, checked as `inProgress`, then `failed`, then `current`:
>
> ```yaml
>   healthCheckExprs:
>     - apiVersion: cert-manager.io/v1
>       kind: Certificate
>       current: status.conditions.filter(e, e.type == 'Ready').all(e, e.status == 'True')
>       failed: status.conditions.filter(e, e.type == 'Ready').all(e, e.status == 'False')
> ```
>
> <br>

</details>

<details>
<summary>Internals</summary>

> <br>
>
> Health comes from kstatus, a library from the Kubernetes CLI tooling that reads an object's status into one of a few states: current, in progress, failed or not found. A Deployment is current when its observed generation matches and every replica is updated and available; a Job when it has completed. Because the rules are generic, Flux needs no code of its own per kind, and a custom resource that follows the conventions gets health checks for free.
>
> `dependsOn` is checked at the start of each run. If a dependency isn't ready, the run stops with a `DependencyNotReady` reason and is retried after a short wait, so a chain comes up in waves, each starting once the one before it reports ready. Nothing rolls back a dependency when something downstream fails, and a failure upstream doesn't remove what downstream already applied: it holds back the next change, not the last one. Dependencies can only name Kustomizations, so ordering against a HelmRelease means depending on the Kustomization that applies it, with health checks on.
>
> Splitting layers this way also bounds failure. A typo in the apps directory fails one Kustomization, and the ingress controller in another keeps reconciling.
>
> <br>

</details>

<details>
<summary><code>code</code></summary>

> <br>
>
> <!-- dd:code demo/flux.ts#rollout -->
> ```ts
> /**
>  * Which Kustomizations come up, and in what order. A Kustomization starts
>  * only once everything it depends on is ready; one that fails its health
>  * checks holds back everything downstream of it.
>  */
> export function rollout(nodes: Node[], failing: Set<string>): Map<string, Phase> {
>   const phase = new Map<string, Phase>();
>   for (let wave = 1, moved = true; moved; wave++) {
>     moved = false;
>     const started: string[] = [];
>     for (const n of nodes) {
>       if (phase.has(n.name)) continue;
>       if (!n.dependsOn.every((d) => phase.get(d)?.state === "ready")) continue;
>       started.push(n.name);
>     }
>     for (const name of started) {
>       phase.set(name, { state: failing.has(name) ? "failed" : "ready", wave });
>       moved = true;
>     }
>   }
>   for (const n of nodes) {
>     if (phase.has(n.name)) continue;
>     const on = n.dependsOn.find((d) => phase.get(d)?.state !== "ready")!;
>     phase.set(n.name, { state: "waiting", on });
>   }
>   return phase;
> }
> ```
> <!-- /dd:code -->
>
> <br>

</details>

## A HelmRelease keeps a Helm release reconciled

Charts get their own controller. A HelmRelease names a chart, a version or range, and values, and the helm controller installs it with Helm's own library, then upgrades it when a matching chart version appears or the values change. An upgrade that fails can be rolled back or uninstalled automatically, and drift detection can undo changes made by hand, as a Kustomization does. Since Flux 2.8 the controller uses Helm 4.

<details>
<summary>In YAML</summary>

> <br>
>
> The current recommendation is a chart from an OCI registry, fetched by an `OCIRepository` and referenced with `chartRef`:
>
> ```yaml
> apiVersion: source.toolkit.fluxcd.io/v1
> kind: OCIRepository
> metadata:
>   name: podinfo
>   namespace: shop
> spec:
>   url: oci://ghcr.io/stefanprodan/charts/podinfo
>   ref:
>     semver: ">=6.5.0 <7.0.0"
>   interval: 1h
> ---
> apiVersion: helm.toolkit.fluxcd.io/v2
> kind: HelmRelease
> metadata:
>   name: podinfo
>   namespace: shop
> spec:
>   chartRef:
>     kind: OCIRepository
>     name: podinfo
>   interval: 30m
>   values:
>     replicaCount: 2
>   valuesFrom:
>     - kind: ConfigMap
>       name: podinfo-values
>   upgrade:
>     remediation:
>       retries: 3
>       strategy: rollback
>   driftDetection:
>     mode: enabled
> ```
>
> Charts from a classic Helm repository use `spec.chart.spec` instead, naming a `HelmRepository`, the chart and a `version`. `values` are merged on top of the chart's defaults and of anything `valuesFrom` reads from ConfigMaps and Secrets.
>
> Remediation retries default to none. With `retries: 3`, a failed upgrade is rolled back and tried again, up to three times, and the last failure is rolled back too; `strategy: uninstall` removes the release instead of rolling it back. `driftDetection.mode: enabled` corrects objects changed by hand, `warn` only reports them, and `ignore` rules leave named fields alone. `flux get helmreleases -A` lists each release with its chart version and state.
>
> <br>

</details>

<details>
<summary>Internals</summary>

> <br>
>
> The helm controller links the Helm SDK, so a HelmRelease produces an ordinary Helm release, stored as Secrets in the release's namespace with one per revision. `helm list` and `helm history` see it, and a team can move a release under Flux, or off it, without reinstalling. Charts are fetched by the source controller like any other artifact: a `chartRef` points at a source that holds one chart, and the older `spec.chart` form makes Flux create a `HelmChart` source for you.
>
> The controller upgrades only when something it tracks has moved: the chart's revision, or a digest of the values once merged. A run in which neither changed only checks that the stored release is in the state it left it and, with drift detection on, compares the live objects with the release's manifest. Nothing is upgraded.
>
> Flux 2.8, in February 2026, moved the controller to Helm 4. New releases are applied with server-side apply and checked for health with kstatus, the same as a Kustomization; existing releases keep client-side apply until they opt in, and the `UseHelm3Defaults` feature gate restores Helm 3's behaviour across the board. HelmReleases also gained an inventory in their status, which `flux tree` reads.
>
> <br>

</details>

## Image automation commits new tags back to Git

Flux can keep image tags current without giving up Git as the record. One controller scans a registry's tags. A policy picks the newest that qualifies, such as the highest version within 6.x. Another controller rewrites the marked lines in the repository and pushes a commit. The cluster then changes the usual way, from Git, and the history shows the automation as the author of each bump.

<!-- dd:figure flux-policy -->
*Tags a registry scan found, and the one an ImagePolicy picks. Change the policy, then see the marked line of a manifest rewritten the way image automation would commit it.*
<!-- /dd:figure -->

<details>
<summary>In YAML</summary>

> <br>
>
> Three resources, one per step. The repository to scan, the policy, and the automation that writes to Git:
>
> ```yaml
> apiVersion: image.toolkit.fluxcd.io/v1
> kind: ImageRepository
> metadata:
>   name: podinfo
>   namespace: flux-system
> spec:
>   image: ghcr.io/stefanprodan/podinfo
>   interval: 5m
> ---
> apiVersion: image.toolkit.fluxcd.io/v1
> kind: ImagePolicy
> metadata:
>   name: podinfo
>   namespace: flux-system
> spec:
>   imageRepositoryRef:
>     name: podinfo
>   policy:
>     semver:
>       range: 6.x
> ---
> apiVersion: image.toolkit.fluxcd.io/v1
> kind: ImageUpdateAutomation
> metadata:
>   name: fleet
>   namespace: flux-system
> spec:
>   interval: 30m
>   sourceRef:
>     kind: GitRepository
>     name: fleet
>   git:
>     checkout:
>       ref:
>         branch: main
>     commit:
>       author:
>         name: fluxcdbot
>         email: fluxcdbot@example.com
>       messageTemplate: "chore: update images"
>     push:
>       branch: main
>   update:
>     path: ./apps
>     strategy: Setters
> ```
>
> Only lines carrying a marker are rewritten. `# {"$imagepolicy": "flux-system:podinfo"}` after a value sets the whole `image:tag`; `:tag` or `:name` on the end sets only that part, for charts that take them as separate values.
>
> ```yaml
>         image: ghcr.io/stefanprodan/podinfo:6.5.0 # {"$imagepolicy": "flux-system:podinfo"}
> ```
>
> Branch builds without versions are ranked by something else in the tag, extracted with `filterTags`, such as a build timestamp ordered with `numerical`. `digestReflectionPolicy: IfNotPresent` or `Always` makes the policy look up the tag's digest too, and the `:digest` marker writes it, pinning the exact image.
>
> <br>

</details>

<details>
<summary>Internals</summary>

> <br>
>
> Image automation is two controllers. The image reflector controller lists an `ImageRepository`'s tags on its interval and keeps them in a small database of its own, and works out each `ImagePolicy`'s latest from them. The image automation controller clones the repository, rewrites the files under `update.path`, commits as the configured author, and pushes, to the checkout branch or to another branch from which a pull request can be opened. The loop then closes through the ordinary path: the `GitRepository` sees the new commit and the Kustomization applies it.
>
> Semver ranges follow the Masterminds semver library: `6.x`, `^6.5`, `~6.5.0`, comparisons joined by spaces, and alternatives with `||`. A pre-release such as `7.0.0-rc.1` qualifies only for a range that names a pre-release itself, as `>=7.0.0-0` does. `alphabetical` suits tags that sort as text, such as timestamps written in full; on version numbers it goes wrong, since `v6.10.0` sorts before `v6.9.0` and any `v`-prefixed tag after every bare one.
>
> Writing back to Git is what sets this apart from tools that change the running Deployment directly. A rollback is a revert, and the version in production is the one in the repository. The image APIs reached `v1` and general availability in Flux 2.7, in September 2025, years after the rest.
>
> <br>

</details>

<details>
<summary><code>code</code></summary>

> <br>
>
> <!-- dd:code demo/flux.ts#latestTag -->
> ```ts
> /**
>  * The tag an ImagePolicy picks from those the registry scan found. Semver
>  * keeps the highest version in range; the other two rank the value
>  * `filterTags` extracts, `asc` taking the last one in order.
>  */
> export function latestTag(tags: string[], policy: Policy): Choice {
>   if (policy.kind === "semver") {
>     const inRange = semverRange(policy.range);
>     if (!inRange) return { latest: null, ranked: [], error: `invalid semver range '${policy.range}'` };
>     const ranked = tags
>       .map((tag) => ({ tag, v: parseSemver(tag) }))
>       .filter((t): t is { tag: string; v: SemVer } => t.v !== null && inRange(t.v))
>       .sort((a, b) => compareSemver(a.v, b.v))
>       .map(({ tag }) => ({ tag, by: tag }));
>     return { latest: ranked.length ? ranked[ranked.length - 1].tag : null, ranked };
>   }
>   let re: RegExp;
>   try {
>     // Go writes named groups as (?P<name>…); JavaScript as (?<name>…).
>     re = new RegExp(policy.pattern.replace(/\(\?P</g, "(?<") || ".*");
>   } catch {
>     return { latest: null, ranked: [], error: `invalid pattern '${policy.pattern}'` };
>   }
>   const ranked: { tag: string; by: string }[] = [];
>   for (const tag of tags) {
>     const m = re.exec(tag);
>     if (!m) continue;
>     const by = (policy.extract || "$0").replace(/\$(\w+)|\$\{(\w+)\}/g, (_, a, b) => {
>       const name = a ?? b;
>       return (/^\d+$/.test(name) ? m[+name] : m.groups?.[name]) ?? "";
>     });
>     if (policy.kind === "numerical" && (by === "" || Number.isNaN(Number(by)))) continue;
>     ranked.push({ tag, by });
>   }
>   const cmp = (a: { by: string }, b: { by: string }) =>
>     policy.kind === "numerical" ? Number(a.by) - Number(b.by) : a.by < b.by ? -1 : a.by > b.by ? 1 : 0;
>   ranked.sort((a, b) => (policy.order === "asc" ? cmp(a, b) : cmp(b, a)));
>   return { latest: ranked.length ? ranked[ranked.length - 1].tag : null, ranked };
> }
>
> /**
>  * What ImageUpdateAutomation does to one line of YAML: a line ending in a
>  * setter marker gets the policy's image, tag or name written into it.
>  */
> export function setImage(line: string, policies: Record<string, { image: string; tag: string }>): string {
>   const m = /^(\s*(?:-\s+)?[\w.-]+:\s*)(\S+)(\s*#\s*\{"\$imagepolicy":\s*"([^"]+)"\}\s*)$/.exec(line);
>   if (!m) return line;
>   const [, head, , marker, ref] = m;
>   const [ns, name, part] = ref.split(":");
>   const p = policies[`${ns}:${name}`];
>   if (!p) return line;
>   const value = part === "tag" ? p.tag : part === "name" ? p.image : `${p.image}:${p.tag}`;
>   return head + value + marker;
> }
> ```
> <!-- /dd:code -->
>
> <br>

</details>

## Secrets stay encrypted in Git until they're applied

A repository that describes a whole cluster has to describe its secrets too. Flux decrypts files encrypted with SOPS[^sops] as it applies them, with a key that exists only in the cluster, so the repository holds ciphertext that is safe for everyone with read access. Teams that keep secrets in a vault instead run an operator that copies them in, and Git holds only a reference to each.

<details>
<summary>In YAML</summary>

> <br>
>
> With an age key, the setup is a key pair, a rule for which fields to encrypt, and a Secret in the cluster that holds the private half:
>
> ```sh
> age-keygen -o age.agekey
> cat age.agekey | kubectl create secret generic sops-age \
>   --namespace=flux-system --from-file=age.agekey=/dev/stdin
> ```
>
> ```yaml
> # .sops.yaml, at the root of the repository
> creation_rules:
>   - path_regex: .*\.secret\.yaml$
>     encrypted_regex: ^(data|stringData)$
>     age: age1… # the public key age-keygen printed
> ```
>
> `sops --encrypt --in-place db.secret.yaml` then encrypts only the Secret's values, and the Kustomization that applies the directory gets:
>
> ```yaml
> spec:
>   decryption:
>     provider: sops
>     secretRef:
>       name: sops-age
> ```
>
> Cloud KMS keys work without a Secret, through the controller's workload identity, with `decryption.serviceAccountName`. Values a manifest needs in plain text, such as a hostname, can come from a Secret or ConfigMap through `postBuild.substituteFrom`, replacing `${var}` placeholders as the directory is built.
>
> <br>

</details>

<details>
<summary>Internals</summary>

> <br>
>
> SOPS encrypts values and leaves keys readable, so a diff of an encrypted file still shows which field changed. Each file gets a random data key that encrypts its values, and that data key is encrypted once per recipient: an age or PGP key, or a key in AWS, Azure or Google Cloud KMS or HashiCorp Vault. Adding a recipient re-encrypts the data key only. The kustomize controller decrypts in memory, between the build and the apply, so plaintext reaches only the Kubernetes API, which then holds it like any other Secret.
>
> The alternatives move the secret's source of truth. Sealed Secrets encrypts to a key that its own controller holds, so only that cluster can read the file. The External Secrets Operator leaves the values in a vault and puts in Git a resource saying which to fetch, which suits teams whose secrets already rotate there. Flux applies the reference and doesn't need to know which tool is behind it.
>
> <br>

</details>

## Bootstrap puts Flux in charge of itself

A single command installs Flux. `flux bootstrap` commits Flux's own manifests to the repository, installs the controllers from them, and creates a first source and Kustomization pointing back at that directory. From then on Flux manages its own installation like everything else, so upgrading Flux is a commit too. The Flux Operator, a separate open-source project, does the same job through a single resource.

<details>
<summary>In YAML</summary>

> <br>
>
> ```sh
> flux check --pre
> flux bootstrap github \
>   --owner=example --repository=fleet \
>   --branch=main --path=clusters/production
> ```
>
> Bootstrap creates the repository if it doesn't exist, adds a deploy key, and writes three files under `clusters/production/flux-system`: `gotk-components.yaml` with the controllers and their CRDs, `gotk-sync.yaml` with the `GitRepository` and `Kustomization` that point at `clusters/production`, and a `kustomization.yaml` that lists them. Running it again with a newer `flux` upgrades the components in Git. GitLab, Gitea, Bitbucket Server and plain Git servers have their own subcommands.
>
> Everything else is added by committing under `clusters/production`, typically Kustomizations that point at shared `infrastructure/` and `apps/` directories with a per-cluster overlay.
>
> On a cluster shared by teams, each team's Kustomizations name a ServiceAccount, with `spec.serviceAccountName`, so the controller applies with that account's permissions instead of its own. The controllers' `--no-cross-namespace-refs` flag stops a team's resources from naming sources in another team's namespace.
>
> With the Flux Operator, the installation is one resource:
>
> ```yaml
> apiVersion: fluxcd.controlplane.io/v1
> kind: FluxInstance
> metadata:
>   name: flux
>   namespace: flux-system
> spec:
>   distribution:
>     version: "2.x"
>     registry: ghcr.io/fluxcd
>   sync:
>     kind: GitRepository
>     url: https://github.com/example/fleet
>     ref: refs/heads/main
>     path: clusters/production
> ```
>
> <br>

</details>

<details>
<summary>Internals</summary>

> <br>
>
> Bootstrap is the one step outside the loop: something has to put the first controllers in the cluster. Doing it by committing their manifests first means the cluster's own sync takes over at once, and the commit history records every Flux version the cluster has run. Bootstrap is safe to rerun; it compares what is in Git and the cluster with what it would write, and changes only the difference.
>
> The Flux Operator is maintained by ControlPlane, the company that took on Flux's lead maintainers in 2024, under the AGPL. It reconciles a `FluxInstance` into the controllers, can follow a version range such as `2.x`, and includes a web interface for the state of a cluster's Flux resources, added during 2026.
>
> <br>

</details>

## Flux suits teams that already work through Git

Flux has no deploy button and, out of the box, no dashboard. It is driven through Git, Kubernetes resources and the `flux` command, and it reports through events and alerts, to chat or to a commit's status on the Git host. That suits platform teams running many clusters from repositories. Teams that want a web interface where developers watch and sync applications more often choose Argo CD, which solves the same problem from the other side.

<details>
<summary>In YAML</summary>

> <br>
>
> Alerts are two resources from the notification controller: a `Provider` that says where to send, and an `Alert` that says which events:
>
> ```yaml
> apiVersion: notification.toolkit.fluxcd.io/v1
> kind: Provider
> metadata:
>   name: slack
>   namespace: flux-system
> spec:
>   type: slack
>   channel: deploys
>   secretRef:
>     name: slack-webhook
> ---
> apiVersion: notification.toolkit.fluxcd.io/v1
> kind: Alert
> metadata:
>   name: apps
>   namespace: flux-system
> spec:
>   providerRef:
>     name: slack
>   eventSeverity: error
>   eventSources:
>     - kind: Kustomization
>       name: "*"
> ```
>
> A `Provider` of type `github` or `gitlab` sets a commit status instead, so a commit shows whether each cluster applied it. `eventSeverity: info` passes every event, `error` only failures.
>
> Day to day, `flux get all -A` shows every Flux resource and its state, `flux events --for Kustomization/apps` the history of one, and `flux logs --level=error` the controllers' logs filtered.
>
> <br>

</details>

<details>
<summary>Internals</summary>

> <br>
>
> Argo CD answers the same question with a central server. Its `Application` resources sync clusters from one place, usually one control plane for many clusters, and its web interface shows each application's objects, their health and a diff, with a button to sync. Flux usually runs one installation per cluster, each pulling for itself, though a Kustomization can apply to a remote cluster through `spec.kubeConfig`. The difference reaches Helm too: Argo CD renders charts to manifests and applies them, so `helm list` doesn't see its releases, while Flux's releases are Helm's own. Some organisations run both, Flux for the platform and Argo CD for application teams.
>
> Flux started at Weaveworks in 2016, joined the CNCF's sandbox in 2019, and graduated in November 2022. Weaveworks closed in early 2024. Most of the maintainers stayed with the project. ControlPlane hired its lead maintainer, Stefan Prodan, and several cloud vendors and GitLab publicly backed it. Releases have kept a steady pace since: 2.3 in 2024 made HelmRelease `v2` stable, 2.6 the OCI sources, 2.7 image automation, 2.8 moved to Helm 4, and 2.9 added plugins to the `flux` command.
>
> <br>

</details>

---

Start here:

- [Flux documentation](https://fluxcd.io/flux/), fluxcd.io: concepts, installation and the guides.
- [Kustomization](https://fluxcd.io/flux/components/kustomize/kustomizations/), Flux documentation: every field, the apply annotations and health checks.
- [HelmRelease](https://fluxcd.io/flux/components/helm/helmreleases/), Flux documentation: chart references, remediation and drift detection.
- [Automate image updates to Git](https://fluxcd.io/flux/guides/image-update/), Flux documentation: the three image resources end to end.
- [Manage Kubernetes secrets with SOPS](https://fluxcd.io/flux/guides/mozilla-sops/), Flux documentation: age, PGP and KMS keys.

Releases:

- [Announcing Flux 2.8 GA](https://fluxcd.io/blog/2026/02/flux-v2.8.0/), Flux blog, February 2026: Helm 4, CEL health checks for HelmReleases.
- [Announcing Flux 2.9 GA](https://fluxcd.io/blog/2026/06/flux-v2.9.0/), Flux blog, June 2026: CLI plugins, OIDC receivers.

Background:

- [OpenGitOps principles](https://opengitops.dev/), the CNCF GitOps Working Group.
- [Flux Operator](https://fluxcd.control-plane.io/operator/), ControlPlane: `FluxInstance` and the web interface.

[^kustomization]: Flux's resource for applying one directory of an artifact, not to be confused with Kustomize's own `kustomization.yaml`.
[^controller]: A program in the cluster that watches one kind of resource and keeps changing the world to match it.
[^artifact]: An archive of a source's files at one revision, with its digest, served by the source controller.
[^inventory]: The list of objects a Kustomization applied last, kept in its status, which pruning works from.
[^ssa]: The Kubernetes API's way of applying a manifest in which the server merges it and records which manager set each field.
[^sops]: A tool that encrypts the values in YAML and JSON files while leaving their keys readable.
