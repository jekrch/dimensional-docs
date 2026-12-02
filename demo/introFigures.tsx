import { useEffect, useRef, useState } from "react";
import {
  DepthSwitch,
  DimDoc,
  blockWords,
  markdownPage,
  memoryRoute,
  memoryStore,
  useDocState,
  type FigureRegistry,
  type RailState,
} from "../src/index";
import { Segmented } from "./readingFigures";
// A real dimensional document, parsed at build time like the site's own pages,
// and its file as written.
import webhooks from "./live/webhooks.md?dimensional";
import webhooksSource from "./live/webhooks.md?raw";

/*
 * Figures for the Start here page. The first runs a small document in the
 * reader itself, embedded in the page, so its switches are the real ones.
 */

const fmt = (n: number) => Math.round(n).toLocaleString("en");
const words = (s: string) => (s.match(/\S+/g) ?? []).length;

// --- A document inside the page ----------------------------------------------------

const SECTIONS = webhooks.sections.map((s) => ({ id: s.id, heading: s.heading, words: s.layers.map((l) => blockWords(l)) }));
const BASE = words(webhooks.title) + blockWords(webhooks.intro?.layers[0] ?? []);
const WHOLE = BASE + SECTIONS.reduce((n, s) => n + s.words.reduce((a, b) => a + b, 0), 0);
const PAGE = markdownPage(webhooks, { id: "webhooks" });
/** The page's rail goes nowhere: the figure is too small for one. */
const NO_RAIL = (_: RailState) => {};

/*
 * It starts folded to a card that names the document and its sections, so the
 * page doesn't open on a second reader the height of a screen. Opening it
 * shows the real thing.
 */
export function IntroLive() {
  const [open, setOpen] = useDocState<boolean>("intro.live.open", false);
  const [view, setView] = useDocState<"page" | "file">("intro.live.view", "page");
  const card = useRef<HTMLDivElement>(null);
  /** The button to focus once the card has opened or closed. */
  const focusAfter = useRef<".il-open" | ".il-close" | null>(null);
  // Kept in the outer document, so the reader's choices survive the figure remounting.
  const [depths, setDepths] = useDocState<number[]>("intro.live.depths", SECTIONS.map(() => 0));
  const [route] = useState(() => memoryRoute({ page: "webhooks", step: null }));
  const [storage] = useState(memoryStore);
  const frame = useRef<HTMLDivElement>(null);
  const seen = useRef(depths);

  useEffect(() => {
    const el = frame.current;
    if (!el || !open || view !== "page") return;
    const read = () => {
      const next = SECTIONS.map((s) => Number(el.querySelector<HTMLElement>(`section.dd-section[id="${s.id}"]`)?.dataset.depth ?? 0));
      const was = seen.current;
      if (was.length === next.length && was.every((d, i) => d === next[i])) return;
      seen.current = next;
      setDepths(next);
    };
    read();
    const mo = new MutationObserver(read);
    mo.observe(el, { subtree: true, attributes: true, attributeFilter: ["data-depth"] });
    return () => mo.disconnect();
  }, [open, view, setDepths]);

  // Keyboard focus follows the toggle, and closing brings the card back into
  // view when the reader had scrolled past its top.
  useEffect(() => {
    const el = card.current;
    const to = focusAfter.current;
    focusAfter.current = null;
    if (!el || !to) return;
    el.querySelector<HTMLElement>(to)?.focus({ preventScroll: true });
    if (to === ".il-open" && el.getBoundingClientRect().top < 0) el.scrollIntoView({ block: "nearest" });
  }, [open]);

  const show = (as: "page" | "file") => {
    setView(as);
    focusAfter.current = ".il-close";
    setOpen(true);
  };
  const hide = () => {
    focusAfter.current = ".il-open";
    setOpen(false);
  };

  const shown = view === "file" ? WHOLE : BASE + SECTIONS.reduce((n, s, i) => n + (s.words[depths[i] ?? 0] ?? s.words[0]), 0);
  const opened = depths.filter((d) => d > 0).length;
  const says =
    view === "file"
      ? "The file itself: every layer of every section, in plain Markdown that folds on GitHub."
      : opened === 0
        ? "Every section at its first layer: the whole document in brief. Open one with the switch by its heading."
        : opened === SECTIONS.length
          ? "Every section opened. Each layer replaces the one before, so you still read one telling per section."
          : `${opened} section${opened > 1 ? "s" : ""} opened, the rest still short.`;

  if (!open) {
    return (
      <div ref={card} className="rw-card il-card il-folded">
        <p className="il-file">
          <code>webhooks.md</code>
          <span>
            {SECTIONS.length} sections · {fmt(BASE + SECTIONS.reduce((n, s) => n + s.words[0], 0))} words read closed, {fmt(WHOLE)} open
          </span>
        </p>
        <ol className="il-heads">
          {SECTIONS.map((s) => (
            <li key={s.id}>{s.heading}</li>
          ))}
        </ol>
        <div className="il-actions">
          <button type="button" className="il-open bloom-btn" onClick={() => show("page")}>
            Open it in the reader
          </button>
          <button type="button" className="il-ghost" onClick={() => show("file")}>
            See the Markdown
          </button>
        </div>
      </div>
    );
  }

  return (
    <div ref={card} className="rw-card il-card">
      <div className="il-top">
        <Segmented
          label="Show the document as"
          value={view}
          options={[
            { id: "page", name: "In the reader" },
            { id: "file", name: "As Markdown" },
          ]}
          onChange={setView}
        />
        <div className="il-meter" aria-hidden="true">
          <span style={{ width: `${(shown / WHOLE) * 100}%` }} />
        </div>
        <span className="il-count">
          {fmt(shown)} of {fmt(WHOLE)} words
        </span>
        <button type="button" className="il-close il-ghost" onClick={hide}>
          Close
        </button>
      </div>
      {view === "page" ? (
        <div ref={frame} className="il-frame">
          <DimDoc
            title="Webhook retries"
            levels={webhooks.levels}
            route={route}
            storage={storage}
            host={{ mode: "embedded", sidebar: NO_RAIL }}
            search={false}
            initialDepths={Object.fromEntries(SECTIONS.map((s, i) => [s.id, depths[i] ?? 0]))}
          >
            {PAGE}
          </DimDoc>
        </div>
      ) : (
        <pre className="il-source" tabIndex={0} aria-label="webhooks.md, as written">
          {webhooksSource}
        </pre>
      )}
      <p className="rw-readout il-says" aria-live="polite">
        {says}
      </p>
      <p className="rw-foot">A made-up service's webhook guide. Click into it and D steps its layers, as it does this page's.</p>
    </div>
  );
}

