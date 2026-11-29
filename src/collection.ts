import type { ParsedDoc } from "./model";

/**
 * A collection: several dimensional documents read as one, in an order,
 * with "builds on" links between them and one glossary. A single document
 * is the case of a collection with one page.
 *
 * The manifest is a small JSON file beside the documents:
 *
 * ```json
 * {
 *   "title": "Dimensional Docs",
 *   "glossary": "Glossary",
 *   "pages": [
 *     { "file": "framework.md", "label": "The framework" },
 *     {
 *       "group": "Examples",
 *       "dir": "examples",
 *       "pages": [
 *         { "file": "bloom.md", "label": "Bloom filters", "buildsOn": ["framework"] },
 *         { "group": "Indexes", "dir": "indexes", "pages": [{ "file": "gin.md" }, { "file": "gist.md" }] }
 *       ]
 *     }
 *   ]
 * }
 * ```
 *
 * A group is a heading in the rail over its pages, and groups nest. Its
 * `dir`, when it has one, is the folder its files are in, relative to the
 * group around it: `examples/indexes/gin.md` above.
 *
 * Each document stays whole on its own (its terms are still defined in it,
 * so it reads on GitHub), and the collection adds only what spans them.
 */
export interface CollectionManifest {
  /** The collection's name, in the masthead. */
  title: string;
  subtitle?: string;
  /** The level names; the first page's by default. */
  levels?: string[];
  /** Adds a glossary page of every page's terms, under this title. */
  glossary?: string;
  /** Reading order: pages, and groups of them. */
  pages: ManifestEntry[];
}

/** A page of the manifest, or a group of them. */
export type ManifestEntry = ManifestPage | ManifestGroup;

/** Pages under one heading in the rail. Groups nest: a group's pages may be groups. */
export interface ManifestGroup {
  /** The heading. */
  group: string;
  /** The folder its files are in, relative to the group around it (or the manifest). */
  dir?: string;
  /** Its pages and groups, in reading order. */
  pages: ManifestEntry[];
}

export interface ManifestPage {
  /** The document, relative to the manifest. */
  file: string;
  /** Its id in routes and "builds on" links; the file's name without `.md` by default. */
  id?: string;
  /** The rail's label; the document's title by default. */
  label?: string;
  /** Pages this one assumes, by id: linked under its title. */
  buildsOn?: string[];
  /** Counted in the masthead's run of pips; default true. False for an overview or an index. */
  inSequence?: boolean;
  /**
   * A heading in the rail over this page and its neighbours that share it,
   * or a path of them, outermost first. Inside a `ManifestGroup` it nests
   * under that group's heading.
   */
  group?: string | string[];
}

/** One page of a loaded collection: the manifest's entry, settled, and its document. */
export interface CollectionPage {
  id: string;
  /** As written in the manifest, relative to it. */
  file: string;
  label: string;
  buildsOn: string[];
  inSequence?: boolean;
  /** The headings it sits under in the rail, outermost first. */
  group?: string[];
  doc: ParsedDoc;
}

/** A manifest with its documents read: what `?dimensional` gives for a `.json` file. */
export interface Collection {
  title: string;
  subtitle?: string;
  levels: string[];
  glossary?: string;
  pages: CollectionPage[];
}

/**
 * The terms each page leaves to an earlier one: a term defined the same way
 * (word for word) on an earlier page of the collection is introduced there
 * once, and later pages link back to it rather than define it again. A term
 * defined differently stays each page's own. By page id.
 */
export function deferredTerms(pages: Pick<CollectionPage, "id" | "doc">[]): Map<string, Set<string>> {
  const first = new Map<string, string>();
  const out = new Map<string, Set<string>>();
  for (const p of pages) {
    const deferred = new Set<string>();
    for (const [id, body] of Object.entries(p.doc.terms)) {
      const text = JSON.stringify(body);
      const earlier = first.get(id);
      if (earlier === undefined) first.set(id, text);
      else if (earlier === text) deferred.add(id);
    }
    out.set(p.id, deferred);
  }
  return out;
}

/** A page's id when the manifest doesn't give one: the file's name, without `.md`. */
export function pageIdOf(file: string): string {
  return (file.split("/").pop() ?? file).replace(/\.(md|markdown)$/i, "");
}

/** Whether a manifest entry is a group of pages rather than a page. */
export function isManifestGroup(e: ManifestEntry): e is ManifestGroup {
  return Array.isArray((e as ManifestGroup).pages);
}

/** A page with its group's folder worked into `file` and its headings into `group`, outermost first. */
export type FlatManifestPage = Omit<ManifestPage, "group"> & { group?: string[] };

/**
 * A manifest's pages in reading order, with the groups worked out: each
 * file relative to the manifest, each page's `group` the path of headings
 * it sits under. A list that's already flat comes back as it is.
 */
export function flattenManifest(entries: ManifestEntry[], dir = "", outer: string[] = []): FlatManifestPage[] {
  const out: FlatManifestPage[] = [];
  for (const e of entries) {
    if (isManifestGroup(e)) {
      out.push(...flattenManifest(e.pages, e.dir ? joinPath(dir, e.dir) : dir, [...outer, e.group]));
      continue;
    }
    const own = e.group === undefined ? [] : typeof e.group === "string" ? [e.group] : e.group;
    const group = [...outer, ...own];
    const { group: _, ...rest } = e;
    out.push({ ...rest, file: dir ? joinPath(dir, e.file) : e.file, ...(group.length ? { group } : {}) });
  }
  return out;
}

/** `dir` and a relative `path`, with `.` and `..` worked out: `a/b` + `../c.md` is `a/c.md`. */
export function joinPath(dir: string, path: string): string {
  const out: string[] = [];
  for (const part of `${dir}/${path}`.split("/")) {
    if (!part || part === ".") continue;
    if (part === "..") out.pop();
    else out.push(part);
  }
  return out.join("/");
}
