/**
 * The host fixture for the browser tests. `?host=` picks the mode:
 *
 * - `overlay`: a stand-in app with a button that opens the document over it
 *   (`?doc=<page>#<step>` is the route, so a deep link opens it cold).
 * - `embedded`: a stand-in site with a sticky header, the document inline in
 *   its main column, and the window scrolling. `&sidebar` hands the rail to
 *   the site's own nav; `&keys=window` listens for shortcuts everywhere.
 * - `page` (default): the document owning the window, as on the demo site.
 *
 * `?theme=` takes a built-in theme name (ember by default), or an editor
 * palette's family for its light side (`solarized`) and `-dark` for its dark.
 */
import { StrictMode, useEffect, useMemo, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  DimDoc,
  hashRoute,
  markdownPage,
  memoryStore,
  parseDimensional,
  queryRoute,
  type DimDocProps,
  type RailState,
} from "../../src/index";
import { PALETTES } from "../../src/themes";
import "../../src/styles/dimensional.css";
import "./fixture.css";
import { FIGURES } from "../../demo/figures";
import framework from "../../demo/content/framework.md?raw";
import example from "../../demo/content/examples/data-structures/example.md?raw";
import terms from "./terms.md?raw";

const params = new URLSearchParams(location.search);
const hostMode = params.get("host") ?? "page";
const themeName = params.get("theme") ?? "ember";
const palette = PALETTES[themeName.replace(/-dark$/, "") as keyof typeof PALETTES];
const theme = palette ? (themeName.endsWith("-dark") ? palette.dark : palette.light) : themeName;

const ORDER = [
  { id: "framework", label: "The framework", src: framework },
  { id: "example", label: "Example: Bloom filters", src: example },
  // The demo never uses a term twice; this page does, for the popover.
  { id: "terms", label: "Fixture: terms", src: terms },
];

function usePages() {
  return useMemo(() => ORDER.map((o) => markdownPage(parseDimensional(o.src), { id: o.id, label: o.label })), []);
}

const common: Omit<DimDocProps, "route"> = {
  title: "Dimensional Docs",
  levels: ["Overview", "Explanation", "Reference"],
  theme,
  figures: FIGURES,
  glossary: "Glossary",
};

function OverlayHost() {
  const route = useMemo(() => queryRoute("doc"), []);
  const storage = useMemo(memoryStore, []);
  const pages = usePages();
  const [mounted, setMounted] = useState(() => route.read().page !== null);
  // Opened by a link (the page loaded with ?doc): no slide, nothing to slide over.
  const cold = useRef(mounted);
  const appRef = useRef<HTMLDivElement>(null);
  useEffect(
    () =>
      route.subscribe(() => {
        if (route.read().page !== null) setMounted(true);
      }),
    [route],
  );
  return (
    <>
      <div ref={appRef} className="fx-app" data-testid="host-app">
        <header className="fx-app-bar">
          <span>Stand-in app</span>
          <button type="button" onClick={() => route.write({ page: "framework", step: null }, "push")}>
            Open the docs
          </button>
        </header>
        <main className="fx-app-body">
          <h1>Panels</h1>
          <p>The app the document slides over.</p>
        </main>
      </div>
      {mounted && (
        <DimDoc
          {...common}
          route={route}
          storage={storage}
          host={{
            mode: "overlay",
            appLayers: () => (appRef.current ? [appRef.current] : []),
            instant: cold.current,
            onExited: () => {
              cold.current = false;
              setMounted(false);
            },
          }}
        >
          {pages}
        </DimDoc>
      )}
    </>
  );
}

function EmbeddedHost() {
  const route = useMemo(hashRoute, []);
  const storage = useMemo(memoryStore, []);
  const pages = usePages();
  const handRail = params.has("sidebar");
  const keys = params.get("keys") === "window" ? "window" : "within";
  const [rail, setRail] = useState<RailState | null>(null);
  return (
    <div className="fx-site">
      <header className="fx-site-bar">Stand-in site</header>
      <div className="fx-site-body">
        {handRail && (
          <nav className="fx-site-nav" aria-label="Site navigation">
            {rail && (
              <ul>
                {rail.pages.map((p) => (
                  <li key={p.id}>
                    <button type="button" aria-current={p.id === rail.page ? "page" : undefined} onClick={() => rail.onGo(p.id)}>
                      {p.label}
                    </button>
                    {p.id === rail.page && (
                      <ul>
                        {rail.sections.map((s) => (
                          <li key={s.id}>
                            <button
                              type="button"
                              aria-current={s.id === rail.step ? "step" : undefined}
                              onClick={() => rail.onGo(p.id, s.id)}
                            >
                              {s.label}
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </nav>
        )}
        <main className="fx-site-main">
          <p className="fx-site-intro">
            Text of the host site above the document. <button type="button">A host button</button>
          </p>
          <DimDoc
            {...common}
            route={route}
            storage={storage}
            host={{ mode: "embedded", top: 56, sidebar: handRail ? setRail : undefined, keys }}
          >
            {pages}
          </DimDoc>
        </main>
      </div>
    </div>
  );
}

function PageHost() {
  const route = useMemo(hashRoute, []);
  const storage = useMemo(memoryStore, []);
  const pages = usePages();
  return (
    <DimDoc {...common} route={route} storage={storage}>
      {pages}
    </DimDoc>
  );
}

const Host = hostMode === "overlay" ? OverlayHost : hostMode === "embedded" ? EmbeddedHost : PageHost;
document.documentElement.dataset.host = hostMode;

createRoot(document.getElementById("app")!).render(
  <StrictMode>
    <Host />
  </StrictMode>,
);
