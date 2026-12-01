---
dimensional: 0.5
layers:
  - name: Overview
    holds: what it is and when to reach for it
  - name: Usage
    holds: the code or Markdown to copy, and what it does
  - name: Details
    holds: every option, edge case and limit
---

# The Markdown form

Reference · Layers: overview · usage · details

A dimensional document is a Markdown file. Published, it folds on GitHub with no build step and parses into the model the reader renders. While drafting, colon fences are quicker to write, and `dmdoc format` turns them into the published form, quoted or plain. Press `D` for the Markdown to copy, and again for every rule. The format itself is defined in the [spec](https://github.com/jekrch/dimensional-docs/blob/main/docs/dimensional-docs.md).

## A section's own prose is its first layer

A legend under the title names the document's layers. Each section's own prose is its first layer. Every other layer is a `<details>` block named after it, its lines quoted once, and the blocks sit side by side, never one inside another. GitHub shows the first layers with the rest folded, and the reader shows one layer at a time.

<details>
<summary>Usage</summary>

> <br>
>
> A section with two layers under its first:
>
> ```markdown
> # Perceptual Hash
>
> Lesson · Layers: essentials · in depth · reference
>
> ## pHash sees only brightness
>
> The first step throws color away, keeping its luma[^luma].
>
> <details>
> <summary>In depth</summary>
>
> > <br>
> >
> > pHash ignores color…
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
> > The weights come from ITU-R BT.601…
> >
> > <br>
>
> </details>
>
> [^luma]: The brightness of a color as the eye weighs it.
> ```
>
> Facets such as `code` are blocks too, with a word in `<code>` as their summary. To render a document, see [Components](components.md) or, for a site, [Docs sites](sites.md).
>
> <br>

</details>

<details>
<summary>Details</summary>

> <br>
>
> The layer names come from the front matter's `layers:`, either a starter model's name or a list of names, each with what it holds. The legend lists them in order and overrides the model's names. The starter models:
>
> | Model | First | Second | Third |
> |---|---|---|---|
> | `explain` | Overview | Explanation | Reference |
> | `procedure` | Steps | With reasons | Troubleshooting |
> | `decision` | Decision | The case | Evidence |
> | `report` | Findings | Reasoning | Data and method |
> | `audience` | For everyone | For practitioners | For specialists |
> | `scope` | System | Components | Implementation |
> | `teach` | The idea | How it works | Why it works |
>
> The older form, with `L2` and `L3` summaries and each layer nested inside the one before, still parses. `dmdoc lint` warns about it and `dmdoc format` brings it up to date.
>
> Prose can use the inline HTML a GitHub README does. `<a href>`, `<strong>`, `<b>`, `<em>`, `<i>` and `<kbd>` read as their Markdown, wrappers such as `<p align="center">` and `<div>` as if they weren't there, a one-line `<h1>` to `<h6>` as a heading, and common character references (`&nbsp;`, `&middot;`) as their characters. Tags whose meaning would be lost (`<u>`, `<del>`, `<mark>`) keep their text, and lint warns. A link opens only when it's an http(s), `mailto:` or `tel:` address, or a page in the document; any other address shows as text.
>
> <br>

</details>

## Drafts use colon fences that format publishes

The authoring form writes the same blocks as colon fences: `::: in depth` opens a layer and `:::` closes it. Nothing needs quoting or spacing by hand. `::: code path#symbol` binds a facet to code in the repo, and `::: figure` names a figure. `dmdoc format` writes the published form and fills the code from the repo.

<details>
<summary>Usage</summary>

> <br>
>
> ```markdown
> ## Failed webhooks retry for up to a day
>
> A failed delivery is retried after 30 seconds, then after twice as
> long each time, until the gap reaches six hours.
>
> ::: in depth
> Doubling the gap keeps a receiver that is down from being flooded…
> :::
>
> ::: code src/retry.ts#nextDelay
> :::
> ```
>
> ```sh
> dmdoc format doc.src.md -o doc.md --root .
> ```
>
> What `format` writes, line by line, is on [the dmdoc command](cli.md) page.
>
> <br>

</details>

<details>
<summary>Details</summary>

> <br>
>
> Code facets written as `::: code path#symbol` are filled at build time, by the Vite plugin or by `dmdoc format`. A document parsed at runtime with `parseDimensional` shows the reference only, since the browser can't read the repo.
>
> <br>

</details>

## Plain blocks trade the quote bar for easy editing

Quoting every line of a block greys it on GitHub, but makes the file awkward to edit by hand: reflowing a paragraph or fixing a typo means keeping each `>` in place. With `blocks: plain` in the front matter, a document writes its blocks' lines as they are. It folds the same everywhere, reads into the same model, and `dmdoc format --blocks` converts between the two.

<details>
<summary>Usage</summary>

> <br>
>
> ```markdown
> ---
> dimensional: 0.5
> layers: explain
> blocks: plain
> ---
>
> # Webhooks
>
> Guide · Layers: overview · explanation · reference
>
> ## Failed webhooks retry for up to a day
>
> A failed delivery is retried after 30 seconds, then after twice as
> long each time, until the gap reaches six hours.
>
> <details>
> <summary>Explanation</summary>
>
> Doubling the gap keeps a receiver that is down from being flooded…
>
> </details>
> ```
>
> ```sh
> dmdoc format doc.md --blocks plain --write    # quoted to plain, front matter included
> dmdoc format doc.md --blocks quoted --write   # and back
> ```
>
> <br>

</details>

<details>
<summary>Details</summary>

> <br>
>
> A plain block still needs a blank line after `</summary>` and before `</details>`, or GitHub shows its Markdown as raw text. It needs no `<br>` spacers, since without a quote bar there is nothing to set the text off from. A `---` rule, a footnote-like line and a code sample that shows `</details>` all stay inside the block that holds them.
>
> Lint warns about a block whose style doesn't match the front matter's, and `format` rewrites it to match. Quoted is the default, so a document without `blocks:` reads as it always has. Every tool, the reader and the Vite plugin read both styles.
>
> <br>

</details>

## Code tabs show one language at a time

Wrap fenced code blocks in `<!-- dd:tabs -->` and `<!-- /dd:tabs -->`, and the reader shows one block at a time with a tab for each language. Picking a language picks it in every group, so a reader who wants Go sees Go throughout. Everywhere else, on GitHub or in a cut version, the comments don't show and the blocks stand one after another, so no reader loses a language.

<details>
<summary>Usage</summary>

> <br>
>
> ````markdown
> <!-- dd:tabs -->
> ```go
> rows, _ := conn.Query(ctx, `SELECT name FROM items WHERE id = ANY($1)`, ids)
> ```
>
> ```ts
> const rows = await sql`SELECT name FROM items WHERE id = ANY(${ids}::int[])`;
> ```
>
> ```java
> ps.setArray(1, conn.createArrayOf("int4", ids));
> ResultSet rows = ps.executeQuery();
> ```
> <!-- /dd:tabs -->
> ````
>
> The reader shows that as:
>
> <!-- dd:tabs -->
> ```go
> rows, _ := conn.Query(ctx, `SELECT name FROM items WHERE id = ANY($1)`, ids)
> ```
>
> ```ts
> const rows = await sql`SELECT name FROM items WHERE id = ANY(${ids}::int[])`;
> ```
>
> ```java
> ps.setArray(1, conn.createArrayOf("int4", ids));
> ResultSet rows = ps.executeQuery();
> ```
> <!-- /dd:tabs -->
>
> A group works in any layer or facet, and in the authoring form between colon fences as it is.
>
> <br>

</details>

<details>
<summary>Details</summary>

> <br>
>
> - A group holds two or more fenced blocks, each in a different language, and nothing else. Otherwise `dmdoc lint` warns under the rule `tabs`, and the reader shows the blocks stacked. A group that is never closed is an error.
> - A tab is named for its block's language: `ts` is TypeScript, `js` JavaScript, `py` Python, `cs` C# and `sh` Shell. Any other language shows as written, capitalized, so `go` is Go and `java` Java.
> - The chosen language is the document's shared state, `useDocState("dd.tabs")`, so it holds across the pages of a collection. A group that doesn't offer it shows its first tab. Switching keeps the clicked group where it was while groups above it change height.
> - The tabs are a `tablist`: the arrow keys, Home and End move between them.
> - Saved as a web page, every language shows, each under its name. Exported Markdown and cut versions keep every block.
> - A group counts toward its layer's word budget as its longest block, since a reader sees one at a time.
>
> <br>

</details>

## Citations point into the sources at the end

Prose cites a source after the claim with Pandoc's bracketed form, such as `[@bloom1970]`. The reader shows a raised number, the source's place in the list at the end of the page, with the source in a popover. A page with no citations keeps its sources unnumbered.

<details>
<summary>Usage</summary>

> <br>
>
> Cite one source, a place in it, or several: `[@bloom1970]`, `[@bloom1970, p. 423]`, `[@kirsch2006; @fan2000]`. Numbers count from 1 across every group in the sources. Hovering, focusing or tapping a number shows the source, and the popover's foot goes to the numbered entry.
>
> ```markdown
> Two hashes combined as `h₁ + i · h₂` do as well as *k* independent ones.[@kirsch2006]
>
> ---
>
> Papers:
>
> - Burton H. Bloom, "Space/Time Trade-offs in Hash Coding with Allowable Errors", CACM 13(7), 1970.
> - Adam Kirsch and Michael Mitzenmacher, "Less Hashing, Same Performance", ESA 2006.
> - [@roschmervis1975] Eleanor Rosch and Carolyn Mervis, "Family Resemblances", Cognitive Psychology 7, 1975.
> ```
>
> GitHub shows the brackets as written, which still reads as a citation.
>
> <br>

</details>

<details>
<summary>Details</summary>

> <br>
>
> A source's key is worked out from its line: the first author's surname and the last year in it (`bloom1970`, `kirsch2006`; accents and apostrophes drop, so O'Regan is `oregan`), or the words of a link it starts with (`[GiST Indexes](…)` is `gist-indexes`). A line that starts with a citation names its own key, and the citation comes off the entry. Two lines that work out the same key get neither, so `lint` asks for a key of its own on each. A line that starts with a title has no key until it's given one.
>
> In a page written with the components, give a source group `keys` beside its `items` and cite with `<Cite id="bloom1970" locator="p. 423" />`.
>
> <br>

</details>
