---
dimensional: 0.5
layers:
  - name: Overview
    holds: what the index does and when it is the right one, in plain words
  - name: In SQL
    holds: the statements, query plans and settings someone using the index works with
  - name: Internals
    holds: how the tree's pages, searches and splits work, down to the C functions behind them
---

# GiST Indexes in Postgres

Example · Layers: overview · in SQL · internals

A B-tree answers questions about order: equal to, less than, between. Questions like "which bookings overlap this hour", "which parcels fall inside this map view" or "which five stations are nearest" need a different index. GiST, the generalized search tree, is a balanced tree that leaves the meaning of its keys to the data type, so one piece of Postgres serves shapes, ranges, network addresses and text alike.

## GiST lets each data type bring its own search tree

Every entry in a GiST index holds a key that covers everything below it. For shapes the key is a bounding box[^bounding-box], and for time ranges it is a range wide enough to hold the ranges under it. The tree never looks inside a key. The type's operator class[^operator-class] says whether a key could match a query, how to merge keys and where a new one fits, and Postgres handles the pages, locking and crash recovery.

<details>
<summary>In SQL</summary>

> <br>
>
> You choose GiST with `USING gist`, and Postgres uses the type's default operator class:
>
> ```sql
> CREATE INDEX lots_outline_idx ON lots USING gist (outline);
> CREATE INDEX hosts_addr_idx ON hosts USING gist (addr inet_ops);
> ```
>
> The operator class decides which queries the index can serve: a `WHERE` clause uses it only when it applies one of the class's operators to the indexed column. For shapes these are overlap `&&`, containment `@>` and `<@`, and positional tests like `<<`, strictly left of. Range types add `-|-`, adjacent to, and containment of a single value.
>
> | Types | Operator class | Typical question |
> |---|---|---|
> | `box`, `circle`, `polygon`, `point` | `box_ops`, `circle_ops`, `poly_ops`, `point_ops` | Which shapes overlap or contain this one? |
> | range and multirange types | `range_ops`, `multirange_ops` | Which periods overlap this one? |
> | `inet`, `cidr` | `inet_ops`, which isn't the default and has to be named | Which networks contain this address? |
> | `tsvector`, `tsquery` | `tsvector_ops`, `tsquery_ops` | Which documents match this search? |
>
> Extensions bring more. PostGIS indexes geometries, `pg_trgm` serves fuzzy text matching, `ltree` label paths and `cube` points in many dimensions. `btree_gist` gives plain types like `integer` and `text` GiST classes, so they can share an index with a range.
>
> <br>

</details>

<details>
<summary>Internals</summary>

> <br>
>
> A GiST index is a height-balanced tree of 8 kB pages. A leaf page holds one entry per indexed row, a key and the row's address in the table. An inner page holds a key and a child page per entry, and the key is the union of every key on that child. Nothing orders the entries on a page, and nothing stops sibling keys overlapping. The tree's one invariant is that a parent's key covers its children's.
>
> The design comes from Hellerstein, Naughton and Pfeffer's 1995 paper, which showed that B-trees, R-trees and several other trees are one search tree with different key methods.[@hellerstein1995] Postgres's GiST began as Berkeley code. In 8.1, Oleg Bartunov and Teodor Sigaev made it crash-safe and concurrent, following Kornacker, Mohan and Hellerstein's 1997 paper: a page can split while others read the tree, and a reader that arrives at a page split since it read the parent follows a link to the new right sibling.[@kornacker1997]
>
> <br>

</details>

<details>
<summary><code>code</code></summary>

