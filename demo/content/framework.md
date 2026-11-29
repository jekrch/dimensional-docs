---
dimensional: 0.5
layers: explain
---

# Pages that change depth and keep your place

The reader · Layers: overview · explanation · reference

The reader is the React side of Dimensional Docs. It shows dimensional Markdown as a docs site, as help that slides over an app, or inside another site's layout, with a layer switch for the page and one by every section. This page covers how it behaves and how to put it in your own pages; the reference pages have every option.

## Each section holds multiple layers

A section opens with its first layer[^layer]. With every section at its first layer, the document is a short piece that reads start to finish. Other layers swap in to show the same section differently: with more detail, from another angle, or for a different reader.

A layer model[^layer-model] names what each layer holds. This page uses overview, explanation and reference, but an author can define whatever axis fits the document. The reference layer shows the Markdown.

<details>
<summary>Explanation</summary>

> <br>
>
> Three rules keep a dimensional document readable. First, the first layer reads straight through: set every section to its first layer and the result is one continuous piece. Second, the layer model means the same thing in every section, so switching the whole page moves every section the same way. Third, each layer stands on its own without repeating the layers beside it.
>
> Code, figures and term definitions sit beside a section. Each is a facet[^facet] and opens at any layer, so a reader who wants the code can get to it without switching the prose to a reference layer first.
>
> Depth is the most common axis, though not the only one. A how-to might use steps, reasons and troubleshooting. A lesson might use the idea, how it works and why it works, as [the example](examples/data-structures/example.md) does. A spec might use product, engineering and operations. Whatever the names, they mean the same thing in every section of one document.
>
> <br>

</details>

<details>
<summary>Reference</summary>

> <br>
>
> A section in published Markdown, which folds on GitHub with no build step. Each additional layer is a `<details>` block named after its layer, quoted once. The blocks sit side by side under the first layer, so on GitHub every layer is one click away:
>
> ```markdown
> ## Relit photos hash almost identically
>
> The hash keeps only the broad pattern of light and dark, so a photo
> and its restoration land a few bits[^hamming] apart.
>
> <details>
> <summary>Explanation</summary>
>
> > <br>
> >
> > The image is shrunk to 32 × 32 grey and run through a DCT…
> >
> > <br>
>
> </details>
>
> <details>
> <summary>Reference</summary>
>
> > <br>
> >
> > imagehash resizes with Lanczos, then keeps the top-left 8 × 8…
> >
> > <br>
>
> </details>
>
> [^hamming]: The number of bit positions where two hashes differ.
> ```
>
> The layers are named in front matter, as a starter model (`layers: explain`) or a list of names, and in the legend under the title. [The Markdown form](reference/format.md) has the starter models, the drafting form and every rule.
>
> A section may stop early. One whose first layer says everything needs no other layers, and its switch offers only the layers it has.
>
> <br>

</details>

## Readers switch layers and keep their place

The switch in the bar sets the whole page to one layer, and each section has its own switch for changing layers in place. A rail follows the section being read. A term[^term] is defined beside the text where it first appears and in a popover after that, and code opens in the margin. Keyboard shortcuts work too, the page remembers each reader's layer and place, and on phones the rail and margin become sheets.

<details>
<summary>Explanation</summary>

> <br>
>
> The page switch has a position for each layer. A section's switch moves that section alone, and the page switch then shows no position pressed until it's used again. When a section changes layers, its heading stays put and the new text settles in below it, so the line being read doesn't jump.
>
> The rail lists the pages, the current page's sections and its sources. It marks the section in view and ticks the pages read to the end. On a phone it becomes a contents sheet.
>
> A term[^term] is set as a definition at its first use, with a sidenote beside it on wide screens. Later uses open a popover, and every term also collects on a glossary page. A citation is a raised number, as in an encyclopedia: hovering or tapping it shows the source, and the popover's foot goes to it in the numbered list at the end. Facets open in the margin beside their section on wide screens and as a sheet on phones.
>
> The layer setting, scroll positions and pages read are kept through a storage adapter, so a returning reader finds the page as they left it.
>
> <br>

