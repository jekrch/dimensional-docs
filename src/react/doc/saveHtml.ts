import { flushSync } from "react-dom";
import type { ColorMode } from "../../core/theme";
import type { DocStore } from "../context";
import { saveFile } from "../ExportMenu";
import { exportHtml, inlineDocImages, pageRuntime, storeSnapshot } from "../exportHtml";
import { sourceItemId, type DimDocProps, type PageProps } from "./types";

/**
 * Saves the page as one `.html` file: every layer rendered behind a veil
 * for a moment (`setExporting`), the page left to settle, then written out
 * as it looks, with the page runtime when the page can come up live.
 */
export async function saveAsHtml(o: {
  rootEl: HTMLElement;
  scroller: HTMLElement | null;
  overrides: Record<string, number>;
  pageId: string;
  page: PageProps;
  props: Pick<DimDocProps, "title" | "subtitle" | "levels" | "theme" | "colorModeSwitch" | "allLayers" | "search" | "exportMarkdown">;
  pageLevels: string[];
  pageDepth: number;
  absoluteHref: (p: string, s?: string | null) => string;
  colorMode: ColorMode;
  store: DocStore;
  setExporting: (v: boolean) => void;
}): Promise<void> {
  const { rootEl, scroller, overrides, pageId, page, props, pageLevels, pageDepth, absoluteHref, colorMode, store, setExporting } = o;
  const sc = scroller;
  const top = sc?.scrollTop ?? 0;
  const own: Record<string, number> = {};
  for (const [k, d] of Object.entries(overrides)) if (k.startsWith(`${pageId}:`)) own[k.slice(pageId.length + 1)] = d;
  flushSync(() => setExporting(true));
  try {
    const article = rootEl.querySelector<HTMLElement>("article.dd-prose");
    if (!article) return;
    await settle(article);
    const runtime = page.standalone ? await pageRuntime() : null;
    const html = await exportHtml({
      root: rootEl,
      article,
      masthead: rootEl.querySelector<HTMLElement>(":scope > .dd-masthead"),
      page: pageId,
      title: page.title === props.title ? page.title : `${page.title} · ${props.title}`,
      crumb: { title: props.title, subtitle: props.subtitle },
      levels: pageLevels,
      pageDepth,
      overrides: own,
      href: absoluteHref,
      sourceId: sourceItemId,
      runtime:
        runtime && page.standalone
          ? {
              code: runtime,
              data: {
                version: 1,
                id: pageId,
                title: props.title,
                subtitle: props.subtitle,
                label: page.label,
                levels: page.levels ?? props.levels,
                doc: await inlineDocImages(page.standalone(absoluteHref)),
                theme: props.theme,
                colorMode,
                colorModeSwitch: props.colorModeSwitch,
                allLayers: props.allLayers,
                search: props.search,
                exportMarkdown: props.exportMarkdown,
                depth: pageDepth,
                depths: own,
                store: storeSnapshot(store),
              },
            }
          : undefined,
    });
    saveFile(`${pageId}.html`, html, "text/html");
  } catch (e) {
    console.error("Saving the page as HTML failed.", e);
  } finally {
    flushSync(() => setExporting(false));
    if (sc) sc.scrollTop = top;
  }
}

/**
 * Waits for a page rendered for the export to settle: its fonts loaded, two
 * frames drawn, and its figures done changing (no change for a fifth of a
 * second, or two seconds at most).
 */
function settle(el: HTMLElement): Promise<void> {
  return new Promise((resolve) => {
    const frames = () => requestAnimationFrame(() => requestAnimationFrame(quiet));
    let timer = 0;
    const done = () => {
      mo.disconnect();
      window.clearTimeout(timer);
      window.clearTimeout(cap);
      resolve();
    };
    const mo = new MutationObserver(() => {
      window.clearTimeout(timer);
      timer = window.setTimeout(done, 200);
    });
    const cap = window.setTimeout(done, 2000);
    function quiet() {
      mo.observe(el, { subtree: true, childList: true, attributes: true, characterData: true });
      timer = window.setTimeout(done, 200);
    }
    void document.fonts.ready.then(frames, frames);
  });
}
