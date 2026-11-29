import { expect, test, type Page } from "@playwright/test";
import { S, THEMES, openDemo, section, sectionSwitch, settledTop } from "./helpers";

// Screenshots of the demo in each theme, at the phone and desktop widths of
// the two projects, with reduced motion so nothing is caught mid-move.
//
// The baselines are a record of how it looks, not a verdict that it looks
// right: the themes' visual review (roadmap Phase 0) comes first. After a
// deliberate change: `bun run test:e2e:update visual`, then look at the new
// images before keeping them.

async function still(page: Page) {
  await page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== "running"));
}

for (const theme of THEMES) {
  test(`${theme}: the framework page's top`, async ({ page }) => {
    await openDemo(page, undefined, theme);
    await still(page);
    await expect(page).toHaveScreenshot(`${theme}-top.png`);
  });

  test(`${theme}: a section at its second level, with its terms`, async ({ page }) => {
    await openDemo(page, `#/framework/${S.layers}`, theme);
    await sectionSwitch(page, S.layers).getByRole("button", { name: "Explanation" }).click();
    await expect(section(page, S.layers)).toHaveAttribute("data-depth", "1");
    await settledTop(section(page, S.layers));
    await still(page);
    await expect(page).toHaveScreenshot(`${theme}-section.png`);
  });
}
