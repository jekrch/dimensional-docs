import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { useDocState, type FigureRegistry } from "../src/index";
import { BloomFilter } from "./bloom";
import { createGin, cleanup, encode, insert as ginInsert, likeOps, search as ginSearch, textOps, trigrams, words } from "./gin";
import { boxOps, createTree, insert, nearest, search, type Box, type Page } from "./gist";
import { FluxDepends, FluxPolicy, FluxReconcile } from "./fluxFigures";
import { RwSkillSteps, RwVersions } from "./readingFigures";
import { FID_FIGURES } from "./fidFigures";
import { OIDC_FIGURES } from "./oidcFigures";
import { RSA_FIGURES } from "./rsaFigures";
import { BATCH_FIGURES } from "./batchingFigures";
import { INTRO_FIGURES } from "./introFigures";
import { CODE_REVIEW_FIGURES } from "./codeReviewFigures";

// The filter from the example's code facet, at a size that fits on screen.
const M = 32;
const K = 3;
const START = ["apple", "pear", "plum"];
const FILTER = new BloomFilter(M, K);
const positions = (item: string) => FILTER.positions(item);

/**
 * A live Bloom filter. The words live in the document's shared state, so
 * what the reader adds is still there after a section changes depth.
 */
function BloomBits() {
  const [words, setWords] = useDocState<string[]>("bloom.words", START);
  const [query, setQuery] = useState("");
  const word = query.trim().toLowerCase();

  const on = new Set(words.flatMap(positions));
  const probe = word ? positions(word) : [];
  const hit = probe.length > 0 && probe.every((p) => on.has(p));
  const added = words.includes(word);
  const fill = on.size / M;

  let verdict = "Type a word to check it against the filter.";
  if (word && !hit) verdict = `“${word}”: definitely not added. At least one of its bits is off.`;
  else if (word && added) verdict = `“${word}”: probably added, and it was.`;
  else if (word) {
    // Name who switched each bit on, so the false positive can be traced.
    const list = (xs: (string | number)[]) => (xs.length > 1 ? `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}` : `${xs[0]}`);
    const byWord = new Map<string, number[]>();
    for (const p of new Set(probe)) {
      const who = list(words.filter((w) => positions(w).includes(p)));
      byWord.set(who, [...(byWord.get(who) ?? []), p]);
    }
    const parts = [...byWord].map(([who, bits]) => `${who} switched on bit${bits.length > 1 ? "s" : ""} ${list(bits)}`);
    verdict = `“${word}”: probably added, but it never was. A false positive: ${list(parts)}.`;
  }

  const add = () => {
    if (word && !added) setWords([...words, word]);
  };

  return (
    <div className="bloom">
      <form
        className="bloom-row"
        onSubmit={(e) => {
          e.preventDefault();
          add();
        }}
      >
        <input
          className="bloom-input"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Type a word"
          aria-label="Word to check or add"
          spellCheck={false}
          autoComplete="off"
        />
        <button type="submit" className="bloom-btn" disabled={!word || added}>
          Add
        </button>
        <button type="button" className="bloom-btn is-quiet" onClick={() => setWords(START)} disabled={words.length === START.length}>
          Reset
        </button>
      </form>
      <div className="bloom-bits" role="img" aria-label={`${on.size} of ${M} bits on`}>
        {Array.from({ length: M }, (_, i) => (
          <span key={i} className="bloom-bit" data-on={on.has(i) || undefined} data-probe={probe.includes(i) || undefined}>
            {i}
          </span>
        ))}
      </div>
      <p className="bloom-verdict" aria-live="polite" data-tone={!word ? undefined : !hit ? "no" : added ? "yes" : "false"}>
        {verdict}
      </p>
      <p className="bloom-stats">
        {words.length} words: {words.join(", ")} · {on.size} of {M} bits on · a new word is a false positive{" "}
        {Math.round(fill ** K * 1000) / 10}% of the time
      </p>
    </div>
  );
}

// The sizing chart: false positive rate against bits per item, on a log
// scale, for the reader's number of hashes and for the best number at each
// size, beside the rate a real filter of RATE_N words actually gives.
const RATE_N = 500;
const RATE_PROBES = 5000;
const BITS_MAX = 24;
const K_MAX = 16;
const RW = 320;
const RH = 178;
const RC = { x0: 40, x1: 308, y0: 10, y1: 152 };
const LOG_FLOOR = -5;
const rateAt = (bits: number, k: number) => (1 - Math.exp(-k / bits)) ** k;
const bestK = (bits: number) => Math.max(1, Math.round(bits * Math.LN2));
const rateX = (bits: number) => RC.x0 + ((bits - 1) / (BITS_MAX - 1)) * (RC.x1 - RC.x0);
const rateY = (p: number) => RC.y0 + (Math.max(LOG_FLOOR, Math.log10(Math.max(p, 1e-12))) / LOG_FLOOR) * (RC.y1 - RC.y0);
const pct = (p: number) =>
  p >= 0.1 ? `${Math.round(p * 100)}%` : p >= 0.01 ? `${(p * 100).toFixed(1)}%` : `${Number((p * 100).toPrecision(2))}%`;
const ratePath = (kAt: (bits: number) => number) => {
  let d = "";
  for (let b = 1; b <= BITS_MAX; b += 0.25) d += `${b === 1 ? "M" : "L"}${rateX(b).toFixed(1)},${rateY(rateAt(b, kAt(b))).toFixed(1)}`;
  return d;
};
const BEST_PATH = ratePath(bestK);
const GRID = [0, -1, -2, -3, -4, -5];

/** False positives counted on a real filter, the one the code facet shows. */
function measure(bits: number, k: number) {
  const f = new BloomFilter(Math.round(bits * RATE_N), k);
  for (let i = 0; i < RATE_N; i++) f.add(`word-${i}`);
  let fp = 0;
  for (let i = 0; i < RATE_PROBES; i++) if (f.mightContain(`other-${i}`)) fp++;
  return fp;
}

function BloomRate() {
  const [s, setS] = useDocState<{ bits: number; k: number }>("bloom.rate", { bits: 10, k: 3 });
  const svg = useRef<SVGSVGElement>(null);
  const dragging = useRef(false);
  const { bits, k } = s;
  const p = rateAt(bits, k);
  const best = bestK(bits);
  const fp = useMemo(() => measure(bits, k), [bits, k]);
  const path = useMemo(() => ratePath(() => k), [k]);
  const fill = 1 - Math.exp(-k / bits);

  const fromPointer = (e: PointerEvent) => {
    const r = svg.current!.getBoundingClientRect();
    const x = ((e.clientX - r.left) / r.width) * RW;
    const b = Math.round(1 + ((x - RC.x0) / (RC.x1 - RC.x0)) * (BITS_MAX - 1));
    setS({ bits: Math.min(BITS_MAX, Math.max(1, b)), k });
  };

  return (
    <div className="bloom">
      <svg
        ref={svg}
        className="bloom-chart"
        viewBox={`0 0 ${RW} ${RH}`}
        role="img"
        aria-label={`At ${bits} bits per item with ${k} hashes the false positive rate is ${pct(p)}. The best number of hashes there is ${best}.`}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          dragging.current = true;
          fromPointer(e);
        }}
        onPointerMove={(e) => dragging.current && fromPointer(e)}
        onPointerUp={() => (dragging.current = false)}
        onPointerCancel={() => (dragging.current = false)}
      >
        {GRID.map((g) => (
          <g key={g}>
            <line className="bloom-grid" x1={RC.x0} x2={RC.x1} y1={rateY(10 ** g)} y2={rateY(10 ** g)} />
            <text className="noe-label" x={RC.x0 - 5} y={rateY(10 ** g) + 3} textAnchor="end">
              {pct(10 ** g)}
            </text>
          </g>
        ))}
        {[1, 4, 8, 12, 16, 20, 24].map((b) => (
          <text key={b} className="noe-label" x={rateX(b)} y={RC.y1 + 13} textAnchor="middle">
            {b}
          </text>
        ))}
        <text className="noe-label" x={RC.x1} y={RC.y1 + 24} textAnchor="end">
          bits per item →
        </text>
        <line className="noe-now" x1={rateX(bits)} x2={rateX(bits)} y1={RC.y0} y2={RC.y1} />
        <path className="bloom-best" d={BEST_PATH} />
        <path className="bloom-curve" d={path} />
        <circle className="bloom-dot" cx={rateX(bits)} cy={rateY(p)} r={4} />
        {fp > 0 && <circle className="bloom-measured" cx={rateX(bits)} cy={rateY(fp / RATE_PROBES)} r={6.5} />}
      </svg>
      <div className="bloom-legend" aria-hidden="true">
        <span className="is-k">{k} hash{k === 1 ? "" : "es"}</span>
        <span className="is-best">best hashes for each size</span>
        <span className="is-measured">measured</span>
      </div>
      <label className="noe-slider">
        <span className="bloom-slider-name">Bits per item</span>
        <input type="range" min={1} max={BITS_MAX} value={bits} onChange={(e) => setS({ bits: Number(e.target.value), k })} />
        <span className="bloom-slider-val">{bits}</span>
      </label>
      <label className="noe-slider">
        <span className="bloom-slider-name">Hashes</span>
        <input type="range" min={1} max={K_MAX} value={k} onChange={(e) => setS({ bits, k: Number(e.target.value) })} />
        <span className="bloom-slider-val">{k}</span>
      </label>
      <div className="noe-controls">
        <span className="noe-spacer" />
        <button type="button" className="bloom-btn is-quiet" disabled={k === best} onClick={() => setS({ bits, k: best })}>
          Best hashes for {bits} bits: {best}
        </button>
      </div>
      <p className="gist-stats" aria-live="polite">
        {pct(fill)} of bits on · formula {pct(p)} · measured on a filter of {RATE_N} words: {fp.toLocaleString("en")} of{" "}
        {RATE_PROBES.toLocaleString("en")} new words, {pct(fp / RATE_PROBES)} · best hashes give {pct(rateAt(bits, best))}
      </p>
    </div>
  );
}


// --- GiST ------------------------------------------------------------------

// The rows the GiST example's figures index: points in a 320 × 200 field,
// mostly in a few clusters, the way real places bunch into towns.
const W = 320;
const H = 200;
const POINTS: Box[] = (() => {
  let seed = 7;
  const rand = () => {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    return seed / 2147483648;
  };
  const centres = [
    [70, 60],
    [230, 50],
    [180, 150],
    [60, 160],
  ];
  return Array.from({ length: 64 }, (_, i) => {
    const [cx, cy] = i % 5 === 4 ? [rand() * W, rand() * H] : centres[i % 4];
    const spread = i % 5 === 4 ? 0 : 38;
    const x = Math.round(Math.min(W - 6, Math.max(6, cx + (rand() - 0.5) * 2 * spread)));
    const y = Math.round(Math.min(H - 6, Math.max(6, cy + (rand() - 0.5) * 2 * spread)));
    return { x0: x, y0: y, x1: x, y1: y };
  });
})();
const TREE = createTree(boxOps, 4);
POINTS.forEach((p, i) => insert(TREE, p, i));

