<h1 align="center">Dimensional Docs</h1>

<p align="center">
  <strong>Markdown docs that read short and open deep.</strong>
</p>

<p align="center">
  <a href="https://www.npmjs.com/package/@jekrch/dimensional-docs"><img alt="npm: @jekrch/dimensional-docs" src="https://img.shields.io/npm/v/%40jekrch%2Fdimensional-docs?label=%40jekrch%2Fdimensional-docs&labelColor=14171c&color=1f56d6"></a>
  <a href="https://www.npmjs.com/package/@jekrch/dmdoc"><img alt="npm: @jekrch/dmdoc" src="https://img.shields.io/npm/v/%40jekrch%2Fdmdoc?label=%40jekrch%2Fdmdoc&labelColor=14171c&color=1f56d6"></a>
  <a href="https://github.com/jekrch/dimensional-docs/actions/workflows/ci.yml"><img alt="CI" src="https://img.shields.io/github/actions/workflow/status/jekrch/dimensional-docs/ci.yml?branch=main&label=CI&labelColor=14171c"></a>
  <a href="LICENSE"><img alt="License: MIT" src="https://img.shields.io/badge/license-MIT-33529e?labelColor=14171c"></a>
</p>

<p align="center">
  <a href="https://jekrch.github.io/dimensional-docs/"><strong>Live demo</strong></a>
  &nbsp;·&nbsp;
  <a href="https://jekrch.github.io/dimensional-docs/#/intro"><strong>Start here</strong></a>
  &nbsp;·&nbsp;
  <a href="https://jekrch.github.io/dimensional-docs/playground.html"><strong>Playground</strong></a>
</p>

Every section of a dimensional doc opens with a few plain sentences and
folds its detail underneath, so a document read closed is its own summary
and any one section opens to the full story. A model writes the layers and
you check them. People skim the first layers and open what matters to them.

