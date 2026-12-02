---
dimensional: 0.5
layers:
  - name: Overview
    holds: the case for it, in brief
  - name: In depth
    holds: the case made in full, with the evidence and its limits
  - name: Get started
    holds: what to copy or ask for, and where to read more
---

# Docs that read short and open deep

Start here · Layers: overview · in depth · get started

Dimensional docs are Markdown files where every section opens with a few plain sentences and folds its detail underneath. Read closed, a document is its own summary. Open a section and you get the full story for that part alone. A model writes the layers[^layer] and you check them. This page is one: press `D` for the case in depth, again for the steps to get started, or use the switch by any heading.

## Each reader gets the depth they need, point by point

Models write documentation faster than anyone can read, or needs to read. And readers come to it with different context and different needs: one wants the reasons behind a single point, another the exact steps, another just the gist. Layers let each reader open the depth, or the kind of detail, they need on the points that matter to them, and take the rest in a sentence or two.

<details>
<summary>In depth</summary>

> <br>
>
> Take a design doc for webhook retries. The engineer building it wants the backoff schedule and the edge cases. Their lead wants the decision and what it costs. Whoever is on call next month wants to know what happens when a receiver is down for a day. Written flat, each of them reads the whole thing to find their part, or the writer picks one reader and shortchanges the others.
>
> Written in layers, the closed document holds the points every reader shares: statement headings, each with a short paragraph, read through as one piece. Each reader opens the sections that concern them and gets that part in full, because every layer stands on its own. And because a layer means the same thing in every section, a reader who wants a certain kind of detail, such as the reasons or the evidence, can switch the whole page to it.
>
> <br>

</details>

<details>
<summary>Get started</summary>

