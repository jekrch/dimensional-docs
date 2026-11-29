import { useDocState } from "../src/index";
import { COSTS, MEASURED, NETWORKS, loadTime, pageReads, totalReads, wire, type CommitMode, type LoadCost, type SendMode, type WireMode } from "./batching";

const fmt = (n: number) => Math.round(n).toLocaleString("en");

/** A duration in the unit a person would say it in. */
function duration(ms: number): string {
  if (ms < 1000) return `${Math.round(ms)} ms`;
  const s = ms / 1000;
  if (s < 60) return `${s < 10 ? s.toFixed(1) : Math.round(s)} s`;
  const min = Math.floor(s / 60);
  if (min < 60) return `${min} min ${Math.round(s % 60)} s`;
  return `${Math.floor(min / 60)} h ${min % 60} min`;
}

// --- where the time goes ------------------------------------------------------

const LOAD_ROWS = 1_000_000;
const BATCHES = [1, 10, 100, 1000, 10000];
const COMMITS: { id: CommitMode; label: string }[] = [
  { id: "statement", label: "Every statement" },
  { id: "batch", label: "Every batch" },
  { id: "once", label: "Once at the end" },
];
const SENDS: { id: SendMode; label: string }[] = [
  { id: "statement", label: "One statement per batch" },
  { id: "pipeline", label: "Pipelined statements" },
];
const PARTS: { id: keyof Omit<LoadCost, "total" | "statementCount" | "waitCount" | "commitCount">; label: string }[] = [
  { id: "network", label: "network" },
  { id: "statements", label: "per statement" },
  { id: "commits", label: "commits" },
  { id: "rows", label: "rows" },
];

/** A million rows loaded at each batch size, and what share of the time is overhead. */
function BatchCost() {
  const [s, setS] = useDocState<{ net: string; commit: CommitMode; send: SendMode }>("batch.cost", { net: "local", commit: "statement", send: "statement" });
  const send = s.send ?? "statement";
  const net = NETWORKS.find((n) => n.id === s.net) ?? NETWORKS[0];
  const loads = BATCHES.map((b) => ({ batch: b, cost: loadTime(LOAD_ROWS, b, net.ms, s.commit, send) }));

  return (
    <div className="batch">
      <div className="batch-controls">
        <div className="gin-tabs" role="group" aria-label="Distance to the database">
          {NETWORKS.map((n) => (
            <button key={n.id} type="button" className="bloom-btn is-quiet" aria-pressed={n.id === net.id} onClick={() => setS({ ...s, net: n.id })}>
              {n.label}
            </button>
          ))}
        </div>
        <div className="gin-tabs" role="group" aria-label="How a batch is sent">
          {SENDS.map((m) => (
            <button key={m.id} type="button" className="bloom-btn is-quiet" aria-pressed={m.id === send} onClick={() => setS({ ...s, send: m.id })}>
              {m.label}
            </button>
          ))}
        </div>
        <div className="gin-tabs" role="group" aria-label="When to commit">
          {COMMITS.map((c) => (
            <button key={c.id} type="button" className="bloom-btn is-quiet" aria-pressed={c.id === s.commit} onClick={() => setS({ ...s, commit: c.id })}>
              Commit {c.label.toLowerCase()}
            </button>
          ))}
        </div>
      </div>
      <ul className="batch-loads">
        {loads.map(({ batch, cost }) => {
          const measured = net.measured && MEASURED[`${batch === 1 ? "statement" : send}/${batch}/${s.commit}`]?.[net.measured];
          return (
            <li key={batch} className="batch-load">
              <span className="batch-size">
                {fmt(batch)} row{batch === 1 ? "" : "s"}
              </span>
              <span
                className="batch-bar"
                role="img"
                aria-label={PARTS.map((p) => `${p.label} ${Math.round((cost[p.id] / cost.total) * 100)}%`).join(", ")}
              >
                {PARTS.map((p) => (
                  <span key={p.id} className="batch-part" data-part={p.id} style={{ width: `${(cost[p.id] / cost.total) * 100}%` }} />
                ))}
              </span>
              <span className="batch-time">
                {duration(cost.total)}
                {measured ? <span className="batch-measured"> · measured {duration(LOAD_ROWS / measured * 1000)}</span> : null}
              </span>
            </li>
          );
        })}
      </ul>
      <div className="batch-legend" aria-hidden="true">
        {PARTS.map((p) => (
          <span key={p.id} data-part={p.id}>
            {p.label}
          </span>
        ))}
      </div>
      <p className="gist-stats" aria-live="polite">
        {fmt(LOAD_ROWS)} rows per load ·{" "}
        {s.commit === "statement" ? "each statement commits on its own" : s.commit === "batch" ? "each batch commits together" : "one transaction for the whole load"} ·{" "}
        {+(net.ms + COSTS.statementMs).toFixed(2)} ms per wait, {COSTS.pipelinedMs} ms per pipelined statement, {COSTS.commitMs} ms per commit, {COSTS.rowMs} ms per row
        {net.measured ? " · measured times scaled up from smaller runs" : ""}
      </p>
    </div>
  );
}

