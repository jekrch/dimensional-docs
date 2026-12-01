# {{title}}

Documentation as [dimensional docs](https://github.com/jekrch/dimensional-docs):
every section reads short first and opens deeper on request.

```sh
npm install
npm run dev      # the site, reloading as you edit docs/
npm run check    # lint every page
npm run build    # the static site, in dist/
```

The pages are in `docs/`, listed in `docs/collection.json`. The site
explains how to add one; open it with `npm run dev`.

Publishing: `.github/workflows/pages.yml` deploys to GitHub Pages on each
push to main (turn on Settings → Pages → Source: GitHub Actions), and
`.github/workflows/docs.yml` checks the pages on each pull request.
