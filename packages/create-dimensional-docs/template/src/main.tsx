/// <reference types="@jekrch/dimensional-docs/client" />
import { StrictMode, useMemo, useState } from "react";
import { createRoot } from "react-dom/client";
import { COBALT, DimDoc, hashRoute, localStore, markdownCollection, type ColorMode } from "@jekrch/dimensional-docs";
import "@jekrch/dimensional-docs/styles.css";
import "./site.css";
// Every page in the manifest, parsed at build time by the Vite plugin.
import docs from "../docs/collection.json?dimensional";

function App() {
  const route = useMemo(() => hashRoute(), []);
  const storage = useMemo(() => localStore("{{name}}"), []);
  const collection = useMemo(() => markdownCollection(docs), []);
  const [mode, setMode] = useState<ColorMode>("auto");
  return (
    <DimDoc
      {...collection}
      route={route}
      storage={storage}
      theme={COBALT}
      colorMode={mode}
      onColorModeChange={setMode}
      colorModeSwitch
      // Every layer in the page's HTML, folded, so find-in-page reaches it.
      allLayers
      exportMarkdown
    />
  );
}

createRoot(document.getElementById("app")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
