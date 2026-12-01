import { useDeferredValue, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import { createPortal } from "react-dom";
import { STOP_EVENTS, isTopOverlay } from "../core/overlayStack";
import { prefersReducedMotion } from "../core/motion";
import { snippet, type SearchHit, type SearchIndex, type SearchKind, type SearchRecord, type Snippet } from "../core/search";
import { useOverlay } from "./hooks";
import { ChevronDown, ChevronUp, Close, CornerDownLeft, Search as SearchIcon } from "./icons";
import { useThemeAttrs, withTheme } from "./theme";
import { plainHeading } from "./HeadingText";

/** The key that goes with Ctrl on this platform: ⌘ on Apple's, Ctrl elsewhere. */
export function modKey(): string {
  if (typeof navigator === "undefined") return "Ctrl";
  const p = (navigator as Navigator & { userAgentData?: { platform?: string } }).userAgentData?.platform ?? navigator.platform ?? "";
  return /mac|iphone|ipad|ipod/i.test(p) ? "⌘" : "Ctrl";
}

export interface SearchPage {
  id: string;
  title: string;
  levels: string[];
}

/** How a hit was found, handed to `onPick`: the query, and every hit in reading order for stepping. */
export interface SearchPick {
  hit: SearchHit;
  query: string;
  inOrder: SearchHit[];
}

const LIMIT = 80;
const CLOSE_MS = 140;

const KIND_GLYPH: Record<SearchKind, string> = {
  page: "▤",
  heading: "#",
  text: "¶",
  code: "</>",
  term: "Aa",
  source: "↗",
  facet: "◫",
};

const KIND_NAME: Partial<Record<SearchKind, string>> = {
  code: "code",
  term: "term",
  source: "source",
};

/** Text with its matched ranges marked. */
export function Marked({ text, ranges }: { text: string; ranges: [number, number][] }) {
  const out: ReactNode[] = [];
  let at = 0;
  ranges.forEach(([a, b], i) => {
    if (a > at) out.push(text.slice(at, a));
    out.push(<mark key={i}>{text.slice(a, b)}</mark>);
    at = b;
  });
  if (at < text.length) out.push(text.slice(at));
  return <>{out}</>;
}

/** Where a record lives, as a line: "3 · The section's heading", or the page's title. */
function placeOf(r: SearchRecord, pageTitle: string): string {
  if (r.kind === "page") return pageTitle;
  if (!r.section) return pageTitle;
  if (r.kind === "term" && !r.num) return r.sectionTitle ? plainHeading(r.sectionTitle) : pageTitle;
  return r.sectionTitle ? plainHeading(r.sectionTitle) : pageTitle;
}

/**
 * A term's record reads "Name: definition", so the name is found too. The hit
 * shows the name as its title, so the snippet is cut from the definition
 * alone, and the title marks what matched in the name.
 */
function termHit(h: SearchHit): { name: string; nameRanges: [number, number][]; snippet: Snippet } | null {
  const r = h.record;
  const name = r.sectionTitle;
  if (r.kind !== "term" || !name || !r.text.startsWith(`${name}: `)) return null;
  const cut = name.length + 2;
  return {
    name,
    nameRanges: h.ranges.filter(([, b]) => b <= name.length),
    snippet: snippet(
      r.text.slice(cut),
      h.ranges.filter(([a]) => a >= cut).map(([a, b]) => [a - cut, b - cut]),
    ),
  };
}

export interface SearchDialogProps {
  index: SearchIndex;
  pages: SearchPage[];
  /** The page the reader is on. */
  page: string;
  /** The level names the layer filter offers. */
  levels: string[];
  initialQuery: string;
  recent: string[];
  /** Forgets one recent search, or all of them when called with nothing. */
  onForget?: (query?: string) => void;
  zIndex: number;
  onPick: (pick: SearchPick) => void;
  onClose: () => void;
}

/**
 * The search: a panel over the document with a field, a filter by page and
 * by layer, and results grouped by page, each with its section, its layer
 * and the words around the match. Arrows move, Enter opens, Escape closes;
 * Ctrl F again hands over to the browser's own find.
 */
export function SearchDialog(props: SearchDialogProps) {
  const { index, pages, page, levels, zIndex, onPick, onClose, onForget } = props;
  const [recent, setRecent] = useState(props.recent);
  const forget = (q?: string) => {
    setRecent((r) => (q === undefined ? [] : r.filter((x) => x !== q)));
    onForget?.(q);
    input.current?.focus();
  };
  const overlay = useOverlay(true, "search");
  const themeAttrs = useThemeAttrs();
  const reduced = prefersReducedMotion();
  const [query, setQuery] = useState(props.initialQuery);
  const deferred = useDeferredValue(query);
  const [scope, setScope] = useState<"all" | "page">("all");
  const [layer, setLayer] = useState<number | null>(null);
  const [active, setActive] = useState(0);
  const [leaving, setLeaving] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const opener = useRef<Element | null>(typeof document !== "undefined" ? document.activeElement : null);
  const listId = useId();
  const optionId = (i: number) => `${listId}-o${i}`;
  const mod = modKey();
  const multiPage = pages.length > 1;
  const titleOf = useMemo(() => new Map(pages.map((p) => [p.id, p.title])), [pages]);
  const order = useMemo(() => new Map(pages.map((p, i) => [p.id, i])), [pages]);

  useLayoutEffect(() => {
    input.current?.focus();
    input.current?.select();
  }, []);

  const close = (then?: () => void) => {
    if (leaving) return;
    setLeaving(true);
    window.setTimeout(
      () => {
        onClose();
        if (opener.current instanceof HTMLElement && opener.current.isConnected) opener.current.focus({ preventScroll: true });
        then?.();
      },
      reduced ? 0 : CLOSE_MS,
    );
  };

  // Every hit for the query in scope, before the layer filter, so the
  // layer chips can count theirs.
  const scoped = useMemo(
    () => index.search(deferred, { filter: scope === "page" ? (r) => r.page === page : undefined }),
    [index, deferred, scope, page],
  );
  const layerCounts = useMemo(() => {
    const n = levels.map(() => 0);
    for (const h of scoped) if (h.record.layer >= 0 && h.record.layer < n.length) n[h.record.layer]++;
    return n;
  }, [scoped, levels]);
  const hits = useMemo(
    () => (layer === null ? scoped : scoped.filter((h) => h.record.layer === layer || h.record.layer < 0)),
    [scoped, layer],
  );

  // Grouped by page, the page with the best hit first; best first within.
  const groups = useMemo(() => {
    const shown = hits.slice(0, LIMIT);
    const by = new Map<string, SearchHit[]>();
    for (const h of shown) {
      const g = by.get(h.record.page);
      if (g) g.push(h);
      else by.set(h.record.page, [h]);
    }
    return [...by.entries()].map(([id, hs]) => ({ id, title: titleOf.get(id) ?? id, hits: hs, total: hits.filter((h) => h.record.page === id).length }));
  }, [hits, titleOf]);
  const flat = useMemo(() => groups.flatMap((g) => g.hits), [groups]);

  useEffect(() => setActive(0), [deferred, scope, layer]);
  useLayoutEffect(() => {
    list.current?.querySelector<HTMLElement>(`[data-i="${active}"]`)?.scrollIntoView({ block: "nearest" });
  }, [active]);

  const pick = (h: SearchHit | undefined) => {
    if (!h) return;
    const inOrder = [...hits].sort((a, b) => (order.get(a.record.page) ?? 0) - (order.get(b.record.page) ?? 0) || a.index - b.index);
    close(() => onPick({ hit: h, query: deferred, inOrder }));
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!isTopOverlay(overlay)) return;
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        close();
      } else if ((e.ctrlKey || e.metaKey) && !e.altKey && (e.key === "f" || e.key === "F")) {
        // Again: the browser's own find, over the page as it is.
        e.stopPropagation();
        close();
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  });

  const onInputKey = (e: React.KeyboardEvent<HTMLInputElement>) => {
    const n = flat.length;
    const down = e.key === "ArrowDown" || (e.ctrlKey && e.key === "n");
    const up = e.key === "ArrowUp" || (e.ctrlKey && e.key === "p");
    if (down || up) {
      e.preventDefault();
      if (n) setActive((a) => (a + (down ? 1 : -1) + n) % n);
    } else if (e.key === "Enter") {
      e.preventDefault();
      if (deferred !== query) return;
      pick(flat[active]);
    } else if (e.key === "PageDown" || e.key === "PageUp") {
      e.preventDefault();
      if (n) setActive((a) => Math.max(0, Math.min(n - 1, a + (e.key === "PageDown" ? 6 : -6))));
    }
  };

  const pageLevels = levels;
  const searching = query.trim().length > 0;
  const status = !searching
    ? ""
    : hits.length === 0
      ? `Nothing for “${deferred}”`
      : `${hits.length} ${hits.length === 1 ? "result" : "results"}${hits.length > LIMIT ? `, the best ${LIMIT} shown` : ""}`;

  let i = -1;
  return createPortal(
    <div
      className={`dd-root dd-search-layer${leaving ? " is-leaving" : ""}`}
      {...withTheme(themeAttrs, { zIndex })}
      {...STOP_EVENTS}
    >
      <div className="dd-search-scrim" aria-hidden="true" onClick={() => close()} />
      <div className="dd-search" role="dialog" aria-modal="true" aria-label="Search the document">
        <div className="dd-search-field">
          <SearchIcon size={18} className="dd-search-field-icon" />
          <input
            ref={input}
            className="dd-search-input"
            type="search"
            role="combobox"
            aria-expanded={flat.length > 0}
            aria-controls={listId}
            aria-autocomplete="list"
            aria-activedescendant={flat.length ? optionId(active) : undefined}
            placeholder={multiPage ? "Search every page and layer" : "Search every layer"}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={onInputKey}
            spellCheck={false}
            autoComplete="off"
            enterKeyHint="go"
          />
          {query && (
            <button
              type="button"
              className="dd-search-clear"
              aria-label="Clear the search"
              onClick={() => {
                setQuery("");
                input.current?.focus();
              }}
            >
              <Close size={14} />
            </button>
          )}
          <button type="button" className="dd-search-esc" onClick={() => close()} aria-label="Close search">
            esc
          </button>
        </div>

        {(multiPage || levels.length > 1) && (
          <div className="dd-search-filters">
            {multiPage && (
              <div className="dd-search-chips" role="group" aria-label="Where to search">
                <button type="button" className="dd-search-chip" aria-pressed={scope === "all"} onClick={() => setScope("all")}>
                  All pages
                </button>
                <button type="button" className="dd-search-chip" aria-pressed={scope === "page"} onClick={() => setScope("page")}>
                  This page
                </button>
              </div>
            )}
            {levels.length > 1 && (
              <div className="dd-search-chips" role="group" aria-label="Which layer">
                <button type="button" className="dd-search-chip" aria-pressed={layer === null} onClick={() => setLayer(null)}>
                  Every layer
                </button>
                {pageLevels.map((l, li) => (
                  <button
                    key={l}
                    type="button"
                    className="dd-search-chip"
                    aria-pressed={layer === li}
                    data-empty={searching && layerCounts[li] === 0 ? "" : undefined}
                    onClick={() => setLayer(layer === li ? null : li)}
                  >
                    {l}
                    {searching && <span className="dd-search-chip-n">{layerCounts[li]}</span>}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        <div className="dd-search-results" ref={list} id={listId} role="listbox" aria-label="Results">
          {!searching && (
            <div className="dd-search-empty">
              {recent.length > 0 && (
                <>
                  <p className="dd-search-group-title">
                    Recent
                    {onForget && (
                      <button type="button" className="dd-search-recent-clear" onClick={() => forget()}>
                        Clear
                      </button>
                    )}
                  </p>
                  <ul className="dd-search-recent">
                    {recent.map((q) => (
                      <li key={q}>
                        <button
                          type="button"
                          onClick={() => {
                            setQuery(q);
                            input.current?.focus();
                          }}
                        >
                          <SearchIcon size={13} />
                          <span>{q}</span>
                        </button>
                        {onForget && (
                          <button
                            type="button"
                            className="dd-search-recent-x"
                            aria-label={`Forget "${q}"`}
                            title="Remove from recent"
                            onClick={() => forget(q)}
                          >
                            <Close size={12} />
                          </button>
                        )}
                      </li>
                    ))}
                  </ul>
                </>
              )}
              <p className="dd-search-tip">
                Searches every layer, not only the one showing; a hit opens its section to the layer it's in. Put
                words in <code className="dd-mono">"quotes"</code> to keep them together.
              </p>
            </div>
          )}
          {searching && hits.length === 0 && deferred === query && (
            <div className="dd-search-empty">
              <p className="dd-search-none">
                Nothing for <strong>“{deferred}”</strong>
                {layer !== null || scope === "page" ? " here." : "."}
              </p>
              {(layer !== null || scope === "page") && (
                <button
                  type="button"
                  className="dd-link"
                  onClick={() => {
                    setLayer(null);
                    setScope("all");
                  }}
                >
                  Search everywhere
                </button>
              )}
            </div>
          )}
          {groups.map((g) => (
            <div key={g.id} className="dd-search-group" role="group" aria-label={g.title}>
              {(multiPage || g.id !== page) && (
                <p className="dd-search-group-title">
                  <span>{g.title}</span>
                  {g.id === page && <span className="dd-search-here">this page</span>}
                  <span className="dd-search-group-n">{g.total}</span>
                </p>
              )}
              {g.hits.map((h) => {
                i++;
                const n = i;
                const r = h.record;
                const pageTitle = titleOf.get(r.page) ?? r.page;
                const pageLv = pages.find((p) => p.id === r.page)?.levels ?? levels;
                const self = r.kind === "heading" || r.kind === "page";
                const term = termHit(h);
                const sn = term?.snippet ?? h.snippet;
                return (
                  <div
                    key={h.index}
                    id={optionId(n)}
                    data-i={n}
                    role="option"
                    aria-selected={n === active}
                    className={`dd-search-hit${n === active ? " is-active" : ""}`}
                    onMouseMove={() => n !== active && setActive(n)}
                    onClick={() => pick(h)}
                  >
                    <span className={`dd-search-kind is-${r.kind}`} aria-hidden="true">
                      {KIND_GLYPH[r.kind]}
                    </span>
                    <span className="dd-search-hit-main">
                      <span className="dd-search-hit-place">
                        {r.num ? <span className="dd-search-num">{r.num}</span> : null}
                        <span className="dd-search-hit-title">
                          {self ? (
                            <Marked text={h.snippet.text} ranges={h.snippet.ranges} />
                          ) : term ? (
                            <Marked text={term.name} ranges={term.nameRanges} />
                          ) : (
                            placeOf(r, pageTitle)
                          )}
                        </span>
                        {r.layer >= 0 && pageLv[r.layer] && <span className="dd-search-layer-tag">{pageLv[r.layer]}</span>}
                        {r.kind === "facet" && r.label && <span className="dd-search-tag">{r.label}</span>}
                        {KIND_NAME[r.kind] && <span className="dd-search-tag">{KIND_NAME[r.kind]}</span>}
                      </span>
                      {!self && (
                        <span className={`dd-search-snippet${r.kind === "code" || r.kind === "facet" ? " is-code" : ""}`}>
                          {sn.before && "…"}
                          <Marked text={sn.text} ranges={sn.ranges} />
                          {sn.after && "…"}
                        </span>
                      )}
                    </span>
                    <span className="dd-search-go" aria-hidden="true">
                      <CornerDownLeft size={14} />
                    </span>
                  </div>
                );
              })}
            </div>
          ))}
        </div>

        <div className="dd-search-foot">
          <span className="dd-search-keys" aria-hidden="true">
            <span>
              <kbd>↑</kbd>
              <kbd>↓</kbd> move
            </span>
            <span>
              <kbd>↵</kbd> open
            </span>
            <span className="dd-search-native">
              <kbd>{mod}</kbd>
              <kbd>F</kbd> again: browser find
            </span>
          </span>
          <span className="dd-search-status" role="status" aria-live="polite">
            {status}
          </span>
        </div>
      </div>
    </div>,
    document.body,
  );
}

export interface FindBarProps {
  query: string;
  hits: SearchHit[];
  at: number;
  pages: SearchPage[];
  levels: string[];
  onStep: (delta: number) => void;
  onEdit: () => void;
  onClose: () => void;
}

/**
 * After a hit is opened: the query, which match of how many, and where it
 * is, with the way to the next and previous, as a browser's find bar has.
 */
export function FindBar({ query, hits, at, pages, levels, onStep, onEdit, onClose }: FindBarProps) {
  const h = hits[at];
  if (!h) return null;
  const r = h.record;
  const pg = pages.find((p) => p.id === r.page);
  const lv = pg?.levels ?? levels;
  const mod = modKey();
  const where = [
    pages.length > 1 ? pg?.title : null,
    r.section && r.sectionTitle ? `${r.num ? `${r.num} · ` : ""}${plainHeading(r.sectionTitle)}` : null,
  ]
    .filter(Boolean)
    .join(" › ");
  return (
    <div className="dd-findbar" role="region" aria-label="Search results">
      <button type="button" className="dd-findbar-query" onClick={onEdit} title={`Change the search (${mod} F)`}>
        <SearchIcon size={14} />
        <span>{query}</span>
      </button>
      <span className="dd-findbar-count" aria-live="polite">
        {at + 1}
        <span aria-hidden="true">/</span>
        <span className="dd-sr"> of </span>
        {hits.length}
      </span>
      <span className="dd-findbar-where" title={where}>
        <span className="dd-findbar-where-text">{where || pg?.title}</span>
        {r.layer >= 0 && lv[r.layer] && <span className="dd-search-layer-tag">{lv[r.layer]}</span>}
      </span>
      <span className="dd-findbar-nav">
        <button
          type="button"
          className="dd-icon-btn"
          onClick={() => onStep(-1)}
          aria-label="Previous match"
          title="Previous match (Shift F3)"
          disabled={hits.length < 2}
        >
          <ChevronUp size={16} />
        </button>
        <button
          type="button"
          className="dd-icon-btn"
          onClick={() => onStep(1)}
          aria-label="Next match"
          title="Next match (F3)"
          disabled={hits.length < 2}
        >
          <ChevronDown size={16} />
        </button>
        <button type="button" className="dd-icon-btn" onClick={onClose} aria-label="Close" title="Close (Esc)">
          <Close size={14} />
        </button>
      </span>
    </div>
  );
}

/** The masthead's way in: a field-like button on wide screens. */
export function SearchButton({ onClick, compact }: { onClick: () => void; compact?: boolean }) {
  const mod = modKey();
  if (compact) {
    return (
      <button type="button" className="dd-icon-btn" onClick={onClick} aria-label="Search" title={`Search (${mod} F)`}>
        <SearchIcon size={18} />
      </button>
    );
  }
  return (
    // Named by its text ("Search"); the keys beside it are hidden from the name.
    <button type="button" className="dd-search-btn" onClick={onClick} aria-keyshortcuts="Control+F Meta+F">
      <SearchIcon size={14} />
      <span className="dd-search-btn-label">Search</span>
      <span className="dd-search-btn-keys" aria-hidden="true">
        <kbd>{mod}</kbd>
        <kbd>F</kbd>
      </span>
    </button>
  );
}

