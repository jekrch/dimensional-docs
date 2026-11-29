import { expect, test, type Page } from "@playwright/test";
import { FRAMEWORK_TITLE, S, expectPressed, openHost, pageSwitch, section, topOf } from "./helpers";

// Overlay mode, in the host fixture: the document slides over a running app.

const sheet = (page: Page) => page.getByRole("dialog", { name: /^Dimensional Docs: / });
const app = (page: Page) => page.getByTestId("host-app");
const docParam = (page: Page) => new URL(page.url()).searchParams.get("doc");

async function openFromApp(page: Page) {
  await openHost(page, { host: "overlay" });
  await page.getByRole("button", { name: "Open the docs" }).click();
  await expect(sheet(page)).toBeVisible();
  await page.locator(".dd-section").first().waitFor();
}

test("opens over the app, which stands aside out of reach", async ({ page }) => {
  await openFromApp(page);
  expect(docParam(page)).toBe("framework");
  // The rest of the host's query is kept.
  expect(new URL(page.url()).searchParams.get("host")).toBe("overlay");
  await expect(app(page)).toHaveAttribute("aria-hidden", "true");
  expect(await app(page).evaluate((el) => (el as HTMLElement).inert)).toBe(true);
  // Once covered, the app stops painting.
  await expect(app(page)).toBeHidden();
  // Focus moves into the document.
  expect(await page.evaluate(() => !!document.activeElement?.closest(".dd-sheet"))).toBe(true);
});

test("Escape closes it, gives the app back, and returns focus to the opener", async ({ page }) => {
  await openFromApp(page);
  await page.keyboard.press("Escape");
  await expect(sheet(page)).toHaveCount(0);
  expect(docParam(page)).toBeNull();
  await expect(app(page)).toBeVisible();
  await expect(app(page)).not.toHaveAttribute("aria-hidden", "true");
  await expect(page.getByRole("button", { name: "Open the docs" })).toBeFocused();
});

test("the masthead's Back closes it", async ({ page }) => {
  test.skip(page.viewportSize()!.width < 700, "an icon button on phones; same handler");
  await openFromApp(page);
  await sheet(page).getByRole("button", { name: "Back" }).click();
  await expect(sheet(page)).toHaveCount(0);
});

test("the browser's Back closes it", async ({ page }) => {
  await openFromApp(page);
  await page.goBack();
  await expect(sheet(page)).toHaveCount(0);
  await expect(app(page)).toBeVisible();
});

test("a link opens it cold, at its page and step", async ({ page }) => {
  await openHost(page, { host: "overlay", doc: "example" }, `#${S.sizing}`);
  await expect(sheet(page)).toBeVisible();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Bloom Filters");
  await expect.poll(() => topOf(section(page, S.sizing))).toBeLessThan(150);
  expect(await topOf(section(page, S.sizing))).toBeGreaterThanOrEqual(0);
});

test("the keys work inside it, and reopening starts where it was left", async ({ page }) => {
  test.skip(page.viewportSize()!.width < 700, "keyboard");
  await openFromApp(page);
  await page.keyboard.press("d");
  await expectPressed(pageSwitch(page), "Explanation");
  await page.keyboard.press("ArrowRight");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Bloom Filters");
  expect(docParam(page)).toBe("example");

  await page.keyboard.press("Escape");
  await expect(sheet(page)).toHaveCount(0);
  await page.getByRole("button", { name: "Open the docs" }).click();
  await expect(sheet(page)).toBeVisible();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(FRAMEWORK_TITLE);
});

test("Escape closes a facet before the document", async ({ page }) => {
  test.skip(page.viewportSize()!.width < 700, "keyboard");
  await openHost(page, { host: "overlay", doc: "framework" }, `#${S.markdown}`);
  await section(page, S.markdown).getByRole("button", { name: "</> code" }).click();
  await expect(page.locator(".dd-facet-pane")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.locator(".dd-facet-pane")).toHaveCount(0);
  await expect(sheet(page)).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(sheet(page)).toHaveCount(0);
});