// Every page under the root with its box and its height above the leaves.
const PAGES: { page: Page<Box>; box: Box; height: number }[] = [];
function walk(page: Page<Box>): number {
  const height = page.leaf ? 0 : Math.max(...page.entries.map((e) => walk(e.child!))) + 1;
  if (page !== TREE.root) PAGES.push({ page, box: boxOps.union(page.entries.map((e) => e.key)), height });
  return height;
}
walk(TREE.root);
PAGES.sort((a, b) => b.height - a.height);
const NEAREST = 3;
const START_QUERY: Box = { x0: 40, y0: 30, x1: 120, y1: 90 };
const START_PROBE: Box = { x0: 150, y0: 100, x1: 150, y1: 100 };

const clampX = (x: number) => Math.round(Math.min(W, Math.max(0, x)));
const clampY = (y: number) => Math.round(Math.min(H, Math.max(0, y)));

/**
 * A GiST over 64 points, its pages drawn as the boxes their keys cover.
 * `search` reads the pages a rectangle overlaps; `nearest` reads pages in
 * order of distance from a point until it has three rows.
 */
function GistMap({ mode }: { mode: "search" | "nearest" }) {
  const [query, setQuery] = useDocState<Box>("gist.query", START_QUERY);
  const [probe, setProbe] = useDocState<Box>("gist.probe", START_PROBE);
  const drag = useRef<{ x: number; y: number } | null>(null);
  const svg = useRef<SVGSVGElement>(null);

  const read = new Set<number>();
  const rows = mode === "search" ? search(TREE, query, (p) => read.add(p.id)) : nearest(TREE, probe, NEAREST, (p) => read.add(p.id));
  const hits = new Set(rows);
  const leaves = PAGES.filter((p) => p.height === 0);
  const checked = leaves.filter((p) => read.has(p.page.id)).reduce((n, p) => n + p.page.entries.length, 0);

  const at = (e: PointerEvent) => {
    const r = svg.current!.getBoundingClientRect();
    return { x: clampX(((e.clientX - r.left) / r.width) * W), y: clampY(((e.clientY - r.top) / r.height) * H) };
  };
  const down = (e: PointerEvent) => {
    const p = at(e);
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = p;
    if (mode === "nearest") setProbe({ x0: p.x, y0: p.y, x1: p.x, y1: p.y });
  };
  const move = (e: PointerEvent) => {
    const from = drag.current;
    if (!from) return;
    const p = at(e);
    if (mode === "nearest") setProbe({ x0: p.x, y0: p.y, x1: p.x, y1: p.y });
    else if (Math.abs(p.x - from.x) + Math.abs(p.y - from.y) > 4)
      setQuery({ x0: Math.min(from.x, p.x), y0: Math.min(from.y, p.y), x1: Math.max(from.x, p.x), y1: Math.max(from.y, p.y) });
  };
  const key = (e: KeyboardEvent) => {
    const step = { ArrowLeft: [-10, 0], ArrowRight: [10, 0], ArrowUp: [0, -10], ArrowDown: [0, 10] }[e.key];
    if (!step) return;
    e.preventDefault();
    const [dx, dy] = step;
    const b = mode === "search" ? query : probe;
    if (mode === "search" && e.shiftKey) {
      setQuery({ ...b, x1: clampX(Math.max(b.x0 + 10, b.x1 + dx)), y1: clampY(Math.max(b.y0 + 10, b.y1 + dy)) });
      return;
    }
    const mx = Math.min(W - b.x1, Math.max(-b.x0, dx));
    const my = Math.min(H - b.y1, Math.max(-b.y0, dy));
    const moved = { x0: b.x0 + mx, y0: b.y0 + my, x1: b.x1 + mx, y1: b.y1 + my };
    if (mode === "search") setQuery(moved);
    else setProbe(moved);
  };

  const stats =
    mode === "search"
      ? `${read.size} of ${PAGES.length + 1} pages read · ${checked} rows checked · ${rows.length} inside`
      : `${read.size} of ${PAGES.length + 1} pages read to find the ${NEAREST} nearest of ${POINTS.length} rows`;
  const fresh = mode === "search" ? query === START_QUERY : probe === START_PROBE;

  return (
    <div className="gist">
      <svg
        ref={svg}
        className="gist-map"
        data-mode={mode}
        viewBox={`0 0 ${W} ${H}`}
        tabIndex={0}
        role="group"
        aria-label={
          mode === "search"
            ? "Search area. Arrow keys move it; Shift and arrow keys resize it."
            : "Nearest-neighbour probe. Arrow keys move it."
        }
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={() => (drag.current = null)}
        onPointerCancel={() => (drag.current = null)}
        onKeyDown={key}
      >
        {PAGES.map(({ page, box, height }) => (
          <rect
            key={page.id}
            className="gist-page"
            data-height={height}
            data-read={read.has(page.id) || undefined}
            x={box.x0 - 3 - height * 3}
            y={box.y0 - 3 - height * 3}
            width={box.x1 - box.x0 + 6 + height * 6}
            height={box.y1 - box.y0 + 6 + height * 6}
            rx={2}
          />
        ))}
        {mode === "search" && (
          <rect className="gist-query" x={query.x0} y={query.y0} width={query.x1 - query.x0} height={query.y1 - query.y0} />
        )}
        {mode === "nearest" &&
          rows.map((r) => <line key={r} className="gist-reach" x1={probe.x0} y1={probe.y0} x2={POINTS[r].x0} y2={POINTS[r].y0} />)}
        {POINTS.map((p, i) => (
          <circle key={i} className="gist-row" data-hit={hits.has(i) || undefined} cx={p.x0} cy={p.y0} r={hits.has(i) ? 3.2 : 2.2} />
        ))}
        {mode === "nearest" && <circle className="gist-probe" cx={probe.x0} cy={probe.y0} r={4.5} />}
      </svg>
      <div className="gist-foot">
        <div className="gist-text">
          <p className="gist-stats" aria-live="polite">
            {stats}
          </p>
          <p className="gist-hint">
            {mode === "search" ? "Drag across the map to search another area." : "Press or drag anywhere on the map to move the point."}
          </p>
        </div>
        <button
          type="button"
          className="bloom-btn is-quiet"
          disabled={fresh}
          onClick={() => (mode === "search" ? setQuery(START_QUERY) : setProbe(START_PROBE))}
        >
          Reset
        </button>
      </div>
    </div>
  );
}

const GistSearch = () => <GistMap mode="search" />;
const GistNearest = () => <GistMap mode="nearest" />;

// The exclusion constraint's bookings: three rooms over a day, times in
// half hours from 08:00, ranges half-open like tstzrange's default [).
type Booking = { room: number; start: number; end: number };
const DAY_START = 8;
const SLOTS = 20;
const ROOMS = [1, 2, 3];
const BOOKED: Booking[] = [
  { room: 1, start: 2, end: 6 },
  { room: 1, start: 12, end: 16 },
  { room: 2, start: 4, end: 9 },
  { room: 3, start: 1, end: 4 },
  { room: 3, start: 10, end: 18 },
];
const clock = (s: number) => `${String(DAY_START + Math.floor(s / 2)).padStart(2, "0")}:${s % 2 ? "30" : "00"}`;
const span = (b: Booking) => `[${clock(b.start)}, ${clock(b.end)})`;
const XW = 320;
const XL = 44;
const ROW_H = 34;
const XH = ROOMS.length * ROW_H + 22;
const slotX = (s: number) => XL + (s / SLOTS) * (XW - XL - 6);
type BookingState = { room: number; start: number; len: number; added: Booking[] };
const START_BOOKING: BookingState = { room: 1, start: 5, len: 4, added: [] };

/** An exclusion constraint answering with an index search for overlaps. */
function GistExclude() {
  const [s, setS] = useDocState<BookingState>("gist.booking", START_BOOKING);
  const [said, setSaid] = useState<{ ok: boolean; text: string } | null>(null);
  const svg = useRef<SVGSVGElement>(null);
  const grab = useRef<number | null>(null);
  const next: Booking = { room: s.room, start: s.start, end: s.start + s.len };
  const all = [...BOOKED, ...s.added];
  const clash = all.filter((b) => b.room === next.room && b.start < next.end && next.start < b.end);
  const touch = clash.length ? [] : all.filter((b) => b.room === next.room && (b.end === next.start || b.start === next.end));

  const move = (patch: Partial<BookingState>) => {
    const m = { ...s, ...patch };
    m.len = Math.min(SLOTS, Math.max(1, m.len));
    m.start = Math.min(SLOTS - m.len, Math.max(0, m.start));
    m.room = Math.min(ROOMS.length, Math.max(1, m.room));
    setS(m);
    setSaid(null);
  };
  const slotAt = (e: PointerEvent) => {
    const r = svg.current!.getBoundingClientRect();
    const x = ((e.clientX - r.left) / r.width) * XW;
    const y = ((e.clientY - r.top) / r.height) * XH;
    return { slot: Math.floor(((x - XL) / (XW - XL - 6)) * SLOTS), room: Math.floor(y / ROW_H) + 1 };
  };
  const down = (e: PointerEvent) => {
    const at = slotAt(e);
    e.currentTarget.setPointerCapture(e.pointerId);
    const inside = at.room === s.room && at.slot >= s.start && at.slot < s.start + s.len;
    grab.current = inside ? at.slot - s.start : Math.floor(s.len / 2);
    move({ room: at.room, start: at.slot - grab.current });
  };
  const drag = (e: PointerEvent) => {
    if (grab.current === null) return;
    const at = slotAt(e);
    move({ room: at.room, start: at.slot - grab.current });
  };
  const key = (e: KeyboardEvent) => {
    const d = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -1, ArrowDown: 1 }[e.key];
    if (d === undefined) return;
    e.preventDefault();
    if (e.key === "ArrowUp" || e.key === "ArrowDown") move({ room: s.room + d });
    else if (e.shiftKey) move({ len: s.len + d });
    else move({ start: s.start + d });
  };
  const insert = () => {
    if (clash.length) {
      const c = clash[0];
      setSaid({
        ok: false,
        text: `ERROR:  conflicting key value violates exclusion constraint "bookings_room_id_during_excl"\nDETAIL:  Key (room_id, during)=(${next.room}, ${span(next)}) conflicts with existing key (room_id, during)=(${c.room}, ${span(c)}).`,
      });
      return;
    }
    setS({ ...s, added: [...s.added, next] });
    setSaid({ ok: true, text: "INSERT 0 1" });
  };

  let stats = `The index search for room ${next.room} and && ${span(next)} finds `;
  if (clash.length) stats += `${clash.length} overlapping booking${clash.length === 1 ? "" : "s"}: ${clash.map(span).join(", ")}.`;
  else if (touch.length) stats += `none. It meets ${touch.map(span).join(" and ")} end to end, which half-open ranges allow.`;
  else stats += "none, so the insert goes through.";

  return (
    <div className="gist">
      <svg
        ref={svg}
        className="gist-map gist-day"
        viewBox={`0 0 ${XW} ${XH}`}
        tabIndex={0}
        role="group"
        aria-label={`New booking: room ${next.room}, ${span(next)}. Arrow keys move it; up and down change room; Shift and left or right change its length.`}
        onPointerDown={down}
        onPointerMove={drag}
        onPointerUp={() => (grab.current = null)}
        onPointerCancel={() => (grab.current = null)}
        onKeyDown={key}
      >
        {ROOMS.map((room, i) => (
          <g key={room}>
            <line className="bloom-grid" x1={XL} x2={XW - 6} y1={(i + 1) * ROW_H} y2={(i + 1) * ROW_H} />
            <text className="noe-label" x={4} y={i * ROW_H + ROW_H / 2 + 3}>
              room {room}
            </text>
          </g>
        ))}
        {Array.from({ length: SLOTS / 2 + 1 }, (_, h) => (
          <text key={h} className="noe-label" x={slotX(h * 2)} y={XH - 6} textAnchor="middle">
            {h % 2 ? "" : DAY_START + h}
          </text>
        ))}
        {all.map((b, i) => (
          <rect
            key={i}
            className="gist-booking"
            data-clash={clash.includes(b) || undefined}
            data-new={i >= BOOKED.length || undefined}
            x={slotX(b.start) + 1}
            y={(b.room - 1) * ROW_H + 7}
            width={slotX(b.end) - slotX(b.start) - 2}
            height={ROW_H - 14}
            rx={3}
          />
        ))}
        <rect
          className="gist-proposed"
          data-clash={clash.length > 0 || undefined}
          x={slotX(next.start) + 1}
          y={(next.room - 1) * ROW_H + 4}
          width={slotX(next.end) - slotX(next.start) - 2}
          height={ROW_H - 8}
          rx={3}
        />
      </svg>
      <div className="noe-controls">
        <button type="button" className="bloom-btn" onClick={insert}>
          Insert
        </button>
        <span className="noe-spacer" />
        <button type="button" className="bloom-btn is-quiet" disabled={s === START_BOOKING} onClick={() => (setS(START_BOOKING), setSaid(null))}>
          Reset
        </button>
      </div>
      {said && (
        <pre className="gist-reply" data-ok={said.ok || undefined} aria-live="polite">
          {said.text}
        </pre>
      )}
      <p className="gist-stats" aria-live="polite">
        {stats}
      </p>
    </div>
  );
}


