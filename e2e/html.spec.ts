import { mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { expect, test, type Page } from "@playwright/test";
import { buildHtml } from "../src/node/html";

// `dmdoc html` pages, opened from disk: the batching example with the demo's
// figures, built against the prebuilt runtime in dist/ (`bun run build`).

const root = resolve(fileURLToPath(import.meta.url), "../..");
const out = join(root, "test-results", "dmdoc-html");
let url = "";

test.beforeAll(async () => {
  const r = await buildHtml({
    file: join(root, "demo/content/examples/databases/batching.md"),
    repo: root,
    figures: join(root, "demo/figures.tsx"),
    framework: join(root, "src/index.ts"),
    css: [join(root, "demo/demo.css")],
    assets: join(root, "dist"),
  });
  expect(r.missingFigures).toEqual([]);
  mkdirSync(out, { recursive: true });
  const file = join(out, "batching.html");
  writeFileSync(file, r.html);
  url = pathToFileURL(file).href;
});

function watchErrors(page: Page) {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  return errors;
}

test("the page comes up as the reader, with its figures live and nothing logged", async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto(url);
  await expect(page.locator(".dd-root")).toBeVisible();
  await expect(page.locator(".dd-section")).toHaveCount(8);
  await expect(page.locator("figure[data-live]")).toHaveCount(3);
  expect(errors).toEqual([]);
});

test("a figure answers its controls", async ({ page, isMobile }) => {
  test.skip(isMobile, "the figure's controls are the same on a phone; once is enough");
  await page.goto(url);
  const fig = page.locator("figure[data-live]").first();
  await fig.scrollIntoViewIfNeeded();
  const before = await fig.innerText();
  await fig.getByRole("button", { name: "Commit once at the end" }).click();
  await expect.poll(() => fig.innerText()).not.toBe(before);
});

test("the page switch changes every section's layer", async ({ page, isMobile }) => {
  test.skip(isMobile, "the page switch sits in the phone's contents sheet");
  await page.goto(url);
  await page.locator(".dd-page-head .dd-depth").getByRole("button", { name: "Internals" }).click();
  await expect(page.locator(".dd-section").first().locator("[data-layer='2']")).toBeVisible();
});

test("without scripts, every layer reads under its name", async ({ browser }) => {
  const ctx = await browser.newContext({ javaScriptEnabled: false });
  const page = await ctx.newPage();
  await page.goto(url);
  await expect(page.locator(".dd-section")).toHaveCount(8);
  const folded = page.locator(".dd-section").first().locator(".dd-section-layer[data-folded]").first();
  await expect(folded).toBeVisible();
  await expect(folded).toHaveAttribute("data-level", "In practice");
  await ctx.close();
});

test("light or dark follows the page showing it, as an artifact's viewer sets it", async ({ page }) => {
  // The viewer's attribute is there before the page's scripts run.
  await page.addInitScript(() => {
    const set = () => !!document.documentElement && (document.documentElement.setAttribute("data-theme", "dark"), true);
    if (!set()) new MutationObserver((_, o) => set() && o.disconnect()).observe(document, { childList: true });
  });
  await page.emulateMedia({ colorScheme: "light" });
  await page.goto(url);
  const root = page.locator("#dd-page > .dd-root");
  await expect(root).toHaveAttribute("data-dd-theme", "cobalt-dark");
  await page.evaluate(() => document.documentElement.setAttribute("data-theme", "light"));
  await expect(root).toHaveAttribute("data-dd-theme", "cobalt");
});
