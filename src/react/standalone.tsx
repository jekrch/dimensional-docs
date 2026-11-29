import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import type { FigureRegistry } from "./context";
import { standalonePage, type StandalonePage } from "./standalonePage";

export type { StandalonePage } from "./standalonePage";

/**
 * Brings a saved page back to life in `el`: the page as a one-page
 * `DimDoc`, with the host's figures, at the layers and in the theme the
 * reader saved it with. What `el` held (the page's static copy, there for a
 * reader without scripts) goes in the same task, so nothing flashes.
 *
 * The page runtime the Vite plugin builds (`runtime` option) calls this with
 * the host's figure registry.
 */
export function mountPage(el: HTMLElement, data: StandalonePage, figures: FigureRegistry = {}) {
  const root = createRoot(el);
  el.replaceChildren();
  flushSync(() => root.render(standalonePage(data, figures)));
  return root;
}
