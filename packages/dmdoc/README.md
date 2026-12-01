# @jekrch/dmdoc

The `dmdoc` command for [dimensional documents](https://github.com/jekrch/dimensional-docs): Markdown where every section has a short first layer and deeper layers folded under it. This package is the command alone, one Node file with no dependencies (and the page runtime `dmdoc html` writes into a page). The React reader and Vite plugin are in [`@jekrch/dimensional-docs`](https://github.com/jekrch/dimensional-docs), which carries the same command.

```sh
npx @jekrch/dmdoc new my-docs                   # a docs site: pages in docs/, lint, GitHub Pages
npx @jekrch/dmdoc init notes.md --write          # front matter, title and legend for a plain file
npx @jekrch/dmdoc lint docs/*.md --root .        # structure + writing rules; exits 1 on errors
npx @jekrch/dmdoc format doc.src.md -o doc.md    # authoring form → published form
npx @jekrch/dmdoc versions doc.md --outline      # the numbered headings
npx @jekrch/dmdoc versions doc.md --path 3       # one section with every layer and its code
npx @jekrch/dmdoc find "word budgets" docs/*.md  # which sections mention it
npx @jekrch/dmdoc refresh doc.md --check --diff  # exit 1 if any code snippet is stale, and show how
npx @jekrch/dmdoc drift docs/*.md --since main   # layers and quoted code changed out of step
npx @jekrch/dmdoc html doc.md -o doc.html \
    --figures doc.figures.tsx                     # one web page, figures live, nothing else needed
npx -y @jekrch/dmdoc mcp docs                    # serve docs/ to any agent over MCP (stdio)
```

`mcp` gives an agent four read-only tools that follow the reading path: `outline`, `find`, `open` (one section, at the layers it needs) and `read` (a whole document at one layer). In Claude Code: `claude mcp add docs -- npx -y @jekrch/dmdoc mcp docs`.

Every checking command takes `--json`, or `--format github` for annotations on a pull request's lines. For CI, the [GitHub Action](https://github.com/jekrch/dimensional-docs#check-documents-in-ci) runs lint, the snippet check and drift on every pull request.

Installed (`npm i -D @jekrch/dmdoc`), it's `dmdoc` on the path. `dmdoc --help` lists every option. Needs Node 20 or later.
