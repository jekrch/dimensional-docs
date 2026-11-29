---
dimensional: 0.5
layers: procedure
---

# Add a page

Guide · Layers: steps · with reasons · troubleshooting

Three steps: write the file, list it in the manifest, check it. An agent can do the first one for you.

## Write the page, or have an agent write it

Create a Markdown file in `docs/` with front matter naming a layer model, a title, the legend line under it, and sections that each open with a short paragraph. Or ask an agent with the writing skill to write or convert it.

::: with reasons
Writing the layers by hand works, but it's the part models do well and people tire of: keeping every section's first paragraph short and every deeper layer to what its name promises. The skill writes the whole short version first, then each section's other layers, then lints until it's clean, so you check its work rather than doing it.

```sh
claude plugin marketplace add jekrch/dimensional-docs
claude plugin install dimensional-docs@dimensional-docs
```

Then ask: "Write a dimensional doc in docs/ about how our deploys work, from these notes."
:::

::: troubleshooting
To see a draft folded before it's in the site, paste it into the [playground](https://jekrch.github.io/dimensional-docs/playground.html), which shows lint beside it.
:::

## List it in the manifest

Add the file to `pages` in `docs/collection.json`, where it should sit in the reading order. Name the pages it relies on in `buildsOn`.

::: with reasons
The manifest gives the reader its order, its contents rail and its pager. `buildsOn` tells readers what to read first, and lets a term defined on an earlier page be explained there rather than again.
:::

::: troubleshooting
A page that isn't listed doesn't appear: the plugin builds only what the manifest names. To group pages under a heading, wrap them as `{ "group": "Guides", "dir": "guides", "pages": [...] }`.
:::

## Check it, then read it closed

Run `npm run check`, fix what it reports, then read the page with every section at its first layer. If the first paragraphs don't read as one piece, fix those before anything else.

::: with reasons
The first layers are the document most readers get, and the outline is how they find their way, so both have to stand alone. Lint can count words and check structure; only reading it tells you whether it flows.
:::

::: troubleshooting
A word-budget warning usually means a section is doing two jobs: split it in two rather than trimming it to fit. A `legend` error means the line under the title must list the model's layers, as in `Guide · Layers: steps · with reasons · troubleshooting`.
:::
