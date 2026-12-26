import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { basename, dirname, join, relative, resolve } from "node:path";
import { parseArgs } from "node:util";
import type { Diagnostic } from "../parse/syntax";
import { fileReader as reader, repoRoot } from "../node/files";
import { formatDimensional } from "../tools/format";
import { lintCollection } from "../tools/collection";
import { lintDimensional } from "../tools/lint";
import { refreshSnippets } from "../tools/refresh";
import { findInDocs, formatFind } from "../tools/find";
import { cutVersion, type VersionSpec } from "../tools/versions";
import { driftDimensional } from "../tools/drift";
import { changedSince, checkRef, gitTop, showAt } from "../node/git";
import { buildHtml } from "../node/html";
import { serveMcp } from "../node/mcp";
import { initDimensional } from "../tools/init";
import { createSite, manager, rangeFor } from "../node/starter";

declare const __DMDOC_VERSION__: string | undefined;
/** The package's version, put in by the build; "dev" when run from source. */
const VERSION = typeof __DMDOC_VERSION__ === "string" ? __DMDOC_VERSION__ : "dev";

const USAGE = `dmdoc: tools for dimensional documents

Usage:
  dmdoc new [<folder>] [--title <title>]
      Start a docs site in a new folder (default: docs): Markdown pages in
      docs/ shown in the dimensional-docs reader, a lint script, and
      workflows for GitHub Pages and for checking pages on pull requests.
      The title defaults to the folder's name.

  dmdoc lint <file>... [--root <dir>] [--json | --format github] [--errors-only]
      Check structure and the writing rules a script can check.
      Exits 1 on any error. --root checks code bindings against a repo.
      A .json file is a collection manifest: lints it, each of its
      documents, and what spans them (terms, links between pages).

  dmdoc init <file> [-o <out>] [--write] [--layers <model>] [--blocks plain]
      Start a dimensional document from a Markdown file: front matter
      naming the model (explain by default; procedure, decision, report,
      audience, scope, teach), a title if it has none, and the legend
      under it. Keeps what's there. Prints it, writes <out>, or rewrites
      <file> (--write). Lint it after: it says what to write.

  dmdoc format <file> [-o <out>] [--write] [--check] [--root <dir>] [--blocks quoted|plain]
      Write the published form of a document in either form. Prints it,
      writes it to <out>, or rewrites <file> (--write). --check writes
      nothing and exits 1 when <out>, or else <file>, differs from it.
      --root fills code facets from a repo. --blocks rewrites every block
      quoted (each line under a >, the default) or plain (as written,
      easier to edit by hand), and the front matter's blocks: to match.

  dmdoc versions <file> [--short | --full | --layer <name|n> | --outline | --path <section>]
                              [--facets] [-o <out>] [--write [--check]]
      Cut one version: the first layer by default. --layer takes a layer's
      name ("reference") or number. --path takes a section's number (0 for
      the intro), id or heading, and gives it with every layer and its code;
      with --layer, only those layers (comma-separated) and its code. --write puts <name>.short.md,
      <name>.full.md and <name>.outline.md beside <file>; with --check it
      writes nothing and exits 1 when any of them is missing or stale.

  dmdoc find <query> <file>... [--limit <n>] [--json]
      Which sections mention the query, best first, each with its number
      for --path and the layer each hit is in. Every word of the query must
      appear in one block; "quote" a phrase to keep it together.

  dmdoc refresh <file>... [--root <dir>] [--check [--diff]] [--json | --format github]
      Re-quote every dd:code binding from the repo. --check exits 1 when
      a snippet is stale instead of rewriting it; --diff shows how.

  dmdoc drift <file>... [--since <ref>] [--root <dir>] [--strict] [--json | --format github]
      What changed since <ref> (default HEAD) that a section's layers don't
      agree on yet: a deeper layer edited under an unchanged first layer, a
      number one layer dropped that another still states, a quoted file
      changed under unchanged prose. Warnings; --strict exits 1 on any.

  dmdoc html <file> [-o <out>] [--figures <module> [--framework <path>]]
                     [--css <file>]... [--theme <name>] [--artifact] [--root <dir>]
      Write the document as one web page that needs nothing else: every
      layer, search, the colour switch, and its figures live. Prints it, or
      writes <out>. --figures names a module exporting the figure registry
      (FIGURES, or its default export) as a site gives DimDoc; it's built
      with the project's esbuild, else one dmdoc installs once into
      ~/.cache/dmdoc. --framework is the path the figures import the
      framework by, when not @jekrch/dimensional-docs. CSS the figures
      import comes along; --css adds a stylesheet of your own (repeatable).
      --theme is a family following the reader's colour scheme: cobalt
      (the default), ember, teal, rfc or draft, or an editor palette:
      solarized, catppuccin or nord. Or one theme by name (teal-dark).
      --artifact leaves out the download control and the code behind it,
      for hosts that never let a page save a file, such as a Claude artifact.
      Code is coloured when the project has Shiki.

  dmdoc mcp [<file|dir>...]
      Serve documents to any agent over the Model Context Protocol
      (stdio). Its tools follow the reading path: outline, find, open one
      section at the layers it needs, and read a whole document at one
      layer. Directories (default: .) are searched for dimensional .md
      files. Read-only. Add it to a client as: npx -y @jekrch/dmdoc mcp docs

  dmdoc --version

The repo root defaults to the nearest directory above the file with a .git.
`;

