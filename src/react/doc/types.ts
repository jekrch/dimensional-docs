import type { ReactNode } from "react";
import type { ParsedDoc } from "../../model";
import type { RouteAdapter, StorageAdapter } from "../../core/adapters";
import type { AppBehind } from "../../core/layers";
import type { SpyState } from "../../core/scroll";
import type { SearchHit, SearchRecord } from "../../core/search";
import type { ColorMode, ThemeChoice } from "../../core/theme";
import type { FigureRegistry, TermDef } from "../context";
import type { RailProps } from "../Rail";

// The shapes DimDoc takes and hands out, apart from the component, so its
// hooks and parts can share them. DimDoc.tsx re-exports the public ones.

// --- Pages ---------------------------------------------------------------------

export interface SourceGroupDef {
  id: string;
  title: string;
  /** The rail's label, when the title is long. */
  short?: string;
  items: ReactNode[];
  /**
   * Each item's citation key, in step with `items`, for `Cite` to name it
   * by. A page whose sources have keys numbers them, from 1 across every
   * group, as its citations do.
   */
  keys?: (string | null | undefined)[];
}

export interface PageProps {
  id: string;
  title: string;
  /** The rail's label; the title by default. */
  label?: string;
  /** The line above the title. */
  eyebrow?: ReactNode;
  /** The one sentence under the title. */
  gist?: ReactNode;
  /**
   * The lede once the page is set past its first level; `gist` shows at the
   * first. Without it (undefined, null, false or ""), `gist` shows at every
   * level.
   */
  lede?: ReactNode;
  /**
   * False while the page's content is still arriving (a "Loading…" line):
   * jumps to a section wait for it, and it fades up when it comes.
   */
  ready?: boolean;
  /** Set apart at the end of the rail (a glossary). */
  apart?: boolean;
  /** Counted in the masthead's run of pips; default true. */
  inSequence?: boolean;
  /** A heading in the rail over this page and its neighbours that share it, or a path of them, outermost first. */
  group?: string | string[];
  /** This page's level names, when they differ from the document's. */
  levels?: string[];
  /** Reading time at each depth, when the sections don't give word counts. */
  minutes?: number[];
  /** Pages this one assumes, linked under the title. */
  buildsOn?: string[];
  /** Where to edit this page's source (a GitHub edit link): "Edit this page" at its end. */
  editUrl?: string;
  /** When the page last changed, as an ISO date: "Last changed" at its end. */
  updated?: string;
  /** The terms this page defines, by id. */
  terms?: Record<string, TermDef>;
  sources?: SourceGroupDef[];
  /**
   * What search finds on this page: its records, or a function that makes
   * them when search first opens. `markdownPage` fills it from the parsed
   * document; without it, the page's element tree is read for text (every
   * `Section`'s `Layer`s, its code and facets, the lede).
   */
  search?: SearchRecord[] | (() => SearchRecord[]);
  /**
   * The page as a Markdown file, for `DimDoc`'s `exportMarkdown`: written
   * at the depth asked, with links made into addresses by `href`.
   * `markdownPage` fills it; a page without it offers no export.
   */
  markdown?: (opts: PageMarkdownOptions) => string;
  /**
   * The page's document, ready to save as a web page that still works
   * (`exportHtml` with the Vite plugin's `runtime`): links to other pages
   * made into addresses by `href`. `markdownPage` fills it; a page without
   * it saves as a static copy.
   */
  standalone?: (href: (page: string, step?: string | null) => string) => ParsedDoc;
  children?: ReactNode;
}

/** What `PageProps.markdown` is asked for. */
export interface PageMarkdownOptions {
  /** Every layer, or each section's layer by its id (as the reader left it). */
  depth: "all" | ((sectionId: string) => number);
  /** A full address for a page of this document and a section in it. */
  href: (page: string, step?: string | null) => string;
}

// --- Hosts -------------------------------------------------------------------------

/**
 * The rail, handed to an embedded host's own navigation: every page, the
 * current page's sections and sources, the reader's place, and how to move
 * (`onGo` jumps, `href` gives the address for a real link). The same shape
 * as `Rail`'s props, so a host can also render the framework's rail in its
 * own sidebar: `<div className="dd-root"><Rail {...rail} /></div>`.
 */
