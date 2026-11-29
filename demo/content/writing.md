---
dimensional: 0.5
layers:
  - name: Overview
    holds: what this part does for you, in brief
  - name: Get started
    holds: the commands to copy, with just enough to run them
  - name: Details
    holds: the syntax, options and judgement calls behind those commands
  - name: Evidence
    holds: what was measured, with the numbers and where they came from
---

# Write one file that every reader can stop early

Guide · Layers: overview · get started · details · evidence

This page covers writing dimensional docs: what one file gives its readers, and a skill that drafts them in the right order. [Start here](intro.md) covers what they are and why. Press `D` for each section's commands to copy.

## One file gives every reader the read they need

A dimensional document is one Markdown file, and the toolchain cuts it four ways: the headings alone, every first layer, one section whole, or everything. A reader picks the depth with the page's switches, or reads a cut as a file of its own. Each cut is complete for what it covers, which is what lets a reader stop early.

<!-- dd:figure rw-versions -->
*One file, four reads of the format's spec. Pick a command to see what it prints and how long it is: an outline of 64 words, first layers of 547, one section whole at 415, and the file itself at 3,886.*
<!-- /dd:figure -->

<details>
<summary>Get started</summary>

> <br>
>
> Install the `dmdoc` command (Node 20 or later):
>
> ```sh
> npm install -g @jekrch/dmdoc
> ```
>
> Start a document in the authoring form, where each deeper layer is a `:::` fence named after it:
>
> ```markdown
> ---
> layers: explain
> ---
>
> # Webhook deliveries retry for up to a day
>
> Design doc · Layers: overview · explanation · reference
>
> ## Failed deliveries back off to six hours apart
>
> A failed delivery is retried after 30 seconds, then after twice as long
> each time, until the gap reaches six hours.
>
> ::: explanation
> Doubling the gap keeps a receiver that is down from being flooded…
> :::
> ```
>
> Then publish it, check it, and read it the way your readers will:
>
> ```sh
> # ::: fences become folded <details> blocks
> dmdoc format retries.md --write
> # prints nothing when clean; exits 1 on an error
> dmdoc lint retries.md
> # the short version, every first layer
> dmdoc versions retries.md
> # the headings alone
> dmdoc versions retries.md --outline
> ```
>
> <br>

</details>

<details>
<summary>Details</summary>

> <br>
>
> Read the page you're on the same way. The switch in the bar, or the `D` key, moves every section to the next layer; each section also has its own switch. This page's layers are an overview, get started, details and evidence, as the legend under the title says.
>
> The published form, which `dmdoc format` writes, puts each layer after the first in a `<details>` block named after it, with every line quoted:
>
> ```markdown
> ## Each tenant gets a token bucket per endpoint
>
> Every request takes a token from its tenant's bucket for that endpoint, and a
> request that finds it empty gets a 429 with a retry time.
>
> <details>
> <summary>Explanation</summary>
>
> > <br>
> >
> > A token bucket allows short bursts without letting a steady overload through…
> >
> > <br>
>
> </details>
> ```
>
> That is what GitHub, GitLab and most site generators fold, so the source file is the readable document. `format` and `lint` accept either form, so a document can be edited in whichever is to hand.
>
> `dmdoc versions` cuts other reads from the one file. With no flag it gives the first layers; `--layer evidence`, or `--layer 4`, the document at another layer; `--full` each section at its last layer; `--outline` the headings; and `--path 3` one section with every layer and its code, by number, id or heading. `--write` puts `doc.short.md`, `doc.full.md` and `doc.outline.md` beside the source, for anyone reading the repository rather than the site, and `--write --check` fails in CI when they've gone stale.
>
> Once those cuts sit beside the sources, a pattern such as `docs/*.md` matches them too, and `lint` fails on them. `! -name '*.*.md'` leaves them out:
>
> ```sh
> dmdoc lint $(find docs -name '*.md' ! -name '*.*.md')
> find docs -name '*.md' ! -name '*.*.md' -exec dmdoc versions {} --write --check \;
> ```
>
> The package holds the `dmdoc` command along with the React reader and Vite plugin that render this page; the command is all you need to write and check documents. It also comes on its own as `@jekrch/dmdoc`, one Node file with no dependencies, so `npx @jekrch/dmdoc lint doc.md` runs it once without installing anything else. `dimensional` is an older name for the command and still works.
>
> <br>