// --- the wire -------------------------------------------------------------------

const WIRE_MODES: { id: WireMode; label: string; measured: string }[] = [
  { id: "serial", label: "One at a time", measured: "3.3 s" },
  { id: "pipeline", label: "Pipelined", measured: "15 ms" },
  { id: "single", label: "One statement", measured: "9.1 ms" },
];
const WIRE_ROWS = 4;
const WW = 340;
const WH = 250;
const WX = { client: 120, server: 310 };
const WY0 = 26;
const WIRE_MAX = wire("serial", WIRE_ROWS).total;
const wy = (t: number) => WY0 + (t / WIRE_MAX) * (WH - WY0 - 14);

/** The messages between client and server for four rows inserted three ways. */
function BatchWire() {
  const [mode, setMode] = useDocState<WireMode>("batch.wire", "serial");
  const w = wire(mode, WIRE_ROWS);
  const ends = WIRE_MODES.map((m) => ({ ...m, total: wire(m.id, WIRE_ROWS).total }));

  return (
    <div className="batch">
      <div className="gin-tabs" role="group" aria-label="How the rows are sent">
        {WIRE_MODES.map((m) => (
          <button key={m.id} type="button" className="bloom-btn is-quiet" aria-pressed={m.id === mode} onClick={() => setMode(m.id)}>
            {m.label}
          </button>
        ))}
      </div>
      <svg
        className="batch-wire"
        viewBox={`0 0 ${WW} ${WH}`}
        role="img"
        aria-label={`${WIRE_ROWS} rows sent ${WIRE_MODES.find((m) => m.id === mode)!.label.toLowerCase()}: ${w.statements} statement${w.statements === 1 ? "" : "s"}, the client waits ${w.waits} round trip${w.waits === 1 ? "" : "s"}, done after ${w.total.toFixed(1)} one-way latencies.`}
      >
        <defs>
          {(["up", "down"] as const).map((d) => (
            <marker key={d} id={`batch-arrow-${d}`} viewBox="0 0 6 6" refX="5.5" refY="3" markerWidth="6" markerHeight="6" orient="auto">
              <path d="M0,0 L6,3 L0,6 z" className="batch-arrowhead" data-dir={d} />
            </marker>
          ))}
        </defs>
        <text className="noe-label batch-lane-label" x={WX.client} y={12} textAnchor="middle">
          client
        </text>
        <text className="noe-label batch-lane-label" x={WX.server} y={12} textAnchor="middle">
          server
        </text>
        <line className="batch-lane" x1={WX.client} x2={WX.client} y1={WY0 - 6} y2={WH - 8} />
        <line className="batch-lane" x1={WX.server} x2={WX.server} y1={WY0 - 6} y2={WH - 8} />
        {ends.map((e) => (
          <g key={e.id} className="batch-end" data-current={e.id === mode || undefined}>
            <line x1={8} x2={WX.client} y1={wy(e.total)} y2={wy(e.total)} />
            <text className="noe-label" x={WX.client - 6} y={wy(e.total) - 3} textAnchor="end">
              {e.id === mode ? "done" : e.label.toLowerCase()}
            </text>
          </g>
        ))}
        {w.serverBusy.map((b, i) => (
          <rect key={i} className="batch-busy" x={WX.server - 4} width={8} y={wy(b.t0)} height={Math.max(1.5, wy(b.t1) - wy(b.t0))} rx={1.5} />
        ))}
        {w.msgs.map((m, i) => (
          <line
            key={i}
            className="batch-msg"
            data-dir={m.dir}
            x1={m.dir === "up" ? WX.client : WX.server - 5}
            x2={m.dir === "up" ? WX.server - 5 : WX.client}
            y1={wy(m.t0)}
            y2={wy(m.t1)}
            markerEnd={`url(#batch-arrow-${m.dir})`}
          />
        ))}
      </svg>
      <div className="batch-legend" aria-hidden="true">
        <span data-part="up">statement sent</span>
        <span data-part="down">reply</span>
        <span data-part="busy">server working</span>
      </div>
      <p className="gist-stats" aria-live="polite">
        {WIRE_ROWS} rows · {w.statements} statement{w.statements === 1 ? "" : "s"} parsed, planned and run · the client waits {w.waits} round trip
        {w.waits === 1 ? "" : "s"} · done after {w.total.toFixed(1)} one-way latencies
        {ends
          .filter((e) => e.id !== mode)
          .map((e) => ` · ${e.label.toLowerCase()}: ${e.total.toFixed(1)}`)
          .join("")}{" "}
        · measured 3 ms away, 1,000 rows in one transaction: {WIRE_MODES.find((m) => m.id === mode)!.measured}
      </p>
    </div>
  );
}

