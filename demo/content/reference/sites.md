---
dimensional: 0.5
layers:
  - name: Overview
    holds: what it is and when to reach for it
  - name: Usage
    holds: the code to copy, and what it does
  - name: Details
    holds: every option, edge case and limit
---

# Docs sites

Reference · Layers: overview · usage · details

For a docs site, the Vite plugin parses documents at build time, a JSON manifest gathers them into one collection with a shared glossary, and `allLayers` puts every layer into the HTML for find-in-page and search engines. This site is built that way, from the files in [demo/content](https://github.com/jekrch/dimensional-docs/tree/main/demo/content).

## The Vite plugin parses documents at build time

The plugin turns `?dimensional` imports into the parsed model, so the page ships no Markdown and no parser. It fills code bindings from the repo, colours code with Shiki when it's installed, bundles the images a document names, and reloads when a document or a file it quotes changes. It needs Vite 6 or later.

<details>
<summary>Usage</summary>

> <br>
>
> ```ts
> // vite.config.ts
> import { dimensional } from "@jekrch/dimensional-docs/vite";
> export default defineConfig({ plugins: [react(), dimensional()] });
> ```
>
> ```tsx
> /// <reference types="@jekrch/dimensional-docs/client" />
> import doc from "./guide.md?dimensional";              // a ParsedDoc
> import docs from "./docs/collection.json?dimensional"; // a Collection
>
> <DimDoc {...markdownCollection(docs)} route={hashRoute()} allLayers />
> ```
>
> <br>

</details>

<details>
<summary>Details</summary>

> <br>
>
> - Code bindings (`dd:code` and the authoring form's `::: code path#symbol`) are filled from the repo as it is at build time, so the code a reader sees can't drift. The repo is the nearest directory above Vite's root with a `.git`, or `dimensional({ root })`.
> - Code blocks are coloured by language at build time when [Shiki](https://shiki.style) is installed (`npm i -D shiki`, an optional peer). The page ships each block's runs, not a highlighter. Each theme colours six kinds (`--dd-code-keyword`, `-string`, `-function`, `-constant`, `-comment`, `-punct`; `codeKeyword` and so on in a theme object). Without Shiki, for a language it doesn't know, or with `highlight: false`, code shows plain.
> - Images a document names by a relative path are bundled like any other asset.
> - Editing a document, or a file one of its bindings quotes, reloads it.
> - Diagnostics are build warnings. `dimensional({ strict: true })` makes errors (a broken fold, a binding that can't be read) fail the build. `code: false` and `assets: false` turn the fill and the bundling off.
> - `runtime` builds the script a saved web page runs on; see [saving a page](components.md#readers-can-save-a-page-as-html-or-markdown).
>
> <br>

</details>

<details>
<summary><code>code</code></summary>

> <br>
>
> <!-- dd:code src/vite/index.ts#DimensionalPluginOptions -->
> ```ts
> export interface DimensionalPluginOptions {
>   /**
>    * Build a page runtime with the app, so "Save → Web page" (`DimDoc`'s
>    * `exportHtml`) writes a page that comes up live: figures, motion,
>    * popovers and search, from the file alone. Name the module that
>    * exports the figure registry: `{ figures: "./figures.tsx" }`. The runtime
>    * holds React, the framework and the figures (a few hundred KB); each
>    * saved page carries it. Without it, a saved page is a static copy.
>    */
>   runtime?: RuntimeOptions;
>   /**
>    * The repo that code bindings (`dd:code`, `::: code`) are read from:
>    * by default the nearest directory above Vite's root with a `.git`.
>    */
>   root?: string;
>   /** Fill code bindings from the repo at build time. Default true. */
>   code?: boolean;
>   /**
>    * Bundle the images a document names by a relative path, so they get
>    * hashed URLs like any other asset. Default true.
>    */
>   assets?: boolean;
>   /**
>    * Fail on a syntax error or a binding that can't be read, rather than
>    * warn. Default false.
>    */
>   strict?: boolean;
>   /**
>    * Colour code blocks by language at build time, with Shiki if it is
>    * installed (an optional peer: `npm i -D shiki`). Without it, or set
>    * false, code shows plain. Default true.
>    */
>   highlight?: boolean;
>   /**
>    * Typeset TeX (`$…$`, `$$…$$`) at build time with KaTeX if it is
>    * installed (an optional peer: `npm i -D katex`), and import its
>    * stylesheet with the document. Without it, or set false, maths shows as
>    * written. Default true.
>    */
>   math?: boolean;
> }
> ```
> <!-- /dd:code -->
>
> <br>

</details>

## A JSON manifest gathers documents into a collection

A collection is a JSON manifest beside the documents. It gives the reading order, "builds on" links between pages, and one glossary. Groups become headings in the rail, nest inside each other, and can name the folder their files sit in. Each document keeps its own footnotes, so it still reads on GitHub.

<details>
<summary>Usage</summary>

> <br>
>
> ```json
> {
>   "title": "Dimensional Docs",
>   "glossary": "Glossary",
>   "pages": [
>     { "file": "framework.md", "label": "The framework" },
>     {
>       "group": "Examples",
>       "dir": "examples",
>       "pages": [
>         { "file": "bloom.md", "label": "Bloom filters", "buildsOn": ["framework"] },
>         { "group": "Indexes", "dir": "indexes", "pages": [{ "file": "gist.md" }, { "file": "gin.md" }] }
>       ]
>     }
>   ]
> }
> ```
>
> A page's `id` defaults to its file name without `.md`, `label` to its title, and `levels` (on the collection) to the first page's.
>
> <br>

</details>

<details>
<summary>Details</summary>

> <br>
>
> An entry with `pages` is a group: a heading in the rail over its pages, which may be groups in turn, so the rail nests. A group's `dir` is the folder its files sit in, relative to the group around it, so `gin.md` in a group with `"dir": "indexes"` inside one with `"dir": "examples"` is `examples/indexes/gin.md`; leave it out to keep the files where they are. A page can also name its own `group`, a heading or a list of them outermost first, and neighbouring pages that share one sit under it. Ids stay the file name alone, so moving a page into a folder keeps its links.
>
> A term defined word for word the same on two pages is introduced once, on the first, and later pages point back to it. A link from one document to another by file (`example.md#step`) goes to that page and section.
>
> Without Vite, `loadCollection(manifest, read)` from `@jekrch/dimensional-docs/tools` builds the same `Collection` from strings. `dmdoc lint collection.json` checks a manifest; see [the dmdoc command](cli.md).
>
> <br>

</details>

## allLayers puts every layer in the HTML

With `allLayers`, every layer of every section is in the page, not only the one shown. The browser's find-in-page reaches them, a server render carries the whole document for search engines, and with scripts off every layer shows in order. It costs page weight, so it's off by default.

<details>
<summary>Usage</summary>

> <br>
>
> Turn it on for a docs site and leave it off for an app overlay like comic-snaps' Guide. The layers that aren't showing wait as `hidden="until-found"`, so find-in-page opens a section to the layer a match is in. With scripts off, each layer shows under its level's name.
>
> <br>

</details>

<details>
<summary>Details</summary>

> <br>
>
> React writes `hidden` only as a flag, so the server's HTML hides folded layers with CSS and the client upgrades them after hydrating; find-in-page reaches them once scripts have run. Folded layers show figures as their fallbacks.
>
> <br>

</details>

## A git install can compile the TypeScript source

The package's exports carry a `dimensional-source` condition that points at the TypeScript in `src/` instead of `dist/`. An app that installs the package from git can opt in and compile the source itself, so the install needs no build step. An app that doesn't set the condition gets `dist/`, as it would from npm.

<details>
<summary>Usage</summary>

> <br>
>
> ```ts
> // vite.config.ts (and vitest.config.ts)
> import { defaultClientConditions } from "vite";
> export default defineConfig({ resolve: { conditions: ["dimensional-source", ...defaultClientConditions] } });
> ```
>
> ```jsonc
> // tsconfig.json
> { "compilerOptions": { "customConditions": ["dimensional-source"] } }
> ```
>
> <br>

</details>

<details>
<summary>Details</summary>

> <br>
>
> It exists because Bun won't run a git dependency's `prepare` script with its devDependencies, so a git install can't build `dist/` itself.
>
> <br>

</details>