</details>

<details>
<summary>Evidence</summary>

> <br>
>
> The format's own spec shows the spread. As stored, the file runs to 3,886 words, markup included. Its first layers come to 547 and its outline to 64, and its longest-to-read section, opened whole, to 415. A reader who wants the gist reads a seventh of it; one who needs a rule opens that rule's section. The counts are `wc -w` over each command's output, taken on 2026-11-27.
>
> <br>

</details>

## A writing skill drafts every first layer first

Writing in layers is easy to get wrong in one particular way: write the long version, condense it, and the first layer summarises the deeper ones while the deeper ones repeat the first at greater length. The writing skill prevents that by its order. It picks a layer model from the reader's question, writes every section's first layer and reads them through, then writes each deeper layer against them, then formats and lints.

<!-- dd:figure rw-skill-steps -->
*The skill writing a rate-limit design doc, one step at a time. Each step highlights the source it adds; lines still to come are faint, and the last step runs the checks.*
<!-- /dd:figure -->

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
> Or copy the folder, for every project or for one repository:
>
> ```sh
> git clone --depth 1 https://github.com/jekrch/dimensional-docs.git
> # every project
> cp -r dimensional-docs/skill/dimensional-docs ~/.claude/skills/
> # this repository only
> cp -r dimensional-docs/skill/dimensional-docs .claude/skills/
> ```
>
> Then ask in plain words. Claude Code loads the skill when a request calls for it:
>
> - "Write up a design doc for our webhook retries as a dimensional doc, from these notes."
> - "Turn README.md into a dimensional doc. Keep everything it says."
>
> Check what it wrote before reading the rest:
>
> ```sh
> dmdoc lint docs/retries.md
> # should read as a document on its own
> dmdoc versions docs/retries.md
> ```
>
> If the short version doesn't read through, ask for the first layers to be fixed before anything else; every other layer is written against them.
>
> <br>

</details>

<details>
<summary>Details</summary>

> <br>
>
> The skill is the folder `skill/dimensional-docs/` in the framework's repository: `SKILL.md` with the procedure, `PROTOCOL.md` with the full spec, and the `dmdoc` command as one Node file, `dmdoc.mjs`. Copied into `~/.claude/skills/`, or a project's `.claude/skills/`, it is there whenever a request calls for it, and an agent with it can run `node ~/.claude/skills/dimensional-docs/dmdoc.mjs` without the package installed.
>
> It chooses a layer model from the question readers arrive with: `explain` for what something is, `procedure` for how to do it, `decision` for what to do, `report` for what was found, and three more. It drafts in the authoring form, where a layer is a fence:
>
> ```markdown
> ## Large customers can raise their limits without a deploy
>
> Overrides live in the tenant config and take effect on the next refill.
>
> ::: explanation
> An override replaces `burst` and `refill_per_sec` for one tenant and endpoint.
> :::
> ```
>
> Then it runs `dmdoc format --write` to publish, `dmdoc lint` until there are no errors, and cuts the short version and the outline to read the result the way its readers will. The last check is a judgement no script can make: whether each version reads through, whether each layer holds what its name promises everywhere, and whether any layer repeats another.
>
> <br>

</details>

<details>
<summary>Evidence</summary>

> <br>
>
> What a script checks, `dmdoc lint` checks on every run: front matter and legend, block syntax, layers in order with none skipped, word budgets (80 words for a first layer and 400 for a second by default), headings of ten words or fewer, footnotes defined once and used, every citation naming one source, and every code binding resolving. The example in `SKILL.md` is tested to format and lint clean, and the skill is rebuilt from the spec and the command so neither can drift.
>
> The skill has two test cases (write a design doc from notes, convert a plain README) with checks a script can run, such as lint passing and every fact from the input surviving. They haven't yet been run against a model without the skill, so there is no measured evidence yet that the skill writes better documents than an unaided model. The case for its order of work rests on the failure it is built to avoid, which is the one models fall into most.
>
> <br>

</details>
