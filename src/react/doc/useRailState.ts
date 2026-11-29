import { useCallback, useEffect, useMemo } from "react";
import type { RouteAdapter } from "../../core/adapters";
import type { SectionEntry } from "../context";
import { plainHeading } from "../HeadingText";
import type { RailItem, RailPage } from "../Rail";
import { GLOSSARY_ID, type EmbeddedHost, type PageProps } from "./types";

/**
 * What the rail lists (pages, this page's sections and sources) and how it
 * links. Embedded with `sidebar`, the same goes to the host's own nav
 * whenever it changes.
 */
export function useRailState(o: {
  pages: PageProps[];
  titled: SectionEntry[];
  sources: PageProps["sources"];
  route: RouteAdapter;
  sidebar: EmbeddedHost["sidebar"];
  pageId: string;
  step: string | null;
  finished: Set<string>;
  goTo: (page: string, step?: string | null) => void;
  onSearch?: () => void;
}) {
  const { pages, titled, sources, route, sidebar, pageId, step, finished, goTo, onSearch } = o;
  const railPages: RailPage[] = useMemo(
    () => pages.map((p) => ({ id: p.id, label: p.label ?? p.title, apart: p.apart ?? p.id === GLOSSARY_ID, group: p.group })),
    [pages],
  );
  const railSections: RailItem[] = useMemo(() => titled.map((e) => ({ id: e.id, label: e.short ?? e.title })), [titled]);
  const railSources: RailItem[] = useMemo(
    () => (sources ?? []).map((g) => ({ id: g.id, label: g.short ?? g.title, count: g.items.length })),
    [sources],
  );
  const hrefFor = useCallback((p: string, s?: string) => route.href({ page: p, step: s ?? null }), [route]);
  useEffect(() => {
    sidebar?.({
      pages: railPages,
      page: pageId,
      // The host renders labels as text: no backticks from inline code.
      sections: railSections.map((s) => ({ ...s, label: plainHeading(s.label) })),
      sources: railSources,
      step,
      finished,
      onGo: goTo,
      href: hrefFor,
      onSearch,
    });
  }, [sidebar, railPages, pageId, railSections, railSources, step, finished, goTo, hrefFor, onSearch]);
  return { railPages, railSections, railSources, hrefFor };
}