> <br>
>
> <!-- dd:code demo/gist.ts#OpClass through=Page -->
> ```ts
> /** What a data type tells the tree about its keys. */
> export interface OpClass<K, Q> {
>   /** Could anything under this key match the query? */
>   consistent(key: K, query: Q): boolean;
>   /** One key that covers all of these. */
>   union(keys: K[]): K;
>   /** How much worse a key gets if `added` goes under it. */
>   penalty(key: K, added: K): number;
>   /** Two groups, by position, for the keys of a page that overflowed. */
>   picksplit(keys: K[]): [number[], number[]];
>   /** The least distance from the query to anything under this key. */
>   distance?(key: K, query: Q): number;
> }
>
> /** A page holds rows (a leaf) or keys that each cover a page below. */
> export interface Page<K> {
>   id: number;
>   leaf: boolean;
>   entries: { key: K; child?: Page<K>; row?: number }[];
> }
> ```
> <!-- /dd:code -->
>
> <br>

</details>

## A search follows every branch that might match

A search starts at the root and goes into every child whose key could hold a match. A B-tree lookup follows one path, but sibling keys in GiST can overlap, so a query may need several branches, and a loose key sends it into more. Keys can also be approximate, and then what the index returns are candidates, which Postgres checks one by one against the row in the table.

<!-- dd:figure gist-search -->
*A GiST over 64 points with four entries a page. Leaf pages are solid boxes and the pages above them dashed; the pages a search for the rectangle reads are highlighted.*
<!-- /dd:figure -->

<details>
<summary>In SQL</summary>

> <br>
>
> `EXPLAIN (ANALYZE, BUFFERS)` shows both halves of the work:
>
> ```sql
> EXPLAIN (ANALYZE, BUFFERS)
> SELECT id FROM lots
> WHERE outline && polygon '((0,0),(10,0),(10,10),(0,10))';
> ```
>
> The `Index Cond` line is the test the index answered. The table is read next, and `Rows Removed by Index Recheck` counts candidates the index let through that the real test rejected. The buffer counts on the index scan are the pages read, the number the figure shows.
>
> `polygon` is indexed by bounding boxes, so every candidate is rechecked. PostGIS does the same: `&&` compares bounding boxes and is answered by the index alone, while `ST_Intersects` uses the index for the box test and then runs the exact geometry test on each candidate.
>
> When an operator class can give back the original value from its key, as `point_ops`, `box_ops` and `range_ops` can, a query that needs only indexed columns can be an index-only scan. Since PostgreSQL 12, `INCLUDE` adds other columns to the leaves for the same purpose.
>
> <br>

</details>

<details>
<summary>Internals</summary>

> <br>
>
> The search is a depth-first walk with a stack of pages. On each page it calls the class's `consistent` function for every entry, passing the key, the query value and the operator's strategy number[^strategy-number]. Entries that pass are pushed if they point to a page, or returned if they point to a row. The cost is set by overlap: each extra sibling a query's region touches is another subtree to read.
>
> `consistent` also sets a recheck flag. A class sets it when its leaf keys are lossy, meaning a match on the key doesn't prove a match on the row. `poly_ops` stores a polygon's bounding box, and `tsvector_ops` hashes of the words, folded into a fixed-size signature once there are many, so both ask for a recheck, and Postgres evaluates the real operator on the table row. A class whose keys can't be turned back into values has no `fetch` function and can't serve index-only scans.
>
> The test can differ between inner pages and leaves. For `<@`, contained by, a leaf key must lie inside the query, but an inner key need only overlap it, because a child inside the query can sit under a parent key that sticks out of it. `consistent` tells the cases apart with `GIST_LEAF(entry)`.
>
> <br>

</details>

<details>
<summary><code>code</code></summary>

> <br>
>
> <!-- dd:code demo/gist.ts#search -->
> ```ts
> /** Every row whose key is consistent with the query. */
> export function search<K, Q>(tree: Tree<K, Q>, query: Q, visit?: (page: Page<K>) => void): number[] {
>   const rows: number[] = [];
>   const stack = [tree.root];
>   while (stack.length) {
>     const page = stack.pop()!;
>     visit?.(page);
>     for (const e of page.entries) {
>       if (!tree.ops.consistent(e.key, query)) continue;
>       // Keys overlap, so more than one child can pass, and each is read.
>       if (page.leaf) rows.push(e.row!);
>       else stack.push(e.child!);
>     }
>   }
>   return rows;
> }
> ```
> <!-- /dd:code -->
>
> <br>

