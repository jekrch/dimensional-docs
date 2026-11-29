import { Children, isValidElement, useEffect, useLayoutEffect, useRef, useState } from "react";
import type { ReactElement, ReactNode } from "react";
import { flushSync } from "react-dom";
import { glide } from "../core/glide";
import { motionToken } from "../core/motion";
import { FoldedContext, SectionContext, useDoc, type Facet } from "./context";
import { DepthSwitch } from "./DepthSwitch";
import { HeadingText, plainHeading } from "./HeadingText";

/**
 * One layer of a section: the section told one way, standing on its own.
 * Layers are positional: a section's first `Layer` is the model's first
 * layer, the next its second, and so on.
 */
export function Layer({ children }: { children?: ReactNode }) {
  return <>{children}</>;
}

export interface SectionProps {
  id: string;
  /** A statement of ten words or fewer. Leave it out for an untitled intro. */
  title?: string;
  /** A shorter label for the rail. */
  short?: string;
  /** The code behind the section, opened beside it at any depth. */
  code?: { title: string; body: ReactNode; bare?: boolean } | null;
  /** Other things beside it, each with its own button. */
  facets?: Facet[];
  /** Words in each layer, when known, for the page's reading time. */
  words?: number[];
  /** Its `Layer`s, in the model's order. Anything else is a single layer. */
  children?: ReactNode;
}

/**
 * A section and every layer of it. It shows one layer at a time: the one
 * the page is set to, or the one the reader picked with the section's own
 * switch, clamped to the layers it has (R6). Switching here keeps the
 * heading where it was clicked and glides the box from its old height to
 * its new one.
 */
