---
name: dimensional-docs
description: Write, revise, convert, check and show dimensional documents, Markdown where each section has a short first layer that reads through on its own and deeper layers folded beneath it in `<details>` blocks (or `:::` fences while drafting). Use it whenever someone asks for documentation, a design doc, proposal, ADR, explainer, lesson, runbook, report or README "in layers", "with a TL;DR and depth", "dimensional" or "DD"; asks to restructure a long doc so readers can stop early; wants one shown as a web page or artifact, with live figures; or is editing a file that has `layers:` front matter or `<summary>Explanation</summary>` blocks. Also use it to set or change how someone's dimensional docs should read (their readers, voice, complexity, length), by interview or by a correction meant to stick.
---

# Dimensional docs

A dimensional document gives a reader the short version first and lets them open more where they need it. Every section has a first layer that, read alone with the others, is the whole document in brief. Deeper layers fold beneath it, each one meaning the same thing in every section. The same file serves a reader skimming for the gist and one working through every detail.

This file is the protocol's first layer plus the procedure. `PROTOCOL.md`, beside it, is the full spec: load it when you need exact syntax, a rule's full wording, a layer model's table, the alternatives that were turned down, or anything this file doesn't settle. The `dmdoc` script beside it formats, lints, cuts versions, searches, and writes a document as a web page. Run it as `node <this skill's folder>/dmdoc.mjs <command>` (Node 20 or later); on macOS and Linux the `dmdoc` wrapper beside it does the same. The commands below write `dmdoc` for short.

## The protocol, first layer

Dimensional documentation keeps several versions of a document in one Markdown file. Read with every block closed, it is the first layer: a short version that runs start to finish. Each section also holds other layers, each the same section told another way, in more depth, for another reader or from another angle. They sit side by side under it, named for what they hold, so a reader opens the one they need at the point they care about.

### Each section keeps its other layers beside its first

A section's first layer is ordinary prose under a heading that states its point. Each other layer sits after it in a `<details>` block named after the layer and quoted with `>`. The blocks sit side by side, never one inside another, and a facet such as code folds the same way under a lowercase name. Terms are footnotes, defined once. The reference gives the exact syntax, the looser authoring form and the alternatives that were turned down.

### Each document declares what its layers hold

On this page the first layer is an overview, the second an explanation and the third reference material, as the legend under the title declares. A how-to might use reasons and troubleshooting; a proposal the case and the evidence; a spec might give product, engineering and operations a layer each. The choice is the writer's, held the same across every section. Seven starter models fit the common reasons a reader arrives, and front matter can change each layer's word budget.

### The first layer reads through, and each layer stands alone

Read closed, the document is a short version with a beginning and an end. Each other layer holds what the model says it holds, in every section, and stands on its own without repeating the layers beside it. These are two of eight rules, R1 to R8, which also cover headings, lists, layer order, terms and the choice of model.

### One file yields every version and folds on most platforms

A short script cuts the file into versions: the first layer, the document at any other layer, an outline of headings, or one section with each of its layers in turn. Most platforms fold `<details>` natively, and the reference lists what the rest need, from a Hugo setting to Notion's toggles.

### Models write the first layer before any other

A writing skill drafts the whole first layer before any other, so the other layers have settled points to work from. Script checks and a model judge test the result against the rules. The writing skill ships as `SKILL.md`, `PROTOCOL.md` and the script.

### Restating, shared models and inline folding are still open

Nobody has yet measured how much a layer may share with its neighbours before it counts as restating them. Teams have no settled way to share custom models. And text can't expand inside a sentence, since Markdown has no portable way to fold there. Smaller questions remain about skipping or splitting layers, switching models, block ids and the format's name.

## Writing for this person

