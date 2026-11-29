import { attrs as parseAttrs } from "../parse/markdown";
import type { Diagnostic } from "../parse/syntax";
import { buildTree, layerBodies, type Node, type SrcDoc, type SrcSection } from "../parse/tree";
import { parseCodeRef } from "./extract";

export interface DriftOptions {
  /**
   * Repo-relative paths that changed between the two versions. A section
   * that quotes one of them while its prose stayed the same gets a warning.
   */
  changed?: Iterable<string>;
  /** What the older version is, for messages: a commit, a branch, `HEAD`. */
  base?: string;
}

const OPEN = /^<!--\s*dd:code\s+(\S+)(.*?)\s*-->$/;
const CLOSE = /^<!--\s*\/dd:code\s*-->$/;
const FENCE = /^(`{3,}|~{3,})/;
/** A number as prose writes it: 30, 2.5, 10%, 1,000. Not part of a word or a version. */
const NUMBER = /(?<![\w.])\d[\d,]*(?:\.\d+)?%?(?![\w.]*\w)/g;

interface Layer {
  /** The layer's name, as the legend gives it. */
  name: string;
  /** Its prose, whitespace collapsed, with code, snippets and comments taken out. */
  prose: string;
}

interface SectionShape {
  section: SrcSection;
  layers: Map<number, Layer>;
  /** The repo paths its code bindings quote. */
  quotes: Set<string>;
}

/** A layer's own prose: no code fences, no quoted snippets, no facets, no comments. */
function proseOf(body: Node[]): string {
  const out: string[] = [];
  let fence: string | null = null;
  let snippet = false;
  for (const n of body) {
    if (n.kind === "fold") continue; // another layer, or a facet
    const t = n.text.trim();
    if (fence) {
      if (t.startsWith(fence)) fence = null;
      continue;
    }
    if (snippet) {
      if (CLOSE.test(t)) snippet = false;
      continue;
    }
    if (OPEN.test(t)) {
      snippet = true;
      continue;
    }
    const f = FENCE.exec(t);
    if (f) {
      fence = f[1];
      continue;
    }
    if (/^<!--.*-->$/.test(t) || /^<\/?(details|summary)\b/i.test(t) || t === "<br>") continue;
    out.push(t);
  }
  return out.join(" ").replace(/\s+/g, " ").trim();
}

/** Every path a region quotes: published `dd:code` bindings and authoring `::: code` facets. */
function quotesOf(nodes: Node[], into: Set<string>) {
  for (const n of nodes) {
    if (n.kind === "fold") {
      if (n.level === null && n.form === "colon" && n.args.trim()) {
        const [ref] = n.args.trim().split(/\s+/);
        into.add(parseCodeRef(ref).file);
      }
      quotesOf(n.body, into);
      continue;
    }
    const m = OPEN.exec(n.text.trim());
    if (m) into.add(parseCodeRef(m[1], parseAttrs(m[2])).file);
  }
}

function shape(doc: SrcDoc, section: SrcSection): SectionShape {
  const layers = new Map<number, Layer>();
  for (const { level, body } of layerBodies(section.body)) {
    if (layers.has(level)) continue;
    layers.set(level, { name: doc.levels[level - 1] ?? `layer ${level}`, prose: proseOf(body) });
  }
  const quotes = new Set<string>();
  quotesOf(section.body, quotes);
  return { section, layers, quotes };
}

function numbers(text: string): Set<string> {
  return new Set((text.match(NUMBER) ?? []).map((n) => n.replace(/,+$/, "")));
}

/** What a layer states that a rewording keeps: its numbers and its `code` names. */
function facts(text: string): Set<string> {
  const out = numbers(text.replace(/`[^`]*`/g, " "));
  for (const m of text.matchAll(/`([^`]+)`/g)) out.add(`\`${m[1]}\``);
  return out;
}

/** Up to three of a list, then how many more. */
function some(items: string[]): string {
  const shown = items.slice(0, 3).join(", ");
  return items.length > 3 ? `${shown} and ${items.length - 3} more` : shown;
}

