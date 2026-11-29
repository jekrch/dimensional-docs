/**
 * The page the hydration test serves: the framework page in page mode with
 * every layer shipped (`allLayers`), as a docs site would render it ahead of
 * time. The same component renders on the server (ssr-entry.tsx, at build)
 * and hydrates in the browser (hydrate.tsx), so the two must agree.
 */
import { useState } from "react";
import { DimDoc, markdownPage, memoryRoute, memoryStore, parseDimensional } from "../../src/index";
import { FIGURES } from "../../demo/figures";
import framework from "../../demo/content/framework.md?raw";
import example from "../../demo/content/examples/data-structures/example.md?raw";

const PAGES = [
  { id: "framework", label: "The framework", src: framework },
  { id: "example", label: "Example: Bloom filters", src: example },
];

export function SsrApp() {
  // One route and store per mount; on the server, one per render.
  const [route] = useState(() => memoryRoute({ page: "framework", step: null }));
  const [storage] = useState(memoryStore);
  const [pages] = useState(() => PAGES.map((p) => markdownPage(parseDimensional(p.src), { id: p.id, label: p.label })));
  return (
    <DimDoc title="Dimensional Docs" levels={["Overview", "Explanation", "Reference"]} route={route} storage={storage} figures={FIGURES} glossary="Glossary" allLayers>
      {pages}
    </DimDoc>
  );
}
