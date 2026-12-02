import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { appendFileSync, mkdirSync, readFileSync } from "node:fs";
import { S, THEMES, isPhone, openDemo, openHost, section, type ThemeName } from "./helpers";

// axe against WCAG 2.1 A and AA, in every theme and host mode, and with each
// layer the reader can open (facet, contents sheet, term popover).
//
// Contrast is a ratchet: known-contrast.json lists each theme's colour pairs
// that are below AA today (small muted text and accents, waiting on the
// themes' visual review). Those pass; any other pair fails. Fixing a pair
// means taking it off the list, so the list only shrinks.

const TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"];

// axe checks every node's contrast, and the deepest layer of the framework
// page (with its highlighted code) is a long page: give it room.
test.describe.configure({ timeout: 120_000 });

type Known = Record<ThemeName, string[]>;
const KNOWN: Known = JSON.parse(readFileSync(new URL("./known-contrast.json", import.meta.url), "utf8"));

/**
 * With A11Y_RECORD=1, every unknown contrast pair is also written to
 * test-results/contrast-pairs.jsonl, for reviewing (or, deliberately,
 * adding to the list).
 */
function record(theme: ThemeName, pair: string) {
  mkdirSync("test-results", { recursive: true });
  appendFileSync("test-results/contrast-pairs.jsonl", JSON.stringify({ theme, pair }) + "\n");
}

/**
 * Runs axe on the page (or `include`) in `theme`, and fails with a readable
 * list of what it found, leaving out the theme's known contrast pairs.
 */
async function audit(page: Page, theme: ThemeName, include?: string) {
  // Colours mid-transition (a pressed segment easing over) read as pairs
  // no theme has: wait until nothing is moving.
  await page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== "running"));
  let builder = new AxeBuilder({ page }).withTags(TAGS);
  if (include) builder = builder.include(include);
  const { violations } = await builder.analyze();
  const known = new Set(KNOWN[theme]);
  const found: string[] = [];
  for (const v of violations) {
    const nodes = v.nodes.filter((n) => {
      if (v.id !== "color-contrast") return true;
      const d = n.any[0]?.data as { fgColor?: string; bgColor?: string } | undefined;
      const pair = `${d?.fgColor} on ${d?.bgColor}`;
      if (known.has(pair)) return false;
      if (process.env.A11Y_RECORD) record(theme, pair);
      return true;
    });
    if (!nodes.length) continue;
    found.push(
      `${v.id} (${v.impact}): ${v.help}\n${nodes
        .map((n) => {
          const d = n.any[0]?.data as { fgColor?: string; bgColor?: string; contrastRatio?: number } | undefined;
          const pair = v.id === "color-contrast" ? ` [${theme}: "${d?.fgColor} on ${d?.bgColor}", ${d?.contrastRatio}:1]` : "";
          return `    ${n.target.join(" ")}${pair}`;
        })
        .join("\n")}`,
    );
  }
  expect(found, found.join("\n\n")).toEqual([]);
}

for (const theme of THEMES) {
  test(`demo, ${theme}: every layer of the framework page`, async ({ page }) => {
    await openDemo(page, undefined, theme);
    await audit(page, theme);
    // The deepest level brings tables, code and more terms.
    await page.locator(".dd-meta-row .dd-depth").getByRole("button").last().click();
    await audit(page, theme);
  });

  test(`demo, ${theme}: the example page with its live figure`, async ({ page }) => {
    await openDemo(page, "#/example", theme);
    await audit(page, theme);
  });

  test(`demo, ${theme}: the first page, with a document embedded in it`, async ({ page }) => {
    await openDemo(page, "#/intro", theme);
    // It starts folded to its headings.
    await page.locator(".il-folded").waitFor();
    await audit(page, theme);
    await page.getByRole("button", { name: "Open it in the reader" }).click();
    const inner = page.locator(".il-frame .dd-doc");
    await inner.locator("section.dd-section").first().waitFor();
    await audit(page, theme);
    // One of its sections opened, as a reader would.
    await inner.locator(".dd-depth.is-compact").first().getByRole("button").last().click();
    await audit(page, theme);
  });
}

test("demo: the glossary", async ({ page }) => {
  await openDemo(page, "#/glossary");
  await audit(page, "ember");
});

test("demo: the code facet open", async ({ page }) => {
  await openDemo(page, `#/framework/${S.markdown}`);
  await section(page, S.markdown).getByRole("button", { name: "</> code" }).click();
  await expect(page.locator(isPhone(page) ? ".dd-facet-sheet" : ".dd-facet-pane")).toBeVisible();
  await audit(page, "ember");
});

test("demo: the contents sheet open", async ({ page }) => {
  test.skip(!isPhone(page), "phones only");
  await openDemo(page);
  await page.getByRole("button", { name: "Contents", exact: true }).click();
  await expect(page.getByRole("dialog", { name: "Contents" })).toBeVisible();
  await audit(page, "ember");
});

test("fixture: a term's popover open", async ({ page }) => {
  await openHost(page, { host: "page" }, "#/terms/the-widget-is-used-again-here");
  const ref = page.locator(".dd-term-ref[data-term='widget']");
  await ref.locator(".dd-term-word").click();
  await expect(ref.getByRole("tooltip")).toBeVisible();
  await audit(page, "ember");
});

for (const theme of THEMES) {
  test(`overlay, ${theme}: open over the app`, async ({ page }) => {
    await openHost(page, { host: "overlay", doc: "framework", theme });
    await expect(page.getByRole("dialog", { name: /^Dimensional Docs: / })).toBeVisible();
    await audit(page, theme);
  });
}

test("embedded: inline, with its own rail", async ({ page }) => {
  await openHost(page, { host: "embedded" });
  await page.locator(".dd-section").first().waitFor();
  // The document, not the stand-in site around it.
  await audit(page, "ember", ".dd-doc");
});

test("embedded: rail handed to the host", async ({ page }) => {
  await openHost(page, { host: "embedded", sidebar: "" });
  await page.locator(".dd-section").first().waitFor();
  await audit(page, "ember", ".dd-doc");
});