export type RailState = Omit<RailProps, "autoFocusCurrent">;

/** An embedded document's place in its host's layout. */
export interface EmbeddedHost {
  mode: "embedded";
  /** Receives the rail for the host's own navigation; the document then leaves its own rail out. */
  sidebar?: (rail: RailState) => void;
  /** The element that scrolls the document; by default its nearest scrolling ancestor, else the window. */
  scroller?: () => HTMLElement | null;
  /** The height of the host's sticky chrome over the top of the scroller (a header), in px; 0 by default. */
  top?: number;
  /** The previous and next cards at the end of a page; off by default, since the host's nav moves between pages. */
  pager?: boolean;
  /**
   * Where the keyboard shortcuts (D, / and g) listen: `within` the document,
   * once the reader has clicked or tabbed into it (the default), or the whole `window`.
   */
  keys?: "within" | "window";
}

/**
 * Where the document lives. `page`: it owns the window and scrolls with it.
 * `overlay`: it slides over a running app, which moves aside and dims
 * behind it, and a route with no page closes it. `embedded`: inline in
 * someone else's layout, sized by its container rather than the window,
 * with no masthead, and the rail optionally handed to the host's own nav.
 */
export type Host =
  | { mode: "page" }
  | {
      mode: "overlay";
      /** The app's top-level layers, moved aside as the document comes in. */
      appLayers: () => HTMLElement[];
      shift?: number;
      dim?: number;
      zIndex?: number;
      /** What closing does; by default the route's page is cleared. */
      onClose?: () => void;
      /** Called once the document has finished leaving. */
      onExited?: () => void;
      /** The app behind, frozen and moved aside; by default `freezeLayers(appLayers())`. */
      behind?: () => AppBehind;
      /** Open (or close) without the slide: a cold load, or a back swipe that animated itself. */
      instant?: boolean;
      /** Opened from a link with nothing to slide over: what's on the sheet arrives in order instead. */
      landing?: boolean;
      /** The edge swipe that closes it; off where the platform has its own (iOS). Default true. */
      swipe?: boolean;
      /** The masthead's way out; "Back" by default. */
      backLabel?: string;
    }
  | EmbeddedHost;