</details>

## Inserts take the branch that has to grow least

A new row goes down one path, at each level into the child whose key would grow least to take it. When a page fills, its entries split across two pages and the parent gains a key. These choices decide how much sibling keys overlap, and so how fast later searches run. When the type can sort its values, a large index builds far faster all at once, from sorted input, than by inserting its rows one at a time.

<details>
<summary>In SQL</summary>

> <br>
>
> `CREATE INDEX` picks a build method for each index. When every column's operator class can sort its values, as `point_ops` can since PostgreSQL 14, Postgres sorts the rows and packs the pages from the bottom up. Otherwise it inserts the rows one by one, and switches to a buffering build once the index outgrows `effective_cache_size`. The `buffering` storage parameter forces that switch on or off:[@gist-indexes]
>
> ```sql
> CREATE INDEX lots_outline_idx ON lots USING gist (outline) WITH (buffering = on);
> ```
>
> GiST pages are filled to 90% by default, leaving room for later inserts. A lower `fillfactor` suits tables that grow a lot after the build.
>
> `VACUUM` removes the entries of deleted rows and can free pages left empty, but it doesn't shrink the keys above them, so an index over rows that change a lot slowly loosens. `REINDEX CONCURRENTLY` rebuilds it tight without blocking writes.
>
> <br>

</details>

<details>
<summary>Internals</summary>

> <br>
>
> Insertion calls `penalty` for each entry on an inner page and goes down into the cheapest. For boxes the penalty is the growth in area. Before going down, Postgres widens that entry's key with `union` so it covers the new one, and `same` tells it when the key came out unchanged, so the page needn't be written. When a page overflows, `picksplit` divides its entries in two: the page keeps one half, a new right sibling takes the other, and the parent gets an entry for the sibling, splitting in turn if it is full, up to a new root. The figures' tree does the widening on the way back up instead, as the 1995 paper does.[@hellerstein1995]
>
> The split is where an R-tree's quality is won or lost. Guttman's 1984 R-tree paper seeds two groups with the pair of entries that would waste the most area together and adds the rest one at a time.[@guttman1984] Postgres's box split, since 9.2, is Korotkov's double sorting split: it sorts the entries by their lower and their upper bounds on each axis, considers every cut, and keeps the one whose halves overlap least, preferring even halves.[@korotkov2012] The figures' tree uses a cruder rule, half the entries either side of the middle of the wider axis.
>
> A sorted build uses the class's `sortsupport` order, a Z-order curve for points, fills leaf pages left to right and builds each level from the one below. A buffering build attaches buffers to inner pages at intervals down the tree, so new entries move down in batches instead of each taking its own random path to a leaf.
>
> <br>

</details>

<details>
<summary><code>code</code></summary>

> <br>
>
> <!-- dd:code demo/gist.ts#insert through=cover -->
> ```ts
> /** Adds a row, growing a level when the root splits. */
> export function insert<K, Q>(tree: Tree<K, Q>, key: K, row: number) {
>   const sibling = put(tree, tree.root, { key, row });
>   if (!sibling) return;
>   const old = tree.root;
>   tree.root = { id: tree.pages++, leaf: false, entries: [cover(tree, old), cover(tree, sibling)] };
> }
>
> // Puts an entry under `page`, down the branch whose key grows least, and
> // returns the new page if `page` had to split.
> function put<K, Q>(tree: Tree<K, Q>, page: Page<K>, entry: Page<K>["entries"][number]): Page<K> | undefined {
>   if (page.leaf) page.entries.push(entry);
>   else {
>     let via = page.entries[0];
>     for (const e of page.entries)
>       if (tree.ops.penalty(e.key, entry.key) < tree.ops.penalty(via.key, entry.key)) via = e;
>     const sibling = put(tree, via.child!, entry);
>     via.key = cover(tree, via.child!).key;
>     if (sibling) page.entries.push(cover(tree, sibling));
>   }
>   return page.entries.length > tree.capacity ? split(tree, page) : undefined;
> }
>
> function split<K, Q>(tree: Tree<K, Q>, page: Page<K>): Page<K> {
>   const all = page.entries;
>   const [left, right] = tree.ops.picksplit(all.map((e) => e.key));
>   page.entries = left.map((i) => all[i]);
>   return { id: tree.pages++, leaf: page.leaf, entries: right.map((i) => all[i]) };
> }
>
> function cover<K, Q>(tree: Tree<K, Q>, child: Page<K>) {
>   return { key: tree.ops.union(child.entries.map((e) => e.key)), child };
> }
> ```
> <!-- /dd:code -->
>
> <br>

