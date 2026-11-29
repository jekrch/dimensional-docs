---
dimensional: 0.5
layers: explain
---

# {{title}}

Guide · Layers: overview · explanation · reference

This site is a starter: two pages, the reader that shows them, and the checks that keep them honest. Read each section's first paragraph, then open the ones you want with the switch by its heading, or press `D`.

## Every section is short first and deep on request

Each section opens with a paragraph that makes its point. The rest folds underneath it in named layers, so a reader who stops at the first paragraphs still has the whole document in brief.

::: explanation
The layers here are the `explain` model: an overview, then an explanation of why and how, then reference detail. Another model may suit your pages better: `procedure` for runbooks (steps, with reasons, troubleshooting) or `decision` for proposals (the decision, the case, the evidence). Front matter names the model, and the line under the title lists its layers.

Each layer means the same thing in every section, so a reader who wants the reasons opens Explanation wherever they are. And each one stands alone: an opened section relies only on the first paragraphs before it.
:::

::: reference
| Key | Does |
|---|---|
| `D` / `Shift+D` | every section one layer deeper / shallower |
| `/` | find in the page, deeper layers included |
| `G` | the contents |
:::

## The pages are Markdown files in docs

Each page is a file in `docs/`, and `docs/collection.json` lists them in order. Edit one while `npm run dev` is running and the page reloads.

::: explanation
This page is in the authoring form: each `:::` block is a layer. GitHub doesn't fold that form, so before you push a page people will read on GitHub, run `npx dmdoc format docs/welcome.md --write`. It turns each block into a `<details>` block, which GitHub folds and the reader reads the same way.
:::

::: reference
```text
docs/
  collection.json   the pages, their order, and what each builds on
  welcome.md        this page
  writing.md        how to add one
src/main.tsx        the reader: theme, routes, which features are on
vite.config.ts      the plugin that reads docs/ at build time
```
:::

## Checks run before anything ships

`npm run check` lints every page: structure, headings that state a point, and first paragraphs within their word budget. The included GitHub workflow runs the same checks on every pull request, and flags layers that fell out of step.

::: explanation
Lint catches what a script can: blocks that don't close, layers out of order, a first paragraph over 80 words, a heading over ten. The workflow in `.github/workflows/docs.yml` adds two checks that need history. Code quoted with `::: code path#symbol` must still match the file it came from, and a section where a deeper layer changed a number its first paragraph didn't follow gets a warning on the pull request.

Whether each layer reads well is still a person's call. Read the short version through (`npm run short`) after any big change.
:::