export interface Io {
  out: (s: string) => void;
  err: (s: string) => void;
  cwd: string;
}

const defaultIo: Io = {
  out: (s) => process.stdout.write(s),
  err: (s) => process.stderr.write(s),
  cwd: process.cwd(),
};

/** Runs the CLI on some arguments: the exit code, or a promise of it for `html`. */
export function run(argv: string[], io: Io = defaultIo): number | Promise<number> {
  const [command, ...rest] = argv;
  if (!command || command === "-h" || command === "--help" || command === "help") {
    io.out(USAGE);
    return command ? 0 : 2;
  }
  if (command === "--version" || command === "-v" || command === "version") {
    io.out(`${VERSION}\n`);
    return 0;
  }
  try {
    switch (command) {
      case "new":
        return newSite(rest, io);
      case "lint":
        return lint(rest, io);
      case "init":
        return init(rest, io);
      case "format":
        return format(rest, io);
      case "mcp":
        return mcp(rest, io);
      case "versions":
        return versions(rest, io);
      case "find":
        return find(rest, io);
      case "refresh":
        return refresh(rest, io);
      case "drift":
        return drift(rest, io);
      case "html":
        return html(rest, io).catch((e: unknown) => {
          io.err(`${e instanceof Error ? e.message : String(e)}\n`);
          return 2;
        });
      default:
        io.err(`Unknown command "${command}".\n\n${USAGE}`);
        return 2;
    }
  } catch (e) {
    io.err(`${e instanceof Error ? e.message : String(e)}\n`);
    return 2;
  }
}

function read(path: string): string {
  if (!existsSync(path)) throw new Error(`No such file: ${path}`);
  return readFileSync(path, "utf8");
}

type Style = "text" | "github";

/** `--format`: text for a terminal, or GitHub Actions workflow commands, which annotate the PR's lines. */
function styleOf(v: string | undefined): Style {
  if (v === undefined || v === "text") return "text";
  if (v === "github") return "github";
  throw new Error(`--format takes text or github, not "${v}".`);
}

const ghData = (s: string) => s.replace(/%/g, "%25").replace(/\r/g, "%0D").replace(/\n/g, "%0A");
const ghProp = (s: string) => ghData(s).replace(/:/g, "%3A").replace(/,/g, "%2C");

function printDiagnostics(file: string, ds: Diagnostic[], io: Io, style: Style = "text") {
  for (const d of ds) {
    if (style === "github") {
      const at = d.line > 0 ? `,line=${d.line}` : "";
      io.out(`::${d.severity} file=${ghProp(file)}${at},title=${ghProp(`dmdoc ${d.rule}`)}::${ghData(d.message)}\n`);
    } else io.out(`${file}:${d.line}  ${d.severity === "error" ? "error  " : "warning"}  ${d.message}  (${d.rule})\n`);
  }
}