</details>

## Nearest-neighbour queries read pages in order of distance

GiST can also answer "the five nearest". Instead of a stack it keeps a queue of pages and rows sorted by distance from the query point, and always reads the nearest next. A page's distance is the shortest to anything its key covers, so when a row reaches the front of the queue, nothing still queued can be closer. The search reads only the few pages around the point.

<!-- dd:figure gist-nearest -->
*The same index searched for the three rows nearest a point, with the pages read to find them highlighted.*
<!-- /dd:figure -->

<details>
<summary>In SQL</summary>

> <br>
>
> A nearest-neighbour query is an `ORDER BY` on a distance operator, with a `LIMIT`:
>
> ```sql
> SELECT id, name FROM stations
> ORDER BY location <-> point '(-93.26,44.97)'
> LIMIT 5;
> ```
>
> The plan is an index scan with an `Order By` line naming the distance, and no sort. `point_ops` and the other geometric classes order by `<->` to a point, PostGIS by distance between geometries, `pg_trgm` by how unalike two strings are, and `btree_gist` by the difference between numbers or timestamps. The query can carry a `WHERE` clause as well, and without a `LIMIT` the scan returns every row in order of distance.
>
> <br>

</details>

<details>
<summary>Internals</summary>

> <br>
>
> Nearest-neighbour search arrived in 9.1. The class supplies a `distance` function that gives, for an inner key, a lower bound on the distance to anything under it, and for a leaf the distance to the row. A lossy leaf key gives a lower bound and sets a recheck flag, and since 9.5 Postgres then computes the true distance from the row and reorders the results.
>
> The scan keeps a pairing heap of pages and leaf entries ordered by distance, takes the nearest, expands it if it is a page and returns it if it is a row. Because each page's distance is a lower bound, this is a best-first search, and it reads only the pages that come nearer to the point than the k-th result.
>
> <br>

</details>

<details>
<summary><code>code</code></summary>

> <br>
>
> <!-- dd:code demo/gist.ts#nearest -->
> ```ts
> /** The k nearest rows, nearest first, reading pages in order of distance. */
> export function nearest<K, Q>(tree: Tree<K, Q>, query: Q, k: number, visit?: (page: Page<K>) => void): number[] {
>   const distance = tree.ops.distance;
>   if (!distance) throw new Error("This operator class has no distance.");
>   // Pages and rows share one queue, nearest first. A page's distance is a
>   // lower bound for everything under it, so once a row reaches the front,
>   // nothing still queued can be nearer. (Postgres uses a pairing heap.)
>   const queue: { d: number; page?: Page<K>; row?: number }[] = [{ d: 0, page: tree.root }];
>   const rows: number[] = [];
>   while (queue.length && rows.length < k) {
>     const { page, row } = queue.shift()!;
>     if (!page) {
>       rows.push(row!);
>       continue;
>     }
>     visit?.(page);
>     for (const e of page.entries) {
>       const d = distance(e.key, query);
>       const at = queue.findIndex((q) => q.d > d);
>       queue.splice(at < 0 ? queue.length : at, 0, page.leaf ? { d, row: e.row } : { d, page: e.child });
>     }
>   }
>   return rows;
> }
> ```
> <!-- /dd:code -->
>
> <br>

