---
dimensional: 0.5
layers: explain
---

# Dimensional Documentation

Draft 0.5 · 2026-11-26 · Layers: overview · explanation · reference

Dimensional documentation keeps several versions of a document in one Markdown file. Read with every block closed, it is the first layer: a short version that runs start to finish. Each section also holds other layers, each the same section told another way, in more depth, for another reader or from another angle. They sit side by side under it, named for what they hold, so a reader opens the one they need at the point they care about.

<details>
<summary>Explanation</summary>

> <br>
>
> Docs written with AI help tend to arrive at one depth: everything, at length, with the main point somewhere in the third paragraph. A reader either skims and misses things or reads it all and loses the thread. Summaries bolted on top rarely help. They restate the body in fewer words and become one more thing to keep in sync.
>
> DD treats a document's layers as versions of the same text. The first layer is a piece of writing in its own right, with transitions and an order. Each other layer tells its section again, the way the document's layer model says: with the mechanism and evidence, for a specialist, as steps to follow. Someone who read the first layer meets another one already knowing where it is going. Someone who opened a single block gets that whole telling of the section without reading anything else.
>
> Depth is the most common axis, though not the only one. A lesson might go the idea, how it works, why it works; a runbook steps, reasons, troubleshooting; a spec product, engineering, operations. What matters is that a layer means the same thing in every section of one document.
>
> Pieces of this exist already. Ted Nelson's stretchtext[^stretchtext] expanded text in place. The pyramid principle and BLUF[^bluf] put conclusions first. The C4 model gives architecture diagrams fixed zoom levels, and Agent Skills and llms.txt layer documentation for models. What DD adds is a written format: plain Markdown that folds on GitHub with no build step, a few rules a linter can check, and a script that cuts the file into one version per layer.
>
> <br>

</details>

## Each section keeps its other layers beside its first

A section's first layer is ordinary prose under a heading that states its point. Each other layer sits after it in a `<details>` block named after the layer and quoted with `>`. The blocks sit side by side, never one inside another, and a facet such as code folds the same way under a lowercase name. Terms are footnotes, defined once. The reference gives the exact syntax, the looser authoring form and the alternatives that were turned down.

<details>
<summary>Explanation</summary>

> <br>
>
> The fold is HTML `<details>`, which GitHub, GitLab, VS Code's preview and most site generators render natively, so the source file is the readable document with no build step. A renderer that ignores `<details>` shows every layer in order, which still reads: each section's first layer followed by the others.
>
> Markdown can't indent prose, since four spaces turns it into a code block, so each layer's content is quoted instead. Every renderer draws the quote bar, and GitHub greys quoted text, so the other layers read quieter than the first. Each block's quote opens and closes with an empty line, written as a quoted `<br>`, so the text doesn't sit flush under its name or run into what follows.
>
> The summary is the layer's name, as the legend under the title gives it: `Explanation`, `Reference`. A name tells the reader what is inside before they open it, and tells a model which layer it is reading. The layers are side by side so that each is one click from the first layer. A reader who wants the reference doesn't have to open the explanation to get to it, which matters once layers stop being steps down one axis of depth: a specialist's layer isn't inside the practitioner's.
>
> Facets fold the same way, with one lowercase word in `<code>` as their summary (`code`), so a name and a facet never look alike. Terms stay out of the layers. A definition is the same wherever its word appears, so it lives once, as a footnote, while explanations stay with the sections they explain.
>
> <br>

</details>

<details>
<summary>Reference</summary>

