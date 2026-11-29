// A GiST in miniature, the one the GiST example's code facets quote
// (dd:code demo/gist.ts#…) and its live figures run. The tree knows nothing
// about its keys: an operator class supplies what a key means.

/** What a data type tells the tree about its keys. */
export interface OpClass<K, Q> {
  /** Could anything under this key match the query? */
  consistent(key: K, query: Q): boolean;
  /** One key that covers all of these. */
  union(keys: K[]): K;
  /** How much worse a key gets if `added` goes under it. */
  penalty(key: K, added: K): number;
  /** Two groups, by position, for the keys of a page that overflowed. */
  picksplit(keys: K[]): [number[], number[]];
  /** The least distance from the query to anything under this key. */
  distance?(key: K, query: Q): number;
}

/** A page holds rows (a leaf) or keys that each cover a page below. */
export interface Page<K> {
  id: number;
  leaf: boolean;
  entries: { key: K; child?: Page<K>; row?: number }[];
}

export interface Tree<K, Q> {
  ops: OpClass<K, Q>;
  capacity: number;
  root: Page<K>;
  pages: number;
}

export function createTree<K, Q>(ops: OpClass<K, Q>, capacity = 4): Tree<K, Q> {
  return { ops, capacity, root: { id: 0, leaf: true, entries: [] }, pages: 1 };
}

/** Every row whose key is consistent with the query. */
export function search<K, Q>(tree: Tree<K, Q>, query: Q, visit?: (page: Page<K>) => void): number[] {
  const rows: number[] = [];
  const stack = [tree.root];
  while (stack.length) {
    const page = stack.pop()!;
    visit?.(page);
    for (const e of page.entries) {
      if (!tree.ops.consistent(e.key, query)) continue;
      // Keys overlap, so more than one child can pass, and each is read.
      if (page.leaf) rows.push(e.row!);
      else stack.push(e.child!);
    }
  }
  return rows;
}

/** Adds a row, growing a level when the root splits. */
export function insert<K, Q>(tree: Tree<K, Q>, key: K, row: number) {
  const sibling = put(tree, tree.root, { key, row });
  if (!sibling) return;
  const old = tree.root;
  tree.root = { id: tree.pages++, leaf: false, entries: [cover(tree, old), cover(tree, sibling)] };
}

// Puts an entry under `page`, down the branch whose key grows least, and
// returns the new page if `page` had to split.
function put<K, Q>(tree: Tree<K, Q>, page: Page<K>, entry: Page<K>["entries"][number]): Page<K> | undefined {
  if (page.leaf) page.entries.push(entry);
  else {
    let via = page.entries[0];
    for (const e of page.entries)
      if (tree.ops.penalty(e.key, entry.key) < tree.ops.penalty(via.key, entry.key)) via = e;
    const sibling = put(tree, via.child!, entry);
    via.key = cover(tree, via.child!).key;
    if (sibling) page.entries.push(cover(tree, sibling));
  }
  return page.entries.length > tree.capacity ? split(tree, page) : undefined;
}

function split<K, Q>(tree: Tree<K, Q>, page: Page<K>): Page<K> {
  const all = page.entries;
  const [left, right] = tree.ops.picksplit(all.map((e) => e.key));
  page.entries = left.map((i) => all[i]);
  return { id: tree.pages++, leaf: page.leaf, entries: right.map((i) => all[i]) };
}

function cover<K, Q>(tree: Tree<K, Q>, child: Page<K>) {
  return { key: tree.ops.union(child.entries.map((e) => e.key)), child };
}

/** The k nearest rows, nearest first, reading pages in order of distance. */
export function nearest<K, Q>(tree: Tree<K, Q>, query: Q, k: number, visit?: (page: Page<K>) => void): number[] {
  const distance = tree.ops.distance;
  if (!distance) throw new Error("This operator class has no distance.");
  // Pages and rows share one queue, nearest first. A page's distance is a
  // lower bound for everything under it, so once a row reaches the front,
  // nothing still queued can be nearer. (Postgres uses a pairing heap.)
  const queue: { d: number; page?: Page<K>; row?: number }[] = [{ d: 0, page: tree.root }];
  const rows: number[] = [];
  while (queue.length && rows.length < k) {
    const { page, row } = queue.shift()!;
    if (!page) {
      rows.push(row!);
      continue;
    }
    visit?.(page);
    for (const e of page.entries) {
      const d = distance(e.key, query);
      const at = queue.findIndex((q) => q.d > d);
      queue.splice(at < 0 ? queue.length : at, 0, page.leaf ? { d, row: e.row } : { d, page: e.child });
    }
  }
  return rows;
}

// --- boxes ---------------------------------------------------------------

/** A rectangle; a point is one with no width or height. */
export interface Box {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

const area = (b: Box) => (b.x1 - b.x0) * (b.y1 - b.y0);

/** Boxes that overlap, like Postgres's `box_ops` with `&&`. */
export const boxOps: OpClass<Box, Box> = {
  consistent: (key, q) => key.x0 <= q.x1 && q.x0 <= key.x1 && key.y0 <= q.y1 && q.y0 <= key.y1,
  union: (keys) => ({
    x0: Math.min(...keys.map((b) => b.x0)),
    y0: Math.min(...keys.map((b) => b.y0)),
    x1: Math.max(...keys.map((b) => b.x1)),
    y1: Math.max(...keys.map((b) => b.y1)),
  }),
  penalty: (key, added) => area(boxOps.union([key, added])) - area(key),
  // Cut across the wider side, half the keys each way. Postgres's own
  // split for boxes (Korotkov's double sorting) tries both axes and every
  // cut, and keeps the one whose halves overlap least.
  picksplit: (keys) => {
    const all = boxOps.union(keys);
    const wide = all.x1 - all.x0 >= all.y1 - all.y0;
    const mid = (b: Box) => (wide ? b.x0 + b.x1 : b.y0 + b.y1);
    const order = keys.map((_, i) => i).sort((a, b) => mid(keys[a]) - mid(keys[b]));
    const half = Math.ceil(order.length / 2);
    return [order.slice(0, half), order.slice(half)];
  },
  distance: (key, q) => {
    const dx = Math.max(key.x0 - q.x1, 0, q.x0 - key.x1);
    const dy = Math.max(key.y0 - q.y1, 0, q.y0 - key.y1);
    return Math.hypot(dx, dy);
  },
};