</details>

## Exclusion constraints use the index to forbid overlaps

A unique constraint stops two rows being equal. An exclusion constraint generalises it: no two rows may satisfy a set of operators together, such as "same room and overlapping times". Postgres checks each new row by searching an index for a conflict, and GiST is the index that can answer overlap. A booking table can refuse double bookings by itself, with no checks in application code that two transactions could race past.

<!-- dd:figure gist-exclude -->
*A day's bookings in three rooms under `EXCLUDE USING gist (room_id WITH =, during WITH &&)`. Drag the dashed booking to another time or room, or use the arrow keys, and insert it: the bookings it overlaps in the same room are what the constraint's index search finds.*
<!-- /dd:figure -->

<details>
<summary>In SQL</summary>

> <br>
>
> ```sql
> CREATE EXTENSION btree_gist;
>
> CREATE TABLE bookings (
>   room_id integer NOT NULL,
>   during  tstzrange NOT NULL,
>   EXCLUDE USING gist (room_id WITH =, during WITH &&)
> );
>
> INSERT INTO bookings VALUES (1, '[2026-12-01 14:00, 2026-12-01 16:00)');
> INSERT INTO bookings VALUES (1, '[2026-12-01 15:00, 2026-12-01 17:00)');
> -- ERROR:  conflicting key value violates exclusion constraint "bookings_room_id_during_excl"
> ```
>
> `btree_gist` is there because `=` on `integer` belongs to B-tree operator classes, and one GiST index has to cover both columns. The ranges are half-open, `[)`, so a booking may start exactly when the last one ends.
>
> PostgreSQL 18 adds temporal keys, which write the same rule as `PRIMARY KEY (room_id, during WITHOUT OVERLAPS)` and build the same kind of GiST index, so they need `btree_gist` too.
>
> <br>

</details>

<details>
<summary>Internals</summary>

> <br>
>
> Postgres enforces an exclusion constraint after the new entry is in the index. It searches the index with the constraint's operators and the new row's values, and any other live row it finds is a conflict. If the conflicting row belongs to a transaction still in progress, the inserter waits for it to commit or roll back, as it would for a unique index, so two overlapping bookings can't both commit.[@exclusion-constraints]
>
> Each check is an index search, so overlap among the keys slows inserts as well as queries. Any index type that returns rows one at a time can back an exclusion constraint, and a B-tree serves one made only of `=`, but GiST and SP-GiST are the ones with overlap operators.
>
> <br>

</details>

## GIN, SP-GiST and B-tree win narrower cases

GiST is the general index, and generality has a cost. For equality and ordering a B-tree is smaller and faster. For "which rows contain this word, element or key" GIN is faster to search, though slower to update. For data that divides into parts that never overlap, such as points by quadrant or strings by prefix, SP-GiST avoids overlap altogether. GiST fits where keys overlap by nature, as ranges and shapes do.

<details>
<summary>In SQL</summary>

> <br>
>
> | Question | Index | Why |
> |---|---|---|
> | `=`, `<`, `BETWEEN`, `ORDER BY` on a column | B-tree | ordered keys, one path per lookup |
> | full-text `@@`, array `@>`, `jsonb` `?` and `@>` | GIN | an exact list of rows for each word, element or key |
> | overlap and containment of ranges, shapes and networks; ordering by `<->`; exclusion constraints | GiST | keys that cover their children, overlapping or not |
> | points, network prefixes or text prefixes | SP-GiST | partitions that never overlap: quadtrees, k-d trees, radix trees |
> | very large tables stored in the order of a column, such as append-only timestamps | BRIN | one summary per range of table blocks, tiny but coarse |
>
> Full-text search can use either GiST or GIN. GiST's text keys are lossy, so every candidate is rechecked, and GIN is the usual choice. Since PostgreSQL 13 the signature size is a parameter, `tsvector_ops (siglen = 256)`, and so it is for `pg_trgm` and `ltree`: longer signatures make fewer false matches and a larger index.
>
> <br>