export function Section({ id, title = "", short, code, facets, words, children }: SectionProps) {
  const doc = useDoc();
  const items = Children.toArray(children);
  const layered = items.filter((c): c is ReactElement<{ children?: ReactNode }> => isValidElement(c) && c.type === Layer);
  const layers: ReactNode[] = layered.length ? layered.map((l) => l.props.children) : [children];
  const count = layers.length;
  const depth = Math.min(doc.requestedDepth(id), count - 1);

  const ref = useRef<HTMLElement>(null);
  const hold = useRef<{ top: number; height: number } | null>(null);
  // Which way the last switch went: opening rises in, folding only settles.
  const shown = useRef({ depth, dir: "open" as "open" | "fold" });
  if (shown.current.depth !== depth) shown.current = { depth, dir: depth > shown.current.depth ? "open" : "fold" };
  const endGlide = useRef<(() => void) | null>(null);

  const wordsKey = words?.join(",") ?? "";
  const { register } = doc;
  const all: Facet[] = [...(code ? [{ name: "code", title: code.title, body: code.body, bare: code.bare }] : []), ...(facets ?? [])];
  const facetsNow = useRef(all);
  facetsNow.current = all;
  useLayoutEffect(() => {
    if (!ref.current) return;
    return register({
      id,
      title,
      short,
      layers: count,
      words: wordsKey ? wordsKey.split(",").map(Number) : undefined,
      el: ref.current,
      facets: () => facetsNow.current,
    });
  }, [register, id, title, short, count, wordsKey]);

  // Every layer in the page (allLayers): the folded ones hidden until found.
  // React can't write `hidden="until-found"` (it takes `hidden` as a flag), so
  // it's set here, after each commit; before that, in the server's HTML, the
  // stylesheet keeps them out of sight. Declared before the glide below, so
  // it runs first: the glide has to measure the new layer shown and the old
  // one hidden, or it aims at the wrong height and lurches when it re-aims.
  // Saving the page as HTML: every layer open at once, for the export to copy.
  const exporting = !!doc.exporting;
  const everyLayer = (!!doc.allLayers || exporting) && count > 1;
  useLayoutEffect(() => {
    const el = ref.current;
    if (!everyLayer || !el) return;
    for (const layer of el.querySelectorAll<HTMLElement>(":scope > [data-layer]")) {
      if (layer.hasAttribute("data-folded")) layer.setAttribute("hidden", "until-found");
      else layer.removeAttribute("hidden");
    }
  }, [everyLayer, depth, count, exporting]);

  // A titled section's tools ride in the row its mark opens, at the right,
  // when they fit beside the mark (and, on a narrow column, the number); when
  // they don't, they drop under the heading. Measured from the tools' own
  // widths, which are the same in either place, so it never flips back and
  // forth. The room the mark takes is the stylesheet's --dd-tools-reserve.
  const [toolsBelow, setToolsBelow] = useState(false);
  const toolCount = all.length + (count > 1 ? 1 : 0);
  useLayoutEffect(() => {
    const el = ref.current;
    const tools = el?.querySelector<HTMLElement>(":scope > .dd-section-heading > .dd-section-tools");
    if (!el || !tools) return;
    const measure = () => {
      const kids = [...tools.children] as HTMLElement[];
      const gap = parseFloat(getComputedStyle(tools).columnGap) || 0;
      const need = kids.reduce((w, k) => w + k.getBoundingClientRect().width, 0) + gap * Math.max(0, kids.length - 1);
      const reserve = parseFloat(getComputedStyle(el).getPropertyValue("--dd-tools-reserve")) || 0;
      setToolsBelow(need > el.clientWidth - reserve);
    };
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [toolCount, title]);

  const switchTo = (d: number) => {
    const box = ref.current?.getBoundingClientRect();
    hold.current = box ? { top: box.top, height: box.height } : null;
    doc.setSectionDepth(id, d);
  };

  // After a switch of this section's own: hold the heading still, then
  // glide from the old height.
  useLayoutEffect(() => {
    const h = hold.current;
    const el = ref.current;
    if (!h || !el) return;
    hold.current = null;
    const scroller = doc.scroller;
    const delta = el.getBoundingClientRect().top - h.top;
    if (scroller && Math.abs(delta) > 1) scroller.scrollTop += delta;
    if (doc.reduced) return;
    endGlide.current?.();
    endGlide.current = glide(el, h.height, {
      scroller,
      minMs: motionToken(el, "glideMinMs"),
      maxMs: motionToken(el, "glideMaxMs"),
      ease: motionToken(el, "glideEase"),
    });
    // Only a change of depth glides.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [depth]);
  useEffect(() => () => endGlide.current?.(), []);

  // Find-in-page found something in a folded layer: open the section to it,
  // in this same event, so the browser scrolls to the match where it lands.
  const setDepth = useRef(doc.setSectionDepth);
  setDepth.current = doc.setSectionDepth;
  useEffect(() => {
    const el = ref.current;
    if (!everyLayer || !el) return;
    const onMatch = (e: Event) => {
      const layer = (e.target as HTMLElement).closest<HTMLElement>("[data-layer]");
      if (!layer || layer.parentElement !== el) return;
      flushSync(() => setDepth.current(id, Number(layer.dataset.layer)));
    };
    el.addEventListener("beforematch", onMatch);
    return () => el.removeEventListener("beforematch", onMatch);
  }, [everyLayer, id]);

  const swapped = doc.swapped.has(id);
  const n = doc.sectionNumber(id);
  const { levels } = doc;
  const sectionLevels = Array.from({ length: count }, (_, i) => levels[i] ?? `L${i + 1}`);

  const tools =
    all.length > 0 || count > 1 ? (
      <span className="dd-section-tools">
        {all.map((f) => (
          <button
            key={f.name}
            type="button"
            className="dd-facet-btn"
            data-facet={f.name}
            aria-pressed={doc.openFacet?.section === id && doc.openFacet.name === f.name}
            onClick={() => doc.toggleFacet(id, f)}
            title={f.name === "code" ? "See the code behind this section" : f.title}
          >
            {f.name === "code" ? "</> code" : f.name}
          </button>
        ))}
        {count > 1 && (
          <DepthSwitch
            compact
            levels={sectionLevels}
            pressed={depth}
            onChange={switchTo}
            label={title ? `Layer for “${plainHeading(title)}”` : "Layer for this section"}
            hint={(l) => `This section at ${l}`}
          />
        )}
      </span>
    ) : null;

  const bodyClass = `dd-section-body${swapped ? " is-swapped" : ""}`;
  const body = (
    <SectionContext.Provider value={id}>
      {everyLayer ? (
        // The same element for each layer whether shown or folded, so a
        // match find-in-page opened keeps its place; the class it gains
        // starts the swap's animation.
        layers.map((layer, i) => (
          <FoldedContext.Provider key={i} value={i !== depth && !exporting}>
            {i === depth ? (
              <div className={bodyClass} data-swap={shown.current.dir} data-layer={i}>
                {layer}
              </div>
            ) : exporting ? (
              <div className="dd-section-body" data-layer={i}>
                {layer}
              </div>
            ) : (
              <div className="dd-section-layer" data-layer={i} data-folded="" data-level={sectionLevels[i]}>
                {layer}
              </div>
            )}
          </FoldedContext.Provider>
        ))
      ) : (
        <div className={bodyClass} data-swap={shown.current.dir} key={depth}>
          {layers[depth]}
        </div>
      )}
    </SectionContext.Provider>
  );

  // Saving as HTML: each facet in the section, where the export can find it.
  const exportFacets =
    exporting && all.length > 0 ? (
      <div className="dd-x-facets">
        {all.map((f) => (
          <div key={f.name} className="dd-facet-pane dd-x-facet" data-x-facet={f.name} role="region" aria-label={f.title}>
            <div className="dd-facet-head">
              <div className="dd-facet-head-text">
                <p className="dd-label">{f.name === "code" ? "The code behind" : f.name}</p>
                <p className="dd-facet-title">{f.title}</p>
              </div>
            </div>
            <div className={`dd-facet-body${f.bare ? " is-bare" : ""}`}>{f.body}</div>
          </div>
        ))}
      </div>
    ) : null;

  return (
    <section
      ref={ref}
      id={id}
      data-step={title ? id : undefined}
      data-depth={depth}
      data-deepest={depth === count - 1 || undefined}
      data-tools={title && toolCount > 0 ? (toolsBelow ? "below" : "row") : undefined}
      className={`dd-section${title ? "" : " is-untitled"}`}
    >
      {title ? (
        <>
          <SectionMark />
          <h2 className="dd-section-heading">
            <span className="dd-section-num">{n > 0 ? n : "·"}</span>
            {/* The # rides at the end of the title's last line, so a long
                title never leaves it a line of its own. */}
            <span className="dd-section-title">
              <HeadingText text={title} />
              <a
                href={`#${id}`}
                className="dd-section-link"
                onClick={(e) => {
                  e.preventDefault();
                  doc.copyLink(id);
                }}
                aria-label={`Copy a link to “${plainHeading(title)}”`}
                title="Copy a link to this section"
              >
                #
              </a>
            </span>
            {tools}
          </h2>
          {exportFacets}
          {body}
        </>
      ) : (
        <>
          {tools && <div className="dd-section-bar">{tools}</div>}
          {exportFacets}
          {body}
        </>
      )}
    </section>
  );
}

/**
 * The mark over a section's heading: a background (`--dd-section-mark`), and
 * five stepped pieces a theme can fill instead (`--dd-section-mark-piece`),
 * which turn at the third level (`--dd-section-mark-turn`).
 */
function SectionMark() {
  return (
    <span className="dd-section-mark" aria-hidden="true">
      <i />
      <i />
      <i />
      <i />
      <i />
    </span>
  );
}
