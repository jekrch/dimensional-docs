// Build-time only (see the prerender plugin in vite.config.ts): the hydration
// page's markup, rendered in Node as a server would.
import { renderToString } from "react-dom/server";
import { SsrApp } from "./ssr-app";

export function render(): string {
  return renderToString(<SsrApp />);
}
