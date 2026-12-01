/**
 * The dimensional docs toolchain, as functions: lint, format, versions,
 * snippet refresh and drift. No React and no file system: the CLI (`dmdoc`)
 * wraps these with file reads, and a build plugin or test can call them on
 * strings, handing in a `SourceReader` for the repo.
 */
export { lintDimensional, DEFAULT_BUDGETS } from "./lint";
export type { LintOptions } from "./lint";
export { formatDimensional } from "./format";
export type { FormatOptions, FormatResult } from "./format";
export { cutVersion } from "./versions";
export { initDimensional, isDimensional } from "./init";
export type { InitOptions } from "./init";
export { findInDocs, formatFind, hitPlace } from "./find";
export type { FindHit, FindOptions, FindSection } from "./find";
export type { VersionOptions, VersionSpec } from "./versions";
export { refreshSnippets } from "./refresh";
export { driftDimensional } from "./drift";
export type { DriftOptions } from "./drift";
export type { BindingResult, RefreshResult } from "./refresh";
export { extractSnippet, fenceSnippet, languageOf, parseCodeRef } from "./extract";
export { fillSnippets, mapBlocks, mapInlines } from "./fill";
export type { FillFailure, FillResult } from "./fill";
export { checkManifest, lintCollection, loadCollection } from "./collection";
export type { DocReader, FileDiagnostic, LoadOptions } from "./collection";
export { deferredTerms, flattenManifest, isManifestGroup, pageIdOf } from "../collection";
export type { Collection, CollectionManifest, CollectionPage, FlatManifestPage, ManifestEntry, ManifestGroup, ManifestPage } from "../collection";
export type { CodeRef, ExtractResult, Snippet, SourceReader } from "./extract";

export { parseDimensional } from "../parse/parse";
export type { ParseOptions } from "../parse/parse";
export { DimensionalSyntaxError, checkSyntax } from "../parse/syntax";
export type { Diagnostic } from "../parse/syntax";
export { buildTree } from "../parse/tree";
export type { Fold, FootnoteDef, Node, SrcDoc, SrcLine, SrcSection } from "../parse/tree";
