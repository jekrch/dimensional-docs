import { expect, test } from "@playwright/test";
import { HOSTS, S, section, sectionSwitch } from "./helpers";

// Server HTML, hydrated: e2e/app/ssr-entry.tsx renders the framework page in
// Node at build time with every layer (`allLayers`), and hydrate.tsx
// hydrates it. React reports a mismatch as a recoverable error or on the
// console; the page records both.

const URL = `${HOSTS}hydrate.html`;
type Report = { errors: string[]; hydrated: boolean; serverHtml: number };

test("the server's HTML carries the page and every layer, folded", async ({ request }) => {
  const html = await (await request.get(URL)).text();
  expect(html).toContain("Readers switch layers and keep their place");
  expect(html).toMatch(/data-folded="" data-level="Explanation"/);
  expect(html).toMatch(/data-folded="" data-level="Reference"/);
});

test("hydrates without a mismatch and works afterwards", async ({ page }) => {
  await page.goto(URL);
  const report = () => page.evaluate(() => (window as unknown as { __hydration: Report }).__hydration);
  await expect.poll(async () => (await report()).hydrated).toBe(true);
  const r = await report();
  expect(r.serverHtml).toBeGreaterThan(10_000);
  expect(r.errors).toEqual([]);

  // Folded layers are findable once the client has set hidden=until-found.
  const folded = section(page, S.keepPlace).locator(".dd-section-layer[data-folded]").first();
  await expect(folded).toHaveAttribute("hidden", "until-found");

  // And the document is live: a section's own switch opens its deepest layer.
  await sectionSwitch(page, S.keepPlace).getByRole("button", { name: "Reference" }).click();
  await expect(section(page, S.keepPlace)).toHaveAttribute("data-depth", "2");
});
