import { expect, test, type Page } from "@playwright/test";
import {
  AFTER_FRAMEWORK,
  BEFORE_FRAMEWORK,
  FIRST_TITLE,
  FRAMEWORK_TITLE,
  S,
  clickInPlace,
  expectPressed,
  focused,
  hashRouteOf,
  isPhone,
  openDemo,
  openHost,
  pageSwitch,
  section,
  sectionSwitch,
  settledTop,
  topOf,
} from "./helpers";

// Page mode, against the demo build: the document owns the window.

test.describe("depth", () => {
  test("opens with every section at the first level", async ({ page }) => {
    await openDemo(page);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(FRAMEWORK_TITLE);
    await expectPressed(pageSwitch(page), "Overview");
    await expect(page.locator("section.dd-section:not([data-depth='0'])")).toHaveCount(0);
  });

  test("the page switch sets every section, clamped to the layers it has", async ({ page }) => {
    await openDemo(page);
    await pageSwitch(page).getByRole("button", { name: "Reference" }).click();
    await expectPressed(pageSwitch(page), "Reference");
    await expect(section(page, S.layers)).toHaveAttribute("data-depth", "2");
    // Two layers only: it stops at its deepest.
    await expect(section(page, S.themes)).toHaveAttribute("data-depth", "1");
    await expect(section(page, S.missing)).toHaveAttribute("data-depth", "0");
    // Focus stays on the control that was pressed.
    expect((await focused(page)).text).toBe("Reference");
  });

  test("a section's own switch changes that section only and keeps its heading still", async ({ page }) => {
    await openDemo(page);
    const heading = section(page, S.keepPlace).locator(".dd-section-heading");
    await heading.scrollIntoViewIfNeeded();
    // With motion on, the section is still rising in from its reveal.
    const target = sectionSwitch(page, S.keepPlace).getByRole("button", { name: "Reference" });
    await settledTop(target);
    const before = await topOf(heading);
    await clickInPlace(target);

    await expect(section(page, S.keepPlace)).toHaveAttribute("data-depth", "2");
    await expect(section(page, S.layers)).toHaveAttribute("data-depth", "0");
    await expect(pageSwitch(page)).toHaveAttribute("data-mixed", "true");
    await expect(pageSwitch(page).locator("[aria-pressed='true']")).toHaveCount(0);
    expect(Math.abs((await topOf(heading)) - before)).toBeLessThanOrEqual(2);

    // After the swap, focus is still on the segment that was pressed, inside the section.
    const f = await focused(page);
    expect(f.text).toBe("Reference");
    await expect(sectionSwitch(page, S.keepPlace).getByRole("button", { name: "Reference" })).toBeFocused();
  });

  test("reading time follows the depth", async ({ page }) => {
    await openDemo(page);
    const meta = page.locator(".dd-meta");
    const minutes = async () => Number(/~(\d+) min/.exec((await meta.textContent()) ?? "")?.[1]);
    const shallow = await minutes();
    await pageSwitch(page).getByRole("button", { name: "Explanation" }).click();
    await expect.poll(minutes).toBeGreaterThan(shallow);
  });

  test("the page depth is remembered across a reload", async ({ page }) => {
    await openDemo(page);
    await pageSwitch(page).getByRole("button", { name: "Explanation" }).click();
    await page.reload();
    await expectPressed(pageSwitch(page), "Explanation");
    await expect(section(page, S.layers)).toHaveAttribute("data-depth", "1");
  });

  test("the end note reads it all at the deepest level", async ({ page }) => {
    await openDemo(page);
    await page.getByRole("button", { name: "Read it all at Reference" }).click();
    await expectPressed(pageSwitch(page), "Reference");
    await expect(page.locator(".dd-end-note")).toHaveCount(0);
  });
});