> <br>
>
> A section in source form:
>
> ```markdown
> ## Relit photos hash almost identically
>
> The hash keeps only the broad pattern of light and dark, so a photo and
> its restoration land a few bits[^hamming] apart.
>
> <details>
> <summary>Explanation</summary>
>
> > <br>
> >
> > The image is shrunk to 32 × 32 grey and run through a DCT. The lowest
> > frequencies are kept and each is compared to their median, giving 64
> > bits. Relighting moves only the DC term, which is left out, and a
> > contrast change scales every coefficient and the median together, so
> > neither flips a bit.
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
> > imagehash resizes with Lanczos to 32 × 32, keeps the top-left 8 × 8 of
> > the DCT, and takes the median over all 64 values, DC included.
> >
> > <br>
>
> </details>
>
> [^hamming]: The number of bit positions where two hashes differ.
> ```
>
> Formatting rules:
>
> - `<details>`, `<summary>…</summary>` and `</details>` each go on their own line, unquoted.
> - A layer's summary is its name as the legend gives it, `<summary>Explanation</summary>`, and nothing else. A facet's is one lowercase word in `<code>`, `<summary><code>code</code></summary>`.
> - Blocks sit at the top of their section, after its first layer, in the model's order: layers first, then facets. A section has at most one block per layer. No block goes inside another.
> - The line after `</summary>` and the line before `</details>` are empty. Without them the content is swallowed into the HTML or shows as raw text.
> - Every content line starts with `>`, blank lines and code fences included.
> - Content opens and closes with a quoted `<br>`, kept apart from the text by a quoted blank line.
> - Never indent with spaces.
> - A document can write its blocks plain instead: with `blocks: plain` in its front matter, each block's lines go as they are, with no `>` and no `<br>` spacers, and still a blank line after `</summary>` and before `</details>`. It folds the same on GitHub, without the quote bar, and is easier to edit by hand. `dmdoc format --blocks plain` or `--blocks quoted` converts a document from one to the other.
> - No headings inside a block. Headings belong to the first layer.
> - No blockquotes for quotations; inside a block they would read as another block.
> - Footnote definitions go at the end of the file. Reference a term on its first use in each section.
> - A figure is a name and a fallback between two comments, each on its own line: `<!-- dd:figure retry-gaps -->`, then what the figure shows in words or as an image, then `<!-- /dd:figure -->`. A renderer that has a figure by that name draws it; every other reader gets the fallback, so it says what the figure shows, and the prose around it reads without it. A figure goes in the first layer or in any block.
> - A code facet quotes the repo the same way: `<!-- dd:code path#symbol -->`, the fenced snippet, `<!-- /dd:code -->`. `dmdoc refresh` rewrites the snippet from the file it names.
> - Sources trail the last section, after a `---` rule, as lists under a line ending in a colon (`Papers:`). Cite one after the claim it supports with `[@key]`, `[@key, p. 12]` or `[@a; @b]`. A source's key is its first author's surname and year (`bloom1970`) or the words of a link it starts with; start its line with `[@key]` to name it yourself.
>
> The authoring form, which `dmdoc format` turns into this, writes each block as a colon fence named the same way: `::: explanation` … `:::`, `::: code path#symbol` for a code facet, and `::: figure retry-gaps` around a figure's fallback.
>
> Draft 0.4 labelled layers `L2` and `L3` and nested each inside the one before. Tools still read that form, and `dmdoc format` rewrites it.
>
> Alternatives considered: foldable callouts (`> [!note]-`) fold in Obsidian but show the marker as literal text elsewhere. Pandoc fenced divs (`:::`) show as stray colons on GitHub, which is why they stay in the authoring form. Separate files per layer avoid folding altogether, but they split one section's versions across files that drift apart, so DD generates those files instead of storing them. Level codes (`L2`) took less room than names but promised only an order, and on GitHub the reader had to open each one to learn what it held.
>
> <br>

</details>

## Each document declares what its layers hold

On this page the first layer is an overview, the second an explanation and the third reference material, as the legend under the title declares. A how-to might use reasons and troubleshooting; a proposal the case and the evidence; a spec might give product, engineering and operations a layer each. The choice is the writer's, held the same across every section. Seven starter models fit the common reasons a reader arrives, and front matter can change each layer's word budget.

<details>
<summary>Explanation</summary>

> <br>
>
> A layer model names a document's layers and says what each one holds. The legend under the title gives the names to readers, so they learn once which layer answers their question, and front matter names the model for tools. The descriptions are also what a writer, or a judge, checks each layer against.
>
> Models are open on purpose, because documents raise different next questions. After a runbook step, a reader wants to know what to do when it fails more than how it works, so a claim-then-mechanism model would put the wrong layer second. Readers can differ more than their questions do, too, and then the layers are audiences, not depths. The starter models cover common cases, and a document can adapt one or define its own. What has to hold is consistency within a document: a reader who has learned that the second layer gives reasons shouldn't find evidence there in the next section.
>
> Pick a model by the question the reader arrives with. "What is this?" suggests `explain`, "How do I…?" `procedure`, "What should we do?" `decision`, "What did you find?" `report`. When readers differ more than their questions do, `audience` fits, though its specialist layer needs watching: it tends to repeat the general layer in harder words instead of saying something the general one doesn't.
>
> <br>

</details>

<details>
<summary>Reference</summary>