/** Matches a section in the older version: by id, then by heading. */
function counterpart(before: SrcDoc, s: SrcSection): SrcSection | undefined {
  return before.sections.find((b) => b.id === s.id) ?? before.sections.find((b) => b.heading === s.heading);
}

/**
 * What changed between two versions of a document that its layers don't
 * agree on yet. Heuristics a script can run, so every finding is a warning
 * for a person (or the writing model) to check:
 *
 * - `first-layer-stale`: a deeper layer states a new number and the
 *   section's first layer didn't change, so the short version may no
 *   longer agree with the full one. Rewording isn't flagged.
 * - `fact-drift`: a number or `code` name was replaced in one layer of a
 *   section and another layer still states it (`30` seconds became `60` in the first
 *   layer; the Reference table still says `30`).
 * - `code-drift`: a file the section quotes changed and none of its prose
 *   did, so the words may describe code that's gone.
 *
 * A section new in `after`, or a document with no older version, has
 * nothing to drift from.
 */
export function driftDimensional(before: string | null, after: string, opts: DriftOptions = {}): Diagnostic[] {
  if (before === null) return [];
  const old = buildTree(before);
  const now = buildTree(after);
  const changed = new Set(opts.changed ?? []);
  const since = opts.base ? ` since ${opts.base}` : "";
  const out: Diagnostic[] = [];
  const add = (rule: string, s: SrcSection, message: string) => out.push({ rule, severity: "warning", line: s.line, message, section: s.id });

  for (const s of now.sections) {
    const prev = counterpart(old, s);
    if (!prev) continue;
    const a = shape(old, prev);
    const b = shape(now, s);
    const first = b.layers.get(1)?.prose ?? "";
    const firstBefore = a.layers.get(1)?.prose ?? "";

    // A deeper layer's numbers changed and the short version stayed put.
    // Numbers only: a rewording or a renamed symbol rarely changes what a
    // first layer claims, a new value often does. Detail that's only
    // removed isn't flagged.
    if (first === firstBefore) {
      for (const [level, l] of b.layers) {
        const was = a.layers.get(level);
        if (level === 1 || !was || was.prose === l.prose) continue;
        const f = numbers(l.prose);
        const g = numbers(was.prose);
        const added = [...f].filter((x) => !g.has(x));
        const dropped = [...g].filter((x) => !f.has(x));
        if (!added.length) continue;
        const what = `now says ${some(added)}${dropped.length ? ` where it said ${some(dropped)}` : ""}`;
        add("first-layer-stale", s, `The ${l.name} layer ${what}${since}, and the first layer didn't change. Check that it still holds.`);
      }
    }

    // A number or name one layer replaced that another layer had then and
    // still states: a value changed in one place and not the other. One
    // that moved from layer to layer, or was only cut, isn't counted.
    for (const [level, l] of b.layers) {
      const was = a.layers.get(level);
      if (!was || was.prose === l.prose) continue;
      const kept = facts(l.prose);
      const had = facts(was.prose);
      // A value replaced, not detail cut: the layer gained a fact of the same kind.
      const code = (n: string) => n.startsWith("`");
      const gained = [...kept].filter((n) => !had.has(n));
      const gone = [...had].filter((n) => !kept.has(n) && gained.some((g) => code(g) === code(n)));
      const stale = new Map<string, string[]>();
      for (const n of gone) {
        for (const [other, o] of b.layers) {
          const before = a.layers.get(other);
          if (other === level || !before || !facts(before.prose).has(n) || !facts(o.prose).has(n)) continue;
          stale.set(o.name, [...(stale.get(o.name) ?? []), n]);
        }
      }
      for (const [name, ns] of stale)
        add("fact-drift", s, `The ${l.name} layer no longer says ${some(ns)}${since}, and the ${name} layer still does. Check which is right.`);
    }

    // Quoted code moved under unchanged prose.
    const touched = [...b.quotes].filter((p) => changed.has(p));
    const proseSame = [...b.layers].every(([level, l]) => a.layers.get(level)?.prose === l.prose);
    if (touched.length && proseSame) {
      const files = touched.map((p) => `\`${p}\``).join(", ");
      add("code-drift", s, `${files} changed${since} and this section's prose didn't. Check that it still describes the code.`);
    }
  }
  return out;
}