test.describe("keys", () => {
  test.skip(({ isMobile }) => isMobile, "keyboard shortcuts are for a keyboard");

  test("D steps every section through the levels and wraps", async ({ page }) => {
    await openDemo(page);
    const sw = pageSwitch(page);
    for (const level of ["Explanation", "Reference", "Overview"]) {
      await page.keyboard.press("d");
      await expectPressed(sw, level);
    }
    await page.keyboard.press("Shift+D");
    await expectPressed(sw, "Explanation");
  });

  test("D after a mix sets every section to the first level", async ({ page }) => {
    await openDemo(page);
    await sectionSwitch(page, S.layers).getByRole("button", { name: "Reference" }).click();
    await expect(pageSwitch(page)).toHaveAttribute("data-mixed", "true");
    await page.keyboard.press("d");
    await expectPressed(pageSwitch(page), "Overview");
    await expect(section(page, S.layers)).toHaveAttribute("data-depth", "0");
  });

  test("D keeps the reader at the section they were reading", async ({ page }) => {
    await openDemo(page, `#/framework/${S.hosts}`);
    const heading = section(page, S.hosts).locator(".dd-section-heading");
    await expect.poll(() => topOf(heading)).toBeLessThan(150);
    await page.keyboard.press("d");
    await expectPressed(pageSwitch(page), "Explanation");
    // Every section above it grew; the reader is still at it.
    const top = await topOf(heading);
    expect(top).toBeGreaterThan(-10);
    expect(top).toBeLessThan(200);
  });

  test("/ and g take focus to the reader's place in the rail", async ({ page }) => {
    await openDemo(page);
    await page.keyboard.press("/");
    await expect(page.locator(".dd-rail a[aria-current]")).toBeFocused();
    await page.locator(".dd-title").click();
    await page.keyboard.press("g");
    await expect(page.locator(".dd-rail a[aria-current]")).toBeFocused();
  });

  test("the arrow keys walk the pages", async ({ page }) => {
    await openDemo(page, "#/example");
    await page.keyboard.press("ArrowRight");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("GiST Indexes in Postgres");
    expect((await hashRouteOf(page)).page).toBe("gist");
    await page.keyboard.press("ArrowLeft");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Bloom Filters");
    await openDemo(page, "#/framework");
    await page.keyboard.press("ArrowLeft");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(BEFORE_FRAMEWORK);
  });

  test("shortcuts leave typing alone", async ({ page }) => {
    await openDemo(page, "#/example");
    const input = page.locator(".dd-doc input").first();
    await input.click();
    await page.keyboard.type("dg/");
    await expect(input).toHaveValue("dg/");
    await expectPressed(pageSwitch(page), "The idea");
  });
});

