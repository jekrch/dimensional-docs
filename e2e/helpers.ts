import { expect, type Locator, type Page } from "@playwright/test";

/** The demo build's docs, as deployed under /dimensional-docs/ (page mode); the site's root is the landing page. */
export const DEMO = "http://localhost:4173/dimensional-docs/docs.html";
/** The host fixture in e2e/app (overlay, embedded, and page mode without the demo's chrome). */
export const HOSTS = "http://localhost:4174/";

/**
 * The stylesheet's themes by name, then the editor palettes (src/themes) by
 * family and side: `solarized` is SOLARIZED.light, `solarized-dark` its dark.
 */
export const THEMES = [
  "ember",
  "ember-light",
  "teal",
  "teal-dark",
  "cobalt",
  "cobalt-dark",
  "rfc",
  "rfc-dark",
  "draft",
  "draft-dark",
  "solarized",
  "solarized-dark",
  "catppuccin",
  "catppuccin-dark",
  "nord",
  "nord-dark",
] as const;
export type ThemeName = (typeof THEMES)[number];

/** The demo's switcher keeps its look in localStorage as a family and a mode. */
const DEMO_LOOK: Record<ThemeName, { family: string; mode: string }> = {
  ember: { family: "ember", mode: "dark" },
  "ember-light": { family: "ember", mode: "light" },
  teal: { family: "teal", mode: "light" },
  "teal-dark": { family: "teal", mode: "dark" },
  cobalt: { family: "cobalt", mode: "light" },
  "cobalt-dark": { family: "cobalt", mode: "dark" },
  rfc: { family: "rfc", mode: "light" },
  "rfc-dark": { family: "rfc", mode: "dark" },
  draft: { family: "draft", mode: "light" },
  "draft-dark": { family: "draft", mode: "dark" },
  solarized: { family: "solarized", mode: "light" },
  "solarized-dark": { family: "solarized", mode: "dark" },
  catppuccin: { family: "catppuccin", mode: "light" },
  "catppuccin-dark": { family: "catppuccin", mode: "dark" },
  nord: { family: "nord", mode: "light" },
  "nord-dark": { family: "nord", mode: "dark" },
};

/** Section ids on the demo's pages, from their headings. */
export const S = {
  layers: "each-section-holds-multiple-layers",
  keepPlace: "readers-switch-layers-and-keep-their-place",
  markdown: "write-pages-in-markdown-or-in-jsx",
  hosts: "a-document-runs-as-a-page-overlay-or-embed",
  themes: "themes-set-the-look-and-leave-the-motion-alone",
  missing: "a-few-pieces-are-still-missing",
  bloom: "a-bloom-filter-trades-certainty-for-space",
  sizing: "sizing-a-filter-takes-two-numbers",
} as const;

/** The demo's first page ("Start here") and the one most tests read (the reader, at #/framework). */
export const FIRST_TITLE = "Docs that read short and open deep";
export const FRAMEWORK = "#/framework";
export const FRAMEWORK_TITLE = "Pages that change depth and keep your place";
/** The pages either side of the framework page in the demo's order. */
export const BEFORE_FRAMEWORK = "Write one file that every reader can stop early";
export const AFTER_FRAMEWORK = "The Markdown form";

/**
 * Opens the demo at `hash` (`#/page/step`) in a theme, and waits for the page
 * to settle. By default, the framework page: the one with every layer, facet
 * and term the suites need.
 */
export async function openDemo(page: Page, hash = FRAMEWORK, theme: ThemeName = "ember") {
  const look = DEMO_LOOK[theme];
  await page.addInitScript(
    ([family, mode]) => {
      // Only on the first load, so a test can still change the look and reload.
      if (sessionStorage.getItem("e2e.seeded")) return;
      sessionStorage.setItem("e2e.seeded", "1");
      localStorage.setItem("dd-demo.family", family);
      localStorage.setItem("dd-demo.mode", mode);
    },
    [look.family, look.mode],
  );
  await page.goto(DEMO + hash);
  await settled(page);
}

