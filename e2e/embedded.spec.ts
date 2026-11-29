import { expect, test, type Page } from "@playwright/test";
import { FRAMEWORK_TITLE, S, expectPressed, hashRouteOf, openHost, pageSwitch, section, topOf } from "./helpers";

// Embedded mode, in the host fixture: the document sits in a site's main
// column under a 56px sticky header, and the window scrolls.

const HEADER = 56;
const siteNav = (page: Page) => page.getByRole("navigation", { name: "Site navigation" });

test("sits inline in the host's column, without a masthead or pager", async ({ page }) => {
  await openHost(page, { host: "embedded" });
  await page.locator(".dd-section").first().waitFor();
  await expect(page.locator(".dd-doc.is-embedded")).toBeVisible();
  await expect(page.locator(".dd-masthead")).toHaveCount(0);
  await expect(page.locator(".dd-progress")).toHaveCount(0);
  await expect(page.locator(".dd-prevnext")).toHaveCount(0);
  // The host's own content is still above it.
  await expect(page.getByText("Text of the host site above the document.")).toBeVisible();
});

test("a deep link lands the section under the host's header", async ({ page }) => {
  await openHost(page, { host: "embedded" }, `#/framework/${S.keepPlace}`);
  const s = section(page, S.keepPlace);
  await expect.poll(() => topOf(s)).toBeLessThan(HEADER + 60);
  expect(await topOf(s)).toBeGreaterThanOrEqual(HEADER);
});

test.describe("rail handed to the host", () => {
  test.skip(({ isMobile }) => isMobile, "the site's sidebar is a desktop layout");

  test("the host's nav gets the pages and sections and moves the document", async ({ page }) => {
    await openHost(page, { host: "embedded", sidebar: "" });
    await page.locator(".dd-section").first().waitFor();
    // The document leaves its own rail out.
    await expect(page.locator(".dd-rail")).toHaveCount(0);
    const nav = siteNav(page);
    await expect(nav.getByRole("button", { name: "The framework" })).toHaveAttribute("aria-current", "page");

    await nav.getByRole("button", { name: /Readers switch layers/ }).click();
    const s = section(page, S.keepPlace);
    await expect.poll(() => topOf(s)).toBeLessThan(HEADER + 60);
    await expect(nav.getByRole("button", { name: /Readers switch layers/ })).toHaveAttribute("aria-current", "step");
    await expect.poll(async () => (await hashRouteOf(page)).step).toBe(S.keepPlace);

    await nav.getByRole("button", { name: "Example: Bloom filters" }).click();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Bloom Filters");
    await expect(nav.getByRole("button", { name: "Example: Bloom filters" })).toHaveAttribute("aria-current", "page");
  });
});

test.describe("keys", () => {
  test.skip(({ isMobile }) => isMobile, "keyboard");

  test("listen only once the reader is in the document", async ({ page }) => {
    await openHost(page, { host: "embedded" });
    await page.locator(".dd-section").first().waitFor();
    // Outside the document (on the host's own button): the host keeps its keys.
    await page.getByRole("button", { name: "A host button" }).focus();
    await page.keyboard.press("d");
    await expectPressed(pageSwitch(page), "Overview");

    await page.locator(".dd-title").click();
    await page.keyboard.press("d");
    await expectPressed(pageSwitch(page), "Explanation");

    // The arrows are the host's: embedded documents don't walk pages with them.
    await page.keyboard.press("ArrowRight");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(FRAMEWORK_TITLE);
  });

  test("with keys: window, listen everywhere", async ({ page }) => {
    await openHost(page, { host: "embedded", keys: "window" });
    await page.locator(".dd-section").first().waitFor();
    await page.getByRole("button", { name: "A host button" }).focus();
    await page.keyboard.press("d");
    await expectPressed(pageSwitch(page), "Explanation");
  });

  test("/ focuses the reader's place in the document's own rail", async ({ page }) => {
    await openHost(page, { host: "embedded" });
    await page.locator(".dd-section").first().waitFor();
    await page.locator(".dd-title").click();
    await page.keyboard.press("/");
    await expect(page.locator(".dd-rail a[aria-current]")).toBeFocused();
  });
});

test("a section switch keeps its heading still in the window", async ({ page }) => {
  await openHost(page, { host: "embedded" }, `#/framework/${S.keepPlace}`);
  const heading = section(page, S.keepPlace).locator(".dd-section-heading");
  await expect.poll(() => topOf(heading)).toBeLessThan(HEADER + 80);
  const before = await topOf(heading);
  await section(page, S.keepPlace).locator(".dd-depth.is-compact").getByRole("button", { name: "Reference" }).click();
  await expect(section(page, S.keepPlace)).toHaveAttribute("data-depth", "2");
  expect(Math.abs((await topOf(heading)) - before)).toBeLessThanOrEqual(2);
});