// --- GIN -------------------------------------------------------------------

// The rows the GIN example indexes: recipe names, filed under their words.
const RECIPES = [
  "tomato basil soup",
  "roast garlic and tomato pasta",
  "lemon garlic chicken",
  "chickpea and spinach curry",
  "spinach and feta pie",
  "tomato and chickpea stew",
  "garlic mushroom toast",
  "lemon and basil risotto",
  "mushroom and spinach risotto",
  "roast chicken with lemon",
  "basil pesto pasta",
  "garlic and chilli prawns",
  "feta and tomato salad",
  "chilli chickpea soup",
  "mushroom soup with thyme",
  "lemon butter fish",
  "roast tomato soup",
  "spinach pasta bake",
  "chicken and mushroom pie",
  "chilli garlic noodles",
];
const LOOKUP_ROWS = 12;
const LOOKUP = createGin(textOps);
LOOKUP.fastupdate = false;
RECIPES.slice(0, LOOKUP_ROWS).forEach((r, i) => ginInsert(LOOKUP, r, i));
const START_WORDS = "garlic tomato";

/** A recipe's name with the words a query looks up marked. */
function Marked({ text, keys }: { text: string; keys: Set<string> }) {
  return (
    <>
      {text.split(/(\s+)/).map((w, i) => (keys.has(w.toLowerCase()) ? <mark key={i}>{w}</mark> : <span key={i}>{w}</span>))}
    </>
  );
}

/** One posting list read per query word, and the rows `consistent` keeps. */
function GinLookup() {
  const [q, setQ] = useDocState<{ text: string; any: boolean }>("gin.query", { text: START_WORDS, any: false });
  const found = ginSearch(LOOKUP, q);
  const keys = new Set(found.lists.map((l) => l.key));
  const hits = new Set(found.rows);
  const read = found.lists.reduce((n, l) => n + l.rows.length, 0);

  return (
    <div className="gin">
      <div className="gin-row">
        <input
          className="bloom-input"
          value={q.text}
          onChange={(e) => setQ({ ...q, text: e.target.value })}
          placeholder="Words to look up"
          aria-label="Words to look up"
          spellCheck={false}
          autoComplete="off"
        />
        <div className="gin-tabs" role="group" aria-label="A row must have">
          <button type="button" className="bloom-btn is-quiet" aria-pressed={!q.any} onClick={() => setQ({ ...q, any: false })}>
            Every word
          </button>
          <button type="button" className="bloom-btn is-quiet" aria-pressed={q.any} onClick={() => setQ({ ...q, any: true })}>
            Any word
          </button>
        </div>
      </div>
      <ul className="gin-lists" aria-label="Posting lists read">
        {found.lists.length === 0 && <li className="gin-hint">Type a word, such as lemon, pasta or soup.</li>}
        {found.lists.map((l) => (
          <li key={l.key} className="gin-list">
            <span className="gin-key">{l.key}</span>
            <span className="gin-rows">
              {l.rows.length === 0 && <span className="gin-none">no entry</span>}
              {l.rows.map((r) => (
                <span key={r} className="gin-chip" data-hit={hits.has(r) || undefined}>
                  {r}
                </span>
              ))}
            </span>
          </li>
        ))}
      </ul>
      <ol className="gin-table" start={0} aria-label="The table">
        {RECIPES.slice(0, LOOKUP_ROWS).map((r, i) => (
          <li key={i} data-hit={hits.has(i) || undefined}>
            <span className="gin-num">{i}</span>
            <span>
              <Marked text={r} keys={keys} />
            </span>
          </li>
        ))}
      </ol>
      <p className="gist-stats" aria-live="polite">
        {found.lists.length} posting list{found.lists.length === 1 ? "" : "s"} read · {read} row numbers · {found.rows.length} row
        {found.rows.length === 1 ? "" : "s"} kept by consistent · {LOOKUP.entries.size} keys in the index
      </p>
    </div>
  );
}

type GinEvent = { t: "insert"; text: string } | { t: "clean" } | { t: "fast"; on: boolean };
const PENDING_ROWS = 8;
const PENDING_QUERY = { text: "tomato", any: false };

/** Replays the reader's inserts, merges and switches over a fresh index. */
function replayGin(log: GinEvent[]) {
  const gin = createGin(textOps, 20);
  gin.fastupdate = false;
  RECIPES.slice(0, PENDING_ROWS).forEach((r, i) => ginInsert(gin, r, i));
  gin.fastupdate = true;
  const rows = RECIPES.slice(0, PENDING_ROWS);
  let last = { touched: [] as string[], note: "The first eight recipes are indexed. Insert more to see where their entries go." };
  for (const e of log) {
    if (e.t === "fast") {
      gin.fastupdate = e.on;
      last = {
        touched: [],
        note: e.on
          ? "fastupdate is on: new entries wait in the pending list."
          : gin.pending.length
            ? "fastupdate is off. The entries already pending stay there until a cleanup."
            : "fastupdate is off: each insert writes to every posting list it needs.",
      };
    } else if (e.t === "clean") {
      const n = gin.pending.length;
      const touched = cleanup(gin);
      last = { touched, note: n ? `Cleanup merged ${n} pending entries into ${touched.length} posting lists.` : "Nothing was pending." };
    } else {
      const row = rows.length;
      rows.push(e.text);
      const pendingBefore = gin.pending.length;
      const n = words(e.text).length;
      const touched = ginInsert(gin, e.text, row);
      last = !gin.fastupdate
        ? { touched, note: `Row ${row} wrote to ${touched.length} posting lists, scattered through the entry tree.` }
        : touched.length
          ? { touched, note: `Row ${row} pushed the pending list past its limit, so this insert merged all ${pendingBefore + n} entries into ${touched.length} posting lists.` }
          : { touched, note: `Row ${row} appended ${n} entries to the end of the pending list.` };
    }
  }
  return { gin, rows, last, found: ginSearch(gin, PENDING_QUERY) };
}

/** Inserts with and without the pending list, and what each costs a search. */
function GinPending() {
  const [log, setLog] = useDocState<GinEvent[]>("gin.log", []);
  const [draft, setDraft] = useState("");
  const { gin, rows, last, found } = useMemo(() => replayGin(log), [log]);
  const next = RECIPES[rows.length] as string | undefined;
  const text = draft.trim() || next;
  const touched = new Set(last.touched);
  const keys = [...gin.entries.keys()].sort();
  const fresh = new Set(gin.pending.map((e) => e.row));

  const add = () => {
    if (!text || !words(text).length) return;
    setLog([...log, { t: "insert", text }]);
    setDraft("");
  };

  return (
    <div className="gin">
      <form
        className="gin-row"
        onSubmit={(e) => {
          e.preventDefault();
          add();
        }}
      >
        <input
          className="bloom-input"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder={next ?? "Type a recipe"}
          aria-label="Recipe to insert"
          spellCheck={false}
          autoComplete="off"
        />
        <button type="submit" className="bloom-btn" disabled={!text}>
          Insert
        </button>
      </form>
      <div className="gin-controls">
        <label className="noe-check">
          <input type="checkbox" checked={gin.fastupdate} onChange={(e) => setLog([...log, { t: "fast", on: e.target.checked }])} />
          fastupdate
        </label>
        <span className="noe-spacer" />
        <button type="button" className="bloom-btn is-quiet" onClick={() => setLog([...log, { t: "clean" }])} disabled={!gin.pending.length}>
          Clean up
        </button>
        <button type="button" className="bloom-btn is-quiet" onClick={() => setLog([])} disabled={!log.length}>
          Reset
        </button>
      </div>
      <div className="gin-part">
        <span className="gin-label">Entry tree · {keys.length} keys</span>
        <div className="gin-keys">
          {keys.map((k) => (
            <span key={k} className="gin-entry" data-touched={touched.has(k) || undefined}>
              {k} <span className="gin-count">{gin.entries.get(k)!.length}</span>
            </span>
          ))}
        </div>
      </div>
      <div className="gin-part">
        <span className="gin-label">
          Pending list · {gin.pending.length} of {gin.pendingLimit}
        </span>
        <div className="gin-keys" data-pending>
          {gin.pending.length === 0 && <span className="gin-none">empty</span>}
          {gin.pending.map((e, i) => (
            <span key={i} className="gin-entry" data-new={e.row === rows.length - 1 || undefined}>
              {e.key}·{e.row}
            </span>
          ))}
        </div>
      </div>
      <p className="gin-note" aria-live="polite">
        {last.note}
      </p>
      <p className="gist-stats">
        {rows.length} rows · {fresh.size} not yet in the posting lists · a search for “{PENDING_QUERY.text}” reads 1 posting list and scans{" "}
        {found.scanned} pending entr{found.scanned === 1 ? "y" : "ies"} to find {found.rows.length} rows
      </p>
    </div>
  );
}


