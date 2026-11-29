import { useCallback, useMemo, useRef, useState } from "react";
import type { SectionEntry } from "../context";

function sameEntries(a: SectionEntry[], b: SectionEntry[]): boolean {
  return (
    a.length === b.length &&
    a.every(
      (e, i) =>
        e.id === b[i].id &&
        e.el === b[i].el &&
        e.title === b[i].title &&
        e.short === b[i].short &&
        e.layers === b[i].layers &&
        e.words?.join() === b[i].words?.join(),
    )
  );
}

/**
 * The page's sections as they register (each `Section` on mount), in
 * document order, and their numbers among the titled ones.
 */
export function useSections() {
  const registry = useRef(new Map<string, SectionEntry>());
  const [entries, setEntries] = useState<SectionEntry[]>([]);
  const refresh = useCallback(() => {
    const list = [...registry.current.values()].sort((a, b) =>
      a.el.compareDocumentPosition(b.el) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1,
    );
    setEntries((prev) => (sameEntries(prev, list) ? prev : list));
  }, []);
  const register = useCallback(
    (e: SectionEntry) => {
      registry.current.set(e.id, e);
      refresh();
      return () => {
        if (registry.current.get(e.id) === e) {
          registry.current.delete(e.id);
          refresh();
        }
      };
    },
    [refresh],
  );
  const titled = useMemo(() => entries.filter((e) => e.title), [entries]);
  const sectionNumber = useCallback((id: string) => titled.findIndex((e) => e.id === id) + 1, [titled]);
  return { registry, entries, register, titled, sectionNumber };
}