function lint(args: string[], io: Io): number {
  const { values, positionals } = parseArgs({
    args,
    allowPositionals: true,
    options: { root: { type: "string" }, json: { type: "boolean" }, format: { type: "string" }, "errors-only": { type: "boolean" } },
  });
  if (!positionals.length) throw new Error("lint: name at least one file.");
  const style = styleOf(values.format);
  let errors = 0;
  let warnings = 0;
  const all: Record<string, Diagnostic[]> = {};
  for (const file of positionals) {
    const path = resolve(io.cwd, file);
    const withRoot = values.root !== undefined;
    const opts = withRoot ? { read: reader(repoRoot(file, values.root, io.cwd)) } : {};
    // A manifest: its own diagnostics, then each document's, by file.
    const byFile: Record<string, Diagnostic[]> = {};
    if (/\.json$/i.test(file)) {
      const base = dirname(path);
      const docs = (f: string) => (existsSync(resolve(base, f)) ? readFileSync(resolve(base, f), "utf8") : null);
      for (const { file: f, ...d } of lintCollection(read(path), docs, opts)) {
        const name = f ? relative(io.cwd, resolve(base, f)) : file;
        (byFile[name] ??= []).push(d);
      }
      byFile[file] ??= [];
    } else {
      byFile[file] = lintDimensional(read(path), opts);
    }
    for (const [name, found] of Object.entries(byFile)) {
      let ds = found;
      if (values["errors-only"]) ds = ds.filter((d) => d.severity === "error");
      errors += ds.filter((d) => d.severity === "error").length;
      warnings += ds.filter((d) => d.severity === "warning").length;
      all[name] = ds;
      if (!values.json) printDiagnostics(name, ds, io, style);
    }
  }
  if (values.json) io.out(JSON.stringify(all, null, 2) + "\n");
  else if ((errors || warnings) && style === "text") io.out(`\n${errors} error${errors === 1 ? "" : "s"}, ${warnings} warning${warnings === 1 ? "" : "s"}\n`);
  return errors ? 1 : 0;
}

function format(args: string[], io: Io): number {
  const { values, positionals } = parseArgs({
    args,
    allowPositionals: true,
    options: {
      out: { type: "string", short: "o" },
      write: { type: "boolean" },
      check: { type: "boolean" },
      root: { type: "string" },
      blocks: { type: "string" },
    },
  });
  const [file] = positionals;
  if (!file || positionals.length > 1) throw new Error("format: name one file.");
  const blocks = values.blocks;
  if (blocks !== undefined && blocks !== "quoted" && blocks !== "plain") throw new Error(`format: --blocks takes quoted or plain, not "${blocks}".`);
  const path = resolve(io.cwd, file);
  const root = repoRoot(file, values.root, io.cwd);
  const { text, diagnostics } = formatDimensional(read(path), { read: reader(root), blocks });
  printDiagnostics(file, diagnostics, { ...io, out: io.err });
  const target = values.write ? path : values.out ? resolve(io.cwd, values.out) : null;
  if (values.check) {
    // With nowhere else named, the file itself is what should be formatted.
    const checked = target ?? path;
    const current = existsSync(checked) ? readFileSync(checked, "utf8") : null;
    if (current !== text) {
      io.err(`${relative(io.cwd, checked)} isn't formatted. Run dmdoc format ${file}${values.out ? ` -o ${values.out}` : " --write"}.\n`);
      return 1;
    }
    return 0;
  }
  if (target) writeFileSync(target, text);
  else io.out(text);
  return diagnostics.some((d) => d.severity === "error") ? 1 : 0;
}

