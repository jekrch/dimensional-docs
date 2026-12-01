# Contributing

## Layout

```text
src/
model.ts      the content model: sections, layers, facets, terms, sources
core/         no React: scroll spy, glide, reveal, overlay stack, route and
              storage adapters, idle cache, overlay-mode app layers, popover placement,
              themes as tokens. core/index.ts is the unstable `/core` subpath: the
              mechanisms a host builds its own pieces from (overlay stack, glide,
              reveal, scroll spy, motion), changing in any 0.x release
parse/        published form (<details> + quotes) and authoring form (::: fences)
              into the model, through one line tree with line numbers; the
              syntax checks; a dependency-free Markdown subset for the prose
collection.ts several documents as one: the manifest's shape, shared terms
tools/        lint, format, versions, snippet refresh, code fill, collections
              (no React, no fs)
themes/       the editor palettes (Solarized, Catppuccin, Nord) as theme
              objects: the `/themes` subpath, plain data
cli/          the `dmdoc` command over tools/
vite/         the Vite plugin: `?dimensional` imports parsed at build time
react/        DimDoc, Page, Section, Layer, Term, Figure, Wide, DepthSwitch, Rail,
              FacetPane; markdownPage() and markdownCollection() map parsed
              documents onto them
react/doc/    DimDoc's parts: its state as hooks (route, sections, depth, facets,
              scrolling, jumps, search, overlay host, keys, rail), the
              masthead, the end of a page, the HTML save
styles/       dimensional.css imports parts/ in cascade order, each in @layer dd:
              tokens.css (--dd-* tokens), themes.css (ember, teal, cobalt, rfc, draft), then
              one file per component; motion.css ends with the @property
              registrations, outside any layer
```

Outside `src/`: `demo/` is the Pages site (its documents are in
`demo/content/`, with the user-facing reference in `demo/content/reference/`,
and `demo/playground.html` is the playground, a second entry with the parser
and lint in its bundle), `packages/dmdoc/` is the standalone CLI package,
`packages/create-dimensional-docs/` is `npm create dimensional-docs` (its
`template/` is the starter site), `action.yml` and `action/check.mjs` are the
GitHub Action, which runs the CLI bundle committed in
`skill/dimensional-docs/`, `skill/` holds the agent skills and `e2e/` the
browser tests.

## Develop

Bun is the package manager (`bun.lock` is the only lockfile). The tools
themselves (vitest, tsup, Playwright) run on Node underneath. Use `bun run
test`, not `bun test`, which is Bun's own test runner.

```sh
bun install
bun run typecheck
bun run test              # parser and server rendering, in Node
bun run build
bun run check:size        # gzipped dist/ against sizeBudget in package.json
bun run check:api         # dist/index.d.ts against etc/dimensional-docs.api.md
bun run check:package     # publint and are-the-types-wrong
```

The unit tests also run the toolchain over the spec in `docs/` and the
documents in `demo/content/`: each must lint without errors and format to
itself. The other drafts in `docs/` are gitignored and tested only where
they're present.

A change to the exports fails `check:api` until the report is updated with
`bun run api:update` (after a build); commit the report with the change, so
the diff shows what the public API gained or lost. Growth past a size budget
is the same: raise `sizeBudget` in the change that needs it.

## The reference pages

The reference in `demo/content/reference/` is dimensional docs in the
published form, so it folds on GitHub and renders on the Pages site. Edit
it in place, or draft in the authoring form and publish with
`bun src/cli/bin.ts format draft.md -o demo/content/reference/<page>.md --root .`.
Code facets quote `src/`, so after changing a type they quote, run
`bun src/cli/bin.ts refresh demo/content/reference/*.md`. Each page is
listed in `demo/content/collection.json` and in the `DOCS` list in
`src/tools/tools.test.ts`.

## Browser tests

```sh
bunx playwright install chromium webkit firefox   # once
bun run test:e2e
bun run test:e2e:update visual          # after a deliberate look change
```

Playwright builds and serves two things: the demo, as deployed, for page
mode, and the host fixture in `e2e/app` (the demo's pages over a stand-in
app and inside a stand-in site) for overlay and embedded mode. The
`desktop` and `phone` projects run with reduced motion; `desktop-motion`
repeats the page and overlay suites with motion on. `firefox`, `webkit`
and `iphone` (WebKit at an iPhone's size) run the behaviour suites; the
screenshots and axe stay on Chromium. Firefox needs `libgtk-3-0`
(`sudo bunx playwright install-deps`); without it, run the others with
`--project`.

CI doesn't run them on every push, since they are most of the repo's
Actions minutes. Run them on GitHub when a change touches what readers
see, from Actions → Browser tests → Run workflow, or:

```sh
gh workflow run browser-tests.yml                          # every browser
gh workflow run browser-tests.yml -f browsers=webkit       # one: "chromium desktop", "chromium phone", firefox, webkit
```

- `page`, `overlay`, `embedded`: switches, keys, deep links, the facet
  pane and sheets, term notes, focus after each.
- `a11y`: axe (WCAG 2.1 AA) in every theme and host mode. Contrast is a
  ratchet: `e2e/known-contrast.json` lists the colour pairs below AA today,
  and any other pair fails. Fix a pair and take it off the list.
- `visual`: screenshots of each theme at phone and desktop width. The
  baselines record how it looks; check new ones by eye before keeping them.
  They are rendered on Linux, as the Browser tests workflow is; elsewhere,
  regenerate them in its report rather than locally. The ember phone shots are the exception even
  on Linux: Google Fonts sends the phone a different cut of ember's fonts,
  which renders differently from one machine to the next, so take those
  four from the workflow's report (the `-actual.png` files) whenever they
  change.

## Skills

The skill folder is built: `SKILL.md` comes from
`skill/writer.template.md` and `docs/dimensional-docs.md`, `PROTOCOL.md`
from the spec, the CLI from `dist/cli.js`, and the files `dmdoc html`
writes into a page (`runtime.js`, `styles.css`, `prerender.js`) from
`dist/`. Run `bun run skill` after changing any of them; `bun run
skill:check` fails when the folder is stale, and the test suite checks the
Markdown.

The marketplace is `.claude-plugin/marketplace.json`; the plugin's root is
`skill/` (`skill/.claude-plugin/plugin.json`), so an install copies the
skills, not the whole repository. After changing either manifest, run
`claude plugin validate .` (it warns that the plugin has no version; that's
on purpose). CI doesn't run it, since installing Claude Code there means a
native download in a postinstall script; `skill/skill.test.ts` checks the
manifests' shape instead.

## Releasing

`@jekrch/dimensional-docs` and `@jekrch/dmdoc` are released together, at
the same version. Set `version` in `package.json` and
`packages/dmdoc/package.json` (and the starter's dependency range in
`packages/create-dimensional-docs/template/package.json` when the minor
changes), commit, wait for CI to pass on `main` (and run the browser tests
if the release changes what readers see), then tag and push:

```sh
git tag v0.3.0 && git push origin v0.3.0
```

`.github/workflows/release.yml` checks the tag against both versions, runs
CI's checks, publishes both with provenance, and creates the tag's GitHub
Release with notes from the commits since the last tag (edit them on
GitHub afterwards if they need more). npm trusts that workflow
by name (trusted publishing), so no token is stored in the repo; each
package's trusted publisher is set on its settings page on npmjs.com. A
version npm already has is skipped, so rerunning a release that failed
halfway publishes only the package that's missing.