</details>

<details>
<summary>Reference</summary>

> <br>
>
> | Key | Does |
> |---|---|
> | `D` | Steps the page to its next layer, wrapping back to the first |
> | `/` or `g` | Moves focus to the rail, or opens the contents sheet on a phone |
> | `←` `→` | Previous or next page (not when embedded) |
> | `Esc` | Collapses an expanded facet, then closes it, then closes an overlay document |
>
> Embedded documents take `D`, `/` and `g` only once the reader has clicked or tabbed into them, unless the host sets `keys: "window"`.
>
> <br>

</details>

## Write pages in Markdown or in JSX

`parseDimensional` reads a dimensional Markdown file, and `markdownPage` turns the result into a page. Pages can also be written directly with the components: `DimDoc` for the document, then `Page`, `Section`, `Layer`, `Term` and `Figure`. Both produce the same document, and one `DimDoc` can hold pages of each kind. Figures are slots the host registers by name, and a Vite plugin imports Markdown at build time.

<details>
<summary>Explanation</summary>

> <br>
>
> The parser reads two forms of Markdown. The published form is the one that folds on GitHub, with additional layers in `<details>` blocks. The authoring form marks the same layers with colon fences named after them (`::: explanation`, then `::: reference`), which are easier for people and models to write. Footnotes become terms, the legend under the title names the layers, and a list after a closing rule becomes the page's sources.
>
> A figure is a named slot with a fallback. The host registers a component for each name it can draw, through `figures` on `DimDoc`. Any other name, or a component that throws, shows the fallback instead. The prose around a figure has to read without it, so instructions for an interaction belong in the figure. The diagram in [the example](examples/data-structures/example.md) is a live figure this site registers; anywhere else it shows a sentence.
>
> Figures remount when their section changes layers, so a registered figure does no heavy work on mount. `idleCache` and `imagePixels` defer and cache it. `useDocState(key, initial)` shares a choice, such as a picked example, across sections and layers.
>
> <br>

</details>

<details>
<summary>Reference</summary>

> <br>
>
> The same page in JSX. Layers are positional, so the first child is the first layer:
>
> ```tsx
> <DimDoc title="Docs" levels={["Overview", "Explanation", "Reference"]}
>         route={queryRoute("doc")} storage={localStore("docs")} figures={FIGURES}>
>   <Page id="phash" title="Perceptual Hash" gist="A 64-bit fingerprint…" terms={TERMS}>
>     <Section id="luma" title="pHash sees only brightness" code={{ title: "hash()", body: <pre>…</pre> }}>
>       <Layer>The first step throws colour away, keeping its <Term id="luma" first>luma</Term>.</Layer>
>       <Layer>pHash ignores colour… <Figure id="phash-luma">A colour panel and its grey.</Figure></Layer>
>       <Layer>The weights come from ITU-R BT.601…</Layer>
>     </Section>
>   </Page>
> </DimDoc>
> ```
>
> [Components](reference/components.md) has every prop, and [The Markdown form](reference/format.md) has what the parser reads, including citations.
>
> <br>

</details>

<details>
<summary><code>code</code></summary>

> <br>
>
> ```tsx
> // vite.config.ts: plugins: [react(), dimensional()], from "@jekrch/dimensional-docs/vite"
> import { DimDoc, hashRoute, localStore, markdownCollection } from "@jekrch/dimensional-docs";
> import "@jekrch/dimensional-docs/styles.css";
> // Parsed at build time, code facets filled from the repo. One file works too:
> // import doc from "./guide.md?dimensional", then markdownPage(doc, { id: "guide" }).
> import docs from "./docs/collection.json?dimensional";
>
> export function Docs() {
>   return (
>     <DimDoc {...markdownCollection(docs)} route={hashRoute()} storage={localStore("docs")}
>             theme="teal" allLayers />
>   );
> }
> ```
>
> <br>

