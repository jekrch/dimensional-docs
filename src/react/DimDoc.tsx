import { useCallback, useContext, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { memoryStore } from "../core/adapters";
import { MOTION, prefersReducedMotion } from "../core/motion";
import { DocContext, HostLayerContext, createDocStore, type DocContextValue, type SectionEntry } from "./context";
import { DepthSwitch } from "./DepthSwitch";
import { FACET_EXIT_MS, FacetPane, FacetSheet } from "./FacetPane";
import { useBox, useMediaQuery, useOverlay, usePresence } from "./hooks";
import { ExportMenu } from "./ExportMenu";
import { ContentsSheet, Rail } from "./Rail";
import { ColorModeSwitch } from "./ColorModeSwitch";
import { FindBar, SearchDialog } from "./Search";
import { ThemeContext, withTheme } from "./theme";
import { Masthead } from "./doc/Masthead";
import { PageEnd, Sources } from "./doc/PageEnd";
import { collectPages } from "./doc/pages";
import { GLOSSARY_INDEX_AT, GlossaryList, NoScriptLayers, Scroll } from "./doc/parts";
import { saveAsHtml } from "./doc/saveHtml";
import { GLOSSARY_ID, WORDS_PER_MINUTE, type DimDocProps, type SlotState } from "./doc/types";
import { useColorMode } from "./doc/useColorMode";
import { useDepth, usePageSwitch } from "./doc/useDepth";
import { useDocKeys } from "./doc/useDocKeys";
import { useDocRoute } from "./doc/useDocRoute";
import { useDocSearch } from "./doc/useDocSearch";
import { useFacet } from "./doc/useFacet";
import { useJumps, useReadingPlace } from "./doc/useJumps";
import { useMoves } from "./doc/useMoves";
import { useOverlayHost } from "./doc/useOverlayHost";
import { useRailState } from "./doc/useRailState";
import { useScrolling } from "./doc/useScrolling";
import { useSections } from "./doc/useSections";
import { useCites, useTerms } from "./doc/useTerms";

export { DepthSwitch, type DepthSwitchProps } from "./DepthSwitch";
export { Page } from "./doc/pages";
export { sourceItemId } from "./doc/types";
export type {
  DimDocProps,
  EmbeddedHost,
  EndNoteState,
  Host,
  PageMarkdownOptions,
  PageProps,
  RailState,
  SlotState,
  SourceGroupDef,
} from "./doc/types";

/**
 * A dimensional document on a screen built for it: a page-wide depth
 * switch, a switch on every section, a rail that tracks the reader, term
 * popovers and sidenotes, facets in the margin, and motion that never loses
 * the reader's place when the depth changes.
 *
 * The state lives in hooks under doc/, called here in a fixed order (their
 * effects run in it): colour mode, route, sections, depth, facets,
 * scrolling, jumps and the reading place, moving around, the page switch,
 * terms, search, the overlay host, keys, the rail.
 */
export function DimDoc(props: DimDocProps) {
  const { route, host = { mode: "page" }, figures = {} } = props;
  const mode = host.mode;
  const embedded = host.mode === "embedded" ? host : null;
  /** The host's sticky chrome over the scroller's top, which jumps and sticky columns stop under. */
  const hostTop = embedded?.top ?? 0;
  const showRail = !embedded?.sidebar;
  const desktopMin = props.desktopMin ?? (embedded && !showRail ? 880 : 1100);
  const [fallbackStorage] = useState(memoryStore);
  const storage = props.storage ?? fallbackStorage;

  const { colorMode, theme, prefersDark, colorModeSwitch, changeColorMode } = useColorMode(props, storage);
  const [store] = useState(() => createDocStore(props.initialStore));

  const pages = useMemo(() => {
    const list = collectPages(props.children);
    if (props.glossary) list.push({ id: GLOSSARY_ID, title: props.glossary, label: props.glossary });
    return list;
  }, [props.children, props.glossary]);

  // --- Where we are ------------------------------------------------------------

  const { r, record, navigate } = useDocRoute(route);
  const open = mode !== "overlay" || r.page !== null;
  const lastPage = useRef(pages[0]?.id ?? "");
  const known = r.page !== null && pages.some((p) => p.id === r.page);
  const pageId = known ? r.page! : r.page === null && mode === "overlay" ? lastPage.current : (pages[0]?.id ?? "");
  lastPage.current = pageId;
  const page = pages.find((p) => p.id === pageId) ?? { id: "", title: "" };
  const pageIndex = pages.findIndex((p) => p.id === pageId);
  const levels = page.levels ?? props.levels;
  const ready = page.ready !== false;

  // Page and overlay modes fill the window, so its width decides the layout.
  // Embedded, the document sits in a column of the host's, and goes by its
  // own width instead.
  const [rootEl, setRootEl] = useState<HTMLDivElement | null>(null);
  const wideWindow = useMediaQuery(`(min-width: ${desktopMin}px)`);
  const box = useBox(embedded ? rootEl : null);
  const desktop = embedded ? (box?.width ?? 0) >= desktopMin : wideWindow;
  const [reduced] = useState(prefersReducedMotion);
  // Embedded, the document is part of the host's page, not a layer over it.
  const overlayId = useOverlay(open && !embedded, "dimensional");
  // A document rendered inside another (embedded in a figure) answers to that one's layer.
  const parentLayer = useContext(HostLayerContext);
  const layerId = embedded ? parentLayer : overlayId;
  const zIndex = host.mode === "overlay" ? (host.zIndex ?? 120) : 50;

  // --- Sections, depth, facets ---------------------------------------------------------

  const { registry, entries, register, titled, sectionNumber } = useSections();
  const depth = useDepth({ storage, pageId, initialDepths: props.initialDepths, entries, page, levels });
  const { overrides, setOverrides, exporting, setExporting, pageDepth, requestedDepth, pageLevels, switchable, pressed, spread, swappedHere, markSwapped } = depth;
  const { facet, setFacet, facetExpanded, setFacetExpanded, facetFind, toggleFacet, closeFacet } = useFacet({
    pageId,
    sectionNumber,
    sectionNoun: props.sectionNoun,
    rootEl,
  });

  // --- Scrolling and the reader's place --------------------------------------------------

  const { framed, chrome, ownScroller, setOwnScroller, scroller, scrollerBox, spy, sawLoading } = useScrolling({
    mode,
    embedded,
    desktop,
    rootEl,
    theme,
    pageId,
    ready,
    sectionCount: entries.length,
    hostTop,
    reduced,
    revealSelector: props.revealSelector,
  });
  const { positions, pending, pendingFind, findCurrent, painted } = useJumps({
    r,
    pageId,
    scroller,
    rootEl,
    ready,
    mode,
    desktop,
    chrome,
    hostTop,
    reduced,
    storage,
    registry,
    setFacet,
    setFacetExpanded,
    facetFind,
    sectionNoun: props.sectionNoun,
    sectionNumber,
  });
  const { finished } = useReadingPlace({ open, pending, spy, pageId, record, mode, ready, storage, positions });

  // --- Moving around ----------------------------------------------------------------------

  const { goTo, toast, copyLink, spyStep } = useMoves({ navigate, pageId, route, spy });
  const { setSectionDepth, setPageDepth } = usePageSwitch({
    storage,
    pageId,
    switchable,
    requestedDepth,
    setDepthAt: depth.setDepthAt,
    setOverrides,
    markSwapped,
    goTo,
    pending,
    spyStep,
  });

  // --- Terms, citations, search ----------------------------------------------------------

  const { allTerms, term } = useTerms(pages, props.terms, page);
  const { cites, cite } = useCites(page.sources);
  const { searchOn, searchOpen, setSearchOpen, find, searchPages, index, recentSearches, forgetSearch, openSearch, pickHit, stepFind, closeFind } =
    useDocSearch({
      search: props.search,
      pages,
      levels: props.levels,
      glossary: props.glossary,
      allTerms,
      storage,
      setOverrides,
      facetFind,
      pendingFind,
      findCurrent,
      navigate,
      pageId,
      rootEl,
      ready,
      overrides,
      pageDepth,
      facet,
      painted,
    });

  const ctx = useMemo<DocContextValue>(
    () => ({
      page: pageId,
      levels,
      desktop,
      reduced,
      scroller,
      requestedDepth,
      setSectionDepth,
      swapped: swappedHere,
      sectionNumber,
      register,
      openFacet: facet,
      toggleFacet,
      goTo,
      copyLink,
      term,
      cite,
      figures,
      store,
      allLayers: !!props.allLayers,
      exporting,
    }),
    [pageId, levels, desktop, reduced, scroller, requestedDepth, setSectionDepth, swappedHere, sectionNumber, register, facet, toggleFacet, goTo, copyLink, term, cite, figures, store, props.allLayers, exporting],
  );

  // --- Overlay mode, keys, rail -----------------------------------------------------------

  const { entered, landing, drag, close, slide, slideMs, onTouchStart, onTouchMove, onTouchEnd } = useOverlayHost({
    host,
    open,
    reduced,
    navigate,
    ownScroller,
  });

  const [contentsOpen, setContentsOpen] = useState(false);
  const [railFocus, setRailFocus] = useState(0);
  const openContents = useCallback(() => setContentsOpen(true), []);
  const focusRail = useCallback(() => setRailFocus((n) => n + 1), []);
  const prev = pageIndex > 0 ? pages[pageIndex - 1] : null;
  const next = pageIndex >= 0 && pageIndex < pages.length - 1 ? pages[pageIndex + 1] : null;
  useDocKeys({
    open,
    mode,
    overlayId,
    parentLayer,
    rootEl,
    keysWithin: !!embedded && embedded.keys !== "window",
    desktop,
    facet,
    facetExpanded,
    setFacetExpanded,
    closeFacet,
    find,
    closeFind,
    stepFind,
    searchOn,
    openSearch,
    close,
    prev,
    next,
    goTo,
    levelCount: pageLevels.length,
    pressed,
    setPageDepth,
    showRail,
    focusRail,
    openContents,
  });

  const { railPages, railSections, railSources, hrefFor } = useRailState({
    pages,
    titled,
    sources: page.sources,
    route,
    sidebar: embedded?.sidebar,
    pageId,
    step: spy.step,
    finished,
    goTo,
    onSearch: searchOn ? openSearch : undefined,
  });

  // --- Rendering -------------------------------------------------------------------------------------

  // Which way a page change goes: forward enters from the right, back from the left.
  const motion = useRef({ page: pageId, dir: 0 });
  if (motion.current.page !== pageId) {
    const at = (id: string) => pages.findIndex((p) => p.id === id);
    motion.current = { page: pageId, dir: at(pageId) >= at(motion.current.page) ? 1 : -1 };
  }

  // Reading time follows the depth each section is at.
  const depthOf = (e: SectionEntry) => Math.min(requestedDepth(e.id), e.layers - 1);
  const minutesAt = (depthOf: (e: SectionEntry) => number, pageAt: number): number | null => {
    if (entries.length && entries.every((e) => e.words)) {
      const words = entries.reduce((n, e) => n + (e.words![depthOf(e)] ?? 0), 0);
      return Math.max(1, Math.round(words / WORDS_PER_MINUTE));
    }
    if (page.minutes?.length) {
      const m = page.minutes;
      const at = (d: number) => m[Math.min(d, m.length - 1)];
      return Math.round(switchable.length ? switchable.reduce((n, e) => n + at(depthOf(e)), 0) / switchable.length : at(pageAt));
    }
    return null;
  };
  const minutes = minutesAt(depthOf, pageDepth);
  const folded = switchable.some((e) => depthOf(e) < e.layers - 1);
  const deepest = pageLevels.length - 1;

  const marginFacet = usePresence(desktop ? facet : null, FACET_EXIT_MS);
  const goToFacetSection = () => facet && goTo(pageId, facet.section);

  const isGlossary = pageId === GLOSSARY_ID && !!props.glossary;
  const canMarkdown = !!props.exportMarkdown && !!page.markdown;
  const canHtml = !!props.exportHtml && !!rootEl;
  const exportable = (canMarkdown || canHtml) && !isGlossary && page.ready !== false;
  const absoluteHref = (p: string, s?: string | null) => new URL(hrefFor(p, s ?? undefined), document.baseURI).href;
  const saveHtml = async () => {
    if (exporting || !rootEl) return;
    await saveAsHtml({ rootEl, scroller, overrides, pageId, page, props, pageLevels, pageDepth, absoluteHref, colorMode, store, setExporting });
  };
  const progress = mode === "embedded" ? null : (
    <div className="dd-progress" aria-hidden="true">
      <div style={{ transform: `scaleX(${spy.progress})` }} />
    </div>
  );
  const backButton =
    host.mode === "overlay" ? { label: host.backLabel ?? "Back", onClick: close } : mode === "page" ? props.back : undefined;
  const slotState: SlotState = { page: pageId, desktop, spy };
  // The run of pips counts only the pages in sequence (not an overview or a glossary).
  const sequence = pages.filter((p) => p.inSequence !== false);
  const seqIndex = sequence.findIndex((p) => p.id === pageId);
  // The gist at the first level; past it, the lede if the page has one. An
  // empty lede (null, false, "") is no lede: the gist stays rather than the
  // summary vanishing when the depth changes.
  const hasLede = page.lede != null && page.lede !== false && page.lede !== "";
  const lede = pageDepth > 0 && hasLede ? page.lede : (page.gist ?? page.lede);
  const sectionCount = titled.length;
  const stepIndex = spy.step ? Math.max(1, titled.findIndex((e) => e.id === spy.step) + 1 || sectionCount) : 1;

  const masthead =
    mode === "embedded" ? null : (
      <Masthead
        desktop={desktop}
        style={theme.masthead}
        backButton={backButton}
        title={props.title}
        subtitle={props.subtitle}
        pages={pages}
        page={page}
        pageId={pageId}
        hrefFor={hrefFor}
        goTo={goTo}
        searchOn={searchOn}
        openSearch={openSearch}
        colorModeSwitch={colorModeSwitch}
        colorModeInContents={showRail}
        colorMode={colorMode}
        prefersDark={prefersDark}
        changeColorMode={changeColorMode}
        sequence={sequence}
        seqIndex={seqIndex}
        sectionCount={sectionCount}
        stepIndex={stepIndex}
        sectionNoun={props.sectionNoun}
        openContents={openContents}
        progress={progress}
        slot={desktop ? props.slots?.masthead?.(slotState) : undefined}
      />
    );

  const article = (
    <article
      className="dd-prose"
      key={pageId}
      data-enter={motion.current.dir === 0 ? undefined : motion.current.dir > 0 ? "next" : "prev"}
    >
      <header className={`dd-page-head${pageLevels.length > 1 ? " has-switch" : ""}`}>
        {page.eyebrow && <p className="dd-eyebrow">{page.eyebrow}</p>}
        {/* Inside another document's page (a figure), that page has the h1. */}
        {embedded && parentLayer ? <p className="dd-title">{page.title}</p> : <h1 className="dd-title">{page.title}</h1>}
        {exporting && hasLede && page.gist ? (
          // Saving as HTML: the gist at the first level, the lede past it, chosen by the switch.
          <>
            <div className="dd-lede" data-x-on="0">
              {page.gist}
            </div>
            <div className="dd-lede" data-x-on={pageLevels.slice(1).map((_, i) => i + 1).join(" ")}>
              {page.lede}
            </div>
          </>
        ) : (
          lede && <div className="dd-lede">{lede}</div>
        )}
        <div className="dd-meta-row">
          <p className="dd-meta">
            {minutes !== null &&
              (exporting ? (
                // Saving as HTML: the reading time at each level, chosen by the switch.
                pageLevels.map((_, d) => (
                  <span key={d} data-x-on={d}>
                    ~{minutesAt((e) => Math.min(d, e.layers - 1), d)} min read
                  </span>
                ))
              ) : (
                <>~{minutes} min read</>
              ))}
            {page.buildsOn && page.buildsOn.length > 0 && (
              <>
                {minutes !== null && " · "}
                {"builds on "}
                {page.buildsOn.map((b, i) => {
                  const target = pages.find((p) => p.id === b);
                  return (
                    <span key={b}>
                      {i > 0 && ", "}
                      <a
                        className="dd-link"
                        href={hrefFor(b)}
                        onClick={(e) => {
                          e.preventDefault();
                          goTo(b);
                        }}
                      >
                        {target?.label ?? target?.title ?? b}
                      </a>
                    </span>
                  );
                })}
              </>
            )}
            {exportable && (
              <>
                {(minutes !== null || (page.buildsOn?.length ?? 0) > 0) && " · "}
                <ExportMenu
                  key={pageId}
                  levels={pageLevels}
                  pressed={pressed}
                  markdown={
                    canMarkdown
                      ? (depth) => page.markdown!({ depth: depth === "all" ? "all" : (id) => requestedDepth(id), href: absoluteHref })
                      : undefined
                  }
                  html={canHtml ? () => void saveHtml() : undefined}
                  file={pageId}
                />
              </>
            )}
          </p>
          {pageLevels.length > 1 && (
            <div className="dd-page-switch">
              <DepthSwitch levels={pageLevels} pressed={pressed} spread={spread} onChange={(d) => setPageDepth(d)} />
            </div>
          )}
        </div>
        {/* The divider ends the head, so the page's switch sits apart from
            the first section's, or the glossary's letter row does. */}
        {!(isGlossary && allTerms.length >= GLOSSARY_INDEX_AT) && <div className="dd-divider" aria-hidden="true" />}
      </header>

      <div
        className={`dd-body${sawLoading.current === pageId && ready ? " is-arriving" : ""}`}
        key={`${pageId}:${ready}`}
      >
        {isGlossary ? <GlossaryList terms={allTerms} pages={pages} goTo={goTo} /> : page.children}
      </div>

      {page.sources && page.sources.length > 0 && <Sources page={page} cites={cites} />}

      <PageEnd
        page={page}
        folded={folded}
        deepest={deepest}
        pageId={pageId}
        pageLevels={pageLevels}
        pressed={pressed}
        setPageDepth={setPageDepth}
        endNote={props.endNote}
        endOfPage={props.slots?.endOfPage}
        slotState={slotState}
        pager={mode !== "embedded" || !!embedded?.pager}
        pages={pages}
        prev={prev}
        next={next}
        hrefFor={hrefFor}
        goTo={goTo}
      />
    </article>
  );

  // Embedded: the host's sticky chrome stands in for the masthead in every
  // offset the stylesheet takes from it, and a scroller shorter than the
  // window bounds the sticky columns. The rail and margin narrow below 1300px
  // of the document's own width, as they do below 1300px of window.
  // Focusable, so a click in the document takes the keyboard shortcuts there.
  const embeddedStyle = embedded
    ? ({
        "--dd-mast-h": `${hostTop}px`,
        ...(scrollerBox ? { "--dd-view-h": `${scrollerBox.height}px` } : {}),
      } as React.CSSProperties)
    : undefined;
  const snug = !!embedded && !!box && box.width < 1300;

  const doc = (
    <div
      ref={setRootEl}
      className={`dd-root dd-doc is-${mode}${framed ? " is-framed" : ""}${snug ? " is-snug" : ""}`}
      tabIndex={embedded ? -1 : undefined}
      {...withTheme(theme.root, embeddedStyle)}
    >
      {props.allLayers && <NoScriptLayers />}
      {exporting && (
        <div className="dd-x-veil" role="status">
          Saving the page…
        </div>
      )}
      {masthead}
      {!desktop && props.slots?.belowMasthead?.(slotState)}
      <Scroll framed={framed} scrollerRef={setOwnScroller}>
        <div
          className={`dd-grid${desktop ? " is-desktop" : ""}${showRail ? "" : " no-rail"}${facet && desktop ? " has-facet" : ""}${desktop && marginFacet.item?.name === "code" ? " has-code-facet" : ""}`}
        >
          {desktop && showRail && (
            <aside className="dd-rail">
              <Rail
                key={railFocus}
                pages={railPages}
                page={pageId}
                sections={railSections}
                sources={railSources}
                step={spy.step}
                finished={finished}
                onGo={goTo}
                href={hrefFor}
                autoFocusCurrent={railFocus > 0}
                onSearch={searchOn && mode === "embedded" ? openSearch : undefined}
              />
            </aside>
          )}
          {article}
          {desktop && (
            <aside className="dd-margin">
              <div className="dd-margin-sticky">
                {props.slots?.marginTop?.(slotState)}
                {marginFacet.item && (
                  <FacetPane
                    facet={marginFacet.item}
                    leaving={marginFacet.leaving}
                    expanded={facetExpanded}
                    onExpand={setFacetExpanded}
                    onClose={closeFacet}
                    onGoToSection={goToFacetSection}
                  />
                )}
              </div>
            </aside>
          )}
        </div>
      </Scroll>
      {toast && (
        <p className="dd-toast" role="status">
          {toast}
        </p>
      )}
      {find && !searchOpen && (
        <FindBar
          query={find.query}
          hits={find.hits}
          at={find.at}
          pages={searchPages}
          levels={props.levels}
          onStep={stepFind}
          onEdit={openSearch}
          onClose={closeFind}
        />
      )}
    </div>
  );

  const sheets = (
    <>
      {props.slots?.layer?.(slotState)}
      {searchOpen && index && (
        <SearchDialog
          index={index}
          pages={searchPages}
          page={pageId}
          levels={levels}
          initialQuery={find?.query ?? ""}
          recent={recentSearches()}
          onForget={forgetSearch}
          zIndex={zIndex + 20}
          onPick={pickHit}
          onClose={() => setSearchOpen(false)}
        />
      )}
      {!desktop && facet && (
        <FacetSheet facet={facet} zIndex={zIndex + 10} onClose={closeFacet} onGoToSection={goToFacetSection} />
      )}
      {!desktop && contentsOpen && showRail && (
        <ContentsSheet
          zIndex={zIndex + 10}
          pages={railPages}
          page={pageId}
          sections={railSections}
          sources={railSources}
          step={spy.step}
          finished={finished}
          onGo={goTo}
          href={hrefFor}
          onClose={() => setContentsOpen(false)}
          colorSwitch={
            colorModeSwitch ? (
              <ColorModeSwitch dark={colorMode === "auto" ? prefersDark : colorMode === "dark"} onChange={changeColorMode} />
            ) : undefined
          }
          top={props.slots?.contentsTop?.(slotState)}
          foot={props.slots?.contents?.(slotState)}
        />
      )}
    </>
  );

  if (host.mode !== "overlay") {
    return (
      <DocContext.Provider value={ctx}>
        <ThemeContext.Provider value={theme}>
          <HostLayerContext.Provider value={layerId}>
            {doc}
            {sheets}
          </HostLayerContext.Provider>
        </ThemeContext.Provider>
      </DocContext.Provider>
    );
  }

  const dim = host.dim ?? MOTION.appDim;
  const width = typeof window === "undefined" ? 1000 : window.innerWidth;
  const sheetStyle: React.CSSProperties = reduced
    ? { opacity: entered ? 1 : 0, transition: `opacity ${MOTION.fadeMs}ms ease-out` }
    : {
        transform: drag !== null ? `translate3d(${drag}px,0,0)` : entered ? "translate3d(0,0,0)" : "translate3d(100%,0,0)",
        transition: drag !== null ? "none" : slide,
      };
  return createPortal(
    <DocContext.Provider value={ctx}>
      <ThemeContext.Provider value={theme}>
        <HostLayerContext.Provider value={layerId}>
          <div className="dd-root dd-layer" {...withTheme(theme.root, { zIndex })}>
            <div
              className="dd-scrim"
              aria-hidden="true"
              style={{
                opacity: entered ? (drag !== null ? dim * (1 - drag / width) : dim) : 0,
                transition: drag !== null ? "none" : `opacity ${reduced ? MOTION.fadeMs : slideMs}ms ease-out`,
              }}
            />
            <div
              className={`dd-sheet${landing && motion.current.dir === 0 ? " is-landing" : ""}`}
              role="dialog"
              aria-modal="true"
              aria-label={`${props.title}: ${page.title}`}
              tabIndex={-1}
              style={sheetStyle}
              onTouchStart={onTouchStart}
              onTouchMove={onTouchMove}
              onTouchEnd={onTouchEnd}
              onTouchCancel={onTouchEnd}
            >
              {doc}
            </div>
          </div>
          {sheets}
        </HostLayerContext.Provider>
      </ThemeContext.Provider>
    </DocContext.Provider>,
    document.body,
  );
}
