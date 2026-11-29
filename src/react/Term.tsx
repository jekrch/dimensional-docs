import { useCallback, useContext, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import { placeInlineNote, placePopover } from "../core/layers";
import { SectionContext, useDoc } from "./context";

/**
 * A word that names one of the document's terms.
 *
 * Where the term is introduced (its home section, on the use marked
 * `first`) it's set as a definition with its meaning beside it: a sidenote
 * in the margin on wide screens; on phones the word itself is the control,
 * opening the meaning under its line and pushing the lines below down
 * without reflowing the line itself. Everywhere
 * else it's lightly underlined and shows the meaning on hover or tap, with a
 * way back to where it was introduced.
 */
export function Term({ id, first = false, children }: { id: string; first?: boolean; children?: ReactNode }) {
  const { page, desktop: wide, exporting, goTo, term } = useDoc();
  // An export writes sidenotes, which its own stylesheet brings inline on a narrow screen.
  const desktop = wide || !!exporting;
  const section = useContext(SectionContext);
  const [open, setOpen] = useState(false);
  const refEl = useRef<HTMLSpanElement>(null);
  const place = useCallback(() => {
    const el = refEl.current;
    const pop = el?.querySelector<HTMLElement>(".dd-term-pop");
    if (el && pop) placePopover(el, pop);
  }, []);
  const noteEl = useRef<HTMLSpanElement>(null);
  const popId = useId();
  const noteId = useId();
  // The phone note lines up with its paragraph once it's in the layout,
  // before it paints, and again whenever the paragraph reflows.
  useLayoutEffect(() => {
    const note = noteEl.current;
    if (!open || desktop || !note) return;
    placeInlineNote(note);
  }, [open, desktop]);
  useEffect(() => {
    const note = noteEl.current;
    if (!open || desktop || !note) return;
    const onResize = () => placeInlineNote(note);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("resize", onResize);
    document.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("resize", onResize);
      document.removeEventListener("keydown", onKey);
    };
  }, [open, desktop]);
  const def = term(id);
  const label = children ?? def?.label ?? id;
  // Marked, so a linter or test can catch a misspelt id.
  if (!def) return <span data-term-unknown={id}>{label}</span>;

  if (first && def.page === page && def.section === section) {
    return (
      <>
        <dfn className="dd-term is-defined" data-term-define={id}>
          {desktop ? (
            label
          ) : (
            <span
              className="dd-term-toggle"
              role="button"
              tabIndex={0}
              aria-expanded={open}
              aria-controls={noteId}
              onClick={() => setOpen((o) => !o)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  setOpen((o) => !o);
                }
              }}
            >
              {label}
            </span>
          )}
        </dfn>
        {desktop ? (
          <span className="dd-sidenote" role="note">
            <span className="dd-sidenote-label">{def.label}</span>
            {def.body}
          </span>
        ) : (
          <>
            {/* Always mounted, so it can unfold and fold back; inert while shut. */}
            <span ref={noteEl} id={noteId} className="dd-inline-note" role="note" data-open={open || undefined} inert={!open}>
              <span className="dd-inline-note-clip">
                <span className="dd-inline-note-card">
                  <span className="dd-inline-note-label">{def.label}</span>
                  <span className="dd-inline-note-body">{def.body}</span>
                </span>
              </span>
            </span>
          </>
        )}
      </>
    );
  }

  const atHome = def.page === page;
  const here = atHome && def.section === section;
  // The word is the button; the popover is its sibling, not inside it, since
  // a control can't hold another (the way onward is a button of its own).
  // The wrapper is what the pointer hovers and what places the popover.
  return (
    <span
      ref={refEl}
      className="dd-term-ref"
      data-term={id}
      data-open={open || undefined}
      onPointerEnter={place}
      onClick={() => {
        place();
        setOpen((o) => !o);
      }}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOpen(false);
      }}
    >
      <span
        className="dd-term-word"
        role="button"
        tabIndex={0}
        aria-expanded={open}
        aria-describedby={popId}
        onFocus={place}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            place();
            setOpen((o) => !o);
          }
        }}
      >
        {label}
      </span>
      <span id={popId} role="tooltip" className="dd-pop dd-term-pop" onClick={(e) => e.stopPropagation()}>
        <span className="dd-pop-caret" aria-hidden="true" />
        <span className="dd-pop-main">
          <span className="dd-pop-name">{def.label}</span>
          {def.sectionTitle && <span className="dd-pop-meta">{def.sectionTitle}</span>}
          <span className="dd-pop-body">{def.body}</span>
        </span>
        {!here && (
          <button
            type="button"
            className="dd-pop-foot"
            onClick={() => {
              setOpen(false);
              goTo(def.page, def.section);
            }}
          >
            <span>
              {atHome ? "Back to where it's introduced" : def.pageLabel ? `Introduced in ${def.pageLabel}` : "Where it's introduced"}
            </span>
            <span aria-hidden="true">{atHome ? "↑" : "→"}</span>
          </button>
        )}
      </span>
    </span>
  );
}