> <br>
>
> | Model | First | Second | Third | Suits |
> |---|---|---|---|---|
> | `explain` | Overview | Explanation | Reference | explainers, design docs |
> | `procedure` | Steps | With reasons | Troubleshooting | how-tos, runbooks, READMEs |
> | `decision` | Decision | The case | Evidence | proposals, ADRs |
> | `report` | Findings | Reasoning | Data and method | research, investigations |
> | `audience` | For everyone | For practitioners | For specialists | mixed readership, onboarding |
> | `scope` | System | Components | Implementation | architecture |
> | `teach` | The idea | How it works | Why it works | lessons, algorithms |
>
> The legend under the title lists the names in order, `Layers: overview · explanation · reference`, and overrides the model's. A custom model lists each layer's name and what it holds:
>
> ```yaml
> layers:
>   - name: Verdict
>     holds: what we should do, and the one reason that settles it
>   - name: The case
>     holds: the alternatives, and why each lost
>   - name: Evidence
>     holds: what we measured, with numbers and sources
> ```
>
> Default word budgets per section: 80 for the first layer, 400 for the second, none after. Front matter can override them (`budgets: [60, 300]`). A first layer that needs more than its budget is usually two sections.
>
> <br>

</details>

## The first layer reads through, and each layer stands alone

Read closed, the document is a short version with a beginning and an end. Each other layer holds what the model says it holds, in every section, and stands on its own without repeating the layers beside it. These are two of eight rules, R1 to R8, which also cover headings, lists, layer order, terms and the choice of model.

<details>
<summary>Explanation</summary>

> <br>
>
> The first rule is that the first layer reads straight through. Close every block and the sections should join into one piece, with transitions, instead of standing as separate abstracts. Cut a version at any other layer and the same should hold there. A first layer that says "see below" or "more in the explanation" has handed its point to a block and broken the rule.
>
> The second is that a layer means the same thing everywhere. If the second layer gives reasons in one section, it gives reasons in all of them, so a reader who switches the whole page to it gets one kind of text throughout.
>
> The third is that each layer stands on its own. A reader can open any block without the others, so a layer may assume only what every reader of it has seen: the first layers of the sections before it, and its own section's first layer. It tells its section completely, the way its model asks, and doesn't restate the layers beside it at a different length. A layer that says the first layer's points again in more words is the failure this format exists to prevent, and the one models fall into most.
>
> The rest keep the structure regular: headings that state, the same layers in the same order everywhere, one block per layer, prose by default, and terms defined once.
>
> <br>

</details>

<details>
<summary>Reference</summary>

> <br>
>
> - R1, the first layer reads straight through, and so does each version cut at another layer.
> - R2, a layer holds what the model says, in every section.
> - R3, each layer stands on its own. It assumes only the first layers so far and its own section's first layer, and adds substance rather than restating the others.
> - R4, headings are statements of ten words or fewer. Read alone, they are the shortest version of the document. A block's summary is its layer's name and nothing else.
> - R5, prose by default. Each layer of a section is paragraphs that carry on from the previous section's same layer. Lists and tables are for content that really is a list or a table.
> - R6, layers keep the model's order and, for now, don't skip: a section can't have a layer without the ones before it. Whether to relax that once layers aren't depths is an open question (see the last section). A section may stop early. A section whose first layer says everything needs no block, and a version cut at a layer it lacks gives its last one before it.
> - R7, terms are defined once, in one sentence, as footnotes.
> - R8, one model per document, named in front matter and declared layer by layer in the legend.
>
> <br>

</details>

## One file yields every version and folds on most platforms

A short script cuts the file into versions: the first layer, the document at any other layer, an outline of headings, or one section with each of its layers in turn. Most platforms fold `<details>` natively, and the reference lists what the rest need, from a Hugo setting to Notion's toggles.

<details>
<summary>Explanation</summary>

> <br>
>
> Every tag sits on its own line and every content line is quoted, so extraction needs no Markdown parser. For the version at a layer, the script walks each section, keeps the block for that layer, or the last one the section has before it, and strips the tags, quotes and spacers. Because each layer stands on its own, nothing has to be stitched together. The scanner must skip fenced code, since a code sample can contain `<details>`; this page has several.
>
> These versions are the closest Markdown gets to a whole-page switch. GitHub has no expand-all, so a reader who wants the reference from start to finish reads a generated file instead of opening every block.
>
> Converters map blocks to each platform's own folding element where it has one, and drop the quote bars and spacers there. Paper can't fold, so print uses one version.
>
> <br>

</details>

<details>
<summary>Reference</summary>