// One posting list as GIN stores it. Rows are spread over a table of
// ROWS_PER_PAGE rows a page, and an address packs into block · 2^11 + line.
const ROWS_PER_PAGE = 40;
const GAP_KINDS = [
  { id: "common", label: "In most rows", every: 1.5 },
  { id: "some", label: "1 row in 30", every: 30 },
  { id: "rare", label: "1 row in 3,000", every: 3000 },
] as const;
type GapKind = (typeof GAP_KINDS)[number]["id"];
const GAP_ROWS = 10;
function postingRows(every: number) {
  let seed = 11;
  const rand = () => {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    return seed / 2147483648;
  };
  const rows: number[] = [];
  let row = Math.floor(rand() * every * 2);
  while (rows.length < GAP_ROWS) {
    rows.push(row);
    row += 1 + Math.floor(rand() * (2 * every - 1));
  }
  return rows.map((r) => ({ block: Math.floor(r / ROWS_PER_PAGE), line: (r % ROWS_PER_PAGE) + 1 }));
}
const hex = (b: number) => b.toString(16).padStart(2, "0");

/** Addresses, packed numbers, gaps and bytes for one posting list. */
function GinGaps() {
  const [kind, setKind] = useDocState<GapKind>("gin.gaps", "common");
  const every = GAP_KINDS.find((g) => g.id === kind)!.every;
  const tids = useMemo(() => postingRows(every), [every]);
  const packed = tids.map((t) => t.block * 2048 + t.line);
  const gaps = packed.map((p, i) => p - (i ? packed[i - 1] : 0));
  const bytes = gaps.map((g) => encode([g]));
  const total = bytes.reduce((n, b) => n + b.length, 0);
  const plain = GAP_ROWS * 6;

  return (
    <div className="gin">
      <div className="gin-tabs" role="group" aria-label="How common the word is">
        {GAP_KINDS.map((g) => (
          <button key={g.id} type="button" className="bloom-btn is-quiet" aria-pressed={g.id === kind} onClick={() => setKind(g.id)}>
            {g.label}
          </button>
        ))}
      </div>
      <table className="gin-gaps">
        <thead>
          <tr>
            <th>Row (block, line)</th>
            <th>Packed</th>
            <th>Gap</th>
            <th>Bytes stored</th>
          </tr>
        </thead>
        <tbody>
          {tids.map((t, i) => (
            <tr key={i}>
              <td>
                ({t.block}, {t.line})
              </td>
              <td>{packed[i].toLocaleString("en")}</td>
              <td>{i === 0 ? `${gaps[i].toLocaleString("en")} from 0` : `+${gaps[i].toLocaleString("en")}`}</td>
              <td>
                <span className="gin-bytes">
                  {bytes[i].map((b, j) => (
                    <span key={j} className="gin-byte" data-more={b & 0x80 || undefined}>
                      {hex(b)}
                    </span>
                  ))}
                </span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="gist-stats" aria-live="polite">
        {GAP_ROWS} rows · {plain} bytes as plain 6-byte addresses · {total} bytes as gaps, {Math.round((total / plain) * 100)}% of the
        size · a shaded byte has its high bit set: another byte follows
      </p>
    </div>
  );
}

// Trigram lookups for LIKE '%pattern%' over all the recipes, and the
// recheck that throws out rows holding every trigram but not the text.
const TRGM_PRESETS = ["garlic", "chick", "lemon chicken", "pi"];
const likeToRegExp = (pattern: string) =>
  new RegExp(
    pattern
      .toLowerCase()
      .replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
      .replace(/%/g, ".*")
      .replace(/_/g, "."),
  );

function GinTrigrams() {
  const [pattern, setPattern] = useDocState<string>("gin.trgm", "garlic");
  const keys = useMemo(() => likeOps.extractQuery(pattern), [pattern]);
  const needle = pattern.trim() ? likeToRegExp(pattern) : null;
  const rows = RECIPES.map((r) => {
    const have = new Set(trigrams(r));
    const got = keys.filter((k) => have.has(k)).length;
    const candidate = !!needle && got === keys.length;
    return { r, got, candidate, real: candidate && needle!.test(r.toLowerCase()) };
  });
  const candidates = rows.filter((x) => x.candidate).length;
  const real = rows.filter((x) => x.real).length;

  let stats = "Type part of a recipe name.";
  if (needle && !keys.length) stats = `No trigram in “${pattern.trim()}”, so the index can't narrow it: all ${RECIPES.length} rows are read and checked · ${real} match`;
  else if (needle)
    stats = `${keys.length} trigrams looked up · ${candidates} rows have every one · ${real} pass the recheck${candidates > real ? ` · ${candidates - real} thrown out by it` : ""}`;

  return (
    <div className="gin">
      <div className="gin-row">
        <label className="gin-like">
          <span aria-hidden="true">LIKE '%</span>
          <input
            className="bloom-input"
            value={pattern}
            onChange={(e) => setPattern(e.target.value)}
            aria-label="Pattern, inside LIKE '%…%'"
            spellCheck={false}
            autoComplete="off"
          />
          <span aria-hidden="true">%'</span>
        </label>
        <div className="gin-tabs" role="group" aria-label="Examples">
          {TRGM_PRESETS.map((p) => (
            <button key={p} type="button" className="bloom-btn is-quiet" aria-pressed={p === pattern} onClick={() => setPattern(p)}>
              {p}
            </button>
          ))}
        </div>
      </div>
      <div className="gin-keys" aria-label="Trigrams looked up">
        {keys.length === 0 && <span className="gin-none">no trigrams</span>}
        {keys.map((k) => (
          <span key={k} className="gin-entry gin-trgm">
            {k.replace(/ /g, "␣")}
          </span>
        ))}
      </div>
      <ol className="gin-table" start={0} aria-label="The table">
        {rows.map((x, i) => (
          <li key={i} data-hit={x.real || undefined} data-state={x.real ? "match" : x.candidate ? "recheck" : undefined}>
            <span className="gin-num">{i}</span>
            <span className="gin-name">{x.r}</span>
            <span className="gin-tag">{x.real ? "match" : x.candidate ? "rechecked away" : keys.length ? `${x.got}/${keys.length}` : ""}</span>
          </li>
        ))}
      </ol>
      <p className="gist-stats" aria-live="polite">
        {stats}
      </p>
    </div>
  );
}


// --- Enactivism ------------------------------------------------------------

// A round plate tilted back 60° and an oval card standing upright, as half
// as tall as it is wide. From the start they cast the same outline; as the
// viewer's eye rises or drops by `view` degrees, each changes by its own rule.
const TILT = 60;
const VIEW_MIN = -30;
const VIEW_MAX = 60;
const rad = (d: number) => (d * Math.PI) / 180;
/** Height of each outline as a share of its width, seen from `view`. */
const plateLook = (view: number) => Math.abs(Math.cos(rad(TILT - view)));
const cardLook = (view: number) => Math.cos(rad(TILT)) * Math.abs(Math.cos(rad(view)));

const PW = 320;
const PH = 236;
const CHART = { x0: 34, x1: 306, y0: 214, y1: 128 };
const chartX = (v: number) => CHART.x0 + ((v - VIEW_MIN) / (VIEW_MAX - VIEW_MIN)) * (CHART.x1 - CHART.x0);
const chartY = (h: number) => CHART.y0 - h * (CHART.y0 - CHART.y1);
const curve = (look: (v: number) => number) => {
  let d = "";
  for (let v = VIEW_MIN; v <= VIEW_MAX; v++) d += `${v === VIEW_MIN ? "M" : "L"}${chartX(v).toFixed(1)},${chartY(look(v)).toFixed(1)}`;
  return d;
};
const PLATE_CURVE = curve(plateLook);
const CARD_CURVE = curve(cardLook);
const viewWords = (v: number) => (v === 0 ? "where you started" : `${Math.abs(v)}° ${v > 0 ? "higher, looking down" : "lower"}`);

/**
 * The plate and the card, and below them how tall each outline is from
 * every viewpoint: two sensorimotor profiles that cross where you start.
 */
function NoePlate() {
  const [view, setView] = useDocState<number>("noe.view", 0);
  const chart = useRef<SVGSVGElement>(null);
  const dragging = useRef(false);
  const plate = plateLook(view);
  const card = cardLook(view);
  const same = Math.abs(plate - card) < 0.02;
  const R = 46;

  const fromPointer = (e: PointerEvent) => {
    const r = chart.current!.getBoundingClientRect();
    const x = ((e.clientX - r.left) / r.width) * PW;
    const v = VIEW_MIN + ((x - CHART.x0) / (CHART.x1 - CHART.x0)) * (VIEW_MAX - VIEW_MIN);
    setView(Math.round(Math.min(VIEW_MAX, Math.max(VIEW_MIN, v))));
  };

  return (
    <div className="noe">
      <svg
        ref={chart}
        className="noe-map"
        viewBox={`0 0 ${PW} ${PH}`}
        role="img"
        aria-label={`From ${viewWords(view)}, the plate's outline is ${plate.toFixed(2)} as tall as it is wide and the card's ${card.toFixed(2)}.`}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          dragging.current = true;
          fromPointer(e);
        }}
        onPointerMove={(e) => dragging.current && fromPointer(e)}
        onPointerUp={() => (dragging.current = false)}
        onPointerCancel={() => (dragging.current = false)}
      >
        {[
          { cx: 90, look: plate, start: plateLook(0), cls: "noe-plate", label: "round plate, tilted" },
          { cx: 230, look: card, start: cardLook(0), cls: "noe-card", label: "oval card, upright" },
        ].map((o) => (
          <g key={o.cls}>
            <ellipse className="noe-ghost" cx={o.cx} cy={52} rx={R} ry={R * o.start} />
            <ellipse className={o.cls} cx={o.cx} cy={52} rx={R} ry={Math.max(0.75, R * o.look)} />
            <text className="noe-label" x={o.cx} y={112} textAnchor="middle">
              {o.label}
            </text>
          </g>
        ))}
        <line className="noe-axis" x1={CHART.x0} y1={CHART.y0} x2={CHART.x1} y2={CHART.y0} />
        <line className="noe-axis" x1={CHART.x0} y1={CHART.y0} x2={CHART.x0} y2={CHART.y1} />
        <text className="noe-label" x={CHART.x0 - 5} y={CHART.y1 + 3} textAnchor="end">1</text>
        <text className="noe-label" x={CHART.x0 - 5} y={CHART.y0 + 3} textAnchor="end">0</text>
        <text className="noe-label" x={CHART.x0} y={CHART.y0 + 14}>lower</text>
        <text className="noe-label" x={chartX(0)} y={CHART.y0 + 14} textAnchor="middle">start</text>
        <text className="noe-label" x={CHART.x1} y={CHART.y0 + 14} textAnchor="end">higher</text>
        <line className="noe-now" x1={chartX(view)} y1={CHART.y0} x2={chartX(view)} y2={CHART.y1 - 4} />
        <path className="noe-curve-card" d={CARD_CURVE} />
        <path className="noe-curve-plate" d={PLATE_CURVE} />
        <circle className="noe-dot-card" cx={chartX(view)} cy={chartY(card)} r={3.5} />
        <circle className="noe-dot-plate" cx={chartX(view)} cy={chartY(plate)} r={3.5} />
      </svg>
      <label className="noe-slider">
        <span>Your eye</span>
        <input
          type="range"
          min={VIEW_MIN}
          max={VIEW_MAX}
          step={1}
          value={view}
          onChange={(e) => setView(Number(e.target.value))}
          aria-valuetext={viewWords(view)}
        />
      </label>
      <div className="gist-foot">
        <div className="gist-text">
          <p className="gist-stats" aria-live="polite">
            {viewWords(view)} · plate {plate.toFixed(2)} as tall as wide · card {card.toFixed(2)} ·{" "}
            {same ? "the same outline" : "different outlines"}
          </p>
          <p className="gist-hint">Drag the slider or the chart to move your head. The curves are how each outline varies as you move.</p>
        </div>
        <button type="button" className="bloom-btn is-quiet" disabled={view === 0} onClick={() => setView(0)}>
          Reset
        </button>
      </div>
    </div>
  );
}

// Held and Bossom's route from above: a loop path among trees, with the
// walker ahead and the rider pushed behind in a wheelchair at the same
// speed. Both wear the same prisms and see the scenery slide past alike;
// only the walker's view moves because of their own steps.
const CW = 320;
const CH = 196;
const LOOP = { x: 160, y: 98, r: 58, h: 82 };
const LAP = 4 * LOOP.h + 2 * Math.PI * LOOP.r;
const GAP = 92;
const TREES = [
  [70, 16], [190, 13], [276, 20], [110, 182], [232, 180],
  [118, 90], [168, 108], [212, 86],
] as const;
const STRIP_W = 132;
const OUTCOMES = [
  ["Saw the scenery go by through the prisms", "yes", "yes"],
  ["The scenery moved because of their own steps", "yes", "no"],
  ["Sense of straight ahead shifted to make up for the prisms", "yes", "no"],
] as const;

// A point on the loop, clockwise from the top-left of the top straight,
// with its heading in degrees.
function onLoop(s: number) {
  const { x, y, r, h } = LOOP;
  let d = ((s % LAP) + LAP) % LAP;
  if (d < 2 * h) return { x: x - h + d, y: y - r, deg: 0 };
  d -= 2 * h;
  const arc = Math.PI * r;
  if (d < arc) {
    const t = d / r - Math.PI / 2;
    return { x: x + h + Math.cos(t) * r, y: y + Math.sin(t) * r, deg: (t * 180) / Math.PI + 90 };
  }
  d -= arc;
  if (d < 2 * h) return { x: x + h - d, y: y + r, deg: 180 };
  d -= 2 * h;
  const t = d / r + Math.PI / 2;
  return { x: x - h + Math.cos(t) * r, y: y + Math.sin(t) * r, deg: (t * 180) / Math.PI + 90 };
}

function NoeWheelchair() {
  // Local, not document state: it changes every frame while walking.
  const [turn, setTurn] = useState(0);
  const [walking, setWalking] = useState(false);
  const [after, setAfter] = useState(false);
  const last = useRef(0);

  useEffect(() => {
    if (!walking) return;
    let raf = 0;
    last.current = performance.now();
    const step = (now: number) => {
      // One lap every twelve seconds: slow enough to follow, never a flicker.
      setTurn((t) => (t + ((now - last.current) / 12000) * 360) % 360);
      last.current = now;
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [walking]);

  const s = (turn / 360) * LAP + GAP;
  const walker = onLoop(s);
  const rider = onLoop(s - GAP);
  const pusher = onLoop(s - GAP - 15);
  // Both move at the same speed, so the scenery slides past each at the same rate.
  const shift = s % 12;
  // Labels sit inside the loop, beside each figure.
  const label = (p: { x: number; y: number; deg: number }) => {
    const a = rad(p.deg);
    return { x: p.x - Math.sin(a) * 15, y: p.y + Math.cos(a) * 15 + 3 };
  };
  const lw = label(walker);
  const lr = label(rider);

  const strip = (label: string, cause: string, cls: string) => (
    <div className={`noe-view ${cls}`}>
      <svg viewBox={`0 0 ${STRIP_W} 22`} preserveAspectRatio="xMidYMid slice" aria-hidden="true">
        {Array.from({ length: STRIP_W / 12 + 2 }, (_, i) => (
          <rect key={i} className="noe-stripe" x={i * 12 - shift} y={0} width={6} height={22} />
        ))}
      </svg>
      <span className="noe-view-label">{label}</span>
      <span className="noe-view-cause">{cause}</span>
    </div>
  );

  const { x, y, r, h } = LOOP;
  const loop = `M${x - h},${y - r} H${x + h} A${r},${r} 0 0 1 ${x + h},${y + r} H${x - h} A${r},${r} 0 0 1 ${x - h},${y - r} Z`;

  return (
    <div className="noe">
      <svg className="noe-route" viewBox={`0 0 ${CW} ${CH}`} role="img" aria-label="The route from above. A walker goes round a loop path among trees; behind, at the same speed, someone is pushed in a wheelchair. Both see the same scenery go by.">
        <path className="noe-path" d={loop} />
        <path className="noe-path-line" d={loop} />
        {TREES.map(([tx, ty], i) => (
          <circle key={i} className="noe-tree" cx={tx} cy={ty} r={7} />
        ))}
        <circle className="noe-pusher" cx={pusher.x} cy={pusher.y} r={4.5} />
        <g transform={`translate(${rider.x} ${rider.y}) rotate(${rider.deg})`}>
          <rect className="noe-chair" x={-8} y={-7} width={16} height={14} rx={3} />
          <circle className="noe-rider" cx={0} cy={0} r={4.5} />
        </g>
        <circle className="noe-walker" cx={walker.x} cy={walker.y} r={6.5} />
        <text className="noe-label" x={lw.x} y={lw.y} textAnchor="middle">walks</text>
        <text className="noe-label" x={lr.x} y={lr.y} textAnchor="middle">pushed</text>
      </svg>
      <div className="noe-views">
        {strip("The walker sees", "moved by their own steps", "is-walker")}
        {strip("The rider sees", "moved by the pusher's steps", "is-rider")}
      </div>
      <label className="noe-slider">
        <span>Route</span>
        <input type="range" min={0} max={359} value={Math.round(turn)} onChange={(e) => (setWalking(false), setTurn(Number(e.target.value)))} aria-valuetext={`${Math.round(turn / 3.6)}% of the way round`} />
      </label>
      <div className="noe-controls">
        <button type="button" className="bloom-btn" onClick={() => setWalking(!walking)}>
          {walking ? "Stop" : "Walk"}
        </button>
        <label className="noe-check">
          <input type="checkbox" checked={after} onChange={(e) => setAfter(e.target.checked)} />
          Show the test afterwards
        </label>
      </div>
      {after && (
        <table className="noe-outcomes">
          <thead>
            <tr>
              <th>An hour in prisms</th>
              <th>Walker</th>
              <th>Rider</th>
            </tr>
          </thead>
          <tbody>
            {OUTCOMES.map(([test, w, r]) => (
              <tr key={test}>
                <td>{test}</td>
                <td data-yes={w === "yes" || undefined}>{w}</td>
                <td data-yes={r === "yes" || undefined}>{r}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <p className="gist-stats" aria-live="polite">
        {after
          ? "Same prisms, same route, same speed. Only the walkers adapted."
          : "Same light, same scenery, same speed. The only difference is whose movement carried them."}
      </p>
    </div>
  );
}

// A scene of shapes shown in turn with a changed copy, the flicker
// paradigm. Images stay up 280 ms and blanks 120 ms: slower than the
// original 240 and 80, to keep under three flashes a second.
const SHOW_MS = 280;
const BLANK_MS = 120;
const SHAPES = ["circle", "square", "triangle"] as const;
const TONES = ["accent", "ink", "muted"] as const;
const TONE_WORDS = { accent: "coloured", ink: "dark", muted: "grey" };
type Item = { x: number; y: number; r: number; shape: number; tone: number };
type Change = "vanish" | "tone" | "shape";
type Scene = { items: Item[]; target: number; change: Change };

function makeScene(seed: number): Scene {
  let a = seed * 2654435761;
  const rand = () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const items: Item[] = [];
  for (let row = 0; row < 4; row++)
    for (let col = 0; col < 7; col++)
      items.push({
        x: 26 + col * 44.6 + (rand() - 0.5) * 18,
        y: 28 + row * 48 + (rand() - 0.5) * 16,
        r: 8 + rand() * 4,
        shape: Math.floor(rand() * 3),
        tone: Math.floor(rand() * 3),
      });
  const changes: Change[] = ["vanish", "tone", "shape"];
  return { items, target: Math.floor(rand() * items.length), change: changes[Math.floor(rand() * 3)] };
}

function Shape({ item, className }: { item: Item; className?: string }) {
  const { x, y, r } = item;
  const cls = `noe-shape is-${TONES[item.tone]}${className ? ` ${className}` : ""}`;
  if (SHAPES[item.shape] === "circle") return <circle className={cls} cx={x} cy={y} r={r} />;
  if (SHAPES[item.shape] === "square") return <rect className={cls} x={x - r * 0.88} y={y - r * 0.88} width={r * 1.76} height={r * 1.76} />;
  return <polygon className={cls} points={`${x},${y - r} ${x + r * 1.05},${y + r * 0.8} ${x - r * 1.05},${y + r * 0.8}`} />;
}

function describe(scene: Scene) {
  const it = scene.items[scene.target];
  const name = `${TONE_WORDS[TONES[it.tone]]} ${SHAPES[it.shape]}`;
  if (scene.change === "vanish") return `the ${name} that vanishes`;
  if (scene.change === "tone") return `the ${name} that turns ${TONE_WORDS[TONES[(it.tone + 1) % 3]]}`;
  return `the ${name} that turns into a ${SHAPES[(it.shape + 1) % 3]}`;
}

/** Change blindness: find the one shape that differs between two versions. */
function NoeFlicker() {
  const [seed, setSeed] = useState(1);
  const scene = useMemo(() => makeScene(seed), [seed]);
  const [playing, setPlaying] = useState(false);
  const [gap, setGap] = useState(true);
  // 0 the scene, 1 blank, 2 the changed copy, 3 blank.
  const [phase, setPhase] = useState(0);
  const [result, setResult] = useState<{ kind: "found" | "shown" | "miss"; ms?: number; gap?: boolean } | null>(null);
  const spent = useRef(0);
  const since = useRef(0);
  const svg = useRef<SVGSVGElement>(null);
  const done = result?.kind === "found" || result?.kind === "shown";

  useEffect(() => {
    if (!playing) return;
    const t = setTimeout(
      () => setPhase((p) => (gap ? (p + 1) % 4 : p < 2 ? 2 : 0)),
      phase % 2 ? BLANK_MS : SHOW_MS,
    );
    return () => clearTimeout(t);
  }, [playing, phase, gap]);

  const play = () => {
    if (playing) {
      spent.current += performance.now() - since.current;
      setPlaying(false);
      return;
    }
    since.current = performance.now();
    setPlaying(true);
  };
  const stop = (kind: "found" | "shown") => {
    const ms = spent.current + (playing ? performance.now() - since.current : 0);
    setPlaying(false);
    setPhase(2);
    setResult({ kind, ms, gap });
  };
  const fresh = (next: number) => {
    setSeed(next);
    setPlaying(false);
    setPhase(0);
    setResult(null);
    spent.current = 0;
  };
  const click = (e: PointerEvent) => {
    if (done || (!playing && !spent.current)) return;
    const r = svg.current!.getBoundingClientRect();
    const x = ((e.clientX - r.left) / r.width) * 320;
    const y = ((e.clientY - r.top) / r.height) * 200;
    let best = -1;
    let bestD = 20;
    scene.items.forEach((it, i) => {
      const d = Math.hypot(it.x - x, it.y - y);
      if (d < bestD) [best, bestD] = [i, d];
    });
    if (best === scene.target) stop("found");
    else setResult({ kind: "miss" });
  };

  const shown = phase % 2 ? [] : scene.items.map((it, i) => {
    if (i !== scene.target || phase === 0) return it;
    if (scene.change === "vanish") return null;
    return scene.change === "tone" ? { ...it, tone: (it.tone + 1) % 3 } : { ...it, shape: (it.shape + 1) % 3 };
  });
  const target = scene.items[scene.target];
  const seconds = result?.ms !== undefined ? (result.ms / 1000).toFixed(1) : "";

  let status = "Press Play, then click the shape that changes.";
  if (playing) status = gap ? "Click the shape that changes." : "No blank: the change should jump out.";
  else if (spent.current && !result) status = "Paused.";
  if (result?.kind === "miss") status = "Not that one. Keep looking.";
  if (result?.kind === "found") status = `Found in ${seconds} s ${result.gap ? "with" : "without"} the blank: ${describe(scene)}.`;
  if (result?.kind === "shown") status = `It was ${describe(scene)}.`;

  return (
    <div className="noe">
      <svg
        ref={svg}
        className="noe-scene"
        data-playing={playing || undefined}
        viewBox="0 0 320 200"
        role="img"
        aria-label={`A scene of ${scene.items.length} shapes. In the changed copy, one of them differs.`}
        onPointerDown={click}
      >
        {shown.map((it, i) => it && <Shape key={i} item={it} />)}
        {done && <circle className="noe-ring" cx={target.x} cy={target.y} r={target.r + 7} />}
      </svg>
      <div className="noe-controls">
        <button type="button" className="bloom-btn" onClick={play} disabled={done}>
          {playing ? "Pause" : spent.current ? "Resume" : "Play"}
        </button>
        <label className="noe-check">
          <input type="checkbox" checked={gap} onChange={(e) => setGap(e.target.checked)} />
          Blank between
        </label>
        <span className="noe-spacer" />
        <button type="button" className="bloom-btn is-quiet" onClick={() => stop("shown")} disabled={done}>
          Show me
        </button>
        <button type="button" className="bloom-btn is-quiet" onClick={() => fresh(seed + 1)}>
          New scene
        </button>
      </div>
      <p className="gist-stats" aria-live="polite">
        {status}
      </p>
    </div>
  );
}

// --- Lakoff -----------------------------------------------------------------

// Lakoff's five models of motherhood (Women, Fire, and Dangerous Things,
// ch. 4) and the compounds that pull them apart. Only what each word itself
// asserts or denies is marked; the rest is left open.
const MOTHER_MODELS = [
  ["birth", "Birth", "gave birth to the child"],
  ["genetic", "Genetic", "contributed the egg"],
  ["nurture", "Nurturance", "raises the child"],
  ["marital", "Marital", "is married to the father"],
  ["genealogy", "Genealogical", "is the closest female ancestor"],
] as const;
type MotherModel = (typeof MOTHER_MODELS)[number][0];
type Holds = Partial<Record<MotherModel, boolean>>;
const MOTHERS: { id: string; word: string; label: string; holds: Holds; note: string }[] = [
  { id: "mother", word: "mother", label: "mother", holds: { birth: true, genetic: true, nurture: true, marital: true, genealogy: true }, note: "With no modifier, all five models are taken to hold at once. That convergence is the central case." },
  { id: "step", word: "stepmother", label: "step-", holds: { marital: true, birth: false, genetic: false }, note: "Married to the father, without having given birth or contributed the egg." },
  { id: "adoptive", word: "adoptive mother", label: "adoptive", holds: { nurture: true, birth: false, genetic: false }, note: "Raises the child as its legal mother, without having given birth or contributed the egg." },
  { id: "birth", word: "birth mother", label: "birth", holds: { birth: true, nurture: false }, note: "Gave birth, and isn't the one raising the child. The word is used in contrast with an adoptive mother." },
  { id: "foster", word: "foster mother", label: "foster", holds: { nurture: true, birth: false, genetic: false }, note: "Raises the child for a time, without having given birth or contributed the egg." },
  { id: "surrogate", word: "surrogate mother", label: "surrogate", holds: { birth: true, nurture: false }, note: "Gives birth under an agreement to hand the child over. Whether she is also the genetic mother depends on the arrangement." },
  { id: "genetic", word: "genetic mother", label: "genetic", holds: { genetic: true, birth: false, nurture: false }, note: "Contributed the egg, and neither gave birth nor raises the child." },
  { id: "unwed", word: "unwed mother", label: "unwed", holds: { birth: true, nurture: true, marital: false }, note: "Gave birth and raises the child, without being married to the father. The word exists because the central case includes marriage." },
];
const holdsWord = (h: boolean | undefined) => (h === true ? "holds" : h === false ? "doesn't hold" : "left open");

/** The radial category for "mother": a centre where five models meet. */
function LakoffMother() {
  const [pick, setPick] = useDocState<string>("lakoff.mother", "step");
  const chosen = MOTHERS.find((m) => m.id === pick) ?? MOTHERS[0];
  const ring = MOTHERS.slice(1);
  const C = { x: 160, y: 96 };
  const at = (i: number) => {
    const a = -Math.PI / 2 + (i / ring.length) * Math.PI * 2;
    return { x: C.x + Math.cos(a) * 118, y: C.y + Math.sin(a) * 74 };
  };
  const press = (id: string) => setPick(id);
  const onKey = (e: KeyboardEvent, id: string) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      press(id);
    }
  };

  return (
    <div className="lk">
      <svg className="lk-radial" viewBox="0 0 320 192" role="group" aria-label="Kinds of mother, around the central case">
        {ring.map((m, i) => {
          const p = at(i);
          return <line key={m.id} className="lk-spoke" data-on={pick === m.id || undefined} x1={C.x} y1={C.y} x2={p.x} y2={p.y} />;
        })}
        {MOTHERS.map((m) => {
          const p = m.id === "mother" ? C : at(ring.indexOf(m));
          const w = m.label.length * 6.2 + 18;
          return (
            <g
              key={m.id}
              className={`lk-node${m.id === "mother" ? " is-centre" : ""}`}
              data-on={pick === m.id || undefined}
              role="button"
              tabIndex={0}
              aria-pressed={pick === m.id}
              aria-label={m.word}
              onClick={() => press(m.id)}
              onKeyDown={(e) => onKey(e, m.id)}
            >
              <rect x={p.x - w / 2} y={p.y - 11} width={w} height={22} rx={11} />
              <text x={p.x} y={p.y + 3.5} textAnchor="middle">
                {m.label}
              </text>
            </g>
          );
        })}
      </svg>
      <ul className="lk-models" aria-label={`Which models ${chosen.word} keeps`}>
        {MOTHER_MODELS.map(([id, name, gloss]) => {
          const h = chosen.holds[id];
          return (
            <li key={id} className="lk-model" data-holds={h === undefined ? "open" : String(h)} title={`${name}: ${gloss}`}>
              <span className="lk-model-name">{name}</span>
              <span className="lk-model-state">{holdsWord(h)}</span>
            </li>
          );
        })}
      </ul>
      <p className="gist-stats" aria-live="polite">
        <strong className="lk-word">{chosen.word}</strong> · {chosen.note}
      </p>
    </div>
  );
}

// Three metaphors from Metaphors We Live By and "The Contemporary Theory of
// Metaphor". Sentences mark the words that use a correspondence as
// {words|i,j}, where i and j index the metaphor's pairs.
type Metaphor = { id: string; name: string; source: string; target: string; pairs: [string, string][]; sentences: string[]; inference: [string, string] };
const METAPHORS: Metaphor[] = [
  {
    id: "journey",
    name: "Love is a journey",
    source: "Journey",
    target: "Love",
    pairs: [
      ["travellers", "the lovers"],
      ["the vehicle", "the relationship"],
      ["destinations", "the lovers' shared goals"],
      ["distance covered", "progress made together"],
      ["obstacles on the road", "difficulties"],
      ["a crossroads", "a choice about the relationship"],
    ],
    sentences: [
      "Look how {far we've come|3}.",
      "We're at a {crossroads|5}.",
      "We may have to {go our separate ways|0,2}.",
      "This relationship {isn't going anywhere|1,2}.",
      "We're {spinning our wheels|1}.",
      "It's been a {long, bumpy road|3,4}.",
      "Our marriage is {on the rocks|1,4}.",
    ],
    inference: [
      "When the vehicle is stuck, the travellers can try to get it moving again, or leave it and go their separate ways.",
      "When the relationship isn't working, the lovers can try to make it work again, or end it.",
    ],
  },
  {
    id: "war",
    name: "Argument is war",
    source: "War",
    target: "Argument",
    pairs: [
      ["opposing sides", "the people arguing"],
      ["positions held", "claims made"],
      ["attacking", "criticising"],
      ["defending", "supporting a claim with reasons"],
      ["strategy", "the plan of an argument"],
      ["victory and defeat", "persuading or giving way"],
    ],
    sentences: [
      "Your claims are {indefensible|1,3}.",
      "He {attacked every weak point|2} in my argument.",
      "His criticisms were {right on target|2}.",
      "I {demolished|2} his argument.",
      "I've never {won|5} an argument with him.",
      "If you use that {strategy|4}, he'll {wipe you out|5}.",
      "He {shot down|2} all of my arguments.",
    ],
    inference: [
      "A side that loses ground falls back to a position it can still defend.",
      "Someone who concedes a point falls back on a weaker claim they can still support.",
    ],
  },
  {
    id: "money",
    name: "Time is money",
    source: "Money",
    target: "Time",
    pairs: [
      ["money", "time"],
      ["spending it", "passing time on an activity"],
      ["saving it", "finishing sooner, so time is left over"],
      ["wasting it", "passing time on nothing worth it"],
      ["investing it", "putting time into something that pays back later"],
      ["a price", "the time something takes from you"],
      ["running out of it", "having no time left"],
    ],
    sentences: [
      "You're {wasting|0,3} my time.",
      "This gadget will {save|2} you hours.",
      "How do you {spend|1} your time these days?",
      "That flat tyre {cost|5} me an hour.",
      "I've {invested|4} a lot of time in her.",
      "You're {running out of|6} time.",
      "Is that {worth your while|0}?",
    ],
    inference: [
      "Money saved on one thing can be spent on another.",
      "Time saved on one thing can be used for another.",
    ],
  },
];
type Seg = { text: string; uses?: number[] };
const parseSentence = (s: string): Seg[] => {
  const out: Seg[] = [];
  let last = 0;
  for (const m of s.matchAll(/\{([^|}]+)\|([\d,]+)\}/g)) {
    if (m.index! > last) out.push({ text: s.slice(last, m.index) });
    out.push({ text: m[1], uses: m[2].split(",").map(Number) });
    last = m.index! + m[0].length;
  }
  if (last < s.length) out.push({ text: s.slice(last) });
  return out;
};
const usesOf = (segs: Seg[]) => segs.flatMap((s) => s.uses ?? []);

/** A conceptual metaphor as a mapping, and the everyday sentences that use it. */
function LakoffMetaphor() {
  const [which, setWhich] = useDocState<string>("lakoff.metaphor", "journey");
  const [focus, setFocus] = useState<{ kind: "sentence" | "pair"; i: number }>({ kind: "sentence", i: 0 });
  const m = METAPHORS.find((x) => x.id === which) ?? METAPHORS[0];
  const sentences = useMemo(() => m.sentences.map(parseSentence), [m]);
  const lit = new Set(focus.kind === "pair" ? [focus.i] : usesOf(sentences[focus.i] ?? []));
  const usedBy = (i: number) => sentences.filter((s) => usesOf(s).includes(i)).length;

  const choose = (id: string) => {
    setWhich(id);
    setFocus({ kind: "sentence", i: 0 });
  };
  let status: string;
  if (focus.kind === "pair") {
    const [s, t] = m.pairs[focus.i];
    const n = usedBy(focus.i);
    status = `${s} → ${t} · used by ${n} of these sentences`;
  } else {
    const n = lit.size;
    status = `${n} correspondence${n === 1 ? "" : "s"} in use: ${[...lit].map((i) => m.pairs[i][0]).join(", ")}`;
  }

  return (
    <div className="lk">
      <div className="lk-tabs" role="group" aria-label="Metaphor">
        {METAPHORS.map((x) => (
          <button key={x.id} type="button" className="bloom-btn is-quiet" aria-pressed={x.id === m.id} onClick={() => choose(x.id)}>
            {x.name}
          </button>
        ))}
      </div>
      <div className="lk-map" role="group" aria-label={`${m.name}: correspondences`}>
        <span className="lk-head">{m.source}</span>
        <span className="lk-head" aria-hidden="true" />
        <span className="lk-head">{m.target}</span>
        {m.pairs.map(([s, t], i) => (
          <button
            key={i}
            type="button"
            className="lk-pair"
            data-lit={lit.has(i) || undefined}
            aria-pressed={focus.kind === "pair" && focus.i === i}
            onClick={() => setFocus({ kind: "pair", i })}
          >
            <span>{s}</span>
            <span className="lk-arrow" aria-hidden="true">→</span>
            <span>{t}</span>
          </button>
        ))}
      </div>
      <ul className="lk-sentences">
        {sentences.map((segs, i) => {
          const on = focus.kind === "sentence" ? focus.i === i : usesOf(segs).includes(focus.i);
          return (
            <li key={i}>
              <button
                type="button"
                className="lk-sentence"
                data-lit={on || undefined}
                aria-pressed={focus.kind === "sentence" && focus.i === i}
                onClick={() => setFocus({ kind: "sentence", i })}
              >
                {segs.map((s, j) => (s.uses ? <mark key={j}>{s.text}</mark> : <span key={j}>{s.text}</span>))}
              </button>
            </li>
          );
        })}
      </ul>
      <div className="lk-infer">
        <p><span className="lk-infer-tag">{m.source}</span>{m.inference[0]}</p>
        <p><span className="lk-infer-tag">{m.target}</span>{m.inference[1]}</p>
      </div>
      <p className="gist-stats" aria-live="polite">
        {status}
      </p>
    </div>
  );
}

// "Next Wednesday's meeting has been moved forward two days." Which way
// "forward" points depends on whether you move through time or time moves
// past you.
const WEEK = ["Mon", "Tue", "Wed", "Thu", "Fri"];
const WED = 2;
type TimeView = "ego" | "time";
const TIME_VIEWS: { id: TimeView; label: string; to: number; why: string }[] = [
  { id: "ego", label: "You move through time", to: 4, why: "You are travelling toward the future, so forward is further along your way: Friday." },
  { id: "time", label: "Time moves toward you", to: 0, why: "The days are coming toward you, so forward is further along theirs, nearer the present: Monday." },
];
const DW = 320;
const dayX = (d: number) => 44 + d * 58;

function LakoffWednesday() {
  const [view, setView] = useDocState<TimeView>("lakoff.wednesday", "ego");
  const v = TIME_VIEWS.find((x) => x.id === view)!;
  const dir = v.to > WED ? 1 : -1;
  return (
    <div className="lk">
      <p className="lk-quote">“Next Wednesday's meeting has been moved forward two days.”</p>
      <div className="lk-tabs" role="group" aria-label="How you picture time">
        {TIME_VIEWS.map((x) => (
          <button key={x.id} type="button" className="bloom-btn is-quiet" aria-pressed={x.id === view} onClick={() => setView(x.id)}>
            {x.label}
          </button>
        ))}
      </div>
      <svg className="lk-week" viewBox={`0 0 ${DW} 104`} role="img" aria-label={`The meeting moves from Wednesday to ${WEEK[v.to] === "Fri" ? "Friday" : "Monday"}.`}>
        <defs>
          <marker id="lk-head" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
            <path d="M0,0 L8,4 L0,8 Z" className="lk-head-mark" />
          </marker>
        </defs>
        <line className="lk-rail" x1={14} x2={DW - 10} y1={58} y2={58} />
        {WEEK.map((d, i) => (
          <g key={d}>
            <line className="lk-rail" x1={dayX(i)} x2={dayX(i)} y1={53} y2={63} />
            <text className="noe-label" x={dayX(i)} y={78} textAnchor="middle">
              {d}
            </text>
          </g>
        ))}
        <circle className="lk-meet-old" cx={dayX(WED)} cy={58} r={7} />
        <circle className="lk-meet" cx={dayX(v.to)} cy={58} r={7} />
        <path className="lk-hop" d={`M${dayX(WED)},48 Q${(dayX(WED) + dayX(v.to)) / 2},24 ${dayX(v.to) - dir * 6},46`} markerEnd="url(#lk-head)" />
        <text className="noe-label" x={(dayX(WED) + dayX(v.to)) / 2} y={24} textAnchor="middle">
          forward
        </text>
        {view === "ego" ? (
          <>
            <circle className="lk-you" cx={20} cy={96} r={4} />
            <line className="lk-flow" x1={28} x2={130} y1={96} y2={96} markerEnd="url(#lk-head)" />
            <text className="noe-label" x={138} y={99}>you move toward the future</text>
          </>
        ) : (
          <>
            <circle className="lk-you" cx={20} cy={96} r={4} />
            <line className="lk-flow" x1={130} x2={28} y1={96} y2={96} markerEnd="url(#lk-head)" />
            <text className="noe-label" x={138} y={99}>the days come toward you</text>
          </>
        )}
      </svg>
      <p className="gist-stats" aria-live="polite">
        {v.why}
      </p>
    </div>
  );
}

// --- Extended mind -----------------------------------------------------------

// Clark and Chalmers's Tetris cases (Analysis 1998, after Kirsh and Maglio
// 1994): a turn through 90° on screen takes about 100 ms plus about 200 ms
// to select the button; in the mind, about 1000 ms. The implant turns as
// fast as the computer; the paper gives no figure for triggering it.
type RotateMode = "head" | "button" | "implant";
const ROTATE_MODES: { id: RotateMode; label: string; ms: number; delay: number; inHead: boolean; note: string }[] = [
  { id: "head", label: "In the head", ms: 1000, delay: 0, inHead: true, note: "About 1000 ms a turn, imagined. Nobody doubts this is thinking." },
  { id: "button", label: "Rotate button", ms: 300, delay: 200, inHead: false, note: "About 200 ms to select the button and 100 ms for the turn, done on the screen." },
  { id: "implant", label: "Neural implant", ms: 100, delay: 0, inHead: true, note: "As fast as the computer's turn, done in the head. The paper calls it on a par with the first case." },
];
const L_CELLS = [[0, 0], [0, 1], [0, 2], [1, 2]];
const CELL = 22;

function LShape({ cx, cy, className }: { cx: number; cy: number; className: string }) {
  return (
    <>
      {L_CELLS.map(([x, y]) => (
        <rect key={`${x}${y}`} className={className} x={cx - CELL + x * CELL} y={cy - 1.5 * CELL + y * CELL} width={CELL} height={CELL} />
      ))}
    </>
  );
}

/** Turning a Tetris shape into its slot three ways, each turn charged its time. */
function ExtRotate() {
  const [modeId, setModeId] = useDocState<RotateMode>("ext.rotate", "head");
  const mode = ROTATE_MODES.find((m) => m.id === modeId) ?? ROTATE_MODES[0];
  const [round, setRound] = useState(1);
  const start = (round * 3) % 4;
  const target = (start + 1 + (round % 3)) % 4;
  const [turns, setTurns] = useState<RotateMode[]>([]);
  const [busy, setBusy] = useState(false);
  const timers = useRef<number[]>([]);
  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  // Turns made so far, plus one in flight once its delay has passed.
  const [shown, setShown] = useState(0);
  const quarter = (start + shown) % 4;
  const fits = !busy && quarter === target;
  const ms = turns.reduce((t, id) => t + (ROTATE_MODES.find((m) => m.id === id)?.ms ?? 0), 0);
  const imagined = turns.length > 0 && ROTATE_MODES.find((m) => m.id === turns[turns.length - 1])?.inHead;

  const turn = () => {
    if (busy || fits) return;
    setBusy(true);
    setTurns((t) => [...t, mode.id]);
    timers.current.push(window.setTimeout(() => setShown((s) => s + 1), mode.delay));
    timers.current.push(window.setTimeout(() => setBusy(false), mode.ms));
  };
  const fresh = () => {
    timers.current.forEach(clearTimeout);
    timers.current = [];
    setRound((r) => r + 1);
    setTurns([]);
    setShown(0);
    setBusy(false);
  };

  const P = { x: 75, y: 66 };
  const S = { x: 205, y: 66 };
  const where = (ids: RotateMode[]) => {
    const head = ids.filter((id) => ROTATE_MODES.find((m) => m.id === id)?.inHead).length;
    if (head === ids.length) return "all in the head";
    if (head === 0) return "all on the screen";
    return `${head} in the head, ${ids.length - head} on the screen`;
  };
  let status = mode.note;
  if (fits && turns.length) status = `It fits. ${turns.length} turn${turns.length === 1 ? "" : "s"}, ${ms} ms, ${where(turns)}.`;
  else if (fits) status = "Already the right way round. Try a new shape.";

  return (
    <div className="ext">
      <div className="lk-tabs" role="group" aria-label="How the shape is turned">
        {ROTATE_MODES.map((m) => (
          <button key={m.id} type="button" className="bloom-btn is-quiet" aria-pressed={m.id === mode.id} onClick={() => setModeId(m.id)}>
            {m.label}
          </button>
        ))}
      </div>
      <svg className="ext-stage" viewBox="0 0 280 124" role="img" aria-label={`An L-shaped piece and the slot it has to fit. It needs ${(target - quarter + 4) % 4} more quarter turns.`}>
        <text className="noe-label" x={P.x} y={14} textAnchor="middle">{imagined ? "imagined" : "on the screen"}</text>
        <text className="noe-label" x={S.x} y={14} textAnchor="middle">the slot</text>
        <g transform={`rotate(${target * 90} ${S.x} ${S.y})`}>
          <LShape cx={S.x} cy={S.y} className="ext-slot" />
        </g>
        <g
          className="ext-turn"
          style={{ transform: `rotate(${(start + shown) * 90}deg)`, transformOrigin: `${P.x}px ${P.y}px`, transitionDuration: `${mode.ms - mode.delay}ms` }}
        >
          <LShape cx={P.x} cy={P.y} className={imagined ? "ext-ghost" : "ext-piece"} />
        </g>
        {fits && turns.length > 0 && <text className="noe-label ext-fit" x={140} y={70} textAnchor="middle">fits</text>}
      </svg>
      <div className="ext-bar" aria-hidden="true">
        {turns.map((id, i) => {
          const m = ROTATE_MODES.find((x) => x.id === id)!;
          return <span key={i} data-head={m.inHead || undefined} style={{ flexBasis: `${(m.ms / 3000) * 100}%` }} />;
        })}
      </div>
      <div className="noe-controls">
        <button type="button" className="bloom-btn" onClick={turn} disabled={busy || fits}>
          Turn 90°
        </button>
        <span className="bloom-slider-val ext-ms">{ms} ms</span>
        <span className="noe-spacer" />
        <button type="button" className="bloom-btn is-quiet" onClick={fresh}>
          New shape
        </button>
      </div>
      <p className="gist-stats" aria-live="polite">
        {status}
      </p>
    </div>
  );
}

// The four features of Otto's case (Clark and Chalmers 1998, §5), tried on
// stores the paper discusses (internet, partner) and ones it doesn't.
const OTTO_CONDITIONS = [
  ["constant", "Constant", "there whenever it's needed"],
  ["direct", "Direct", "read without difficulty"],
  ["trusted", "Trusted", "taken at its word"],
  ["endorsed", "Endorsed", "knowingly put there"],
] as const;
type OttoCondition = (typeof OTTO_CONDITIONS)[number][0];
const STORES: { id: string; label: string; holds: Partial<Record<OttoCondition, boolean>>; verdict: string; note: string }[] = [
  { id: "inga", label: "Inga's memory", holds: { constant: true, direct: true, trusted: true, endorsed: true }, verdict: "counts", note: "The baseline the parity test compares with. Her belief about the museum waits in memory until she needs it." },
  { id: "otto", label: "Otto's notebook", holds: { constant: true, direct: true, trusted: true, endorsed: true }, verdict: "counts", note: "He carries it everywhere, finds the page easily, takes what it says at face value, and wrote it there himself." },
  { id: "phone", label: "Notes on a phone", holds: { constant: true, direct: true, trusted: true, endorsed: true }, verdict: "counts", note: "Notes you typed yourself, on a phone you never leave behind, are Otto's notebook in a new case." },
  { id: "partner", label: "A close partner", holds: { direct: true, trusted: true }, verdict: "may count", note: "In “an unusually interdependent couple”, the paper says, one partner's beliefs may play this role for the other. Whether they're always there, and whether you endorsed what they hold, varies." },
  { id: "web", label: "Web search", holds: { constant: true, direct: false, trusted: false, endorsed: false }, verdict: "doesn't count", note: "On the phone, so always to hand. But you have to search and sift, you weigh what comes back, and you never vetted most of it. The paper: “likely to fail on multiple counts”." },
  { id: "library", label: "A library book", holds: { constant: false, direct: false, endorsed: false }, verdict: "doesn't count", note: "Somewhere else most of the time, slow to find in, and written by someone you've never checked." },
];

/** Clark and Chalmers's four conditions, tried on six stores of information. */
function ExtOtto() {
  const [pick, setPick] = useDocState<string>("ext.store", "otto");
  const store = STORES.find((s) => s.id === pick) ?? STORES[1];
  return (
    <div className="ext">
      <div className="lk-tabs" role="group" aria-label="Store of information">
        {STORES.map((s) => (
          <button key={s.id} type="button" className="bloom-btn is-quiet" aria-pressed={s.id === store.id} onClick={() => setPick(s.id)}>
            {s.label}
          </button>
        ))}
      </div>
      <ul className="lk-models ext-conditions">
        {OTTO_CONDITIONS.map(([id, name, gloss]) => {
          const h = store.holds[id];
          return (
            <li key={id} className="lk-model" data-holds={h === undefined ? "open" : String(h)}>
              <span className="lk-model-name">{name}</span>
              <span className="lk-model-state">{gloss}</span>
              <span className="lk-model-state">{holdsWord(h)}</span>
            </li>
          );
        })}
      </ul>
      <p className="gist-stats" aria-live="polite">
        <span className="lk-word">{store.label}: {store.verdict}.</span> {store.note}
      </p>
    </div>
  );
}

// Ballard, Hayhoe and Pelz's block copying (1995), with the model covered so
// that each look is a press and can be counted.
const GLYPHS = ["circle", "square", "triangle", "diamond"] as const;
const BLOCK_N = 8;

function Glyph({ g }: { g: number }) {
  const shape = GLYPHS[g];
  return (
    <svg className="ext-glyph" viewBox="0 0 20 20" aria-hidden="true">
      {shape === "circle" && <circle cx={10} cy={10} r={7} />}
      {shape === "square" && <rect x={3.5} y={3.5} width={13} height={13} />}
      {shape === "triangle" && <polygon points="10,2.5 17.5,16.5 2.5,16.5" />}
      {shape === "diamond" && <polygon points="10,2 18,10 10,18 2,10" />}
    </svg>
  );
}

function makePattern(seed: number) {
  let a = seed * 2246822519;
  const rand = () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  // Two of each shape, shuffled, so no pattern is mostly one shape.
  const out = Array.from({ length: BLOCK_N }, (_, i) => i % GLYPHS.length);
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/** Copy a covered pattern, looking only while a button is held. */
function ExtBlocks() {
  const [seed, setSeed] = useState(1);
  const model = useMemo(() => makePattern(seed), [seed]);
  const [copy, setCopy] = useState<(number | null)[]>(() => Array(BLOCK_N).fill(null));
  const [pick, setPick] = useState(0);
  const [looking, setLooking] = useState(false);
  const [looks, setLooks] = useState(0);

  const placed = copy.filter((c) => c !== null).length;
  const full = placed === BLOCK_N;
  const wrong = full ? copy.filter((c, i) => c !== model[i]).length : 0;
  const done = full && wrong === 0;

  const look = (on: boolean) => {
    if (on && !looking && !done) setLooks((n) => n + 1);
    setLooking(on && !done);
  };
  const place = (i: number) => {
    if (done) return;
    setCopy((c) => c.map((v, j) => (j === i ? (v === pick ? null : pick) : v)));
  };
  const fresh = () => {
    setSeed((s) => s + 1);
    setCopy(Array(BLOCK_N).fill(null));
    setLooks(0);
    setLooking(false);
  };

  let status = "Hold the button to look at the model.";
  if (looks) status = `${looks} look${looks === 1 ? "" : "s"}, ${placed} of ${BLOCK_N} placed.`;
  if (full && wrong) status = `${wrong} square${wrong === 1 ? "" : "s"} differ${wrong === 1 ? "s" : ""}. Look again and fix ${wrong === 1 ? "it" : "them"}.`;
  if (done) status = `Copied with ${looks} look${looks === 1 ? "" : "s"} for ${BLOCK_N} blocks. Ballard's subjects, free to glance at will, often looked twice for one block.`;

  return (
    <div className="ext">
      <div className="ext-boards">
        <div className="ext-side">
          <span className="lk-head">Model</span>
          <div className="ext-board" aria-label={looking ? "The model" : "The model, covered"} role="group">
            {model.map((g, i) => (
              <span key={i} className="ext-sq">
                {(looking || done) && <Glyph g={g} />}
              </span>
            ))}
            {!looking && !done && <span className="ext-cover">covered</span>}
          </div>
        </div>
        <div className="ext-side">
          <span className="lk-head">Your copy</span>
          <div className="ext-board" role="group" aria-label="Your copy">
            {copy.map((g, i) => (
              <button
                key={i}
                type="button"
                className="ext-sq"
                data-wrong={(full && g !== model[i]) || undefined}
                aria-label={`Square ${i + 1}: ${g === null ? "empty" : GLYPHS[g]}`}
                onClick={() => place(i)}
              >
                {g !== null && <Glyph g={g} />}
              </button>
            ))}
          </div>
        </div>
      </div>
      <div className="noe-controls">
        <button
          type="button"
          className="bloom-btn ext-look"
          aria-pressed={looking}
          disabled={done}
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            look(true);
          }}
          onPointerUp={() => look(false)}
          onPointerCancel={() => look(false)}
          onKeyDown={(e: KeyboardEvent) => {
            if ((e.key === " " || e.key === "Enter") && !e.repeat) {
              e.preventDefault();
              look(true);
            }
          }}
          onKeyUp={(e: KeyboardEvent) => {
            if (e.key === " " || e.key === "Enter") look(false);
          }}
          onBlur={() => look(false)}
          onContextMenu={(e) => e.preventDefault()}
        >
          Hold to look
        </button>
        <div className="ext-palette" role="group" aria-label="Shape to place">
          {GLYPHS.map((name, g) => (
            <button key={name} type="button" className="ext-sq" aria-pressed={g === pick} aria-label={name} onClick={() => setPick(g)}>
              <Glyph g={g} />
            </button>
          ))}
        </div>
        <span className="noe-spacer" />
        <button type="button" className="bloom-btn is-quiet" onClick={fresh}>
          New pattern
        </button>
      </div>
      <p className="gist-stats" aria-live="polite">
        {status}
      </p>
    </div>
  );
}

export const FIGURES: FigureRegistry = {
  ...FID_FIGURES,
  ...OIDC_FIGURES,
  ...RSA_FIGURES,
  ...BATCH_FIGURES,
  ...INTRO_FIGURES,
  ...CODE_REVIEW_FIGURES,
  "rw-versions": RwVersions,
  "rw-skill-steps": RwSkillSteps,
  "ext-rotate": ExtRotate,
  "ext-otto": ExtOtto,
  "ext-blocks": ExtBlocks,
  "lakoff-mother": LakoffMother,
  "lakoff-metaphor": LakoffMetaphor,
  "lakoff-wednesday": LakoffWednesday,
  "bloom-bits": BloomBits,
  "bloom-rate": BloomRate,
  "gist-search": GistSearch,
  "gist-nearest": GistNearest,
  "gist-exclude": GistExclude,
  "gin-lookup": GinLookup,
  "gin-pending": GinPending,
  "gin-gaps": GinGaps,
  "gin-trigrams": GinTrigrams,
  "flux-reconcile": FluxReconcile,
  "flux-depends": FluxDepends,
  "flux-policy": FluxPolicy,
  "noe-wheelchair": NoeWheelchair,
  "noe-plate": NoePlate,
  "noe-flicker": NoeFlicker,
};