function newSite(args: string[], io: Io): number {
  const { values, positionals } = parseArgs({ args, allowPositionals: true, options: { title: { type: "string" } } });
  if (positionals.length > 1) throw new Error("new: name one folder.");
  const made = createSite(resolve(io.cwd, positionals[0] ?? "docs"), { title: values.title, range: rangeFor(VERSION) });
  const m = manager();
  const run = (s: string) => (m === "npm" ? `npm run ${s}` : `${m} ${s}`);
  // Relative when it's under here; a folder elsewhere reads better as itself.
  const rel = relative(io.cwd, made.dir) || ".";
  const cd = rel.startsWith("..") ? made.dir : rel;
  io.out(`Made "${made.title}" in ${cd}.

  cd ${cd}
  ${m} install
  ${run("dev")}

The pages are in docs/. ${run("check")} lints them; the site's own
"Add a page" explains the rest, including the writing skill for agents.
`);
  return 0;
}

function init(args: string[], io: Io): number {
  const { values, positionals } = parseArgs({
    args,
    allowPositionals: true,
    options: { out: { type: "string", short: "o" }, write: { type: "boolean" }, layers: { type: "string" }, blocks: { type: "string" } },
  });
  const [file] = positionals;
  if (!file || positionals.length > 1) throw new Error("init: name one file.");
  const blocks = values.blocks;
  if (blocks !== undefined && blocks !== "quoted" && blocks !== "plain") throw new Error(`init: --blocks takes quoted or plain, not "${blocks}".`);
  const path = resolve(io.cwd, file);
  const text = initDimensional(read(path), { layers: values.layers, blocks });
  const target = values.write ? path : values.out ? resolve(io.cwd, values.out) : null;
  if (!target) {
    io.out(text);
    return 0;
  }
  writeFileSync(target, text);
  const shown = values.write ? file : values.out!;
  io.err(`${shown}: started. Next: dmdoc lint ${shown}\n`);
  return 0;
}

function mcp(args: string[], io: Io): Promise<number> {
  const { positionals } = parseArgs({ args, allowPositionals: true, options: {} });
  return serveMcp({ paths: positionals, cwd: io.cwd, version: VERSION }, io.err);
}

function versions(args: string[], io: Io): number {
  const { values, positionals } = parseArgs({
    args,
    allowPositionals: true,
    options: {
      short: { type: "boolean" },
      full: { type: "boolean" },
      layer: { type: "string" },
      // The older name for --layer.
      depth: { type: "string" },
      outline: { type: "boolean" },
      path: { type: "string" },
      facets: { type: "boolean" },
      out: { type: "string", short: "o" },
      write: { type: "boolean" },
      check: { type: "boolean" },
    },
  });
  const [file] = positionals;
  if (!file || positionals.length > 1) throw new Error("versions: name one file.");
  if (values.check && !values.write) throw new Error("versions: --check goes with --write.");
  const path = resolve(io.cwd, file);
  const src = read(path);
  const opts = { facets: values.facets };

  if (values.write) {
    const stem = join(dirname(path), basename(path).replace(/\.md$/i, ""));
    let stale = 0;
    for (const [suffix, spec] of [["short", "short"], ["full", "full"], ["outline", "outline"]] as const) {
      const target = `${stem}.${suffix}.md`;
      const text = cutVersion(src, spec, opts);
      if (values.check) {
        if (!existsSync(target) || readFileSync(target, "utf8") !== text) {
          io.err(`${relative(io.cwd, target)} is out of date. Run dmdoc versions ${file} --write.\n`);
          stale++;
        }
        continue;
      }
      writeFileSync(target, text);
      io.out(`${relative(io.cwd, target)}\n`);
    }
    return stale ? 1 : 0;
  }

  const layer = values.layer ?? values.depth;
  // --layer narrows --path; with anything else it is a version of its own.
  const narrows = values.path !== undefined && values.layer !== undefined;
  const chosen = [values.short, values.full, values.layer !== undefined && !narrows, values.depth !== undefined, values.outline, values.path !== undefined].filter(Boolean).length;
  if (chosen > 1) throw new Error("versions: choose one of --short, --full, --layer, --outline, --path (--layer may narrow --path).");
  let spec: VersionSpec = "short";
  if (values.full) spec = "full";
  else if (values.outline) spec = "outline";
  else if (values.path !== undefined) {
    const layers = narrows ? values.layer!.split(",").map((l) => l.trim()).filter(Boolean) : undefined;
    spec = layers ? { path: values.path, layers } : { path: values.path };
  } else if (layer !== undefined) {
    const n = Number(layer);
    if (/^\s*-?\d/.test(layer) && (!Number.isInteger(n) || n < 1)) throw new Error("versions: --layer takes a layer's name, or a whole number from 1.");
    spec = { layer: Number.isInteger(n) ? n : layer };
  }
  const text = cutVersion(src, spec, opts);
  if (values.out) writeFileSync(resolve(io.cwd, values.out), text);
  else io.out(text);
  return 0;
}

