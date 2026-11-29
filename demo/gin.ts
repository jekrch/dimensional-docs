// A GIN in miniature, the one the GIN example's code facets quote
// (dd:code demo/gin.ts#…) and its live figures run. The index files each row
// under the keys found inside its value; an operator class says what those
// keys are and which combinations of them make a match.

/** What a data type tells GIN about its values. */
export interface OpClass<V, Q> {
  /** The keys a stored value is filed under. */
  extractValue(value: V): string[];
  /** The keys a query looks up. */
  extractQuery(query: Q): string[];
  /**
   * Given which of the query's keys a row has, in the order extractQuery
   * gave them, could the row match? `recheck` asks for the real test on it.
   */
  consistent(check: boolean[], query: Q): { match: boolean; recheck: boolean };
}

export interface Gin<V, Q> {
  ops: OpClass<V, Q>;
  /**
   * Each key and its posting list, the rows filed under it in order.
   * Postgres keeps the keys in a B-tree, the entry tree.
   */
  entries: Map<string, number[]>;
  /** New entries not yet merged into the posting lists, in arrival order. */
  pending: { key: string; row: number }[];
  /** Whether inserts go to the pending list (Postgres's `fastupdate`). */
  fastupdate: boolean;
  /** How many pending entries an insert may leave before it merges them. */
  pendingLimit: number;
}

export function createGin<V, Q>(ops: OpClass<V, Q>, pendingLimit = 20): Gin<V, Q> {
  return { ops, entries: new Map(), pending: [], fastupdate: true, pendingLimit };
}

/** What a search did: the rows, and the work it took to find them. */
export interface Found {
  rows: number[];
  /** The posting list read for each query key, empty for a key not in the index. */
  lists: { key: string; rows: number[] }[];
  /** Pending entries scanned, every one of them, since they aren't sorted. */
  scanned: number;
  recheck: boolean;
}

/** Every row whose keys the operator class says could match. */
export function search<V, Q>(gin: Gin<V, Q>, query: Q): Found {
  const keys = gin.ops.extractQuery(query);
  const has = new Map<number, Set<string>>();
  const note = (key: string, row: number) => {
    if (!has.has(row)) has.set(row, new Set());
    has.get(row)!.add(key);
  };
  // One posting list per key. Postgres walks them in step instead of
  // gathering every candidate first, and can skip ahead in the others when
  // one key is rare.
  const lists = keys.map((key) => ({ key, rows: gin.entries.get(key) ?? [] }));
  for (const { key, rows } of lists) for (const row of rows) note(key, row);
  // The pending list has no order, so a search reads all of it.
  for (const e of gin.pending) if (keys.includes(e.key)) note(e.key, e.row);

  const rows: number[] = [];
  let recheck = false;
  for (const [row, found] of [...has].sort((a, b) => a[0] - b[0])) {
    const r = gin.ops.consistent(keys.map((k) => found.has(k)), query);
    if (!r.match) continue;
    rows.push(row);
    recheck ||= r.recheck;
  }
  return { rows, lists, scanned: gin.pending.length, recheck };
}

/**
 * Files a row under each of its keys. With fastupdate on, the entries are
 * appended to the pending list, and merged once it passes its limit.
 * Returns the posting lists the insert wrote to.
 */
export function insert<V, Q>(gin: Gin<V, Q>, value: V, row: number): string[] {
  const keys = [...new Set(gin.ops.extractValue(value))];
  if (!gin.fastupdate) {
    for (const key of keys) addRows(gin, key, [row]);
    return keys;
  }
  for (const key of keys) gin.pending.push({ key, row });
  return gin.pending.length > gin.pendingLimit ? cleanup(gin) : [];
}

/**
 * Merges the pending list into the posting lists, one write per key however
 * many rows brought it, as VACUUM or gin_clean_pending_list() does.
 */
export function cleanup<V, Q>(gin: Gin<V, Q>): string[] {
  const byKey = new Map<string, number[]>();
  for (const { key, row } of gin.pending) byKey.set(key, [...(byKey.get(key) ?? []), row]);
  gin.pending = [];
  for (const [key, rows] of byKey) addRows(gin, key, rows);
  return [...byKey.keys()];
}

function addRows<V, Q>(gin: Gin<V, Q>, key: string, rows: number[]) {
  const list = gin.entries.get(key) ?? [];
  gin.entries.set(key, [...new Set([...list, ...rows])].sort((a, b) => a - b));
}

// --- posting lists ------------------------------------------------------------

/**
 * A posting list as bytes: each row as its distance from the one before,
 * seven bits a byte, with the high bit set on every byte but a number's last.
 * Postgres packs a row's address (block and line) into one number first.
 */
export function encode(rows: number[]): number[] {
  const bytes: number[] = [];
  let last = 0;
  for (const row of rows) {
    let gap = row - last;
    last = row;
    while (gap >= 0x80) {
      bytes.push((gap & 0x7f) | 0x80);
      gap >>>= 7;
    }
    bytes.push(gap);
  }
  return bytes;
}

export function decode(bytes: number[]): number[] {
  const rows: number[] = [];
  let last = 0;
  let gap = 0;
  let shift = 0;
  for (const b of bytes) {
    gap |= (b & 0x7f) << shift;
    shift += 7;
    if (b & 0x80) continue;
    last += gap;
    rows.push(last);
    gap = 0;
    shift = 0;
  }
  return rows;
}

// --- words --------------------------------------------------------------------

const STOP = new Set(["a", "an", "and", "the", "of", "in", "on", "with"]);

/** The distinct words of a text, lowercased, without the commonest few. */
export const words = (text: string) => [...new Set(text.toLowerCase().match(/[a-z0-9]+/g) ?? [])].filter((w) => !STOP.has(w));

/** Full-text search over words, every word or any of them. */
export const textOps: OpClass<string, { text: string; any: boolean }> = {
  extractValue: words,
  extractQuery: (q) => words(q.text),
  // The keys are the words themselves, so a match on them is a match.
  consistent: (check, q) => ({ match: check.length > 0 && (q.any ? check.some(Boolean) : check.every(Boolean)), recheck: false }),
};

// --- trigrams -----------------------------------------------------------------

/** Three-letter pieces of each word, padded so its start and end count, as pg_trgm does. */
export function trigrams(text: string): string[] {
  const out = new Set<string>();
  for (const word of text.toLowerCase().match(/[a-z0-9]+/g) ?? []) {
    const padded = `  ${word} `;
    for (let i = 0; i + 3 <= padded.length; i++) out.add(padded.slice(i, i + 3));
  }
  return [...out];
}

/** `LIKE '%text%'` over trigrams. A row with every trigram may still not hold the text. */
export const likeOps: OpClass<string, string> = {
  extractValue: trigrams,
  // A wildcard may stand for part of a word, so a literal run's own ends
  // aren't padded. A space inside the run is a real word boundary, and is
  // padded the way stored values are.
  extractQuery: (q) => {
    const out = new Set<string>();
    for (const run of q.toLowerCase().split(/[%_]/)) {
      const parts = run.split(/[^a-z0-9]+/);
      parts.forEach((w, i) => {
        if (!w) return;
        const padded = `${i > 0 ? "  " : ""}${w}${i < parts.length - 1 ? " " : ""}`;
        for (let j = 0; j + 3 <= padded.length; j++) out.add(padded.slice(j, j + 3));
      });
    }
    return [...out];
  },
  consistent: (check) => ({ match: check.every(Boolean), recheck: true }),
};