> <br>
>
> | Target | Layers | Terms |
> |---|---|---|
> | GitHub, GitLab, Gitea, VS Code preview | native `<details>` | native footnotes |
> | Docusaurus, Astro, Eleventy | native `<details>` | native or plugin |
> | Hugo | native, with Goldmark `unsafe` HTML enabled | native |
> | MkDocs Material | `???` collapsible admonitions, or `md_in_html` | native |
> | Obsidian | foldable callouts `> [!note]-` | native |
> | Notion | toggle blocks | inline comments or a glossary page |
> | Confluence | expand macro | glossary page |
> | Pandoc to PDF or DOCX | one generated version | native |
> | LLM context | first layer, then section paths | definitions inlined |
>
> ```sh
> dmdoc versions doc.md --short            # the first layer
> dmdoc versions doc.md --layer reference  # every section at one layer, by name or number
> dmdoc versions doc.md --outline
> dmdoc versions doc.md --path relit       # one section, each layer in turn
> ```
>
> <br>

</details>

## Models write the first layer before any other

A writing skill drafts the whole first layer before any other, so the other layers have settled points to work from. Script checks and a model judge test the result against the rules. The writing skill ships as `SKILL.md`, `PROTOCOL.md` and the script.

<details>
<summary>Explanation</summary>

> <br>
>
> Writing the long version first and condensing afterwards is how summaries end up restating their source. Settling the first layer decides what the document says and in what order, and each other layer is then written against it as a deliberate telling of its own.
>
> The procedure runs in that order. Choose a layer model from the question readers arrive with, and write the legend. Write the whole first layer as one piece under statement headings, and read it through before going on. Then write each section's other layers, one at a time, each assuming only the first layers so far and doing only what its model asks. Leave a block out where a section has nothing more to give. Collect terms as footnotes. Finally format, lint, cut a version at each layer and read those through as well.
>
> Checks come in two kinds. A script can verify structure: tags, quotes, spacers, layer names and their order, word budgets, footnotes and heading length. A model has to judge the rest: whether each version reads through, whether each layer holds what its model says, and whether any layer restates another or leans on one its reader may not have opened.
>
> <br>

</details>

<details>
<summary>Reference</summary>

> <br>
>
> Script checks:
>
> - Front matter names a starter model or defines one, and the legend line is present.
> - Every block's summary is a layer's name or a facet word in `<code>`.
> - Layers in the model's order, none skipped, at most one block per layer per section, and none past the model.
> - Tags on their own lines; content quoted; spacers and blank lines in place; no block inside another.
> - No headings inside blocks.
> - Word budgets per layer.
> - Headings ten words or fewer.
> - Every footnote reference has a definition, and every definition is used.
> - Every citation names exactly one source.
>
> Model checks: R1 on the closed document and each generated version, R2 and R3 on every layer after the first, R4 on every heading.
>
> Skill layout. The writing skill follows the format itself: its SKILL.md is this page's first layer plus the procedure, and this page is what it loads when a rule needs explaining.
>
> ```text
> dimensional-docs/          # writing, revising, converting
>   SKILL.md                 # when to use, first layer of the protocol, procedure
>   PROTOCOL.md              # this page
>   dmdoc.mjs               # format, lint, versions (short / one layer / outline / path), find, refresh
>   dmdoc                   # a shell wrapper for it
> ```
>
> <br>

</details>

## Restating, shared models and inline folding are still open

Nobody has yet measured how much a layer may share with its neighbours before it counts as restating them. Teams have no settled way to share custom models. And text can't expand inside a sentence, since Markdown has no portable way to fold there. Smaller questions remain about skipping or splitting layers, switching models, block ids and the format's name.

<details>
<summary>Explanation</summary>

> <br>
>
> R3 needs a measure. Some overlap between layers is expected, since each tells the same section, so the question is how much a layer adds that its neighbours don't. Candidates include the share of a layer's claims, numbers and terms that appear in no other layer of its section, or a model judging the difference directly. Either needs calibrating on real documents.
>
> Custom models need somewhere to live: a registry, a file a document can point to (`layers: ./models/postmortem.yaml`), or plain copying. Shared names only help readers if every document using a name means the same thing by it.
>
> Stretchtext's original form grew a sentence from inside it. Footnotes come close but give reference, not depth, so this draft folds at section level only.
>
> Smaller questions remain. R6 doesn't let a section skip a layer today; once layers aren't depths, should it, so that a section could have an operations layer with no product layer before it? Should a long section be allowed more than one block per layer, split by subtopic? Should one section be able to switch models with a comment under its heading? Who assigns stable ids to blocks so links survive edits? And the name.
>
> <br>

</details>

[^stretchtext]: Ted Nelson's 1967 idea of text the reader expands in place for more detail.
[^bluf]: "Bottom line up front", the military convention of stating the conclusion first.