</details>

## A document runs as a page, overlay or embed

The host mode[^host-mode] sets where a document lives.

As a page it owns the window, as this site does. As an overlay it slides over a running app, which moves aside and dims until the reader closes it. Embedded, it sits inside another site's layout and can hand its rail to that site's navigation. The host also picks how the document routes and stores its state.

<details>
<summary>Explanation</summary>

> <br>
>
> Page mode suits a standalone docs site, with the document's own masthead, rail and scrolling. Overlay mode suits help inside an app. The app stays mounted with its state intact while its top layers slide aside and dim, an edge swipe drags the document away, and closing it leaves the app as it was.
>
> Embedded mode drops the masthead and lays out by the width of its container rather than the window, so it fits whatever column it's given. It scrolls with its nearest scrolling ancestor, stops jumps below the host's sticky header, and leaves the host's keyboard shortcuts alone until the reader is inside it. The host can take the rail and render it in its own sidebar.
>
> Routing and storage are adapters the host chooses. The route holds the current page and section in the query string, the hash or memory. Storage keeps the reader's settings in local storage or memory.
>
> <br>

</details>

<details>
<summary>Reference</summary>

> <br>
>
> ```tsx
> <DimDoc host={{ mode: "page" }} …>                                    // the default
> <DimDoc host={{ mode: "overlay", appLayers: () => [appRoot] }} …>
> <DimDoc host={{ mode: "embedded", sidebar: setRail, top: 56 }} …>
> ```
>
> Routes come from `queryRoute(param)`, `hashRoute()` or `memoryRoute()`, and storage from `localStore(prefix)` or `memoryStore()`. [Components](reference/components.md) has every embedded option.
>
> Facets on wide screens and the phone sheets are `position: fixed`, so the document's ancestors shouldn't carry a `transform`, `filter` or `contain`.
>
> <br>

</details>

## Themes set the look and leave the motion alone

Everything the document draws with is a `--dd-*` token: colours, type, radii, shadows, spacing and timing. Three theme families ship, ember, teal and cobalt, each with a light and a dark version, and a theme can follow the reader's system setting. A custom theme extends a built-in one with its own tokens. The styles sit in a cascade layer so host rules win, the host loads the fonts, and theme changes can animate.

<details>
<summary>Explanation</summary>

> <br>
>
> Tokens cover what a theme may change. What moves, in what order, and what stays still during a layer change are fixed, so a theme can't break the motion. Every text colour in ember-light, teal, teal-dark, cobalt and cobalt-dark holds at least 4.5:1 contrast against its surface; ember's faint text and quiet accent fall a little short.
>
> A theme can be a name, a theme object, or a light and dark pair of either. A theme object is written onto the document as custom properties. A CSS theme under `.dd-root[data-dd-theme="name"]` can go further and restyle a decoration outright. The framework loads no fonts; a theme names them and the host loads them.
>
> The stylesheet sits in a cascade layer, `@layer dd`, so a host's own rules win without specificity fights. `transitionTheme` animates a change of theme with the browser's view transitions, revealing the new look in a circle from the control that changed it. The switch in this page's corner uses it. [Themes](reference/themes.md) has every token, the theme object, and the layer order a Tailwind host needs.
>
> <br>

</details>

## A few pieces are still missing

The package isn't on npm yet. There is no remark or MDX plugin: a Vite plugin reads documents at build time instead. The components are React only, with no Web Components build for other hosts. Its only dependencies are React and React DOM 19, plus Vite for the plugin.

[^layer]: One telling of a section. The first is short, and the others go deeper or take another angle.
[^layer-model]: The names a document gives its layers, and what each one holds, the same in every section.
[^facet]: Something beside a section at every layer, such as its code, rather than another telling of it.
[^term]: A word defined once for the whole document, as a footnote, and explained wherever it's used.
[^host-mode]: Where a document lives: its own page, an overlay over an app, or embedded in another layout.
