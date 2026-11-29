import {
  flattenManifest,
  pageIdOf,
  type Collection,
  type CollectionManifest,
  type CollectionPage,
  type ManifestEntry,
} from "../collection";
import { inlineText, type ParsedDoc } from "../model";
import { parseDimensional } from "../parse/parse";
import type { Diagnostic } from "../parse/syntax";
import { lintDimensional, type LintOptions } from "./lint";
import { mapInlines } from "./fill";

/** A diagnostic in one file of a collection; `file` is relative to the manifest, or `""` for the manifest itself. */
export interface FileDiagnostic extends Diagnostic {
  file: string;
}

/** Reads a document by its path relative to the manifest; null if there's no such file. */
export type DocReader = (file: string) => string | null;

/**
 * Checks a manifest's shape: a title, a list of pages each naming a file
 * (or groups of them, each with a heading and pages of its own), page ids
 * unique, every "builds on" naming a page before it. Hand in the raw JSON
 * text, or a value already parsed; with the text, diagnostics carry the
 * line they're about. The manifest comes back with its groups worked out
 * (`flattenManifest`): a flat list of pages, each with its `group` path.
 */
export function checkManifest(input: string | unknown): { manifest: CollectionManifest | null; diagnostics: Diagnostic[] } {
  const raw = typeof input === "string" ? input : null;
  const ds: Diagnostic[] = [];
  const lineOf = (needle: string) => {
    if (!raw) return 0;
    const at = raw.indexOf(JSON.stringify(needle));
    return at < 0 ? 0 : raw.slice(0, at).split("\n").length;
  };
  const add = (severity: Diagnostic["severity"], rule: string, message: string, near = "") =>
    ds.push({ rule, severity, message, line: near ? lineOf(near) : 0 });

  let value: unknown = input;
  if (raw !== null) {
    try {
      value = JSON.parse(raw);
    } catch (e) {
      add("error", "manifest-json", `The manifest isn't valid JSON: ${e instanceof Error ? e.message : String(e)}`);
      return { manifest: null, diagnostics: ds };
    }
  }
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    add("error", "manifest-shape", "The manifest is a JSON object with a `title` and `pages`.");
    return { manifest: null, diagnostics: ds };
  }
  const m = value as Record<string, unknown>;
  if (typeof m.title !== "string" || !m.title.trim()) add("error", "manifest-title", "The manifest needs a `title`: the collection's name.");
  for (const key of ["subtitle", "glossary"] as const) {
    if (m[key] !== undefined && typeof m[key] !== "string") add("error", "manifest-shape", `\`${key}\` is a string.`, key);
  }
  if (m.levels !== undefined && (!Array.isArray(m.levels) || !m.levels.every((l) => typeof l === "string")))
    add("error", "manifest-shape", "`levels` is a list of level names.", "levels");
  if (!Array.isArray(m.pages) || m.pages.length === 0) {
    add("error", "manifest-pages", "The manifest needs `pages`: the documents, in reading order.");
    return { manifest: null, diagnostics: ds };
  }

  // Each entry's shape, through the groups.
  let bad = false;
  const walk = (entries: unknown[], where: string) => {
    entries.forEach((e, i) => {
      const at = where ? `${where} › ${i + 1}` : `${i + 1}`;
      if (!e || typeof e !== "object" || Array.isArray(e)) {
        add("error", "manifest-page", `Page ${at} isn't an object.`);
        bad = true;
        return;
      }
      const o = e as Record<string, unknown>;
      if ("pages" in o) {
        const name = typeof o.group === "string" ? o.group.trim() : "";
        if (!name) add("error", "manifest-group", `Group ${at} needs a \`group\`: its heading, a non-empty string.`);
        if (o.dir !== undefined && (typeof o.dir !== "string" || !o.dir.trim() || o.dir.startsWith("/")))
          add("error", "manifest-group", `\`${name || at}\`'s \`dir\` is a folder, relative to the group around it: a non-empty string.`, name);
        if (!Array.isArray(o.pages) || o.pages.length === 0) {
          add("error", "manifest-group", `The group \`${name || at}\` needs \`pages\`: its documents, in reading order.`, name);
          bad = true;
          return;
        }
        if (o.file !== undefined) add("warning", "manifest-group", `The group \`${name || at}\` has a \`file\`; a group is only a heading over its pages.`, name);
        walk(o.pages, name || at);
        return;
      }
      if (typeof o.file !== "string") {
        add("error", "manifest-page", `Page ${at} doesn't name a \`file\`.`);
        bad = true;
        return;
      }
      const id = (o.id as string | undefined) ?? pageIdOf(o.file);
      const g = o.group;
      const heading = (h: unknown) => typeof h === "string" && !!h.trim();
      if (g !== undefined && !(heading(g) || (Array.isArray(g) && g.length > 0 && g.every(heading))))
        add("error", "manifest-page", `\`${id}\`'s \`group\` is a heading, or a list of them: non-empty strings.`, o.file);
    });
  };
  walk(m.pages, "");
  if (bad) return { manifest: null, diagnostics: ds };

  const pages = flattenManifest(m.pages as ManifestEntry[]);
  const ids = new Map<string, number>();
  pages.forEach((page, i) => {
    const id = page.id ?? pageIdOf(page.file);
    if (ids.has(id)) add("error", "page-id", `Two pages have the id \`${id}\`; give one an \`id\`.`, page.file.split("/").pop()!);
    ids.set(id, i);
  });
  pages.forEach((page, i) => {
    const id = page.id ?? pageIdOf(page.file);
    for (const b of page.buildsOn ?? []) {
      const at = ids.get(b);
      if (at === undefined) add("error", "builds-on", `\`${id}\` builds on \`${b}\`, which isn't a page here.`, b);
      else if (b === id) add("error", "builds-on", `\`${id}\` builds on itself.`, b);
      else if (at > i) add("warning", "builds-on", `\`${id}\` builds on \`${b}\`, which comes after it. Put what a page assumes before it.`, b);
    }
  });
  const errors = ds.some((d) => d.severity === "error");
  return { manifest: errors ? null : ({ ...(m as unknown as CollectionManifest), pages } as CollectionManifest), diagnostics: ds };
}

