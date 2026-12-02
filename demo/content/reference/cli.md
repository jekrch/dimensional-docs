---
dimensional: 0.5
layers:
  - name: Overview
    holds: what it is and when to reach for it
  - name: Usage
    holds: the commands to copy, and what they do
  - name: Details
    holds: every option, rule, edge case and limit
---

# The dmdoc command

Reference · Layers: overview · usage · details

`dmdoc` lints, formats, cuts and searches dimensional documents in either form, and writes one as a web page. It comes with this package, and on its own as [`@jekrch/dmdoc`](https://github.com/jekrch/dimensional-docs/tree/main/packages/dmdoc): one Node file with no dependencies, so `npx @jekrch/dmdoc lint doc.md` runs it anywhere without pulling in React or Vite. The same tools are functions for build scripts.

## Ten commands cover the toolchain

`new` starts a docs site, `init` converts plain Markdown, `lint` checks a document or a collection, `format` writes the published form, `versions` cuts one layer or the outline, `find` says which sections mention something, `refresh` re-quotes code from the repo, and `drift` flags layers that changed out of step. The checks exit 1 when something is off, so they can run in CI. `html` writes a document as one web page, and `mcp` serves documents to any agent.

<details>
<summary>Usage</summary>

> <br>
>
> ```sh
> dmdoc new my-docs                   # a docs site: pages in docs/, lint, GitHub Pages
> dmdoc init notes.md --write          # front matter, title and legend for a plain file
> dmdoc lint docs/*.md --root .        # structure + writing rules; exits 1 on errors
> dmdoc lint docs/collection.json      # a manifest, its documents, and what spans them
> dmdoc format doc.src.md -o doc.md    # authoring form → published form
> dmdoc format doc.src.md -o doc.md --check
> dmdoc format doc.md --blocks plain --write  # blocks unquoted, for editing by hand
> dmdoc versions doc.md --short        # or --full, --layer reference, --outline, --path <section>
> dmdoc versions doc.md --outline      # the numbered headings
> dmdoc versions doc.md --write        # doc.short.md, doc.full.md, doc.outline.md
> dmdoc find "word budgets" docs/*.md  # which sections mention it, with their --path numbers
> dmdoc refresh doc.md                 # re-quote every dd:code binding from the repo
> dmdoc refresh doc.md --check --diff  # exit 1 if any snippet is stale, and show how
> dmdoc drift docs/*.md --since main   # layers and quoted code changed out of step
> dmdoc lint docs/*.md --format github # GitHub annotations instead of text
> dmdoc html doc.md -o doc.html        # one web page; --figures makes its figures live
> dmdoc mcp docs                       # serve docs/ to an agent over MCP (stdio)
> ```
>
> Without installing anything, put `npx @jekrch/dmdoc` in place of `dmdoc`.
>
> <br>

</details>

## new starts a docs site

`new` makes a site in a new folder: a Vite app that shows the Markdown pages in its `docs/` in the reader, two starter pages that explain how to add more, a `check` script that lints them, and workflows that publish the site to GitHub Pages and lint pages on pull requests.

<details>
<summary>Usage</summary>

> <br>
>
> ```sh
> npx @jekrch/dmdoc new my-docs                      # title "My docs", from the folder
> npx @jekrch/dmdoc new handbook --title "Team handbook"
> cd my-docs && npm install && npm run dev
> ```
>
> The folder defaults to `docs` and must be new or empty. The site depends on the minor version of `@jekrch/dimensional-docs` and `@jekrch/dmdoc` that made it (`^0.3.0` from dmdoc 0.3.x), and the next steps it prints use the package manager that ran it (npm, pnpm, yarn or bun).
>
> <br>

</details>

## init starts a document from plain Markdown

`init` adds what a Markdown file needs before lint can coach it: front matter naming the layer model, a title if there's none, and the legend under it. A README's one-line `<h1>` becomes the title. It keeps what's already there, so running it twice changes nothing. Lint on a file that isn't a dimensional document yet gives one message pointing here.

<details>
<summary>Usage</summary>

> <br>
>
> ```sh
> dmdoc init README.md --write                    # explain: overview · explanation · reference
> dmdoc init runbook.md --write --layers procedure
> dmdoc init notes.md -o notes.src.md --blocks plain
> dmdoc lint README.md                            # then write what it asks for
> ```
>
> `--layers` takes a starter model (`explain`, `procedure`, `decision`, `report`, `audience`, `scope`, `teach`), and `--blocks plain` writes `blocks: plain` into the front matter. The writing skill converts the rest: it writes each section's first layer and moves the existing text into the layers it belongs to.
>
> <br>

</details>

## lint checks everything a script can check

Errors are things that break a document somewhere, such as a block that doesn't close or a code binding that names no real file. Warnings are writing rules, such as word budgets and long headings. Whether each layer reads well and holds what the model says is a judge's work, not a script's. On a `.json` manifest, `lint` checks the collection too.

<details>
<summary>Usage</summary>

> <br>
>
> **Errors**: a file that isn't a dimensional document at all (one message, pointing at `init`), blocks that don't close, quote depth, the blank lines around `<details>`, summaries that name no layer or facet, layers out of order, skipped, repeated or past the model, headings inside blocks, footnotes used but not defined, citations that name no source or could name several, and code bindings that name no real file or symbol.
>
> **Warnings**: word budgets (80 words for the first layer and 400 for the second, or `budgets: [60, 300]` in front matter), headings over ten words, `<br>` spacers, a block quoted or plain against the front matter's `blocks:`, unused footnotes, figures without a fallback, stale snippets, blockquotes (once a run), and Markdown the parser would drop (`<u>`, `<del>`, nested lists, HTML blocks such as `<table>`). The older form (level codes, nested layers) gets a warning that `format` updates it.
>
> <br>

</details>

<details>
<summary>Details</summary>

> <br>
>
> Whether the first layer reads through, each layer holds what the model says, and each stands on its own (R1–R3 in the spec) is left to a judge.
>
> On a `.json` manifest, `lint` checks its shape (a title, pages naming files, unique ids, "builds on" naming an earlier page), lints each document, and warns about a term defined differently on two pages and about a link to another page's section that isn't there.
>
> <br>

</details>

## format writes the published form

`format` turns either form into the published one: colon fences become `<details>` blocks with their quotes, blank lines and spacers, and code bindings are filled from the repo. A current published document comes back unchanged apart from spacing, and parses to the same model.

<details>
<summary>Usage</summary>

> <br>
>
> `::: figure` becomes a `dd:figure` binding, and `::: code path#symbol` a `dd:code` binding filled from the repo. `format` names each layer's block, moves nested layers out side by side, and turns a `Levels: L1 x · L2 y` legend into `Layers: x · y`. `--check` writes nothing and exits 1 when the output would differ.
>
> `--blocks plain` writes every block's lines as they are, with no `>` and no `<br>` spacers, and sets `blocks: plain` in the front matter; `--blocks quoted` goes back. Without it, `format` keeps the document's own style.
>
> <br>

</details>

## versions cuts a document at one layer

`versions` cuts each section at the chosen layer as it's written. A section without that layer gives the last one it has before it. `--outline` gives just the numbered headings, and `--path` opens one section with every layer.

<details>
<summary>Usage</summary>

> <br>
>
> Section-level figures stay in every version, and only the footnotes a version uses come along. `--facets` adds each section's code. `--path 0` opens the intro. `--path 2 --layer reference` gives just that layer of section 2 (and its code), for a reader that already has the first. `--write` puts `doc.outline.md`, `doc.short.md` and `doc.full.md` beside the source.
>
> <br>

</details>

## find says which sections mention a query

`find` lists the sections that mention a query, best first, with each section's number for `--path` and the layer or facet each hit is in. It matches the way the reader's find bar does: every word in one block, case and accents folded, and a "quoted phrase" kept together.

## mcp serves documents to any agent

`mcp` runs a Model Context Protocol server over stdio, so Claude, Cursor, Codex, Copilot or any other agent that speaks MCP reads documents the way they're meant to be read. Its tools follow the reading path: the outline first, `find` to locate a section, then `open` for that section alone, at the layers it needs. Nothing it does writes a file.

<details>
<summary>Usage</summary>

> <br>
>
> ```sh
> claude mcp add docs -- npx -y @jekrch/dmdoc mcp docs
> ```
>
> Any other client takes the same command in its MCP settings:
>
> ```json
> { "mcpServers": { "docs": { "command": "npx", "args": ["-y", "@jekrch/dmdoc", "mcp", "docs"] } } }
> ```
>
> The tools: `outline` (every document's title, layers and numbered headings), `find` (which sections mention a query, and in which layer), `open` (one section, every layer or the ones named) and `read` (a whole document at one layer, the first by default).
>
> <br>

</details>

<details>
<summary>Details</summary>

> <br>
>
> `mcp` takes files and directories, `.` by default. A directory is searched for `.md` files that are dimensional documents, skipping hidden folders, `node_modules`, `dist`, `build`, `coverage`, `out`, `vendor` and the `.short`, `.full` and `.outline` versions `versions --write` makes. A tool names a document by its path or, when only one has it, its file name, and is refused any file the server wasn't started on. Files are read on every call, so edits show at once. Messages are JSON-RPC 2.0, one per line, on protocol revisions 2024-11-05 to 2025-06-18.
>
> <br>

</details>

## refresh keeps quoted code current

`refresh` re-quotes every `dd:code` binding from the repo, and `--check` exits 1 when a quote has gone stale. A binding names a file and, optionally, a symbol or a line range in it.

<details>
<summary>Usage</summary>

> <br>
>
> A code ref is `path#symbol`, `path#L10-L20` or a bare path, with `through=`, `from="…"` and `to="…"` to widen or narrow a symbol's quote. The repo root is the nearest directory with a `.git`, or `--root`.
>
> <br>

</details>

## drift flags layers that changed out of step

`drift` compares each document with its version at a commit (`HEAD` by default) and warns where one part changed and another that should follow didn't. A deeper layer states a new number under an unchanged first layer, a value changed in one layer and not another, or a file the section quotes changed under unchanged prose.

<details>
<summary>Usage</summary>

> <br>
>
> ```sh
> dmdoc drift docs/*.md                  # against HEAD: what you haven't committed
> dmdoc drift docs/*.md --since main     # everything on this branch
> dmdoc drift docs/*.md --strict         # exit 1 on any warning
> ```
>
> Run it after revising a document, or let the GitHub Action below run it on each pull request. Each warning names the section and what to compare.
>
> <br>

</details>

<details>
<summary>Details</summary>

> <br>
>
> | Check | Fires when | Doesn't fire on |
> |---|---|---|
> | `first-layer-stale` | a deeper layer states a number it didn't before, and the first layer is unchanged | rewording, renamed symbols, detail that was only cut |
> | `fact-drift` | a number or `` `code` `` name was replaced in one layer, and another layer had it before and still has it | a fact moved from one layer to another, or cut without a replacement |
> | `code-drift` | a file a `dd:code` binding or `::: code` facet quotes changed, and none of the section's prose did | files no section quotes |
>
> Sections are matched by id, then by heading, so a renamed section, a new one or a new document has nothing to drift from. Prose means a layer's own text: code fences, quoted snippets, facets and HTML comments are left out. The changed files are `git diff --name-only <ref>`, committed or not, and the older document is `git show <ref>:<path>`. Every finding is a warning; `--strict` makes them fail. `--json` and `--format github` work as they do for `lint`.
>
> These are checks a script can make without a model. Whether a first layer still says what its section does is the judge's question, and drift only points it at the sections worth asking about.
>
> <br>

</details>

## html writes a document as one web page

`html` writes a document as one page that needs nothing else: the reader with every layer, search, terms, code and the colour switch. Given the module that draws its figures, it builds them in too, so the page can be opened from disk, attached to a message or published as a Claude artifact.

<details>
<summary>Usage</summary>

> <br>
>
> ```sh
> dmdoc html retries.md -o retries.html                                 # figures show their fallbacks
> dmdoc html retries.md --figures retries.figures.tsx -o retries.html   # figures live
> dmdoc html retries.md --figures retries.figures.tsx --css site.css --theme teal -o retries.html
> ```
>
> The figures module exports `FIGURES`, each figure's name to a React component, as a site gives `DimDoc`:
>
> ```tsx
> import { useDocState, type FigureRegistry } from "@jekrch/dimensional-docs";
> import "./retries.figures.css";
>
> function RetryGaps() {
>   const [cap, setCap] = useDocState<number>("cap", 6);
>   return <input type="range" min={1} max={12} value={cap} onChange={(e) => setCap(+e.target.value)} />;
> }
>
> export const FIGURES: FigureRegistry = { "retry-gaps": RetryGaps };
> ```
>
> <br>

</details>

<details>
<summary>Details</summary>

> <br>
>
> The page holds the stylesheet, the prebuilt page runtime (React and the framework, about 120 KB gzipped), the document as data with its images and code filled in, and the figures. The runtime and stylesheet alone come to about 440 KB, so a page starts there.
>
> The figures are built with esbuild into a second script. Their imports of `react`, `react/jsx-runtime`, `react-dom` and `@jekrch/dimensional-docs` become the page's own copies, so they need not be installed and a figure's `useDocState` reaches the page. Other packages are bundled from the project. CSS the module imports comes along, and so do `?raw` and `?dimensional` imports as the Vite plugin gives them. `--framework <path>` names the module figures import the framework by when it isn't the package, as in this repo's demo. esbuild comes from the project; without one, `dmdoc` installs a pinned copy once into `~/.cache/dmdoc`.
>
> `--theme` takes a family that follows the reader's colour scheme, `cobalt` (the default), `ember`, `teal`, `rfc` or `draft`; an editor palette, `solarized`, `catppuccin` or `nord`; or one theme by name. `--artifact` leaves out the download control, for a host that never lets a page save a file, such as a Claude artifact. Code is coloured when the project has Shiki. Errors in the document are reported and exit 1, but the page is still written. A figure the document names and the module doesn't register is reported and shows its fallback.
>
> The page also holds a static copy, the reader rendered in Node with every layer in the markup and each figure at its fallback. A reader without scripts or a crawler gets that, each folded layer under its name, and everyone sees it until the runtime starts and takes its place. Light or dark follows the reader's colour scheme, or the `data-theme` of the page showing it, as a Claude artifact's viewer sets it, until the reader picks one. The reader's own "Save → Web page" writes the same kind of file from a running site.
>
> <br>

</details>

## One GitHub Action checks every pull request

The repo is also a GitHub Action. It finds every dimensional document, lints it, fails when a quoted snippet no longer matches the code, and runs `drift` against the pull request's base. Problems show as annotations on the changed lines, the job summary shows each stale snippet's diff, and it can keep one pull request comment up to date.

<details>
<summary>Usage</summary>

> <br>
>
> ```yaml
> # .github/workflows/docs.yml
> name: Docs
> on: pull_request
> jobs:
>   check:
>     runs-on: ubuntu-latest
>     steps:
>       - uses: actions/checkout@v4
>         with:
>           fetch-depth: 0 # drift compares with the base commit
>       - uses: jekrch/dimensional-docs@main
> ```
>
> To rewrite stale snippets instead of failing, and commit them back:
>
> ```yaml
>       - uses: jekrch/dimensional-docs@main
>         id: docs
>         with:
>           refresh: write
>       - if: steps.docs.outputs.refreshed != ''
>         run: |
>           git config user.name github-actions
>           git config user.email github-actions@users.noreply.github.com
>           git commit -am "refresh doc snippets" && git push
> ```
>
> <br>

</details>

<details>
<summary>Details</summary>

> <br>
>
> | Input | Default | |
> |---|---|---|
> | `files` | every tracked `.md` with `dimensional:` in its front matter | paths or git pathspecs (`docs`, `docs/**/*.md`); a named `.json` manifest is linted as a collection |
> | `root` | `.` | where code bindings are read from |
> | `lint` | `true` | errors fail the job, warnings annotate |
> | `refresh` | `check` | `check` fails on a stale snippet and shows its diff; `write` rewrites it; `off` |
> | `drift` | `warn` | `warn` annotates, `fail` fails the job, `off` |
> | `since` | the pull request's base, or the push's previous commit | what `drift` compares with |
> | `comment` | `false` | `true` keeps one comment on the pull request and deletes it once the docs are clean; needs `pull-requests: write` |
>
> Outputs: `errors`, `warnings`, and `refreshed` (the files `refresh: write` changed). With a shallow checkout the action fetches the base commit itself; when it can't, it skips `drift` with a notice. It runs the CLI bundle in the action's own checkout on the runner's Node, so there's nothing to install.
>
> <br>

</details>

## The same tools run as functions

For build scripts and tests, `@jekrch/dimensional-docs/tools` exports what the command runs. The functions take strings and a reader for the repo's files, and touch no files themselves.

<details>
<summary>Usage</summary>

> <br>
>
> `lintDimensional`, `formatDimensional`, `cutVersion`, `refreshSnippets`, `driftDimensional`, `extractSnippet`, `buildTree`, `fillSnippets`, `checkManifest`, `loadCollection`, `lintCollection`. The reader is a `SourceReader`, `path => text | null`.
>
> <br>

</details>

## The writing skill installs as a Claude Code plugin

The writing skill writes, revises, converts and checks dimensional documents. It is a folder carrying the `dmdoc` command as one Node file, and Claude Code installs it as a plugin.

<details>
<summary>Usage</summary>

> <br>
>
> ```
> /plugin marketplace add jekrch/dimensional-docs
> /plugin install dimensional-docs@dimensional-docs
> ```
>
> From a terminal: `claude plugin marketplace add jekrch/dimensional-docs`, then `claude plugin install dimensional-docs@dimensional-docs`. The skill loads as `dimensional-docs:dimensional-docs`.
>
> Without plugins, or to vendor the skill into one repository, copy `skill/dimensional-docs/` into `~/.claude/skills/` (or a project's `.claude/skills/`).
>
> To set how your documents should read, say "interview me about my doc preferences". The skill asks up to six questions (readers, complexity, voice, length, shape, what to avoid) and saves the answers to `~/.claude/dimensional-docs/preferences.md`. A team's house style goes in `.dimensional-docs/preferences.md` at the repository root and wins there. The skill offers the interview the first time it runs. Later, it updates the file when you say a correction should stick, and asks first when a correction looks like it applies to every document.
>
> <br>

</details>

<details>
<summary>Details</summary>

> <br>
>
> `skill/dimensional-docs/` is the layout the spec's §5 describes: `SKILL.md` (the spec's first layer plus the procedure) and `PROTOCOL.md` (the spec), plus `PREFERENCES.md`, which it loads only to interview someone or update their saved preferences. The folder also has the CLI as `dmdoc.mjs` and a shell wrapper.
>
> The plugin has no version number, so each commit that changes `skill/` is an update. Third-party marketplaces don't auto-update unless you turn it on in `/plugin` → Marketplaces, so run `claude plugin update dimensional-docs` to pick one up.
>
> <br>

</details>
