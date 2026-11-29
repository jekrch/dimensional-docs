import { splitRef } from "../parse/parse";
import { buildTree, folds, layerBodies, nameKey, ownLines, type Node, type SrcDoc, type SrcSection } from "../parse/tree";

/**
 * Which version to cut:
 * - `short`: every section at its first layer, the closed document.
 * - `full`: every section at its last layer.
 * - `{ layer }`: every section at one layer, by name or 1-based number;
 *   a section without that layer gives its last one before it.
 *   `{ depth: n }` is the older spelling of `{ layer: n }`.
 * - `outline`: the title and the headings, which read alone are the
 *   shortest version (R4).
 * - `{ path: section }`: one section with each of its layers in turn, by
 *   id, 1-based number or heading; `0` or `intro` for the untitled intro.
 *   `layers` narrows it to some of its layers, by name or number, for a
 *   reader who already has the first: `{ path: "2", layers: ["reference"] }`.
 */
export type VersionSpec =
  | "short"
  | "full"
  | "outline"
  | { layer: number | string }
  | { depth: number }
  | { path: string; layers?: (number | string)[] };

export interface VersionOptions {
  /** Add each section's facets (its code) after its layer. A path always has them. */
  facets?: boolean;
}

/**
 * Cuts one version out of a dimensional document, in either form. Each
 * layer stands on its own, so a version is each section's chosen layer as
 * written, with the folding taken off: nothing is
 * stitched together. Section-level figures and data stay in every version,
 * after the layer, as the renderer shows them. Only the footnotes the
 * version uses come along.
 */
export function cutVersion(src: string, spec: VersionSpec, opts: VersionOptions = {}): string {
  const crlf = /\r\n/.test(src);
  const tree = buildTree(src);
  const names = tree.levels;
  const parts: string[][] = [];
  const at = typeof spec === "object" && !("path" in spec) ? layerIndex(names, "layer" in spec ? spec.layer : spec.depth) : 0;

  const label =
    spec === "outline" ? "outline"
    : spec === "short" ? (names[0] ?? "first layer").toLowerCase()
    : spec === "full" ? "full"
    : "path" in spec
      ? `path ${isIntro(tree, spec.path) ? "intro" : findSection(tree, spec.path).id}` +
        (spec.layers?.length ? ` · ${spec.layers.map((l) => (names[layerIndex(names, l) - 1] ?? `layer ${l}`).toLowerCase()).join(", ")}` : "")
    : (names[at - 1] ?? `layer ${at}`).toLowerCase();

  if (tree.front) {
    const front = tree.front.map((l) => l.text);
    const at = front.findIndex((l, i) => i > 0 && /^version\s*:/.test(l));
    if (at > 0) front[at] = `version: ${label}`;
    else front.splice(front.length - 1, 0, `version: ${label}`);
    parts.push(front);
  }
  const head: string[] = [];
  if (tree.title) head.push(tree.title.text);
  if (tree.legend) head.push("", versionLegend(tree.legend.text, spec, label));
  if (head.length) parts.push(head);

  if (spec === "outline") {
    parts.push(
      tree.sections.flatMap((s, i) => {
        return [`${i + 1}. ${s.heading}`];
      }),
    );
  } else if (typeof spec === "object" && "path" in spec) {
    const s = isIntro(tree, spec.path) ? null : findSection(tree, spec.path);
    if (s) parts.push([tree.lines[s.line - 1]]);
    const body = s ? s.body : tree.head;
    const all = layerBodies(body);
    const chosen = spec.layers?.length ? [...new Set(spec.layers.map((l) => layerIndex(names, l)))].sort((a, b) => a - b) : null;
    for (const level of chosen ?? all.map((l) => l.level)) {
      const l = all.find((x) => x.level === level);
      const name = names[level - 1] ?? `Layer ${level}`;
      if (!l) {
        parts.push([`### ${name}`], [`_This section has no ${name} layer._`]);
        continue;
      }
      parts.push([`### ${name}`], trim(ownLines(l.body).map((x) => x.text)));
    }
    // The first layer's figures and data belong to every layer, so they come along without it.
    if (chosen && !chosen.includes(1)) {
      const bound = sectionBindings(ownLines(body).map((x) => x.text));
      if (bound.length) parts.push(bound);
    }
    parts.push(...facetParts(body));
  } else {
    const depth = spec === "short" ? 1 : spec === "full" ? Infinity : at;
    const intro = layerAt(tree.head, depth);
    if (intro.length) parts.push(intro);
    for (const s of tree.sections) {
      parts.push([tree.lines[s.line - 1]]);
      const body = layerAt(s.body, depth);
      if (body.length) parts.push(body);
      if (opts.facets) parts.push(...facetParts(s.body));
    }
    if (tree.rule) parts.push([tree.rule.text], trim(tree.trailer.map((l) => l.text)));
  }

  // The footnotes this version uses, in the order they're defined.
  const text = parts.flat().join("\n");
  const used = new Set([...text.matchAll(/\[\^([^\]]+)\](?!:)/g)].map((m) => m[1]));
  const notes = tree.footnotes.filter((f) => used.has(f.id)).flatMap((f) => f.lines.map((l) => l.text));
  if (notes.length) parts.push(notes);

  const out = parts.filter((p) => p.length).map((p) => p.join("\n")).join("\n\n") + "\n";
  return crlf ? out.replace(/\n/g, "\r\n") : out;
}