export interface DimDocProps {
  /** The document's (or collection's) name, in the masthead. */
  title: string;
  subtitle?: string;
  /** The level names, from the layer model or the legend. */
  levels: string[];
  route: RouteAdapter;
  /** Where the depth preference, positions and read pages are kept; memory by default. */
  storage?: StorageAdapter;
  host?: Host;
  /**
   * How it looks: a theme's name (`"cobalt"`, `"cobalt-dark"`, `"ember"`,
   * `"ember-light"`, `"teal"`, `"teal-dark"`, `"rfc"`, `"rfc-dark"`,
   * `"draft"`, `"draft-dark"`, or a host's own CSS theme under
   * `.dd-root[data-dd-theme="name"]`), a theme object
   * (`{ extends?, scheme?, tokens, masthead? }`), or a `{ light, dark }` pair
   * of either that follows the reader's colour scheme (`COBALT`, `EMBER`,
   * `TEAL`, `RFC`, `DRAFT`, or an editor palette from
   * `@jekrch/dimensional-docs/themes`). `COBALT` by default, except inside
   * another document (a figure's embedded reader), which it matches.
   */
  theme?: ThemeChoice;
  /** Terms for every page, by id; a page's own come first. */
  terms?: Record<string, TermDef>;
  figures?: FigureRegistry;
  /** Adds a glossary page of every term, under this title. */
  glossary?: string;
  /** A way out of the document, in page mode. */
  back?: { label: string; onClick: () => void };
  /**
   * At and above this width: rail, column and margin side by side. The
   * window's width, or the document's own when embedded (1100, or 880 with
   * the rail handed to the host, by default).
   */
  desktopMin?: number;
  /** What a section is called in the way back from a facet ("Step 3"); "Section" by default. */
  sectionNoun?: string;
  /** Host content in fixed places, given the document's state. */
  slots?: {
    /** Under the masthead, on phones only (a sticky strip). */
    belowMasthead?: (s: SlotState) => ReactNode;
    /** At the top of the margin, on wide screens only, above any facet. */
    marginTop?: (s: SlotState) => ReactNode;
    /** At the end of the page, before the previous and next cards. */
    endOfPage?: (s: SlotState) => ReactNode;
    /** Over everything (a picker the host opens). */
    layer?: (s: SlotState) => ReactNode;
    /**
     * In the masthead, on wide screens only, after search and the colour
     * switch: a host's own control there (a settings menu).
     */
    masthead?: (s: SlotState) => ReactNode;
    /**
     * After the list in the contents sheet, on phones only, scrolling with
     * it: settings a wide screen shows elsewhere (a theme picker), kept off
     * the small screen until the reader opens the menu.
     */
    contents?: (s: SlotState) => ReactNode;
    /**
     * Before the list in the contents sheet, on phones only, scrolling with
     * it: a compact control the reader should find without digging (a theme
     * picker as a row of swatches).
     */
    contentsTop?: (s: SlotState) => ReactNode;
  };
  /** Replaces the note at the end of a folded page. */
  endNote?: (s: EndNoteState) => ReactNode;
  /** More elements that rise into place on first view, beside sections. */
  revealSelector?: string;
  /**
   * Puts every layer of every section in the page, not only the one shown.
   * The others wait hidden until found (`hidden="until-found"`), so the
   * browser's find-in-page searches the whole document and opens a section
   * to the layer a match is in, a server's HTML carries the whole document
   * for search engines, and a reader without scripts gets every layer in
   * order. It costs page weight: right for a docs site, wrong for an app
   * overlay. Off by default.
   */
  allLayers?: boolean;
  /**
   * Search across every page and every layer: Ctrl F (⌘ F) or Ctrl K opens
   * it, a button in the masthead too. A hit opens its section to the layer
   * it's in, marks the words, and leaves a find bar to step through the rest.
   * Ctrl F a second time, with search open, gives the browser's own find.
   * On by default.
   */
  search?: boolean;
  /**
   * A Markdown export in each page's header: the page as a plain `.md`
   * file, as shown (each section at its layer) or with every layer. Only
   * pages that can write themselves out offer it (`PageProps.markdown`,
   * which `markdownPage` fills). Off by default.
   */
  exportMarkdown?: boolean;
  /**
   * A web page export beside it: the page as one `.html` file that looks
   * as it does here, in the theme shown, with its fonts, its figures as
   * they're drawn (frozen), and every layer, which its switches still
   * choose between without a script. Off by default.
   */
  exportHtml?: boolean;
  /** Sections that open at a layer of their own, by id, on the first page shown. */
  initialDepths?: Record<string, number>;
  /** The figures' shared state (`useDocState`) to start from, by key. */
  initialStore?: Record<string, unknown>;
  /**
   * For a `{ light, dark }` theme: always light, always dark, or `"auto"`
   * (the default), following the reader's colour scheme. Leave it out and
   * the document keeps the reader's choice itself, in `storage`; give it to
   * hold the choice in the host, with `onColorModeChange`.
   */
  colorMode?: ColorMode;
  /** Called when the reader picks a colour mode in the masthead. */
  onColorModeChange?: (mode: ColorMode) => void;
  /**
   * A colour switch in the masthead, for a `{ light, dark }` theme: each
   * press flips between light and dark (from auto, to the side the system
   * isn't on), the new look spreading out from the button. Off by default.
   */
  colorModeSwitch?: boolean;
  children?: ReactNode;
}

export interface SlotState {
  page: string;
  desktop: boolean;
  /** The reader's place: section, progress, direction. */
  spy: SpyState;
}

export interface EndNoteState {
  page: string;
  levels: string[];
  /** The page switch's pressed level, or -1 when mixed. */
  pressed: number;
  /** Every section at its deepest. */
  deepen: () => void;
}

/** A search hit to land on: its record, and the query's terms to mark. */
export interface FindTarget {
  record: SearchRecord;
  terms: string[];
}

/** What the find bar steps through. */
export interface FindState {
  query: string;
  hits: SearchHit[];
  at: number;
}

export const GLOSSARY_ID = "glossary";
export const WORDS_PER_MINUTE = 230;

/** The id of the sources list item a citation key names. */
export function sourceItemId(key: string): string {
  return `source-${key}`;
}