Before writing, read the person's saved preferences, if any: `~/.claude/dimensional-docs/preferences.md`, and `.dimensional-docs/preferences.md` at the repository's root, which wins where they differ. They set the readers, voice, complexity and length a document is written for, within the protocol. A request in the conversation beats both. `PREFERENCES.md`, beside this file, says how to interview someone to write them, and when a correction should update them. Load it when neither file exists (offer the interview in one line, and don't hold up the document for it), when the person asks to set or change their preferences, or when they correct something that would apply to every document.

## Writing a document

The order matters more than any single rule. Models that write the long version first and condense it end up with first layers that summarise their own deeper layers, and deeper layers that restate the first at greater length. Settling the first layer first decides what the document says; every other layer is then written against it as its own telling.

1. **Choose a layer model from the question the reader arrives with.** "What is this?" is `explain` (Overview · Explanation · Reference). "How do I…?" is `procedure` (Steps · With reasons · Troubleshooting). "What should we do?" is `decision` (Decision · The case · Evidence). "What did you find?" is `report` (Findings · Reasoning · Data and method). Mixed readers suit `audience`, architecture `scope`, lessons `teach`. Name it in front matter and list its layers in the legend under the title. A custom model is fine when none fits; `PROTOCOL.md` shows how to define one. When the preferences favour a model and it fits, use it.

2. **Write the whole first layer, every section, before anything else.** Headings are statements of ten words or fewer, so the outline alone says what the document claims. Each first layer is prose that carries on from the section before, within its budget (80 words by default). Then read the first layers straight through as one piece. If it doesn't read as a document, fix it now; everything else hangs on it.

3. **Write each section's other layers, one at a time.** Each holds what its layer says it holds, in every section. Each may assume only the first layers so far and its own section's first layer, because a reader can open any block alone. Each adds substance: a deeper layer that says the first layer's points again in more words is the failure this format exists to prevent. Leave a block out where a section has nothing more to give. Prose by default; lists and tables only for content that is one. Define terms once, as footnotes.

4. **Format, lint, and read the versions.** Draft in the authoring form below, then `dmdoc format <file> --write` to publish. `dmdoc lint <file>` must pass with no errors; treat its warnings as things to fix unless there's a reason not to. Then cut `--short` and `--outline` and read each one through as a reader would. Finally judge what a script can't: does each version read through (R1), does each layer hold what the model says in every section (R2), and does any layer restate another or lean on one its reader may not have opened (R3)? When revising a document under git, also run `dmdoc drift <file>`: it names sections where a deeper layer gained a number the first layer didn't follow, a value changed in one layer but not another, or quoted code changed under unchanged prose. Settle each one, by editing or by checking it holds.

### The authoring form

Write this; `dmdoc format` turns it into the published form, with `<details>` blocks and quoted lines, which renders folded on GitHub, GitLab and most site generators. When people will edit the published file by hand, add `blocks: plain` to the front matter (or run `dmdoc format <file> --blocks plain --write`): each block's lines are then written as they are, with no `>` and no `<br>` spacers. It folds the same, without the quote bar. Keep a document's existing style when revising it.

````markdown
---
layers: explain
---

# Rate limits keep one tenant from starving the rest

Design doc · Layers: overview · explanation · reference

## Each tenant gets a token bucket per endpoint

Every request takes a token from its tenant's bucket for that endpoint, and a request that finds the bucket empty gets a 429 with a retry time. Buckets refill steadily, so a tenant can burst briefly but not sustain more than its share.

::: explanation
A token bucket[^bucket] allows short bursts without letting a steady overload through. Each bucket holds up to `burst` tokens and refills at `refill_per_sec`. The count lives in Redis and each request decrements it with `INCRBY`, so every gateway node sees the same count.
:::

::: reference
| Setting | Default |
|---|---|
| `burst` | 50 |
| `refill_per_sec` | 10 |
:::

::: code src/gateway/limit.ts#takeToken
```ts
export async function takeToken(key: string): Promise<boolean> {
  return (await redis.incrby(key, -1)) >= 0;
}
```
:::

## Large customers can raise their limits without a deploy

Overrides live in the tenant config and take effect on the next refill, so support can raise a limit while a customer waits.

[^bucket]: A counter that refills at a fixed rate and that each request draws from.
````

A layer block is `::: <layer name>`; blocks sit after the first layer, side by side, never one inside another, in the model's order. `::: code path#symbol` is a code facet quoted from the repo: leave it empty and `dmdoc format --root <repo>` fills it, and `dmdoc refresh` keeps it current. `::: figure <name>` places a figure, its body the fallback (see below). Citations (`[@key]` with a sources trailer) and the published form of figures and code have their syntax in `PROTOCOL.md`.

## Showing it as a page

`dmdoc html <file> -o <name>.html` writes the document as one web page that needs nothing else: the reader with every layer, the switches, search, terms and code, in light or dark to suit the reader. Run it once lint passes. When you can publish an HTML artifact (Claude's Artifact tool), add `--artifact` (an artifact can't offer downloads, so the page leaves out its save control), publish that file as it is and give the link; don't rewrite it into a page of your own, which would lose the reader. Otherwise give the person the file to open.

A figure is something drawn or interactive that the prose points at: a chart, a diagram, a simulation a reader can play with. Use one where seeing or trying beats reading, not as decoration. In the document:

```markdown
::: figure retry-gaps
Retry gaps double from 30 seconds up to a six-hour cap. (What the figure shows, in words or as an image.)
:::
```

The fallback is what GitHub, folded layers and readers without scripts get, so it says what the figure shows. The prose around a figure must read without it; how to use the figure belongs in the figure.

To make figures live, write a module beside the document, `<name>.figures.tsx`, exporting `FIGURES`: each figure's name to a React component. Pass it with `dmdoc html <file> --figures <name>.figures.tsx -o <name>.html`. Before writing one, read `FIGURES.md` beside this file: it covers the figure kit (controls, a frame, legends and drawing helpers, already themed) and recipes for the common kinds of figure, so you write only the drawing and the model behind it.

```tsx
import { useDocState, type FigureRegistry } from "@jekrch/dimensional-docs";
import { Frame, Slider } from "@jekrch/dimensional-docs/figures";

function RetryGaps() {
  const [s, set] = useDocState("retry", { cap: 6 }); // kept by the page, shared by its figures
  return (
    <Frame controls={<Slider label="Cap" min={1} max={24} value={s.cap} onChange={(cap) => set({ cap })} format={(v) => `${v} h`} />}>
      {/* … draw with SVG or plain elements */}
    </Frame>
  );
}

export const FIGURES: FigureRegistry = { "retry-gaps": RetryGaps };
```

- `react`, `@jekrch/dimensional-docs` and its `/figures` kit come from the page, so nothing needs installing for them. Other packages are bundled from the project's `node_modules`. CSS the module imports comes along.
- Colour with the kit's `tone()` or the theme's tokens, never fixed colours, so figures follow the colour switch. Size to the column's width.
- No heavy work when a figure mounts: a section's figures remount as it changes layer.
- `dmdoc html` warns when the document names a figure the module doesn't register. The first build with figures installs esbuild into `~/.cache/dmdoc` if the project has none, which needs the network once.

## Revising or converting a document

To convert an ordinary document, find the question its readers arrive with and pick the model first, then rewrite. `dmdoc init <file> --write --layers <model>` adds the front matter, a title if there's none, and the legend, so lint can coach the rest. Don't fold the existing text under new headings: write the first layer fresh from what the document says, then move the existing material into the layers it belongs to, cutting what restates the first layer. Keep the author's facts and voice; change the structure. For an existing dimensional document, keep its model and layer names, edit the layer that holds what's changing, and check the first layer still reads through.