/** A layer named or numbered (1-based), as its 1-based position in the model. */
function layerIndex(names: string[], layer: number | string): number {
  if (typeof layer === "number" || /^\d+$/.test(layer.trim().replace(/^L/i, ""))) {
    const n = typeof layer === "number" ? layer : Number(layer.trim().replace(/^L/i, ""));
    if (!Number.isInteger(n) || n < 1) throw new Error(`No layer ${layer}. Layers count from 1.`);
    return n;
  }
  const i = names.findIndex((n) => nameKey(n) === nameKey(layer));
  if (i < 0) throw new Error(`No layer "${layer}". The layers are: ${names.join(", ")}.`);
  return i + 1;
}

/** The legend with its layer list swapped for which version this is. */
function versionLegend(legend: string, spec: VersionSpec, label: string): string {
  const kept = legend.replace(/\s*·?\s*(?:Layers|Levels):.*$/i, "").trim();
  const what = spec === "full" ? "Full version" : spec === "outline" ? "Outline" : `Version: ${label}`;
  return kept ? `${kept} · ${what}` : what;
}

/** `0` or `intro` (unless a section has that id): the untitled text between the title and the first heading. */
function isIntro(tree: SrcDoc, key: string): boolean {
  const k = key.trim().toLowerCase();
  return k === "0" || (k === "intro" && !tree.sections.some((s) => s.id === "intro"));
}

function findSection(tree: SrcDoc, key: string): SrcSection {
  const k = key.trim();
  const n = /^\d+$/.test(k) ? Number(k) : NaN;
  const found =
    tree.sections.find((s) => s.id === k) ??
    (Number.isFinite(n) ? tree.sections[n - 1] : undefined) ??
    tree.sections.find((s) => s.heading.toLowerCase().startsWith(k.toLowerCase()));
  if (!found) {
    const ids = tree.sections.map((s, i) => `  ${i + 1}. ${s.id}`).join("\n");
    throw new Error(`No section "${key}". The sections are:\n${ids}`);
  }
  return found;
}

/** Without blank lines and `<br>` spacers at either end. */
function trim(lines: string[]): string[] {
  const edge = (l: string) => !l.trim() || /^<br\s*\/?>$/i.test(l.trim());
  let a = 0;
  let b = lines.length;
  while (a < b && edge(lines[a])) a++;
  while (b > a && edge(lines[b - 1])) b--;
  // Folds taken out can leave blank runs behind; one blank line is enough.
  return lines.slice(a, b).filter((l, i, all) => l.trim() || all[i - 1]?.trim());
}

/**
 * A region's layer at position `at`, or the last one it has before that,
 * plus its section-level bindings when that isn't the first layer.
 */
function layerAt(nodes: Node[], at: number): string[] {
  const own = ownLines(nodes).map((l) => l.text);
  let layer: Node[] = nodes;
  for (const l of layerBodies(nodes).slice(1)) {
    if (l.level > at) break;
    if (!ownLines(l.body).some((n) => n.text.trim())) break;
    layer = l.body;
  }
  if (layer === nodes) return trim(own);
  const body = trim(ownLines(layer).map((l) => l.text));
  const bound = sectionBindings(own);
  return bound.length ? [...body, "", ...bound] : body;
}

/** The figure and data bindings in a section's first layer, which belong to every layer. */
function sectionBindings(lines: string[]): string[] {
  const out: string[] = [];
  for (let i = 0; i < lines.length; i++) {
    const t = lines[i].trim();
    if (/^<!--\s*dd:data\s/.test(t)) {
      if (out.length) out.push("");
      out.push(lines[i]);
      continue;
    }
    const comment = /^<!--\s*dd:figure\s/.test(t);
    const fence = /^(:{3,})\s*figure\s/.exec(t);
    if (!comment && !fence) continue;
    const close = comment ? /^<!--\s*\/dd:figure\s*-->$/ : new RegExp(`^:{${fence![1].length}}\\s*$`);
    let end = i + 1;
    while (end < lines.length && !close.test(lines[end].trim())) end++;
    if (out.length) out.push("");
    out.push(...lines.slice(i, end + 1));
    i = end;
  }
  return out;
}

/** Each facet of a section, under a bold label. */
function facetParts(nodes: Node[]): string[][] {
  return folds(nodes)
    .filter((f) => f.level === null)
    .map((f) => {
      const label = f.handle[0].toUpperCase() + f.handle.slice(1);
      const ref = f.args ? ` · \`${splitRef(f.args).ref}\`` : "";
      return [`**${label}**${ref}`, "", ...trim(ownLines(f.body).map((l) => l.text))];
    });
}
