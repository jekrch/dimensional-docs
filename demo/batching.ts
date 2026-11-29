// The cost model behind the batching example's figures, calibrated to
// measurements on a real Postgres (PostgreSQL 19.0, postgres.js 4.1, fsync
// and synchronous_commit on, a four-column table with a primary key).

/** What one load costs, in milliseconds, split by where the time went. */
export interface LoadCost {
  /** Waiting for the network, once per round trip the client waits out. */
  network: number;
  /** The driver and server's work per statement: send, parse, plan, start. */
  statements: number;
  /** Waiting for the write-ahead log to reach disk, once per commit. */
  commits: number;
  /** Storing the rows themselves. */
  rows: number;
  total: number;
  /** How many statements, waits and commits the load took. */
  statementCount: number;
  waitCount: number;
  commitCount: number;
}

/** Each statement commits on its own, each batch commits together, or the load is one transaction. */
export type CommitMode = "statement" | "batch" | "once";
/** A batch is one multi-row statement, or one-row statements pipelined. */
export type SendMode = "statement" | "pipeline";

/** Fitted to the measurements on the test machine. */
export const COSTS = {
  /** A statement the client waits for, over loopback: driver, kernel and server turnaround. */
  statementMs: 0.35,
  /** Each further statement inside a pipeline, with no wait of its own. */
  pipelinedMs: 0.0055,
  /** Per row inside a multi-row INSERT. */
  rowMs: 0.005,
  /** Per commit: the WAL flush, fdatasync on this disk. */
  commitMs: 0.61,
};

/**
 * Time to insert `rows` rows `batch` at a time. A batch is one multi-row
 * statement, or `batch` one-row statements pipelined so the client waits once.
 * With `commit: "once"` the load is wrapped in BEGIN and COMMIT.
 */
export function loadTime(rows: number, batch: number, networkMs: number, commit: CommitMode, send: SendMode = "statement"): LoadCost {
  const batches = Math.ceil(rows / batch);
  const waitCount = batches + (commit === "once" ? 2 : 0);
  const pipelined = send === "pipeline" ? rows : 0;
  const statementCount = send === "pipeline" ? rows + waitCount - batches : waitCount;
  const commitCount = commit === "once" ? 1 : commit === "statement" && send === "pipeline" ? rows : batches;
  const network = waitCount * networkMs;
  const statements = waitCount * COSTS.statementMs + pipelined * COSTS.pipelinedMs;
  const commits = commitCount * COSTS.commitMs;
  const rowWork = rows * COSTS.rowMs;
  return { network, statements, commits, rows: rowWork, total: network + statements + commits + rowWork, statementCount, waitCount, commitCount };
}

/** Rows a second measured, keyed by how they were sent, the batch size and when they committed. */
export const MEASURED: Record<string, { near: number; far: number }> = {
  "statement/1/statement": { near: 1043, far: 255 },
  "statement/1/batch": { near: 1043, far: 255 },
  "statement/1/once": { near: 2871, far: 299 },
  "statement/10/once": { near: 24882, far: 2983 },
  "statement/100/once": { near: 113223, far: 25874 },
  "statement/1000/once": { near: 183665, far: 109912 },
  "statement/10000/once": { near: 193054, far: 138656 },
  "pipeline/1000/statement": { near: 1702, far: 1654 },
  "pipeline/1000/batch": { near: 87241, far: 65658 },
  "pipeline/1000/once": { near: 92098, far: 67079 },
};

/** Extra network round trip, one way doubled, for each setting the figure offers. */
export const NETWORKS = [
  { id: "local", label: "Same machine", ms: 0, measured: "near" as const },
  { id: "near", label: "3 ms away", ms: 3, measured: "far" as const },
  { id: "far", label: "30 ms away", ms: 30, measured: undefined },
];

// --- the wire: what crosses between client and server ----------------------

export type WireMode = "serial" | "pipeline" | "single";

export interface WireMsg {
  /** Which way it goes. */
  dir: "up" | "down";
  /** When it leaves and arrives, in units of one-way latency. */
  t0: number;
  t1: number;
  label: string;
}

/**
 * The messages for inserting `n` rows three ways: one statement at a time,
 * pipelined, or as one multi-row statement. `work` is the server's time per
 * statement and `rowWork` per row, both in units of one-way latency.
 */
export function wire(mode: WireMode, n: number, work = 0.35, rowWork = 0.05) {
  const msgs: WireMsg[] = [];
  const serverBusy: { t0: number; t1: number }[] = [];
  let t = 0;
  if (mode === "serial") {
    for (let i = 0; i < n; i++) {
      msgs.push({ dir: "up", t0: t, t1: t + 1, label: `INSERT row ${i + 1}` });
      const done = t + 1 + work + rowWork;
      serverBusy.push({ t0: t + 1, t1: done });
      msgs.push({ dir: "down", t0: done, t1: done + 1, label: "INSERT 0 1" });
      t = done + 1;
    }
  } else if (mode === "pipeline") {
    const gap = 0.12;
    let free = 0;
    for (let i = 0; i < n; i++) {
      const sent = i * gap;
      msgs.push({ dir: "up", t0: sent, t1: sent + 1, label: `INSERT row ${i + 1}` });
      const start = Math.max(sent + 1, free);
      free = start + work + rowWork;
      serverBusy.push({ t0: start, t1: free });
      msgs.push({ dir: "down", t0: free, t1: free + 1, label: "INSERT 0 1" });
    }
    t = free + 1;
  } else {
    msgs.push({ dir: "up", t0: 0, t1: 1, label: `INSERT ${n} rows` });
    const done = 1 + work + n * rowWork;
    serverBusy.push({ t0: 1, t1: done });
    msgs.push({ dir: "down", t0: done, t1: done + 1, label: `INSERT 0 ${n}` });
    t = done + 1;
  }
  const waits = mode === "serial" ? n : 1;
  const statements = mode === "single" ? 1 : n;
  return { msgs, serverBusy, total: t, waits, statements };
}

// --- paging: rows the server walks to return one page -----------------------

/** Index entries read to return page `page` (from 1) of `size` rows. */
export function pageReads(strategy: "offset" | "keyset", page: number, size: number): { skipped: number; returned: number } {
  return strategy === "offset" ? { skipped: (page - 1) * size, returned: size } : { skipped: 0, returned: size };
}

/** Entries read for pages 1 to `pages`, all told. */
export function totalReads(strategy: "offset" | "keyset", pages: number, size: number): number {
  return strategy === "offset" ? (size * pages * (pages + 1)) / 2 : size * pages;
}