function find(args: string[], io: Io): number {
  const { values, positionals } = parseArgs({
    args,
    allowPositionals: true,
    options: { limit: { type: "string" }, json: { type: "boolean" } },
  });
  const [query, ...files] = positionals;
  if (!query || !files.length) throw new Error("find: give a query, then at least one file.");
  const limit = values.limit === undefined ? 10 : Number(values.limit);
  if (!Number.isInteger(limit) || limit < 1) throw new Error("find: --limit takes a whole number from 1.");
  const docs = files.map((file) => ({ file, src: read(resolve(io.cwd, file)) }));
  const found = findInDocs(docs, query, { limit });
  if (values.json) io.out(JSON.stringify(found, null, 2) + "\n");
  else if (found.length) io.out(formatFind(found) + "\n");
  else io.err(`No section mentions "${query}".\n`);
  return found.length ? 0 : 1;
}

function refresh(args: string[], io: Io): number {
  const { values, positionals } = parseArgs({
    args,
    allowPositionals: true,
    options: { root: { type: "string" }, check: { type: "boolean" }, diff: { type: "boolean" }, json: { type: "boolean" }, format: { type: "string" } },
  });
  if (!positionals.length) throw new Error("refresh: name at least one file.");
  if (values.diff && !values.check) throw new Error("refresh: --diff goes with --check.");
  const style = styleOf(values.format);
  const quiet = values.json || style === "github";
  let failed = false;
  let stale = false;
  const all: Record<string, { diagnostics: Diagnostic[]; bindings: ReturnType<typeof refreshSnippets>["bindings"] }> = {};
  for (const file of positionals) {
    const path = resolve(io.cwd, file);
    const src = read(path);
    const r = refreshSnippets(src, reader(repoRoot(file, values.root, io.cwd)));
    all[file] = { diagnostics: r.diagnostics, bindings: r.bindings };
    if (!values.json) printDiagnostics(file, r.diagnostics, io, style);
    failed ||= r.diagnostics.some((d) => d.severity === "error");
    const updated = r.bindings.filter((b) => b.status === "updated");
    if (values.check) {
      for (const b of updated) {
        if (values.json) continue;
        if (style === "github") printDiagnostics(file, [{ rule: "stale-snippet", severity: "error", line: b.line, message: `The snippet from ${b.ref} is out of date. Run dmdoc refresh ${file}.` }], io, style);
        else io.out(`${file}:${b.line}  stale  ${b.ref}\n`);
        if (values.diff && style === "text") io.out(snippetDiff(b.before ?? [], b.after ?? []));
      }
      stale ||= updated.length > 0;
    } else if (r.text !== src) {
      writeFileSync(path, r.text);
      if (!quiet) io.out(`${file}: ${updated.length} snippet${updated.length === 1 ? "" : "s"} updated\n`);
    }
  }
  if (values.json) io.out(JSON.stringify(all, null, 2) + "\n");
  return failed || stale ? 1 : 0;
}

/**
 * A stale snippet as a diff: the lines both share at each end as context,
 * what's between them as removed and added. Snippets are short, so this
 * reads better than a minimal diff and needs no algorithm.
 */
export function snippetDiff(before: string[], after: string[]): string {
  let head = 0;
  while (head < before.length && head < after.length && before[head] === after[head]) head++;
  let tail = 0;
  while (tail < before.length - head && tail < after.length - head && before[before.length - 1 - tail] === after[after.length - 1 - tail]) tail++;
  const ctx = (ls: string[]) => ls.map((l) => `    ${l}\n`).join("");
  const keep = 2;
  return (
    (head > keep ? "    …\n" : "") +
    ctx(before.slice(Math.max(0, head - keep), head)) +
    before.slice(head, before.length - tail).map((l) => `  - ${l}\n`).join("") +
    after.slice(head, after.length - tail).map((l) => `  + ${l}\n`).join("") +
    ctx(before.slice(before.length - tail, before.length - tail + keep)) +
    (tail > keep ? "    …\n" : "")
  );
}