// --- paging -----------------------------------------------------------------------

const PAGE_SIZE = 1000;
const PAGE_COUNT = 20;
const STRATEGIES = [
  { id: "offset" as const, label: "OFFSET", sql: (p: number) => `ORDER BY id LIMIT 1000 OFFSET ${fmt((p - 1) * PAGE_SIZE)}` },
  { id: "keyset" as const, label: "Keyset", sql: (p: number) => `WHERE id > ${fmt((p - 1) * PAGE_SIZE)} ORDER BY id LIMIT 1000` },
];

/** The index entries each strategy reads to return one page, and all the pages so far. */
function BatchPages() {
  const [page, setPage] = useDocState<number>("batch.page", 12);

  return (
    <div className="batch">
      {STRATEGIES.map((st) => {
        const r = pageReads(st.id, page, PAGE_SIZE);
        return (
          <section key={st.id} className="batch-strategy" aria-label={st.label}>
            <h4 className="gin-label">{st.label}</h4>
            <code className="batch-sql">{st.sql(page)}</code>
            <ol className="batch-pages" aria-hidden="true">
              {Array.from({ length: PAGE_COUNT }, (_, i) => {
                const p = i + 1;
                const state = p === page ? "returned" : st.id === "offset" && p < page ? "skipped" : undefined;
                return <li key={p} className="batch-page" data-state={state} />;
              })}
            </ol>
            <p className="gist-stats">
              page {page}: {fmt(r.skipped + r.returned)} entries read for {fmt(r.returned)} returned · pages 1–{page}: {fmt(totalReads(st.id, page, PAGE_SIZE))} read
            </p>
          </section>
        );
      })}
      <label className="noe-slider">
        <span className="bloom-slider-name">Page</span>
        <input type="range" min={1} max={PAGE_COUNT} value={page} onChange={(e) => setPage(Number(e.target.value))} />
        <span className="bloom-slider-val">{page}</span>
      </label>
      <p className="gist-stats" aria-live="polite">
        A table of {fmt(PAGE_COUNT * PAGE_SIZE)} rows read a page of {fmt(PAGE_SIZE)} at a time. Reading every page: OFFSET walks{" "}
        {fmt(totalReads("offset", PAGE_COUNT, PAGE_SIZE))} entries, keyset {fmt(totalReads("keyset", PAGE_COUNT, PAGE_SIZE))}.
      </p>
    </div>
  );
}

export const BATCH_FIGURES = {
  "batch-cost": BatchCost,
  "batch-wire": BatchWire,
  "batch-pages": BatchPages,
};
