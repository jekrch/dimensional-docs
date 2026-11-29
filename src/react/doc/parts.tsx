import { useRef, type ReactNode } from "react";
import { prefersReducedMotion } from "../../core/motion";
import type { TermDef } from "../context";
import type { PageProps } from "./types";

/**
 * Without scripts, nothing marks the folded layers hidden-until-found, and
 * the switches can't open them, so they show in order under their level's
 * name. The style is unlayered, over the `dd` layer's rule that keeps them
 * out of sight until a script takes over.
 */
export function NoScriptLayers() {
  return (
    <noscript>
      <style>{`.dd-section-layer[data-folded]{display:block}.dd-section-layer[data-folded]::before{content:attr(data-level);display:block;margin:1.4em 0 .4em;font:600 11px/1.4 var(--dd-font-mono,monospace);letter-spacing:.08em;text-transform:uppercase;color:var(--dd-ink-faint)}.dd-depth{display:none}`}</style>
    </noscript>
  );
}

/** The grid's scroller when the document is framed; just the grid otherwise. */
export function Scroll({ framed, scrollerRef, children }: { framed: boolean; scrollerRef: (el: HTMLDivElement | null) => void; children: ReactNode }) {
  if (!framed) return <>{children}</>;
  return (
    <div ref={scrollerRef} className="dd-scroll" tabIndex={-1}>
      {children}
    </div>
  );
}

/** Past this many terms, the glossary is grouped by letter under an A–Z row. */
export const GLOSSARY_INDEX_AT = 20;
const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("");

/** A term's letter: its first character without accents, or "#" for a digit or symbol. */
function initialOf(label: string): string {
  const c = label.trim().normalize("NFD").charAt(0).toUpperCase();
  return c >= "A" && c <= "Z" ? c : "#";
}

export function GlossaryList({
  terms,
  pages,
  goTo,
}: {
  terms: { key: string; def: TermDef }[];
  pages: PageProps[];
  goTo: (page: string, step?: string | null) => void;
}) {
  const sorted = [...terms].sort((a, b) => a.def.label.localeCompare(b.def.label));
  const entry = ({ key, def }: { key: string; def: TermDef }) => {
    const home = pages.find((p) => p.id === def.page);
    return (
      <div key={key} className="dd-glossary-entry" id={`term-${key.replace(/\//g, "-")}`}>
        <dt>{def.label}</dt>
        <dd>
          <span className="dd-glossary-body">{def.body}</span>
          <button type="button" className="dd-glossary-home" onClick={() => goTo(def.page, def.section)}>
            {home?.label ?? home?.title ?? def.page}
            {def.sectionTitle ? ` · ${def.sectionTitle}` : ""} →
          </button>
        </dd>
      </div>
    );
  };
  if (sorted.length < GLOSSARY_INDEX_AT) return <dl className="dd-glossary">{sorted.map(entry)}</dl>;

  const groups = new Map<string, typeof sorted>();
  for (const t of sorted) {
    const c = initialOf(t.def.label);
    groups.set(c, [...(groups.get(c) ?? []), t]);
  }
  const letters = [...groups.keys()].sort((a, b) => (a === "#" ? -1 : b === "#" ? 1 : a.localeCompare(b)));
  const idOf = (c: string) => `glossary-${c === "#" ? "sym" : c}`;
  const az = useRef<HTMLElement>(null);
  const jump = (c: string) => {
    const el = document.getElementById(idOf(c));
    if (!el) return;
    // The letter lands just under the row, wherever the row sticks and
    // however many lines it wraps to.
    const row = az.current;
    if (row) el.style.scrollMarginTop = `${parseFloat(getComputedStyle(row).top) + row.offsetHeight + 8}px`;
    el.scrollIntoView({ block: "start", behavior: prefersReducedMotion() ? "auto" : "smooth" });
    el.querySelector<HTMLElement>(".dd-glossary-letter")?.focus({ preventScroll: true });
  };
  return (
    <>
      {/* Letters with no terms stay in the row, faint, so it reads as the alphabet. */}
      <nav ref={az} className="dd-glossary-az" aria-label="Terms by letter">
        {[...(groups.has("#") ? ["#"] : []), ...ALPHABET].map((c) =>
          groups.has(c) ? (
            <button key={c} type="button" onClick={() => jump(c)} aria-label={c === "#" ? "Digits and symbols" : c}>
              {c}
            </button>
          ) : (
            <span key={c} aria-hidden="true">
              {c}
            </span>
          ),
        )}
      </nav>
      {letters.map((c) => (
        <section key={c} className="dd-glossary-group" id={idOf(c)} aria-labelledby={`${idOf(c)}-h`}>
          <h2 className="dd-glossary-letter" id={`${idOf(c)}-h`} tabIndex={-1}>
            {c}
          </h2>
          <dl className="dd-glossary">{groups.get(c)!.map(entry)}</dl>
        </section>
      ))}
    </>
  );
}
