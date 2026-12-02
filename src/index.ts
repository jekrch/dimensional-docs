/**
 * Dimensional Docs: a framework for rendering dimensional documents.
 *
 * - `core/`: the mechanisms, free of React (scroll spy, glide, reveal,
 *   overlay stack, route and storage adapters, idle cache).
 * - `parse/`: reads the published or authoring Markdown into the content
 *   model (`model.ts`).
 * - `react/`: the components (DimDoc, Page, Section, Layer, Term, Figure,
 *   Rail, DepthSwitch) and `markdownPage`, which maps a parsed document onto
 *   them.
 * - `styles/dimensional.css`: the stylesheet, in `@layer dd`, importing its
 *   parts from `styles/parts/` in cascade order: tokens, the built-in
 *   themes (ember, teal, cobalt, rfc and draft, each light and dark), then
 *   one file per component. `core/theme` writes a theme object as tokens;
 *   the editor palettes are theme objects in `themes/`, a subpath of their own.
 *
 * Imports nothing from the app it lives in; React and React DOM only.
 */
export * from "./model";
export { deferredTerms, flattenManifest, isManifestGroup, pageIdOf } from "./collection";
export type { Collection, CollectionManifest, CollectionPage, FlatManifestPage, ManifestEntry, ManifestGroup, ManifestPage } from "./collection";
export { parseDimensional, readSources, slug, sourceKeyTable } from "./parse/parse";
export type { ParseOptions } from "./parse/parse";
export { DimensionalSyntaxError } from "./parse/syntax";
export type { Diagnostic } from "./parse/syntax";
export { parseBlocks, parseInline } from "./parse/markdown";
export { exportMarkdown } from "./exportMarkdown";
export type { MarkdownExportOptions } from "./exportMarkdown";

export { hashRoute, localStore, memoryRoute, memoryStore, queryRoute } from "./core/adapters";
export type { Route, RouteAdapter, StorageAdapter } from "./core/adapters";
export { idleCache, imagePixels } from "./core/idleCache";
export type { IdleCache } from "./core/idleCache";
// The low-level mechanisms (glide, overlay stack, scroll spy, reveal,
// layers, motion) are at "@jekrch/dimensional-docs/core", unstable.
// The types the stable surface names stay here: SlotState carries
// SpyState, useScrollSpy takes SpyOptions, an overlay Host's `behind`
// returns an AppBehind.
export type { SpyOptions, SpyState } from "./core/scroll";
export type { AppBehind } from "./core/layers";
export { COBALT, DRAFT, EMBER, RFC, TEAL, defineTheme, resolveTheme, themeAttrs, tokenProperty } from "./core/theme";
export { createSearchIndex, parsedDocRecords, queryTerms, snippet } from "./core/search";
export type { SearchHit, SearchIndex, SearchKind, SearchOptions, SearchRecord, Snippet } from "./core/search";
export { THEME_TRANSITION_CLASS, transitionTheme } from "./core/themeTransition";
export type { ThemeOrigin, ThemeTransitionOptions } from "./core/themeTransition";
export type { BuiltInTheme, ColorMode, DimTheme, ResolvedTheme, ThemeAttrs, ThemeChoice, ThemeInput, ThemeTokens, TokenValue } from "./core/theme";

export { DimDoc, DepthSwitch, Page } from "./react/DimDoc";
export type { DepthSwitchProps, DimDocProps, EmbeddedHost, EndNoteState, Host, PageMarkdownOptions, PageProps, RailState, SlotState, SourceGroupDef } from "./react/DimDoc";
export { Rail, railTree } from "./react/Rail";
export type { RailItem, RailNode, RailPage, RailProps } from "./react/Rail";
export { Layer, Section } from "./react/Section";
export type { SectionProps } from "./react/Section";
export { Term } from "./react/Term";
export { Cite } from "./react/Cite";
export { nodeText, reactPageRecords } from "./react/searchRecords";
export { Figure, Wide } from "./react/Figure";
export { mountPage } from "./react/standalone";
export type { StandalonePage } from "./react/standalone";
export { Blocks, Inlines, MarkdownSection, markdownCollection, markdownPage, shortVersion } from "./react/Markdown";
export type { LinkTarget, MarkdownCollectionOptions, MarkdownOptions, MarkdownPageOptions, MermaidLike } from "./react/Markdown";
// DocContext and createDocStore let a host render sections outside a DimDoc,
// such as a test that renders a page body on the server with a fixed context.
export { DocContext, FoldedContext, createDocStore, useDoc, useDocState } from "./react/context";
export type { CiteDef, DocContextValue, DocStore, Facet, FigureProps, FigureRegistry, OpenFacet, SectionEntry, TermDef } from "./react/context";
export { useBox, useMediaQuery, useOverlay, usePresence, useReveal, useScrollSpy } from "./react/hooks";
export { ThemeContext, usePrefersDark, useThemeAttrs } from "./react/theme";
export type { ThemeValue } from "./react/theme";