export interface LoadOptions {
  /** Reads one document; `parseDimensional` by default. A build reports diagnostics and fills code here. */
  parse?: (src: string, page: { id: string; file: string }) => ParsedDoc;
}

/**
 * Reads a manifest's documents into a collection, ready for
 * `markdownCollection`. A file that can't be read is left out, with an
 * error; links between the documents by file name (`example.md#step`)
 * become links between its pages.
 */
export function loadCollection(
  manifest: CollectionManifest,
  read: DocReader,
  opts: LoadOptions = {},
): { collection: Collection; diagnostics: FileDiagnostic[] } {
  const diagnostics: FileDiagnostic[] = [];
  const pages: CollectionPage[] = [];
  for (const p of flattenManifest(manifest.pages)) {
    const id = p.id ?? pageIdOf(p.file);
    const src = read(p.file);
    if (src === null) {
      diagnostics.push({ file: "", rule: "page-file", severity: "error", line: 0, message: `No file ${p.file}.` });
      continue;
    }
    const doc = opts.parse ? opts.parse(src, { id, file: p.file }) : parseDimensional(src);
    pages.push({
      id,
      file: p.file,
      label: p.label ?? (doc.title || id),
      buildsOn: p.buildsOn ?? [],
      ...(p.inSequence === false ? { inSequence: false } : {}),
      ...(p.group?.length ? { group: p.group } : {}),
      doc,
    });
  }
  const collection: Collection = {
    title: manifest.title,
    ...(manifest.subtitle ? { subtitle: manifest.subtitle } : {}),
    levels: manifest.levels ?? pages[0]?.doc.levels ?? ["Overview"],
    ...(manifest.glossary ? { glossary: manifest.glossary } : {}),
    pages,
  };
  return { collection, diagnostics };
}

/**
 * Lints a collection: the manifest (`checkManifest`), each document
 * (`lintDimensional`), and what spans them: a term defined differently on
 * two pages, and a link to another page's section that isn't there.
 */
export function lintCollection(manifestSrc: string, read: DocReader, opts: LintOptions = {}): FileDiagnostic[] {
  const { manifest, diagnostics } = checkManifest(manifestSrc);
  const out: FileDiagnostic[] = diagnostics.map((d) => ({ ...d, file: "" }));
  if (!manifest) return out;
  const { collection, diagnostics: loading } = loadCollection(manifest, read);
  out.push(...loading);

  for (const p of collection.pages) {
    const src = read(p.file)!;
    out.push(...lintDimensional(src, opts).map((d) => ({ ...d, file: p.file })));
  }

  // One meaning per term across the collection.
  const defined = new Map<string, { file: string; text: string }>();
  for (const p of collection.pages) {
    for (const [id, body] of Object.entries(p.doc.terms)) {
      const text = JSON.stringify(body);
      const first = defined.get(id);
      if (!first) defined.set(id, { file: p.file, text });
      else if (first.text !== text)
        out.push({
          file: p.file,
          rule: "term-conflict",
          severity: "warning",
          line: lineOf(read(p.file)!, `[^${id}]:`),
          message: `\`[^${id}]\` means something different in ${first.file}. Word it the same to share one definition, or use another id.`,
        });
    }
  }

  // Links into another page's sections.
  const byFile = new Map(collection.pages.map((p) => [p.file.split("/").pop()!, p]));
  for (const p of collection.pages) {
    mapInlines(p.doc, (n) => {
      if (n.t !== "link" || /^[a-z][a-z0-9+.-]*:/i.test(n.href) || n.href.startsWith("#")) return n;
      const [file, step] = n.href.split("#");
      const target = byFile.get(file.split("/").pop() ?? "");
      if (!target || !step) return n;
      const ids = [target.doc.intro, ...target.doc.sections].flatMap((s) => (s ? [s.id] : []));
      if (!ids.includes(step) && !target.doc.sources.some((g) => g.id === step))
        out.push({
          file: p.file,
          rule: "link-step",
          severity: "warning",
          line: lineOf(read(p.file)!, n.href),
          message: `The link to \`${n.href}\` (“${inlineText(n.c)}”) names no section of ${target.file}.`,
        });
      return n;
    });
  }
  return out;
}

function lineOf(src: string, needle: string): number {
  const at = src.indexOf(needle);
  return at < 0 ? 0 : src.slice(0, at).split("\n").length;
}
