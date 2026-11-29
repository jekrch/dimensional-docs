/**
 * The page's static copy, rendered in Node: what `dmdoc html` writes inside
 * the page for a reader without scripts, a crawler, and the moment before
 * the runtime starts. It is the element the runtime mounts
 * (`standalonePage`), with every layer in the markup (`allLayers`) and every
 * figure at its fallback; the runtime replaces it in one task on load.
 *
 * Built with React and the framework inside (`dist/prerender.js`), read by
 * the CLI from beside itself, so the CLI keeps no dependencies.
 */
import { renderToString } from "react-dom/server";
import { standalonePage, type StandalonePage } from "../react/standalonePage";

export function renderPage(data: StandalonePage): string {
  return renderToString(standalonePage({ ...data, allLayers: true }));
}