[Start here](https://jekrch.github.io/dimensional-docs/#/intro) is itself a
dimensional doc, with a small one running inside it. In
[the playground](https://jekrch.github.io/dimensional-docs/playground.html),
paste any Markdown, or open a file from GitHub, and see it in the reader
with lint, its short version and its outline beside it.

## Packages

| Package | What it is |
|---|---|
| [`@jekrch/dimensional-docs`](https://www.npmjs.com/package/@jekrch/dimensional-docs) | The React reader, the Vite plugin and the `dmdoc` command. |
| [`@jekrch/dmdoc`](https://www.npmjs.com/package/@jekrch/dmdoc) | The `dmdoc` command alone: one Node file with no dependencies, for `npx`. |
| [Claude Code plugin](#write-your-first-one) | The writing skill: a model drafts the layers, `dmdoc` checks them. |
| [GitHub Action](#check-documents-in-ci) | Lint, stale code snippets and layer drift on every pull request. |
| [MCP server](#read-documents-from-any-agent) | `dmdoc mcp`: outline, find and open sections from any agent. |

Both npm packages are published from CI with
[provenance](https://docs.npmjs.com/generating-provenance-statements).

## What it looks like

Here is one section, as GitHub shows it. Open the blocks under it:

> **Failed deliveries retry for up to a day**
>
> A delivery that fails is retried after 30 seconds, then after twice as long
> each time, until the gap reaches six hours. After 24 hours it stops and
> marks the event failed.
>
> <details>
> <summary>Explanation</summary>
>
> Doubling the gap retries quickly after a brief blip and backs off through a
> long outage, so a receiver that comes back isn't flooded the moment it
> recovers. The six-hour cap keeps the gap from outgrowing the day. Each gap
> also gets up to 10% random jitter, so receivers that failed together aren't
> all retried in the same second.
>
> </details>
>
> <details>
> <summary>Reference</summary>
>
> | Setting | Value |
> |---|---|
> | First retry | 30 seconds after the failure |
> | Growth | each gap twice the last, ±10% jitter |
> | Longest gap | 6 hours |
> | Gives up | 24 hours after the first attempt, 12 retries in all |
>
> </details>

## Write your first one

Install the writing skill in Claude Code:

```sh
claude plugin marketplace add jekrch/dimensional-docs
claude plugin install dimensional-docs@dimensional-docs
```

Ask for a document in plain words ("Write a design doc for our webhook
retries as a dimensional doc, from these notes"), then check it and read
the short version alone (Node 20 or later):

```sh
npx @jekrch/dmdoc lint docs/retries.md
npx @jekrch/dmdoc versions docs/retries.md
```

To start from a Markdown file you already have, `npx @jekrch/dmdoc init
README.md --write` adds the front matter and legend, and lint says what to
write next. To start a whole docs site, `npx @jekrch/dmdoc new my-docs`
makes one: pages in `docs/`, the reader, lint, and a GitHub Pages workflow.

The file folds on GitHub as it is. To read it in the reader, or send it to
someone, write it as one web page that needs nothing else, with its figures
live:

```sh
npx @jekrch/dmdoc html docs/retries.md --figures docs/retries.figures.tsx -o retries.html
```

In Claude, the skill does this itself and publishes the page as an artifact.

## Check documents in CI

The repo is a GitHub Action. On each pull request it lints every
dimensional document, fails when a quoted code snippet no longer matches
the repo (with the diff in the job summary), and flags sections whose
layers changed out of step, such as a new number in a deeper layer under an
unchanged first layer:

```yaml
- uses: actions/checkout@v4
  with:
    fetch-depth: 0
- uses: jekrch/dimensional-docs@main
```

[The dmdoc command](demo/content/reference/cli.md) lists its inputs, and
the `dmdoc drift` command it runs.

## Read documents from any agent

`dmdoc mcp` serves a folder of documents over the Model Context Protocol,
so any agent that speaks it reads the outline first, finds a section, and
opens just that section at the layer it needs:

```sh
claude mcp add docs -- npx -y @jekrch/dmdoc mcp docs
```

[The dmdoc command](demo/content/reference/cli.md) has the JSON for other
clients and what each tool returns.

The rest of this README is the React reader, for showing documents as a
docs site, as help over an app, or embedded in another page.

## The reader

A page-wide layer switch, a switch on every section that swaps its layer in
place, a rail that tracks the reader, term sidenotes and popovers, facets
(code) in the margin, and motion that never loses the reader's place. It was
extracted from the Guide in [comic-snaps](https://snaps.jacobkrch.com). Its
only dependencies are React and React DOM (19 or later).

### Install

```sh
npm install @jekrch/dimensional-docs
```

Import the styles once, next to the components:

```ts
import "@jekrch/dimensional-docs/styles.css";
```

The Vite plugin at `@jekrch/dimensional-docs/vite` needs Vite 6 or later.
Documents render with React and that plugin; there's no remark/MDX plugin
yet, so sites built on Docusaurus, Starlight or Nextra can't use it
directly.

### Quick start

A document is Markdown. Each section's prose is its first layer, and every
other layer is a `<details>` block named after it. While drafting, write
the layers as colon fences:

```markdown
---
dimensional: 0.5
layers: explain
---

# Webhooks

Guide · Layers: overview · explanation · reference

## Failed webhooks retry for up to a day

A failed delivery is retried after 30 seconds, then after twice as
long each time, until the gap reaches six hours.

::: explanation
Doubling the gap keeps a receiver that is down from being flooded…
:::
```

The published form quotes each block's lines with `>`. For a file people
will edit by hand, `blocks: plain` in the front matter writes them as they
are; `dmdoc format --blocks plain` converts one.

Publish it, which also fills any code facets from the repo, and check it:

```sh
npx @jekrch/dmdoc format webhooks.src.md -o webhooks.md --root .
npx @jekrch/dmdoc lint webhooks.md --root .
```

Render it with the Vite plugin:

```ts
// vite.config.ts
import { dimensional } from "@jekrch/dimensional-docs/vite";
export default defineConfig({ plugins: [react(), dimensional()] });
```

```tsx
/// <reference types="@jekrch/dimensional-docs/client" />
import { DimDoc, markdownPage, hashRoute } from "@jekrch/dimensional-docs";
import doc from "./webhooks.md?dimensional";

<DimDoc title="Docs" levels={doc.levels} route={hashRoute()}>
  {markdownPage(doc, { id: "webhooks" })}
</DimDoc>
```

For several documents, a JSON manifest and `markdownCollection` give
`DimDoc` all of its pages at once.

## Reference

| Page | Covers |
|---|---|
| [The Markdown form](demo/content/reference/format.md) ([live](https://jekrch.github.io/dimensional-docs/#/format)) | the published and authoring forms, code tabs, citations |
| [Components](demo/content/reference/components.md) ([live](https://jekrch.github.io/dimensional-docs/#/components)) | `DimDoc` and its pages, routes and storage, page, overlay and embedded hosts, figures, search, saving a page |
| [Docs sites](demo/content/reference/sites.md) ([live](https://jekrch.github.io/dimensional-docs/#/sites)) | the Vite plugin, collection manifests, `allLayers`, compiling from source |
| [Themes](demo/content/reference/themes.md) ([live](https://jekrch.github.io/dimensional-docs/#/themes)) | the built-in themes, theme objects and tokens, CSS themes, animated changes, light/dark/auto, the cascade layer |
| [The dmdoc command](demo/content/reference/cli.md) ([live](https://jekrch.github.io/dimensional-docs/#/cli)) | lint, format, versions, find, refresh, drift, html, the GitHub Action, the `/tools` functions, agent instructions, the Claude Code skills |

The format itself is specified in
[docs/dimensional-docs.md](docs/dimensional-docs.md). For why it exists and
how the reader behaves, start with [Start here](demo/content/intro.md) and
[The reader](demo/content/framework.md).

## Contributing

[CONTRIBUTING.md](CONTRIBUTING.md) covers the source layout, the checks,
the browser tests and how the skills are built.

## License

[MIT](LICENSE)