> <br>
>
> Start by installing the writing skill in Claude Code, which takes two commands, listed under [Install the skill](intro.md#install-the-skill-ask-for-a-doc-then-check-it). Then convert what you already have. Ask in plain words:
>
> - "Turn docs/architecture.md into a dimensional doc. Keep everything it says."
> - "Write up last week's incident as a dimensional doc, from these notes."
>
> <br>

</details>

## Every section gives the short version first

Each heading states a point, and the paragraph under it makes that point in brief. Read only those paragraphs and you have the whole argument; open the one section you care about and you have all of it. Try it on the small document below, which runs in the same reader as this page.

<!-- dd:figure intro-live -->
*A three-section guide to webhook retries, folded to its headings until you open it in the reader. Each section is a sentence or two, with an explanation and a reference folded under it. Its switches open one section or all of them, and a meter counts the words in view against the whole file.*
<!-- /dd:figure -->

<details>
<summary>In depth</summary>

> <br>
>
> A short version only works if it reads as one piece, so every document keeps three rules. Its first layers, read in order, make one continuous text with a beginning and an end. A layer means the same thing in every section, so the reasons or the reference are where a reader expects them. And each layer stands on its own: an opened section relies only on the first layers before it, never on another section's deeper layers.
>
> Those rules are what separate layers from a summary stacked on a full text. A summary at the top serves the reader who wants the gist and nobody else, and the reader who needs one mechanism still wades through the rest. With layers, each reader sets the depth section by section, and the short version is written first rather than squeezed out of the long one.
>
> The fold is plain HTML. Each deeper layer is a `<details>` block named after its layer, so GitHub, most site generators and any Markdown preview fold it with no build step. The reader on this site adds the switches, the rail, term notes and motion that keeps your place, but nothing in the file depends on it.
>
> <br>

</details>

<details>
<summary>Get started</summary>

> <br>
>
> A section looks like this while it's being written. The paragraph is the first layer, and each `:::` block holds another:
>
> ```markdown
> ## Failed webhooks retry for up to a day
>
> A failed delivery is retried after 30 seconds, then after twice as
> long each time, until the gap reaches six hours.
>
> ::: explanation
> Doubling the gap keeps a receiver that is down from being flooded…
> :::
> ```
>
> To try it without installing anything, paste a draft into the [playground](https://jekrch.github.io/dimensional-docs/playground.html), which shows it in the reader with lint beside it. You won't usually write this by hand, because the skill below does. [Writing](writing.md) covers the format and the skill, and [The reader](framework.md) covers the page you're looking at.
>
> <br>

</details>

## Sprawling subjects become a map you can enter anywhere

Researching a big field means many sources, overlapping ideas and more reading than you have time for. Ask a model to write it up in layers. The first layers give you the map, and you open only the parts you're chasing, with each claim cited. [The extended mind](examples/mind/extended.md) reads closed in about three minutes; open any section after.

<details>
<summary>In depth</summary>

> <br>
>
> A research write-up usually fails one of two ways: a summary too thin to trust, or a survey too long to finish. Layers settle that section by section. The first layers make the map of the field: who argues what, and how the positions meet. The deeper layers follow one angle through every section, such as the cases, the evidence or the debate, as the philosophy of mind examples here do.
>
> Model-written research has to be checked, so the format makes checking cheap. A citation such as `[@clark1998]` shows its source in a popover and leads to a numbered list at the end, and lint fails a citation that names no source. Terms are defined where they first appear and gathered in a glossary. Pages can build on one another, so a page on active inference can lean on one about predictive processing instead of explaining it again.
>
> <br>

</details>

<details>
<summary>Get started</summary>

> <br>
>
> Hand over your sources and ask:
>
> - "Write a dimensional doc on predictive processing from these papers and my notes. Cite every claim."
> - "Add a page on active inference that builds on it."
>
> Then find which sections mention an idea across everything you've collected, and see any page at a glance from its headings:
>
> ```sh
> npx @jekrch/dmdoc find "prediction error" research/*.md
> npx @jekrch/dmdoc versions research/predictive-processing.md --outline
> ```
>
> [Enactivism](examples/mind/enactivism.md) is another example to read closed first.
>
> <br>

</details>

## Design docs, runbooks and lessons fit too

Layers don't have to mean more detail. A runbook can hold the steps, then the reasons, then troubleshooting. A proposal can hold the decision, the case, then the evidence. Each document picks one set and uses it in every section. Below, one section of the webhook guide is written three ways.

<!-- dd:figure intro-models -->
*One section of the webhook guide written as a runbook (steps, with reasons, troubleshooting), a proposal (decision, the case, evidence) and a lesson (the idea, how it works, why it works), with a switch for the kind and one for the layer.*
<!-- /dd:figure -->

<details>
<summary>In depth</summary>

> <br>
>
> The set of layers is the document's layer model, named in its front matter, and it should answer the question readers arrive with. "How do I do this?" wants a procedure. "What did we decide, and should I believe it?" wants a decision. "How does this work?" wants an explanation that deepens. Picking the model is the writing skill's first step, because everything after it is written against the model.
>
> A model is a promise kept in every section. If one section's second layer holds the reasons, every section's does, so a reader who switches the whole page to that layer gets the reasons for everything. A section may stop early when its first layer says all there is, but it never skips a layer.
>
> Seven starter models ship, and a document can name its own, as this page does with overview, in depth and get started.
>
> <br>

</details>

<details>
<summary>Get started</summary>

> <br>
>
> Ask for the shape in plain words ("as a runbook", "as a proposal"), or name a starter model in the front matter:
>
> | `layers:` | First | Second | Third |
> |---|---|---|---|
> | `explain` | Overview | Explanation | Reference |
> | `procedure` | Steps | With reasons | Troubleshooting |
> | `decision` | Decision | The case | Evidence |
> | `report` | Findings | Reasoning | Data and method |
> | `teach` | The idea | How it works | Why it works |
>
> Or name your own, as this page does. [The Markdown form](reference/format.md) lists every starter model.
>
> <br>

</details>

## Layers serve every reader, where a summary serves one

A summary at the top helps the reader who wants the gist and nobody else. Folding sections by hand hides detail, but what stays visible wasn't written to stand alone. Layers are written so the closed document reads as one piece and each opened section is complete. The file stays plain Markdown, and two commands catch the layers drifting from each other or from the code.

<details>
<summary>In depth</summary>

> <br>
>
> Someone has to check what a model writes, and the format puts the check where it's quickest. Read the document closed first. If the short version reads through, the deeper layers have something sound to hang on; if it doesn't, fix it before anything else. Lint catches what a script can: a first layer over its word budget, layers out of order or skipped, a footnote never defined, a citation with no source.
>
> Layers drift the way any docs do, and code drifts fastest. A code facet quotes a named symbol from the repository, and `dmdoc refresh --check` fails in CI when the quote no longer matches. When the prose needs changing, the writing skill edits the layer that holds what changed, then checks that the first layer still reads through.
>
> Nothing ties you to this site's reader. The file folds on GitHub as it is, and `dmdoc versions --write` cuts plain short, full and outline files for anything else. The React reader is one way to show a document, as a docs site, a help panel in an app, or an embed like the one above.
>
> Layered writing costs a person far more than flat writing, which is why it has been rare. For a model it's an instruction it follows in every document.
>
> <br>

</details>

<details>
<summary>Get started</summary>

> <br>
>
> Keep the docs honest in CI. Each command exits 1 when something is off:
>
> ```sh
> npx @jekrch/dmdoc lint docs/*.md --root .       # structure, word budgets, terms
> npx @jekrch/dmdoc refresh docs/*.md --check     # a code snippet no longer matches the source
> ```
>
> [The dmdoc command](reference/cli.md) has every check and option.
>
> <br>

</details>

## Install the skill, ask for a doc, then check it

First, install the writing skill[^skill] in Claude Code. Second, ask for a dimensional doc in plain words. Third, check it with one command, then read the result closed. If the short version reads well on its own, the rest will follow.

<details>
<summary>In depth</summary>

> <br>
>
> The writing skill works in a fixed order. It picks a layer model from the reader's question, writes every section's first layer and reads them through as one piece, then writes each deeper layer against them, then formats and lints. Writing the short version first keeps it from being a summary of the long one.
>
> The skill carries its own copy of the `dmdoc` command, so it needs only Node 20 or later.
>
> <br>

</details>

<details>
<summary>Get started</summary>

> <br>
>
> Install it as a Claude Code plugin:
>
> ```sh
> claude plugin marketplace add jekrch/dimensional-docs
> claude plugin install dimensional-docs@dimensional-docs
> ```
>
> Or copy it, for every project or into one repository's `.claude/skills/`:
>
> ```sh
> git clone --depth 1 https://github.com/jekrch/dimensional-docs.git
> cp -r dimensional-docs/skill/dimensional-docs ~/.claude/skills/
> ```
>
> Ask Claude Code for a document: "Write a design doc for our webhook retries as a dimensional doc, from these notes."
>
> Check what it wrote (Node 20 or later):
>
> ```sh
> npx @jekrch/dmdoc lint docs/retries.md        # exits 1 on errors
> npx @jekrch/dmdoc versions docs/retries.md    # the short version alone
> ```
>
> If the short version doesn't read through, ask for the first layers to be fixed before anything else, because every other layer is written against them.
>
> <br>

</details>

[^layer]: One telling of a section. The first is short, and the others go deeper or take another angle.
[^skill]: A folder of instructions Claude Code loads when a request calls for it.