async function html(args: string[], io: Io): Promise<number> {
  const { values, positionals } = parseArgs({
    args,
    allowPositionals: true,
    options: {
      out: { type: "string", short: "o" },
      figures: { type: "string" },
      framework: { type: "string" },
      css: { type: "string", multiple: true },
      artifact: { type: "boolean" },
      theme: { type: "string" },
      root: { type: "string" },
    },
  });
  if (positionals.length !== 1) throw new Error("html: name one document.");
  if (values.framework && !values.figures) throw new Error("html: --framework goes with --figures.");
  const file = positionals[0];
  const path = resolve(io.cwd, file);
  read(path);
  const r = await buildHtml({
    file: path,
    repo: repoRoot(file, values.root, io.cwd),
    figures: values.figures && resolve(io.cwd, values.figures),
    framework: values.framework && resolve(io.cwd, values.framework),
    css: values.css?.map((f) => resolve(io.cwd, f)),
    theme: values.theme,
    artifact: values.artifact,
    log: io.err,
  });
  // The page may be going to stdout, so everything else goes to stderr.
  printDiagnostics(file, r.diagnostics, { ...io, out: io.err });
  const errors = r.diagnostics.some((d) => d.severity === "error");
  if (r.missingFigures.length) {
    io.err(`${file}: no figure registered as ${r.missingFigures.map((f) => `"${f}"`).join(", ")}; ${r.missingFigures.length === 1 ? "it shows its" : "they show their"} fallback.\n`);
  } else if (r.figureIds.length && !values.figures) {
    io.err(`${file}: ${r.figureIds.length} figure${r.figureIds.length === 1 ? "" : "s"} show their fallback; --figures <module> makes them live.\n`);
  }
  if (values.out) {
    writeFileSync(resolve(io.cwd, values.out), r.html);
    io.err(`${values.out}: ${(Buffer.byteLength(r.html) / 1024).toFixed(0)} KB${values.figures ? `, ${r.figureIds.length - r.missingFigures.length} live figure${r.figureIds.length - r.missingFigures.length === 1 ? "" : "s"}` : ""}\n`);
  } else {
    io.out(r.html);
  }
  return errors ? 1 : 0;
}

function drift(args: string[], io: Io): number {
  const { values, positionals } = parseArgs({
    args,
    allowPositionals: true,
    options: { since: { type: "string" }, root: { type: "string" }, strict: { type: "boolean" }, json: { type: "boolean" }, format: { type: "string" } },
  });
  if (!positionals.length) throw new Error("drift: name at least one file.");
  const style = styleOf(values.format);
  const since = values.since ?? "HEAD";
  let warnings = 0;
  const all: Record<string, Diagnostic[]> = {};
  const changedBy = new Map<string, string[]>();
  for (const file of positionals) {
    const path = resolve(io.cwd, file);
    const now = read(path);
    const top = gitTop(path);
    if (!changedBy.has(top)) {
      checkRef(top, since);
      changedBy.set(top, changedSince(top, since));
    }
    // Bindings name paths from the document's repo root, which --root may move.
    const root = repoRoot(file, values.root, io.cwd);
    const changed = changedBy.get(top)!.map((p) => relative(root, p).split("\\").join("/")).filter((p) => !p.startsWith(".."));
    const ds = driftDimensional(showAt(top, since, path), now, { changed, base: since });
    all[file] = ds;
    warnings += ds.length;
    if (!values.json) printDiagnostics(file, ds, io, style);
  }
  if (values.json) io.out(JSON.stringify(all, null, 2) + "\n");
  else if (warnings && style === "text") io.out(`\n${warnings} warning${warnings === 1 ? "" : "s"} since ${since}\n`);
  return values.strict && warnings ? 1 : 0;
}
