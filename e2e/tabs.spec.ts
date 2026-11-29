import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { THEMES, clickInPlace, openDemo, pageSwitch } from "./helpers";

// Code tabs (`dd:tabs`), on the batching example, whose second layer holds
// six groups of Go, TypeScript and Java.

test.skip(({ isMobile }) => isMobile, "the page switch these open with sits in the phone's contents sheet");

async function openTabs(page: Page, theme: (typeof THEMES)[number] = "ember") {
  await openDemo(page, "#/batching", theme);
  await pageSwitch(page).getByRole("button", { name: "In practice" }).click();
  const groups = page.getByRole("tablist", { name: "Language" });
  await expect(groups).toHaveCount(6);
  return groups;
}

const chosen = (page: Page) => page.getByRole("tab", { selected: true }).allTextContents();

test("a language picked in one group is picked in all of them, and the group clicked stays put", async ({ page }) => {
  const groups = await openTabs(page);
  expect(new Set(await chosen(page))).toEqual(new Set(["Go"]));

  const third = groups.nth(2);
  await third.evaluate((el) => el.scrollIntoView({ block: "center" }));
  const before = (await third.boundingBox())!.y;
  await clickInPlace(third.getByRole("tab", { name: "Java" }));
  await expect.poll(() => chosen(page)).toEqual(Array(6).fill("Java"));
  expect(Math.abs((await third.boundingBox())!.y - before)).toBeLessThan(4);
  await expect(page.getByRole("tabpanel").nth(2)).toContainText("conn.setAutoCommit(false)");
});

test("arrow keys, Home and End move between the tabs, focus with them", async ({ page }) => {
  const groups = await openTabs(page);
  const first = groups.first();
  await first.getByRole("tab", { name: "Go" }).focus();
  await page.keyboard.press("ArrowRight");
  await expect(first.getByRole("tab", { name: "TypeScript" })).toBeFocused();
  await expect(first.getByRole("tab", { name: "TypeScript" })).toHaveAttribute("aria-selected", "true");
  await page.keyboard.press("End");
  await expect(first.getByRole("tab", { name: "Java" })).toBeFocused();
  await page.keyboard.press("ArrowRight");
  await expect(first.getByRole("tab", { name: "Go" })).toBeFocused();
  await page.keyboard.press("ArrowLeft");
  await expect(first.getByRole("tab", { name: "Java" })).toBeFocused();
  // Only the chosen tab is in the tab order.
  await expect(first.locator("[role=tab][tabindex='0']")).toHaveText("Java");
});

for (const theme of THEMES) {
  test(`${theme}: the tabs pass axe`, async ({ page, browserName }) => {
    test.skip(browserName !== "chromium", "axe runs on Chromium, where the contrast list was made");
    await openTabs(page, theme);
    const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).include(".dd-tabs-list").analyze();
    expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`)).toEqual([]);
  });
}