// --- One section, three kinds of document ----------------------------------------------

const KINDS = [
  {
    id: "procedure",
    name: "Runbook",
    heading: "Resend an event once its retries run out",
    layers: [
      ["Steps", "Open Deliveries and filter by Failed. Fix whatever the last attempt's response points to, then press Resend on each event. A resent event gets a fresh 24 hours of retries."],
      ["With reasons", "Fix the endpoint first: a resend to one that's still broken only starts another day of failures. Resend rather than replaying from your own logs, because the event keeps its id, and a handler that already processed it will skip it."],
      ["Troubleshooting", "Resend is greyed out: the endpoint was disabled, usually by a 410 answer, so enable it first. Resent events time out at once: the handler does its work before answering; store the event, answer 200, then work."],
    ],
  },
  {
    id: "decision",
    name: "Proposal",
    heading: "Retry for a day, doubling the gap each time",
    layers: [
      ["Decision", "Failed deliveries retry after gaps that double from 30 seconds up to six hours, and stop after 24 hours."],
      ["The case", "A fixed one-minute retry hammers a receiver all through an outage, and giving up after an hour drops events during ordinary maintenance. Doubling gaps retry fast after a blip and back off through a long outage, and a day covers one that starts at night and is fixed by morning."],
      ["Evidence", "Simulated against a year of receiver outages, the doubling schedule delivered every event from outages under 24 hours with twelve attempts at most. A one-hour limit lost events in two outages of every five."],
    ],
  },
  {
    id: "teach",
    name: "Lesson",
    heading: "Doubling gaps retry fast and back off slowly",
    layers: [
      ["The idea", "Each retry waits twice as long as the last, so a brief blip is retried within seconds and a long outage only a handful of times."],
      ["How it works", "From 30 seconds the gaps run 1, 2, 4 and 8 minutes and on. Ten doublings take the gap past six hours, where it's capped, so a day holds twelve retries."],
      ["Why it works", "Most failures are short, so the early retries catch them. A receiver that's down for hours sees few requests, and when it recovers it isn't met by a flood, because every sender has backed off. Jitter spreads out receivers that failed together."],
    ],
  },
] as const;

export function IntroModels() {
  const [kind, setKind] = useDocState<string>("intro.kind", "procedure");
  const [layer, setLayer] = useDocState<number>("intro.kindLayer", 0);
  const k = KINDS.find((x) => x.id === kind) ?? KINDS[0];
  return (
    <div className="rw-card im-card">
      <Segmented label="Kind of document" value={k.id} options={KINDS.map((x) => ({ id: x.id, name: x.name }))} onChange={setKind} />
      <div className="im-section">
        <p className="im-model">
          <code>layers: {k.id}</code>
        </p>
        {/* Every heading and text sits in the same cell, so switching never moves the page. */}
        <div className="im-stack im-heads">
          {KINDS.map((x) => (
            <p key={x.id} className="im-heading" data-on={x.id === k.id || undefined} aria-hidden={x.id !== k.id}>
              {x.heading}
            </p>
          ))}
        </div>
        <DepthSwitch
          compact
          label={`${k.name} layer`}
          levels={k.layers.map(([n]) => n)}
          pressed={layer}
          onChange={setLayer}
          hint={(l) => `Show ${l}`}
        />
        <div className="im-stack" aria-live="polite">
          {KINDS.flatMap((x) =>
            x.layers.map(([n, text], i) => (
              <p key={`${x.id}-${n}`} className="im-text" data-on={(x.id === k.id && i === layer) || undefined} aria-hidden={!(x.id === k.id && i === layer)}>
                {text}
              </p>
            )),
          )}
        </div>
      </div>
      <p className="rw-foot">One section of the made-up webhook guide, written as three kinds of document. The layer you pick stays picked when you switch kinds.</p>
    </div>
  );
}

export const INTRO_FIGURES: FigureRegistry = {
  "intro-live": IntroLive,
  "intro-models": IntroModels,
};
