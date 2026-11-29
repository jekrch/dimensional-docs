import { useCallback, useId, useRef, useState } from "react";
import { placePopover } from "../core/layers";
import { flashBlock } from "../core/highlight";
import { useDoc } from "./context";

/**
 * A citation of one of the page's sources, the way an encyclopedia marks
 * one: its number in brackets, raised. Hover, focus or a tap shows the
 * source with where in it (`locator`, "p. 12"), and the popover's foot
 * goes to it in the list, which flashes as the reader lands.
 *
 * The key is the one the source's `SourceGroupDef.keys` gives it; in a
 * Markdown document, `[@key]` after the claim.
 */
export function Cite({ id, locator }: { id: string; locator?: string }) {
  const { page, goTo, reduced, cite } = useDoc();
  const [open, setOpen] = useState(false);
  const refEl = useRef<HTMLSpanElement>(null);
  const popId = useId();
  const place = useCallback(() => {
    const el = refEl.current;
    const pop = el?.querySelector<HTMLElement>(".dd-cite-pop");
    if (el && pop) placePopover(el, pop);
  }, []);
  const def = cite?.(id) ?? null;
  // Marked, so a linter or test can catch a misspelt key.
  if (!def) return <sup data-cite-unknown={id}>[{id}]</sup>;

  const jump = () => {
    setOpen(false);
    goTo(page, def.id);
    window.setTimeout(() => flashBlock(document.getElementById(def.id)), reduced ? 0 : 450);
  };
  const toggle = () => {
    place();
    setOpen((o) => !o);
  };
  return (
    // As with a term: the number is the button, the popover its sibling,
    // since the popover holds a button of its own.
    <span
      ref={refEl}
      className="dd-cite-ref"
      data-cite={id}
      data-open={open || undefined}
      onPointerEnter={place}
      onClick={toggle}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOpen(false);
      }}
    >
      <span
        className="dd-cite-word"
        role="button"
        tabIndex={0}
        aria-expanded={open}
        aria-label={`Source ${def.n}${locator ? `, ${locator}` : ""}`}
        aria-describedby={popId}
        onFocus={place}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            toggle();
          } else if (e.key === "Escape") setOpen(false);
        }}
      >
        <sup className="dd-cite">
          <span aria-hidden="true">[</span>
          {def.n}
          <span aria-hidden="true">]</span>
        </sup>
      </span>
      <span id={popId} role="tooltip" className="dd-pop dd-term-pop dd-cite-pop" onClick={(e) => e.stopPropagation()}>
        <span className="dd-pop-caret" aria-hidden="true" />
        <span className="dd-pop-main">
          <span className="dd-pop-meta">
            {def.n} · {def.group}
            {locator ? ` · ${locator}` : ""}
          </span>
          <span className="dd-pop-body">{def.body}</span>
        </span>
        <button type="button" className="dd-pop-foot" onClick={jump}>
          <span>In the sources</span>
          <span aria-hidden="true">↓</span>
        </button>
      </span>
    </span>
  );
}