test.describe("pages and sections", () => {
  test("the rail switches pages and jumps to sections", async ({ page }) => {
    test.skip(isPhone(page), "the rail is a sheet on phones; see the contents sheet test");
    await openDemo(page);
    const rail = page.locator(".dd-rail");
    await rail.getByRole("link", { name: "Bloom filters", exact: true }).click();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Bloom Filters");
    await expect(rail.locator("a[aria-current='page']")).toHaveText(/Bloom filters/);

    await rail.getByRole("link", { name: /Sizing a filter/ }).click();
    await expect.poll(async () => (await hashRouteOf(page)).step).toBe(S.sizing);
    // With motion on, the jump is a smooth scroll.
    const top = await settledTop(section(page, S.sizing));
    expect(top).toBeGreaterThanOrEqual(0);
    expect(top).toBeLessThan(150);
    await expect(rail.locator("a[aria-current='step']")).toHaveText(/Sizing a filter/);
  });

  test("the previous and next cards switch pages", async ({ page }) => {
    await openDemo(page, "#/example");
    await page.locator(".dd-prevnext").getByRole("link", { name: /Next/ }).click();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("GiST Indexes in Postgres");
    await page.locator(".dd-prevnext").getByRole("link", { name: /Previous/ }).click();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Bloom Filters");
  });

  test("Back returns to the page before", async ({ page }) => {
    await openDemo(page);
    await page.locator(".dd-prevnext").getByRole("link", { name: /Next/ }).click();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(AFTER_FRAMEWORK);
    await page.goBack();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(FRAMEWORK_TITLE);
  });

  test("the address follows the section being read", async ({ page }) => {
    await openDemo(page);
    await section(page, S.markdown).locator(".dd-section-heading").evaluate((h) => {
      const scroller = h.closest(".dd-scroll") ?? document.scrollingElement!;
      scroller.scrollTop += h.getBoundingClientRect().top - 80;
    });
    await expect.poll(async () => (await hashRouteOf(page)).step).toBe(S.markdown);
  });

  test("the section link copies its address", async ({ page, context, browserName }) => {
    test.skip(browserName !== "chromium", "clipboard permissions");
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await openDemo(page);
    await section(page, S.layers).getByRole("link", { name: /Copy a link/ }).click();
    await expect(page.getByRole("status")).toHaveText("Link copied");
    const copied = await page.evaluate(() => navigator.clipboard.readText());
    expect(copied).toMatch(new RegExp(`#/framework/${S.layers}$`));
  });

  test("the phone's contents sheet lists the sections and jumps", async ({ page }) => {
    test.skip(!isPhone(page), "phones only");
    await openDemo(page);
    await page.getByRole("button", { name: "Contents", exact: true }).click();
    const sheet = page.getByRole("dialog", { name: "Contents" });
    await expect(sheet).toBeVisible();
    await sheet.getByRole("link", { name: /Themes set the look/ }).click();
    await expect(sheet).toHaveCount(0);
    await expect.poll(async () => (await hashRouteOf(page)).step).toBe(S.themes);
    await expect(page.locator(".dd-counter")).toHaveText(/^5\//);
  });

  test("the phone's contents sheet closes on Escape and on the scrim", async ({ page }) => {
    test.skip(!isPhone(page), "phones only");
    await openDemo(page);
    const menu = page.getByRole("button", { name: "Contents", exact: true });
    await menu.click();
    const sheet = page.getByRole("dialog", { name: "Contents" });
    await expect(sheet).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(sheet).toHaveCount(0);
    await expect(menu).toBeFocused();

    await menu.click();
    await expect(sheet).toBeVisible();
    await page.locator(".dd-sheet-scrim").click({ position: { x: 370, y: 400 } });
    await expect(sheet).toHaveCount(0);
  });
});

test.describe("deep links", () => {
  test("a page and step open at that section", async ({ page }) => {
    await openDemo(page, `#/framework/${S.keepPlace}`);
    await expect.poll(() => topOf(section(page, S.keepPlace))).toBeLessThan(150);
    expect(await topOf(section(page, S.keepPlace))).toBeGreaterThanOrEqual(0);
  });

  test("a page alone opens at its top", async ({ page }) => {
    await openDemo(page, "#/example");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Bloom Filters");
    expect(await page.evaluate(() => (document.querySelector(".dd-scroll") ?? document.scrollingElement!).scrollTop)).toBe(0);
  });

  test("a sources group is a step", async ({ page }) => {
    // The last thing on the page: it can't reach the top, but it's in view.
    await openDemo(page, "#/example/sources-papers");
    await expect(page.locator("#sources-papers")).toBeInViewport();
    expect((await hashRouteOf(page)).step).toBe("sources-papers");
  });

  test("an unknown page opens the first", async ({ page }) => {
    await openDemo(page, "#/no-such-page");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(FIRST_TITLE);
  });

  test("the glossary lists every term and goes to where each is introduced", async ({ page }) => {
    await openDemo(page, "#/glossary");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Glossary");
    // Every page's terms, once each; the demo keeps growing, so not an exact count.
    expect(await page.locator(".dd-glossary-entry").count()).toBeGreaterThan(20);
    await page.locator(".dd-glossary-entry", { hasText: "False positive" }).getByRole("button").click();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Bloom Filters");
    await expect.poll(async () => (await hashRouteOf(page)).step).toBe(S.bloom);
  });
});

test.describe("facets", () => {
  test("the code facet opens in the margin, expands, and Escape steps back out", async ({ page }) => {
    test.skip(isPhone(page), "a sheet on phones");
    await openDemo(page, `#/framework/${S.markdown}`);
    const button = section(page, S.markdown).getByRole("button", { name: "</> code" });
    await button.click();
    await expect(button).toHaveAttribute("aria-pressed", "true");
    const pane = page.locator(".dd-margin .dd-facet-pane");
    await expect(pane).toBeVisible();
    await expect(pane.locator(".dd-facet-section")).toHaveText(/Section 3/);

    await pane.getByRole("button", { name: "Expand" }).click();
    await expect(pane).toHaveClass(/is-expanded/);
    await page.keyboard.press("Escape");
    await expect(pane).not.toHaveClass(/is-expanded/);
    await page.keyboard.press("Escape");
    await expect(pane).toHaveCount(0);
    await expect(button).toHaveAttribute("aria-pressed", "false");
  });

  test("closing the facet pane returns focus to the button that opened it", async ({ page }) => {
    test.skip(isPhone(page), "a sheet on phones");
    await openDemo(page, `#/framework/${S.markdown}`);
    const button = section(page, S.markdown).getByRole("button", { name: "</> code" });
    await button.click();
    const pane = page.locator(".dd-margin .dd-facet-pane");
    await pane.getByRole("button", { name: "Close" }).click();
    await expect(pane).toHaveCount(0);
    await expect(button).toBeFocused();
  });

  test("the facet's section link goes back to its section", async ({ page }) => {
    test.skip(isPhone(page), "a sheet on phones");
    await openDemo(page, `#/framework/${S.markdown}`);
    await section(page, S.markdown).getByRole("button", { name: "</> code" }).click();
    await page.evaluate(() => (document.querySelector(".dd-scroll") ?? document.scrollingElement!).scrollTo(0, 0));
    await page.locator(".dd-facet-section").click();
    await expect.poll(() => topOf(section(page, S.markdown))).toBeLessThan(150);
  });

  test("a page switch closes the facet", async ({ page }) => {
    test.skip(isPhone(page), "a sheet on phones");
    await openDemo(page, `#/framework/${S.markdown}`);
    await section(page, S.markdown).getByRole("button", { name: "</> code" }).click();
    await expect(page.locator(".dd-facet-pane")).toBeVisible();
    await page.keyboard.press("ArrowRight");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(AFTER_FRAMEWORK);
    await expect(page.locator(".dd-facet-pane")).toHaveCount(0);
  });

  test("on a phone the facet is a sheet that closes and hands focus back", async ({ page }) => {
    test.skip(!isPhone(page), "phones only");
    await openDemo(page, `#/framework/${S.markdown}`);
    const button = section(page, S.markdown).getByRole("button", { name: "</> code" });
    await button.click();
    const sheet = page.locator(".dd-facet-sheet");
    await expect(sheet).toBeVisible();
    await expect(sheet).toHaveAttribute("role", "dialog");
    await sheet.getByRole("button", { name: "Close" }).click();
    await expect(sheet).toHaveCount(0);
    await expect(button).toBeFocused();

    await button.click();
    await expect(sheet).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(sheet).toHaveCount(0);
  });
});

test.describe("terms", () => {
  test("a term's first use is a definition with a sidenote", async ({ page }) => {
    test.skip(isPhone(page), "a toggle on phones");
    await openDemo(page, `#/framework/${S.layers}`);
    const s = section(page, S.layers);
    await expect(s.locator("dfn[data-term-define='layer-model']")).toBeVisible();
    const note = s.locator(".dd-sidenote", { hasText: "The names a document gives its layers" });
    await expect(note).toBeVisible();
    await expect(note).toHaveAttribute("role", "note");
  });

  test("a later use opens its meaning and leads back to where it's introduced", async ({ page }) => {
    // The demo never uses a term twice, so this runs on the fixture's terms page.
    await openHost(page, { host: "page" }, "#/terms/the-widget-is-used-again-here");
    const ref = section(page, "the-widget-is-used-again-here").locator(".dd-term-ref[data-term='widget']");
    const word = ref.locator(".dd-term-word");
    await word.click();
    await expect(word).toHaveAttribute("aria-expanded", "true");
    const pop = ref.getByRole("tooltip");
    await expect(pop).toBeVisible();
    await expect(pop).toContainText("does one job the same way every time");
    await pop.getByRole("button", { name: /Back to where it's introduced/ }).click();
    await expect(page.locator("[data-term-define='widget']")).toBeInViewport();
    await expect(word).toHaveAttribute("aria-expanded", "false");
  });

  test("on a phone the definition opens under its line and closes on Escape", async ({ page }) => {
    test.skip(!isPhone(page), "phones only");
    await openDemo(page, `#/framework/${S.layers}`);
    const s = section(page, S.layers);
    // The defined word itself is the control; there's no separate "?".
    const toggle = s.locator("dfn[data-term-define='layer-model'] [role='button']");
    await expect(s.locator(".dd-note-toggle")).toHaveCount(0);
    await toggle.click();
    await expect(toggle).toHaveAttribute("aria-expanded", "true");
    // The note itself is zero-width (it rides in the line); its card is what shows.
    const card = s.locator(".dd-inline-note[data-open] .dd-inline-note-card");
    await expect(card).toBeVisible();
    await expect(card).toContainText("The names a document gives its layers");
    await page.keyboard.press("Escape");
    await expect(toggle).toHaveAttribute("aria-expanded", "false");
    await expect(s.locator(".dd-inline-note[data-open]")).toHaveCount(0);
  });

  test("every term on the demo resolves", async ({ page }) => {
    for (const hash of ["#/framework", "#/example"]) {
      await openDemo(page, hash);
      await pageSwitch(page).getByRole("button").last().click();
      await expect(page.locator("[data-term-unknown]")).toHaveCount(0);
    }
  });
});

test.describe("a document inside a figure", () => {
  // Start here runs a small document, embedded, inside its second section,
  // folded to its headings until the reader opens it.
  const inner = (page: Page) => page.locator(".il-frame .dd-doc");
  const openInner = (page: Page) => page.getByRole("button", { name: "Open it in the reader" }).click();
  const outerSwitch = (page: Page) => page.locator(".dd-doc.is-page .dd-meta-row .dd-depth").first();

  test("D steps whichever document the reader is in", async ({ page }) => {
    test.skip(isPhone(page), "keyboard");
    await openDemo(page, "#/intro");
    await openInner(page);
    const doc = inner(page);
    await doc.locator("section.dd-section").first().waitFor();
    const count = page.locator(".il-count");
    const closed = await count.textContent();

    await doc.locator(".dd-title").click();
    await page.keyboard.press("d");
    await expectPressed(doc.locator(".dd-meta-row .dd-depth"), "Explanation");
    await expectPressed(outerSwitch(page), "Overview");
    await expect(count).not.toHaveText(closed!);

    await page.locator(".dd-doc.is-page .dd-title").first().click();
    await page.keyboard.press("d");
    await expectPressed(outerSwitch(page), "In depth");
  });

  test("the page's address and rail don't follow the sections inside it", async ({ page }) => {
    await openDemo(page, "#/intro");
    await openInner(page);
    const last = inner(page).locator("section.dd-section").last();
    await last.waitFor();
    await last.evaluate((el) => {
      const scroller = el.closest(".dd-doc.is-page")?.querySelector(".dd-scroll") ?? document.scrollingElement!;
      scroller.scrollTop += el.getBoundingClientRect().top - 80;
    });
    await page.waitForTimeout(500);
    expect((await hashRouteOf(page)).step).toBe("every-section-gives-the-short-version-first");
  });

  test("closing it folds it back and keeps the sections opened inside", async ({ page }) => {
    await openDemo(page, "#/intro");
    await openInner(page);
    const count = page.locator(".il-count");
    const closed = await count.textContent();
    await inner(page).locator(".dd-depth.is-compact").first().getByRole("button").last().click();
    await expect(count).not.toHaveText(closed!);
    const opened = await count.textContent();

    await page.getByRole("button", { name: "Close", exact: true }).click();
    await expect(inner(page)).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Open it in the reader" })).toBeFocused();

    await openInner(page);
    await expect(count).toHaveText(opened!);
  });
});
