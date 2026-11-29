import { useCallback, useLayoutEffect, useMemo, useState, type MutableRefObject } from "react";
import type { StorageAdapter } from "../../core/adapters";
import type { SectionEntry } from "../context";
import type { PageProps } from "./types";

/**
 * The depth each section is set to: the page's setting, which belongs to
 * the page it was made on (every page opens at the first level, and a
 * reload of the same page keeps the reader's choice), and each section's
 * own choice, which lasts while the reader stays on the page.
 */
export function useDepth(opts: {
  storage: StorageAdapter;
  pageId: string;
  initialDepths?: Record<string, number>;
  entries: SectionEntry[];
  page: Pick<PageProps, "ready">;
  levels: string[];
}) {
  const { storage, pageId, entries, page, levels } = opts;
  const [depthAt, setDepthAt] = useState(() => {
    const s = storage.get<{ page?: unknown; depth?: unknown } | null>("depth", null);
    const d = s && typeof s === "object" && s.page === pageId ? s.depth : 0;
    return { page: pageId, depth: typeof d === "number" && Number.isInteger(d) && d >= 0 ? d : 0 };
  });
  const [overrides, setOverrides] = useState<Record<string, number>>(() =>
    Object.fromEntries(Object.entries(opts.initialDepths ?? {}).map(([s, d]) => [`${pageId}:${s}`, d])),
  );
  // Saving the page as HTML: every layer open behind a veil, for a moment.
  const [exporting, setExporting] = useState(false);
  if (depthAt.page !== pageId) {
    setDepthAt({ page: pageId, depth: 0 });
    // Leaving a page forgets its sections' choices. Only a search hit, set
    // on its way to the new page, is kept.
    setOverrides((o) => Object.fromEntries(Object.entries(o).filter(([k]) => k.startsWith(`${pageId}:`))));
  }
  const pageDepth = depthAt.page === pageId ? depthAt.depth : 0;
  const requestedDepth = useCallback(
    (section: string) => overrides[`${pageId}:${section}`] ?? pageDepth,
    [overrides, pageId, pageDepth],
  );
  // Before the sections are in (a page still loading, or the server's render,
  // where nothing registers), the switch offers every level the document
  // names. Once the page's content has committed and no section registered
  // (a glossary, an index), there's nothing to switch and it goes. This
  // layout effect runs after the sections' own, so it never hides the switch
  // on a page whose sections are still on their way in, and it lands before
  // the first paint.
  const contentAt = `${pageId}:${page.ready !== false}`;
  const [settledAt, setSettledAt] = useState<string | null>(null);
  useLayoutEffect(() => setSettledAt(contentAt), [contentAt]);
  const maxLayers = entries.length
    ? Math.max(1, ...entries.map((e) => e.layers))
    : settledAt === contentAt && page.ready !== false
      ? 1
      : levels.length;
  const pageLevels = levels.slice(0, maxLayers);
  const switchable = entries.filter((e) => e.layers > 1);
  const asked = new Set(switchable.map((e) => requestedDepth(e.id)));
  /** The page switch's pressed level, or -1 when sections have been mixed by hand. */
  const pressed = asked.size > 1 ? -1 : Math.min(asked.size ? [...asked][0] : pageDepth, pageLevels.length - 1);
  /** When mixed, the shallowest and deepest levels the sections are at. */
  const top = pageLevels.length - 1;
  const spread: readonly [number, number] | undefined =
    pressed < 0 ? [Math.min(...asked, top), Math.min(Math.max(...asked), top)] : undefined;

  // Sections switched by hand on this page, whose new content fades in.
  const [swapped, setSwapped] = useState<{ page: string; ids: ReadonlySet<string> }>({ page: pageId, ids: new Set() });
  const swappedHere = useMemo(() => (swapped.page === pageId ? swapped.ids : new Set<string>()), [swapped, pageId]);
  const markSwapped = useCallback(
    (ids: string[]) =>
      setSwapped((cur) => ({ page: pageId, ids: new Set([...(cur.page === pageId ? cur.ids : []), ...ids]) })),
    [pageId],
  );
  return {
    setDepthAt,
    overrides,
    setOverrides,
    exporting,
    setExporting,
    pageDepth,
    requestedDepth,
    pageLevels,
    switchable,
    pressed,
    spread,
    swappedHere,
    markSwapped,
  };
}

/**
 * A section's own switch, and the page switch: every section to one depth,
 * keeping the reader at `step` (default: where they are). The page switch
 * changes every section at once, so its jump is instant and held while
 * figures settle (`pending` with `keep`).
 */
export function usePageSwitch(opts: {
  storage: StorageAdapter;
  pageId: string;
  switchable: SectionEntry[];
  requestedDepth: (section: string) => number;
  setDepthAt: (v: { page: string; depth: number }) => void;
  setOverrides: (v: Record<string, number> | ((o: Record<string, number>) => Record<string, number>)) => void;
  markSwapped: (ids: string[]) => void;
  goTo: (page: string, step?: string | null) => void;
  pending: MutableRefObject<{ page: string; step: string | null; keep?: boolean } | null>;
  spyStep: MutableRefObject<string | null>;
}) {
  const { storage, pageId, switchable, requestedDepth, setDepthAt, setOverrides, markSwapped, goTo, pending, spyStep } = opts;
  const setSectionDepth = useCallback(
    (section: string, depth: number) => {
      setOverrides((o) => ({ ...o, [`${pageId}:${section}`]: depth }));
      markSwapped([section]);
    },
    [pageId, markSwapped, setOverrides],
  );

  /** The page switch: every section to one depth, keeping the reader at `step` (default: where they are). */
  const setPageDepth = useCallback(
    (depth: number, step?: string | null) => {
      storage.set("depth", { page: pageId, depth });
      const changing = switchable
        .filter((e) => Math.min(requestedDepth(e.id), e.layers - 1) !== Math.min(depth, e.layers - 1))
        .map((e) => e.id);
      setDepthAt({ page: pageId, depth });
      setOverrides({});
      if (changing.length === 0) {
        if (step) goTo(pageId, step);
        return;
      }
      pending.current = { page: pageId, step: step === undefined ? spyStep.current : step, keep: true };
      markSwapped(changing);
    },
    [storage, switchable, requestedDepth, pageId, goTo, markSwapped, setDepthAt, setOverrides, pending, spyStep],
  );
  return { setSectionDepth, setPageDepth };
}
