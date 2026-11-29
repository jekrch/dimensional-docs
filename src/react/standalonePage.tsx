import { createElement, useEffect, useState, useSyncExternalStore } from "react";
import { memoryRoute, memoryStore } from "../core/adapters";
import type { ColorMode, ThemeChoice } from "../core/theme";
import type { ParsedDoc } from "../model";
import type { FigureRegistry } from "./context";
import { DimDoc } from "./DimDoc";
import { markdownPage } from "./Markdown";

/**
 * One page saved as a web page that still works: what `DimDoc` writes into
 * the file for the page runtime (`mountPage`) to bring back. Plain data.
 */
export interface StandalonePage {
  version: 1;
  /** The page's id, as on the live site. */
  id: string;
  /** The document's (or collection's) name and subtitle, in the masthead. */
  title: string;
  subtitle?: string;
  /** The page's label, when it differs from its title. */
  label?: string;
  levels: string[];
  /**
   * The page's document, ready to show offline: links to other pages are
   * full addresses on the live site and images are data.
   */
  doc: ParsedDoc;
  theme?: ThemeChoice;
  colorMode?: ColorMode;
  colorModeSwitch?: boolean;
  allLayers?: boolean;
  search?: boolean;
  exportMarkdown?: boolean;
  /** The page switch's level, and the sections the reader set one by one. */
  depth: number;
  depths: Record<string, number>;
  /** The figures' shared state (`useDocState`), where it could be written down. */
  store: Record<string, unknown>;
  /**
   * Light or dark follows the `data-theme` (`"light"` or `"dark"`) the
   * page that shows this one sets on `<html>`, as a Claude artifact's
   * viewer does, until the reader picks a mode; the host changing it again
   * clears their pick. Without the attribute, the reader's colour scheme.
   */
  hostScheme?: boolean;
}

/** The element `mountPage` renders, also rendered on a server for a page's static copy. */
export function standalonePage(data: StandalonePage, figures: FigureRegistry = {}) {
  return createElement(data.hostScheme ? HostSchemePage : PageOf, { data, figures });
}

function PageOf({ data, figures, colorMode, onColorModeChange }: { data: StandalonePage; figures: FigureRegistry; colorMode?: ColorMode; onColorModeChange?: (m: ColorMode) => void }) {
  const [state] = useState(() => {
    const storage = memoryStore();
    storage.set("depth", { page: data.id, depth: data.depth });
    if (data.colorMode) storage.set("colorMode", data.colorMode);
    return { storage, page: markdownPage(data.doc, { id: data.id, label: data.label }), route: memoryRoute({ page: data.id, step: null }) };
  });
  return createElement(DimDoc, {
    title: data.title,
    subtitle: data.subtitle,
    levels: data.levels,
    route: state.route,
    storage: state.storage,
    theme: data.theme,
    colorMode,
    onColorModeChange,
    colorModeSwitch: data.colorModeSwitch,
    figures,
    allLayers: data.allLayers,
    search: data.search,
    exportMarkdown: data.exportMarkdown,
    initialDepths: data.depths,
    initialStore: data.store,
    children: state.page,
  });
}

/** `hostScheme`: the host's `data-theme` decides light or dark until the reader picks. */
function HostSchemePage({ data, figures }: { data: StandalonePage; figures: FigureRegistry }) {
  const host = useSyncExternalStore(subscribeHostScheme, hostScheme, () => null);
  const [own, setOwn] = useState<ColorMode | null>(null);
  // The host switching again overrides what the reader picked.
  useEffect(() => setOwn(null), [host]);
  return createElement(PageOf, { data, figures, colorMode: own ?? host ?? data.colorMode ?? "auto", onColorModeChange: setOwn });
}

function hostScheme(): "light" | "dark" | null {
  const t = document.documentElement.getAttribute("data-theme");
  return t === "light" || t === "dark" ? t : null;
}

function subscribeHostScheme(onChange: () => void) {
  const mo = new MutationObserver(onChange);
  mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  return () => mo.disconnect();
}
