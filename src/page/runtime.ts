/**
 * The prebuilt page runtime `dmdoc html` writes into a page: React, React
 * DOM and the whole framework in one classic script that sets
 * `DimensionalRuntime`. It is the Vite plugin's runtime without the host's
 * figures, which come in a second script built on their own
 * (`dmdoc html --figures`) and registered with `addFigures`.
 *
 * So that a figure and the page share one React and one framework (a
 * figure's `useDocState` must reach the page's documents), the runtime hands
 * out the modules it holds; the figures' build maps its imports of `react`,
 * `react/jsx-runtime`, `react-dom`, `@jekrch/dimensional-docs` and its
 * `/core` and `/figures` subpaths onto them.
 */
import * as React from "react";
import * as ReactDOM from "react-dom";
import * as ReactDOMClient from "react-dom/client";
import * as jsxRuntime from "react/jsx-runtime";
import * as core from "../core/index";
import * as dd from "../index";
import * as kit from "../figures/index";
import type { FigureRegistry } from "../react/context";
import type { StandalonePage } from "../react/standalone";

const figures: FigureRegistry = {};

/** Registers figures by name; a later script's figure replaces an earlier one of the same name. */
export function addFigures(registry: FigureRegistry | null | undefined): void {
  if (registry) Object.assign(figures, registry);
}

/** Brings the page in `el` to life, with every figure registered so far. */
export function mount(el: HTMLElement, data: StandalonePage) {
  return dd.mountPage(el, data, figures);
}

export { core, dd, kit as figures, jsxRuntime, React, ReactDOM, ReactDOMClient };
