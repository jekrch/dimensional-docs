# create-dimensional-docs

Starts a docs site of [dimensional documents](https://github.com/jekrch/dimensional-docs):
Markdown pages where every section reads short first and opens deeper on
request.

```sh
npm create dimensional-docs my-docs
cd my-docs
npm install
npm run dev
```

You get a Vite site showing `docs/` in the dimensional-docs reader, two
starter pages that explain how to add more, `npm run check` to lint them,
and two GitHub workflows: one publishes to GitHub Pages, the other checks
pages on every pull request.

Options: `--title "Team docs"` sets the site title (default: from the
folder name); `--yes` skips the questions.
