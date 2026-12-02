---
dimensional: 0.5
layers:
  - name: Overview
    holds: what it is and when to reach for it
  - name: Usage
    holds: the code to copy, and what it does
  - name: Details
    holds: every option, edge case and limit
---

# Components

Reference · Layers: overview · usage · details

`DimDoc` renders a document or a collection of them: pages of sections, each section a stack of layers. Write the pages in JSX, or map parsed Markdown onto the same components. Around them, `DimDoc` takes a route and a store, a host mode, a figure registry, and switches for search and saving. Its only dependencies are React and React DOM, 19 or later.

## DimDoc holds pages of sections and layers

`DimDoc` is the document. Each `Page` inside it holds `Section`s, and each section holds one `Layer` per layer, in order. `levels` names the layers for the switches. Terms belong to the page, and a section can carry a code facet that opens in the margin.

<details>
<summary>Usage</summary>

> <br>
>
> ```sh
> npm install @jekrch/dimensional-docs
> ```
>
> Import the styles once, next to the components:
>
> ```tsx
> import { DimDoc, Page, Section, Layer, Term, Figure, queryRoute, localStore } from "@jekrch/dimensional-docs";
> import "@jekrch/dimensional-docs/styles.css";
>
> <DimDoc title="Docs" levels={["Essentials", "In depth", "Reference"]}
>         route={queryRoute("doc")} storage={localStore("myapp.doc")} figures={FIGURES}>
>   <Page id="phash" title="Perceptual Hash" gist="A 64-bit fingerprint…" terms={TERMS}>
>     <Section id="luma" title="pHash sees only brightness" code={{ title: "compute_metadata", body: … }}>
>       <Layer>The first step throws color away, keeping its <Term id="luma" first>luma</Term>.</Layer>
>       <Layer>pHash ignores color… <Figure id="phash-luma">fallback</Figure></Layer>
>       <Layer>The weights come from ITU-R BT.601…</Layer>
>     </Section>
>   </Page>
> </DimDoc>
> ```
>
> <br>

</details>

<details>
<summary>Details</summary>

