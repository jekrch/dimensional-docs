import type { ReactNode } from "react";
import type { CiteDef } from "../context";
import { ArrowLeft, ArrowRight } from "../icons";
import { sourceItemId, type EndNoteState, type PageProps, type SlotState } from "./types";

/** A date as "28 Nov 2026", the same on the server and in every browser; null if it isn't one. */
export function formatDate(iso: string): string | null {
  const d = new Date(/^\d{4}-\d{2}-\d{2}$/.test(iso) ? `${iso}T12:00:00Z` : iso);
  if (Number.isNaN(d.getTime())) return null;
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  return `${d.getUTCDate()} ${months[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}

/** The page's sources, numbered down the list when citations name them. */
export function Sources({ page, cites }: { page: PageProps; cites: Map<string, CiteDef> | null }) {
  return (
    <>
{page.sources && page.sources.length > 0 && (
  <section className="dd-sources" aria-labelledby="dd-sources-title" data-progress-end="">
    <h2 id="dd-sources-title" className="dd-sources-title">
      Sources
    </h2>
    {page.sources.map((g, gi) => {
      const start = page.sources!.slice(0, gi).reduce((n, o) => n + o.items.length, 0);
      return (
        <div key={g.id} id={g.id} data-step={g.id} className="dd-sources-group">
          <h3 className="dd-sources-group-title">{g.title}</h3>
          <ol className={`dd-sources-list${cites ? " is-numbered" : ""}`} start={cites ? start + 1 : undefined}>
            {g.items.map((item, i) => {
              const key = g.keys?.[i];
              const own = key && cites?.get(key)?.n === start + i + 1;
              return (
                <li key={i} id={own ? sourceItemId(key) : undefined}>
                  {cites ? (
                    <>
                      <span className="dd-source-n">{start + i + 1}</span>
                      <div className="dd-source-body">{item}</div>
                    </>
                  ) : (
                    item
                  )}
                </li>
              );
            })}
          </ol>
        </div>
      );
    })}
  </section>
)}
    </>
  );
}

/**
 * The end of a page: the note offering every layer when some are folded,
 * the host's end-of-page slot, and the previous and next cards.
 */
export function PageEnd(p: {
  page: PageProps;
  folded: boolean;
  deepest: number;
  pageId: string;
  pageLevels: string[];
  pressed: number;
  setPageDepth: (depth: number, step?: string | null) => void;
  endNote?: (s: EndNoteState) => ReactNode;
  endOfPage?: (s: SlotState) => ReactNode;
  slotState: SlotState;
  pager: boolean;
  pages: PageProps[];
  prev: PageProps | null;
  next: PageProps | null;
  hrefFor: (page: string) => string;
  goTo: (page: string) => void;
}) {
  const { page, folded, deepest, pageId, pageLevels, pressed, setPageDepth, endNote, endOfPage, slotState, pager, pages, prev, next, hrefFor, goTo } = p;
  const updated = page.updated ? formatDate(page.updated) : null;
  return (
<footer className="dd-end">
  {(page.editUrl || updated) && (
    <p className="dd-page-meta">
      {page.editUrl && (
        <a href={page.editUrl} className="dd-link" target="_blank" rel="noopener noreferrer">
          Edit this page
        </a>
      )}
      {updated && (
        <span>
          Last changed <time dateTime={page.updated}>{updated}</time>
        </span>
      )}
    </p>
  )}
  {folded &&
    deepest > 0 &&
    (endNote ? (
      endNote({ page: pageId, levels: pageLevels, pressed, deepen: () => setPageDepth(deepest, null) })
    ) : (
      <p className="dd-end-note">
        {pressed === 0 ? `That's the page at ${pageLevels[0]}.` : "Some sections show less than they have."}{" "}
        <button type="button" className="dd-link" onClick={() => setPageDepth(deepest, null)}>
          Read it all at {pageLevels[deepest]}
        </button>
      </p>
    ))}
  {endOfPage?.(slotState)}
  {pager && pages.length > 1 && (
    <nav className="dd-prevnext" aria-label="More pages">
      {prev ? (
        <a
          href={hrefFor(prev.id)}
          className="dd-card is-prev"
          onClick={(e) => {
            e.preventDefault();
            goTo(prev.id);
          }}
        >
          <span className="dd-caption">
            <ArrowLeft size={11} className="dd-inline-icon" /> Previous
          </span>
          <span className="dd-card-title">{prev.label ?? prev.title}</span>
        </a>
      ) : (
        <span />
      )}
      {next && (
        <a
          href={hrefFor(next.id)}
          className="dd-card is-next"
          onClick={(e) => {
            e.preventDefault();
            goTo(next.id);
          }}
        >
          <span className="dd-caption">
            Next <ArrowRight size={11} className="dd-inline-icon" />
          </span>
          <span className="dd-card-title">{next.label ?? next.title}</span>
        </a>
      )}
    </nav>
  )}
</footer>
  );
}