</details>

<details>
<summary>Internals</summary>

> <br>
>
> A [GIN index](gin.md) is a B-tree of the words, elements or keys found in the indexed values, each pointing to a list of the rows that contain it. A lookup reads one list per query term and intersects them, which is why it is precise and fast, and an update has to touch a list for every term in the row, which is why it is slow. GIN softens that with a pending list that collects new entries and merges them in batches.
>
> GiST's `tsvector` keys on inner pages are signatures. Each word hashes to a bit, a document's key is its words' bits ORed together, and an inner key ORs its children's, the trick a [Bloom filter](example.md) uses. Once an inner signature has most of its bits set it matches nearly any query, which is why GiST text search degrades on large collections of long documents.
>
> SP-GiST splits space or values into disjoint parts, so a search never needs two branches for the same region. Its tree isn't balanced, and it packs its many small nodes onto pages itself. It suits data with natural partitions and fairly even spread.
>
> <br>

</details>

## A new type needs five support functions

Teaching GiST a new type takes no changes to Postgres. An extension writes a handful of functions in C and declares an operator class that tells the index which operators it can answer and which functions to call. Pages, write-ahead logging, concurrency, vacuuming and the planner's choice of index all come with it, which is how PostGIS, `pg_trgm` and `ltree` add indexes nobody had to build into Postgres.

<details>
<summary>In SQL</summary>

> <br>
>
> ```sql
> CREATE OPERATOR CLASS my_box_ops
>   FOR TYPE box USING gist AS
>     OPERATOR 3  && ,
>     FUNCTION 1  my_consistent (internal, box, smallint, oid, internal),
>     FUNCTION 2  my_union (internal, internal),
>     FUNCTION 5  my_penalty (internal, internal, internal),
>     FUNCTION 6  my_picksplit (internal, internal),
>     FUNCTION 7  my_same (box, box, internal);
> ```
>
> The number after `OPERATOR` is the operator's strategy number, the one `consistent` receives, and the number after `FUNCTION` says which support function it is. In psql, `\dAc gist` lists the GiST operator classes installed, and `\dAp gist box_ops` the support functions behind one.[@gist-indexes]
>
> <br>

</details>

<details>
<summary>Internals</summary>

> <br>
>
> | # | Function | Required | What it does |
> |---:|---|---|---|
> | 1 | `consistent` | yes | could anything under this key match the query? Sets the recheck flag |
> | 2 | `union` | yes | one key that covers a set of keys |
> | 3 | `compress` | no | turns a value into the key stored, such as a polygon into its bounding box |
> | 4 | `decompress` | no | the reverse, for reading a stored key |
> | 5 | `penalty` | yes | the cost of putting a new key under an existing one |
> | 6 | `picksplit` | yes | divides an overfull page's entries in two |
> | 7 | `same` | yes | whether two keys are equal |
> | 8 | `distance` | no | a lower bound on distance, for `ORDER BY <->` |
> | 9 | `fetch` | no | the original value from a leaf key, for index-only scans |
> | 10 | `options` | no | parameters such as signature length |
> | 11 | `sortsupport` | no | an order for sorted builds |
> | 12 | `translate_cmptype` | no | maps comparisons like `=` and `&&` to the class's strategy numbers, for temporal keys (PostgreSQL 18) |
>
> The functions use the version-1 calling convention and receive most arguments as pointers to GiST's own structures. A `consistent` function for boxes and `&&`:
>
> ```c
> PG_FUNCTION_INFO_V1(my_consistent);
>
> Datum
> my_consistent(PG_FUNCTION_ARGS)
> {
>     GISTENTRY      *entry = (GISTENTRY *) PG_GETARG_POINTER(0);
>     BOX            *query = PG_GETARG_BOX_P(1);
>     StrategyNumber  strategy = (StrategyNumber) PG_GETARG_UINT16(2);
>     bool           *recheck = (bool *) PG_GETARG_POINTER(4);
>     BOX            *key = DatumGetBoxP(entry->key);
>
>     /* Boxes are stored exactly, so a match on the key is a match on the row. */
>     *recheck = false;
>
>     if (strategy != RTOverlapStrategyNumber)
>         elog(ERROR, "unrecognized strategy number: %d", strategy);
>
>     /* Overlap is the same test on inner keys and leaves. */
>     PG_RETURN_BOOL(key->low.x <= query->high.x && query->low.x <= key->high.x &&
>                    key->low.y <= query->high.y && query->low.y <= key->high.y);
> }
> ```
>
> `picksplit` fills a `GIST_SPLITVEC` with the positions that go left and right and the union key of each side, and `penalty` writes its answer through a `float *` argument instead of returning it.
>
> <br>