> <br>
>
> The other components are for hosts building their own pieces: `Wide` (a block wider than the text column), `DepthSwitch` (the layer switch) and `Rail` (the reading rail, see [embedded](components.md#embedded-documents-fit-their-container)). The props `DimDoc` takes are in the code facet.
>
> <br>

</details>

<details>
<summary><code>code</code></summary>

> <br>
>
> <!-- dd:code src/react/doc/types.ts#DimDocProps -->
> ```ts
> export interface DimDocProps {
>   /** The document's (or collection's) name, in the masthead. */
>   title: string;
>   subtitle?: string;
>   /** The level names, from the layer model or the legend. */
>   levels: string[];
>   route: RouteAdapter;
>   /** Where the depth preference, positions and read pages are kept; memory by default. */
>   storage?: StorageAdapter;
>   host?: Host;
>   /**
>    * How it looks: a theme's name (`"cobalt"`, `"cobalt-dark"`, `"ember"`,
>    * `"ember-light"`, `"teal"`, `"teal-dark"`, `"rfc"`, `"rfc-dark"`,
>    * `"draft"`, `"draft-dark"`, or a host's own CSS theme under
>    * `.dd-root[data-dd-theme="name"]`), a theme object
>    * (`{ extends?, scheme?, tokens, masthead? }`), or a `{ light, dark }` pair
>    * of either that follows the reader's colour scheme (`COBALT`, `EMBER`,
>    * `TEAL`, `RFC`, `DRAFT`, or an editor palette from
>    * `@jekrch/dimensional-docs/themes`). `COBALT` by default, except inside
>    * another document (a figure's embedded reader), which it matches.
>    */
>   theme?: ThemeChoice;
>   /** Terms for every page, by id; a page's own come first. */
>   terms?: Record<string, TermDef>;
>   figures?: FigureRegistry;
>   /** Adds a glossary page of every term, under this title. */
>   glossary?: string;
>   /** A way out of the document, in page mode. */
>   back?: { label: string; onClick: () => void };
>   /**
>    * At and above this width: rail, column and margin side by side. The
>    * window's width, or the document's own when embedded (1100, or 880 with
>    * the rail handed to the host, by default).
>    */
>   desktopMin?: number;
>   /** What a section is called in the way back from a facet ("Step 3"); "Section" by default. */
>   sectionNoun?: string;
>   /** Host content in fixed places, given the document's state. */
>   slots?: {
>     /** Under the masthead, on phones only (a sticky strip). */
>     belowMasthead?: (s: SlotState) => ReactNode;
>     /** At the top of the margin, on wide screens only, above any facet. */
>     marginTop?: (s: SlotState) => ReactNode;
>     /** At the end of the page, before the previous and next cards. */
>     endOfPage?: (s: SlotState) => ReactNode;
>     /** Over everything (a picker the host opens). */
>     layer?: (s: SlotState) => ReactNode;
>     /**
>      * In the masthead, on wide screens only, after search and the colour
>      * switch: a host's own control there (a settings menu).
>      */
>     masthead?: (s: SlotState) => ReactNode;
>     /**
>      * After the list in the contents sheet, on phones only, scrolling with
>      * it: settings a wide screen shows elsewhere (a theme picker), kept off
>      * the small screen until the reader opens the menu.
>      */
>     contents?: (s: SlotState) => ReactNode;
>     /**
>      * Before the list in the contents sheet, on phones only, scrolling with
>      * it: a compact control the reader should find without digging (a theme
>      * picker as a row of swatches).
>      */
>     contentsTop?: (s: SlotState) => ReactNode;
>   };
>   /** Replaces the note at the end of a folded page. */
>   endNote?: (s: EndNoteState) => ReactNode;
>   /** More elements that rise into place on first view, beside sections. */
>   revealSelector?: string;
>   /**
>    * Puts every layer of every section in the page, not only the one shown.
>    * The others wait hidden until found (`hidden="until-found"`), so the
>    * browser's find-in-page searches the whole document and opens a section
>    * to the layer a match is in, a server's HTML carries the whole document
>    * for search engines, and a reader without scripts gets every layer in
>    * order. It costs page weight: right for a docs site, wrong for an app
>    * overlay. Off by default.
>    */
>   allLayers?: boolean;
>   /**
>    * Search across every page and every layer: Ctrl F (⌘ F) or Ctrl K opens
>    * it, a button in the masthead too. A hit opens its section to the layer
>    * it's in, marks the words, and leaves a find bar to step through the rest.
>    * Ctrl F a second time, with search open, gives the browser's own find.
>    * On by default.
>    */
>   search?: boolean;
>   /**
>    * A Markdown export in each page's header: the page as a plain `.md`
>    * file, as shown (each section at its layer) or with every layer. Only
>    * pages that can write themselves out offer it (`PageProps.markdown`,
>    * which `markdownPage` fills). Off by default.
>    */
>   exportMarkdown?: boolean;
>   /**
>    * A web page export beside it: the page as one `.html` file that looks
>    * as it does here, in the theme shown, with its fonts, its figures as
>    * they're drawn (frozen), and every layer, which its switches still
>    * choose between without a script. Off by default.
>    */
>   exportHtml?: boolean;
>   /** Sections that open at a layer of their own, by id, on the first page shown. */
>   initialDepths?: Record<string, number>;
>   /** The figures' shared state (`useDocState`) to start from, by key. */
>   initialStore?: Record<string, unknown>;
>   /**
>    * For a `{ light, dark }` theme: always light, always dark, or `"auto"`
>    * (the default), following the reader's colour scheme. Leave it out and
>    * the document keeps the reader's choice itself, in `storage`; give it to
>    * hold the choice in the host, with `onColorModeChange`.
>    */
>   colorMode?: ColorMode;
>   /** Called when the reader picks a colour mode in the masthead. */
>   onColorModeChange?: (mode: ColorMode) => void;
>   /**
>    * A colour switch in the masthead, for a `{ light, dark }` theme: each
>    * press flips between light and dark (from auto, to the side the system
>    * isn't on), the new look spreading out from the button. Off by default.
>    */
>   colorModeSwitch?: boolean;
>   children?: ReactNode;
> }
> ```
> <!-- /dd:code -->
>
> <br>

</details>

## Markdown maps onto the same components

`markdownPage` turns a parsed document into a `Page`, and `markdownCollection` turns a collection into the props for `DimDoc`. Call `markdownPage` as a function rather than as a component, so the page is a direct child of `DimDoc`. On a site, the Vite plugin does the parsing at build time instead.

<details>
<summary>Usage</summary>

> <br>
>
> ```tsx
> <DimDoc …>{markdownPage(parseDimensional(src), { id: "phash", resolveUrl, resolveLink })}</DimDoc>
> ```
>
> For parsing at build time and collections, see [Docs sites](sites.md).
>
> <br>

</details>

<details>
<summary>Details</summary>

> <br>
>
> `parseDimensional(src, { strict: true })` throws a `DimensionalSyntaxError` (with `.diagnostics`) when the syntax checks find an error. `onDiagnostic` receives every syntax diagnostic without throwing.
>
> A document parsed in the browser can't fill authoring-form `::: code path#symbol` facets, so they show the reference only. Publish it with `dmdoc format` first, or import it through the Vite plugin.
>
> <br>

</details>

## Routes and storage are adapters

Where the reader is goes in a route, and what they chose, such as their layers and colour mode, goes in storage. Both are adapters, so a document can keep its place in the URL's query, in its hash, or only in memory, and remember choices in local storage or not at all.

<details>
<summary>Usage</summary>

> <br>
>
> Routes: `queryRoute(param)`, `hashRoute()`, `memoryRoute()`. Storage: `localStore(prefix)`, `memoryStore()`.
>
> ```tsx
> <DimDoc … route={hashRoute()} storage={localStore("myapp.doc")}>
> ```
>
> <br>

</details>

## Documents run as pages, overlays or embeds

`host` says where the document lives. As a page it owns the window and scrolls with it. As an overlay it slides over a running app, moving the app's top layers aside and dimming them. Embedded, it sits inline in someone else's layout, under their header and beside their nav, with no masthead or progress bar.

<details>
<summary>Usage</summary>

> <br>
>
> - `{ mode: "page" }` (the default): owns the window and scrolls with it.
> - `{ mode: "overlay", appLayers }`: slides over a running app. A route with no page closes it.
> - `{ mode: "embedded", … }`: inline in someone else's layout. See [the next section](components.md#embedded-documents-fit-their-container).
>
> Every option of each mode is in the code facet.
>
> <br>

</details>

<details>
<summary><code>code</code></summary>

> <br>
>
> <!-- dd:code src/react/doc/types.ts#Host -->
> ```ts
> /**
>  * Where the document lives. `page`: it owns the window and scrolls with it.
>  * `overlay`: it slides over a running app, which moves aside and dims
>  * behind it, and a route with no page closes it. `embedded`: inline in
>  * someone else's layout, sized by its container rather than the window,
>  * with no masthead, and the rail optionally handed to the host's own nav.
>  */
> export type Host =
>   | { mode: "page" }
>   | {
>       mode: "overlay";
>       /** The app's top-level layers, moved aside as the document comes in. */
>       appLayers: () => HTMLElement[];
>       shift?: number;
>       dim?: number;
>       zIndex?: number;
>       /** What closing does; by default the route's page is cleared. */
>       onClose?: () => void;
>       /** Called once the document has finished leaving. */
>       onExited?: () => void;
>       /** The app behind, frozen and moved aside; by default `freezeLayers(appLayers())`. */
>       behind?: () => AppBehind;
>       /** Open (or close) without the slide: a cold load, or a back swipe that animated itself. */
>       instant?: boolean;
>       /** Opened from a link with nothing to slide over: what's on the sheet arrives in order instead. */
>       landing?: boolean;
>       /** The edge swipe that closes it; off where the platform has its own (iOS). Default true. */
>       swipe?: boolean;
>       /** The masthead's way out; "Back" by default. */
>       backLabel?: string;
>     }
>   | EmbeddedHost;
> ```
> <!-- /dd:code -->
>
> <br>

</details>

## Embedded documents fit their container

Embedded, the layout follows the document's own width rather than the window's, so it fits whatever column it's put in, and the rail can move into the host's own navigation. Give the container a real width, and keep `transform`, `filter` and `contain` off the document's ancestors.

<details>
<summary>Usage</summary>

> <br>
>
> ```tsx
> const [rail, setRail] = useState<RailState | null>(null);
>
> <HostLayout nav={rail && <div className="dd-root"><Rail {...rail} /></div>}>
>   <DimDoc … host={{ mode: "embedded", sidebar: setRail, top: 56 }}>…</DimDoc>
> </HostLayout>
> ```
>
> `sidebar` hands the rail to the host whenever it changes, and the document leaves its own rail out. `top` is the height of the host's sticky header, so jumps stop below it.
>
> <br>

</details>

<details>
<summary>Details</summary>

> <br>
>
> - **Width.** `desktopMin` (1100, or 880 when the rail is handed off) is the width at which the margin column appears. Below 1300 the columns narrow (`.is-snug`). The document takes its width from the container, never from its content (it has `contain: inline-size`), so a long code line in a deeper layer can't stretch the host's column. A shrink-to-fit parent would leave it with no width at all.
> - **Scrolling.** By default the scroller is the nearest scrolling ancestor, such as an app shell's content pane, or the window if there isn't one. `scroller: () => el` names it instead.
> - **`top`** is the height of the host's sticky header over the scroller. Jumps, the sticky rail and margin, and anchor links stop below it.
> - **`sidebar`** gets the rail in the same shape as `Rail`'s props: pages, current page, sections, sources, the reader's section, pages read to the end, `onGo(page, step?)`, `href(page, step?)` and `onSearch()`, which opens search. Render the framework's `Rail` with it (inside a `.dd-root` for the tokens) or build your own links.
> - **`pager`** brings back the previous and next cards at the end of a page. They're off by default because the host's nav handles moving between pages.
> - **`keys`**: D, / and g, and Ctrl F for search, only fire once the reader has clicked or tabbed into the document (`"within"`, the default), so they don't take over the host's shortcuts. Use `"window"` to listen everywhere. The document isn't pushed onto the overlay stack, so the host's own `hasOverlays()` checks (from `@jekrch/dimensional-docs/core`) aren't affected.
> - Facets on wide screens, the phone sheets and the toast are `position: fixed`. A host container with `transform`, `filter` or `contain` would trap them.
>
> <br>

</details>

<details>
<summary><code>code</code></summary>

> <br>
>
> <!-- dd:code src/react/doc/types.ts#EmbeddedHost -->
> ```ts
> /** An embedded document's place in its host's layout. */
> export interface EmbeddedHost {
>   mode: "embedded";
>   /** Receives the rail for the host's own navigation; the document then leaves its own rail out. */
>   sidebar?: (rail: RailState) => void;
>   /** The element that scrolls the document; by default its nearest scrolling ancestor, else the window. */
>   scroller?: () => HTMLElement | null;
>   /** The height of the host's sticky chrome over the top of the scroller (a header), in px; 0 by default. */
>   top?: number;
>   /** The previous and next cards at the end of a page; off by default, since the host's nav moves between pages. */
>   pager?: boolean;
>   /**
>    * Where the keyboard shortcuts (D, / and g) listen: `within` the document,
>    * once the reader has clicked or tabbed into it (the default), or the whole `window`.
>    */
>   keys?: "within" | "window";
> }
> ```
> <!-- /dd:code -->
>
> <br>

</details>

## Figures are components looked up by name

`figures` maps names to components. A document names a figure and gives it a fallback. A name with no component shows its fallback, and so does a component that throws, so a page without the figure still reads.

<details>
<summary>Usage</summary>

> <br>
>
> In JSX, `<Figure id="phash-luma">fallback</Figure>`. In the authoring form:
>
> ```markdown
> ::: figure phash-luma
> A plot of luma against hue, for readers without the figure.
> :::
> ```
>
> `dmdoc format` publishes it as a `dd:figure` binding.
>
> <br>

</details>

<details>
<summary>Details</summary>

> <br>
>
> Figures do no heavy work on mount (`idleCache` / `imagePixels`), and share choices across sections with `useDocState(key, initial)`. A saved web page keeps the `useDocState` choices but not a figure's own `useState`.
>
> `@jekrch/dimensional-docs/figures` is a kit of the parts most figures need, themed by the page: `Frame` (controls, drawing, caption, legend, readout), `Choice`, `Slider`, `Toggle`, `Stepper`, `PlayPause` with `usePlayer`, `Legend`, `Compare` and `TableChart`, plus `useWidth`, `scale`, `tone`, `rng` and `fmt`. Import its styles once from `@jekrch/dimensional-docs/figures.css`; `dmdoc html` supplies the kit and adds the styles to any page whose figures use it.
>
> <br>

</details>

## Search covers every layer of every page

Ctrl F (⌘ F on a Mac) opens search over the whole document: every page, every layer of every section whether it's showing or not, the code and other facets, terms and sources. Opening a result switches its section to the layer the match is in and marks every match on the page. `search={false}` turns it off.

<details>
<summary>Usage</summary>

> <br>
>
> Ctrl K opens it too, and there's a button in the masthead, and on the rail in embedded mode. Results are grouped by page. Each one shows its section's number and heading, the layer it's in, and the words around the match. Chips narrow the search to the current page or to one layer and show how many hits each layer has. Matching ignores case and accents, needs every word to appear in the same block, and treats `"quoted words"` as a phrase. Headings rank above prose and prose above code.
>
> A find bar stays at the bottom of the view showing the query, which match you're on (3 / 12) and where it is. ↑ ↓ on the bar, F3 / Shift F3 or Ctrl G step through the matches in reading order, across pages and layers. Esc closes the bar. Pressing Ctrl F a second time while search is open closes it and lets the browser's own find take over, which also searches folded layers when `allLayers` is on.
>
> <br>

</details>

<details>
<summary>Details</summary>

> <br>
>
> Opening a hit goes to its page, switches its section to the hit's layer (or opens the facet it's in), scrolls the match into view and marks every match on the page with CSS custom highlights (`::highlight(dd-find)`, plus `dd-find-current` for the one you landed on).
>
> Markdown pages are indexed from the parsed document. A hand-written page is indexed from its element tree: each `Section` (or a host's wrapper whose children are `Layer`s), every `Layer`, `code` and `facets`, and the lede. Text that a component renders on its own, such as a figure or a code viewer that loads a file, isn't in the tree, so give the page its own records with `<Page search={…}>`, either as an array or as a function that runs when search first opens. `createSearchIndex`, `parsedDocRecords` and `reactPageRecords` are exported for a host that wants its own search UI.
>
> <br>

</details>

## Readers can save a page as HTML or Markdown

`exportHtml` and `exportMarkdown` each add a save control to the page's meta line, after the reading time. The web page is one `.html` file that opens live and offline, at the layers the reader saved it with. The Markdown file is plain, with no folds. Both are off by default, and with both on the control is "Save" and opens a menu.

<details>
<summary>Usage</summary>

> <br>
>
> ```tsx
> <DimDoc {...markdownCollection(docs)} route={hashRoute()} exportHtml exportMarkdown />
> ```
>
> For a saved web page to come up live, give the Vite plugin the module that exports your figure registry:
>
> ```ts
> dimensional({ runtime: { figures: "./src/figures.tsx" } })
> ```
>
> Without it, the file is a static copy of the page.
>
> <br>

</details>

<details>
<summary>Details</summary>

> <br>
>
> **Web page.** With a page runtime, the file opens as the live page. Figures respond, the switches animate, terms and citations pop up, facets open in the margin, and the page has its rail, search, the light/dark switch and its own Markdown export. It opens at the layers, colour mode and figure state (`useDocState`) the reader saved it with, and it needs no network. Only this page is in the file: links to other pages go to the live site.
>
> The plugin builds the runtime script with the app: React, the framework and your figures, and nothing else of the app. For the demo it's about 460 KB (150 KB gzipped). The plugin names the script in the page with `<meta name="dimensional-runtime">`, which is where `DimDoc` finds it, and the dev server builds it on request. `export` names the registry's export (`FIGURES` by default, or `"default"`). `framework` is how your figures import the framework (`@jekrch/dimensional-docs` by default), so the runtime uses the same copy. When saved, a page carries the runtime and its own document as data, so a saved page is 600–850 KB.
>
> Each saved file also contains a static copy of the page, which shows first and stays for a reader without scripts. That copy, and the whole file when a host has no runtime or the page is hand-written React rather than Markdown, looks the way the page does on screen in the theme being shown. It embeds that theme's fonts, only the subsets the page's text uses. Every layer is in it. The switches are radio buttons, and the stylesheet decides which layer shows. Figures are frozen as they were drawn: a canvas becomes an image, and a control keeps its value but no longer responds. Facets open in their sections, and terms are sidenotes that move inline on a narrow screen. To make that copy, `DimDoc` opens every layer with every figure live for a moment, behind a veil, copies it, then puts the page back as it was.
>
> A figure's own `useState`, like words typed into it, isn't saved; it starts fresh in the file. A figure that loads data or images from the network needs the network when the file is opened.
>
> **Markdown.** The page as a plain `.md` file, either as shown (each section at the layer it's open to) or with every layer, each after the first under its own name. The file has no `<details>`, `dd:` comments or `[@key]` citations. A figure appears as its fallback, a code binding as its snippet, a citation as a number into the sources, and a term as a footnote. Links and images become full addresses. Only pages that can write themselves out offer it: `markdownPage` fills `<Page markdown={…}>`, and a hand-written page can supply its own. `exportMarkdown(doc, { depth })` is the same writer as a function, for a build step or a model's context. `depth` is `"all"`, a layer index, or a function from section id to layer.
>
> <br>

</details>