/** Opens the host fixture with query `params` (host, theme, sidebar, keys, doc) and `hash`. */
export async function openHost(page: Page, params: Record<string, string>, hash = "") {
  await page.goto(`${HOSTS}?${new URLSearchParams(params)}${hash}`);
  // Attached, not visible: an overlay opened cold has already hidden the app.
  await page.locator("#app > *").first().waitFor({ state: "attached" });
}

/** The document is rendered and its fonts are in. */
export async function settled(page: Page) {
  // The title, not a section: the glossary has none.
  await page.locator(".dd-title").first().waitFor();
  // The demo's fonts come from Google Fonts; a slow fetch mustn't hang the
  // suite (the fallback fonts only shift text, which no test reads).
  await page.evaluate(() => Promise.race([document.fonts.ready.then(() => undefined), new Promise<void>((r) => setTimeout(r, 3000))]));
}

export function doc(page: Page): Locator {
  return page.locator(".dd-doc");
}

/** The page-wide depth switch under the title. */
export function pageSwitch(page: Page): Locator {
  return page.locator(".dd-meta-row .dd-depth");
}

export function section(page: Page, id: string): Locator {
  return page.locator(`section.dd-section[id="${id}"]`);
}

/** A section's own depth switch, beside its heading. */
export function sectionSwitch(page: Page, id: string): Locator {
  return section(page, id).locator(".dd-depth.is-compact");
}

export async function expectPressed(sw: Locator, level: string) {
  await expect(sw.getByRole("button", { name: level, exact: true })).toHaveAttribute("aria-pressed", "true");
}

/** The route in the address bar, as `{ page, step }`, from a hash route. */
export async function hashRouteOf(page: Page): Promise<{ page: string; step: string | null }> {
  const hash = new URL(page.url()).hash;
  const m = /^#\/([^/]*)(?:\/(.*))?$/.exec(hash);
  return m ? { page: m[1], step: m[2] ?? null } : { page: "", step: null };
}

/** Where `el`'s top sits in the viewport, in px. */
export async function topOf(el: Locator): Promise<number> {
  return el.evaluate((e) => e.getBoundingClientRect().top);
}

/**
 * Where `el`'s top sits once it has stopped moving (a reveal rising in, a
 * smooth scroll): two reads 150ms apart that agree. A reveal's tail moves
 * well over half a pixel in that time until it has landed.
 */
export async function settledTop(el: Locator, timeout = 5000): Promise<number> {
  const page = el.page();
  const until = Date.now() + timeout;
  let last = await topOf(el);
  for (;;) {
    await page.waitForTimeout(150);
    const now = await topOf(el);
    if (Math.abs(now - last) < 0.5) return now;
    if (Date.now() > until) throw new Error(`settledTop: still moving after ${timeout}ms (${last} → ${now})`);
    last = now;
  }
}

/**
 * Clicks where `el` is on screen now, as a pointer would. Playwright's own
 * click first scrolls the target into view, and while a reveal's transforms
 * are still running Chromium aims that scroll badly and moves the page;
 * a test of what stays still must not be the thing that moves it.
 */
export async function clickInPlace(el: Locator) {
  const box = await el.boundingBox();
  if (!box) throw new Error("clickInPlace: not on screen");
  await el.page().mouse.click(box.x + box.width / 2, box.y + box.height / 2);
}

/** The element that has focus, described for assertions. */
export async function focused(page: Page): Promise<{ tag: string; text: string; label: string | null; inDoc: boolean }> {
  return page.evaluate(() => {
    const a = document.activeElement as HTMLElement | null;
    return {
      tag: a?.tagName.toLowerCase() ?? "",
      text: (a?.textContent ?? "").trim().slice(0, 80),
      label: a?.getAttribute("aria-label") ?? null,
      inDoc: !!a?.closest(".dd-root"),
    };
  });
}

export function isPhone(page: Page): boolean {
  return (page.viewportSize()?.width ?? 1280) < 700;
}