</details>

<details>
<summary><code>code</code></summary>

> <br>
>
> <!-- dd:code demo/gist.ts#boxOps -->
> ```ts
> /** Boxes that overlap, like Postgres's `box_ops` with `&&`. */
> export const boxOps: OpClass<Box, Box> = {
>   consistent: (key, q) => key.x0 <= q.x1 && q.x0 <= key.x1 && key.y0 <= q.y1 && q.y0 <= key.y1,
>   union: (keys) => ({
>     x0: Math.min(...keys.map((b) => b.x0)),
>     y0: Math.min(...keys.map((b) => b.y0)),
>     x1: Math.max(...keys.map((b) => b.x1)),
>     y1: Math.max(...keys.map((b) => b.y1)),
>   }),
>   penalty: (key, added) => area(boxOps.union([key, added])) - area(key),
>   // Cut across the wider side, half the keys each way. Postgres's own
>   // split for boxes (Korotkov's double sorting) tries both axes and every
>   // cut, and keeps the one whose halves overlap least.
>   picksplit: (keys) => {
>     const all = boxOps.union(keys);
>     const wide = all.x1 - all.x0 >= all.y1 - all.y0;
>     const mid = (b: Box) => (wide ? b.x0 + b.x1 : b.y0 + b.y1);
>     const order = keys.map((_, i) => i).sort((a, b) => mid(keys[a]) - mid(keys[b]));
>     const half = Math.ceil(order.length / 2);
>     return [order.slice(0, half), order.slice(half)];
>   },
>   distance: (key, q) => {
>     const dx = Math.max(key.x0 - q.x1, 0, q.x0 - key.x1);
>     const dy = Math.max(key.y0 - q.y1, 0, q.y0 - key.y1);
>     return Math.hypot(dx, dy);
>   },
> };
> ```
> <!-- /dd:code -->
>
> <br>

</details>

---

Start here:

- [GiST Indexes](https://www.postgresql.org/docs/current/gist.html), PostgreSQL documentation: the built-in operator classes, build methods and the support functions.
- [Exclusion Constraints](https://www.postgresql.org/docs/current/ddl-constraints.html#DDL-CONSTRAINTS-EXCLUSION), PostgreSQL documentation.

Papers:

- Joseph M. Hellerstein, Jeffrey F. Naughton and Avi Pfeffer, "Generalized Search Trees for Database Systems", VLDB 1995.
- Antonin Guttman, "R-Trees: A Dynamic Index Structure for Spatial Searching", SIGMOD 1984.
- Marcel Kornacker, C. Mohan and Joseph M. Hellerstein, "Concurrency and Recovery in Generalized Search Trees", SIGMOD 1997.
- Alexander Korotkov, "A New Double Sorting-Based Node Splitting Algorithm for R-Tree", Programming and Computer Software, 2012.

[^bounding-box]: The smallest rectangle, with sides parallel to the axes, that holds a shape.
[^operator-class]: The set of operators and functions that tells an index type how to handle one data type.
[^strategy-number]: The number an operator class gives each of its operators, so its functions know which test a query asks for.
