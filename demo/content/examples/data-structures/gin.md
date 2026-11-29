---
dimensional: 0.5
layers:
  - name: Overview
    holds: what the index does and when it is the right one, in plain words
  - name: In SQL
    holds: the statements, query plans and settings someone using the index works with
  - name: Internals
    holds: how the entry tree, posting lists and pending list work, down to the support functions behind them
---

# GIN Indexes in Postgres

Example · Layers: overview · in SQL · internals

A B-tree finds rows by their whole value. Many queries ask about the parts inside a value instead: which documents contain these words, which arrays hold this element, which JSON objects have this key. GIN, the generalized inverted index, files each row under every part its value contains, the way the index at the back of a book lists the pages each word appears on. It is the usual index for full-text search, arrays and `jsonb`.

## GIN files each row under every key inside it

An entry in a GIN index is a key with a list of the rows that contain it, its posting list[^posting-list]. A row with ten words is filed under ten keys, and a word found in a thousand rows has one entry that lists them all. The operator class[^operator-class] decides what the keys are: words for text, elements for arrays, keys and values for `jsonb`. Postgres keeps the keys sorted in a B-tree, so finding one is quick.

<details>
<summary>In SQL</summary>

> <br>
>
> You choose GIN with `USING gin`. Full-text search indexes an expression, which queries then have to repeat word for word:
>
> ```sql
> CREATE INDEX docs_body_idx ON docs USING gin (to_tsvector('english', body));
> CREATE INDEX posts_tags_idx ON posts USING gin (tags);
> CREATE INDEX events_data_idx ON events USING gin (data jsonb_path_ops);
> ```
>
> | Types | Operator class | Operators |
> |---|---|---|
> | `tsvector` | `tsvector_ops` | `@@` |
> | arrays | `array_ops` | `&&`, `@>`, `<@`, `=` |
> | `jsonb` | `jsonb_ops`, the default | `?` and its any and all forms, `@>`, `@?`, `@@` |
> | `jsonb` | `jsonb_path_ops` | `@>`, `@?`, `@@` |
> | `text` | `gin_trgm_ops`, from `pg_trgm` | `LIKE`, `ILIKE`, `~`, `~*`, `%` |
>
> `@@` matches a text search query, `&&` is overlaps, `@>` contains and `<@` is contained by. `?` asks whether a key exists, `@?` and `@@` on `jsonb` take a JSON path, and `%` is "is similar to".
>
> A GIN index can have several columns. The `btree_gin` extension gives plain types like `integer` GIN classes, so `WHERE tenant_id = 7 AND tags @> '{urgent}'` can be answered by one index over both columns.
>
> <br>

</details>

<details>
<summary>Internals</summary>

> <br>
>
> A GIN index is two kinds of B-tree. The entry tree holds each key once, in the order the class's `compare` function gives. A key found in a few rows keeps their addresses in its entry, a posting list. Once the list outgrows its place on the page it moves into a posting tree of its own, a B-tree of row addresses, and the entry points to that. The entry tree knows nothing about rows and the posting trees nothing about keys. Only the operator class knows what a key means.
>
> GIN arrived in PostgreSQL 8.2, in 2006, written by Teodor Sigaev and Oleg Bartunov to give full-text search an exact index alongside GiST's lossy one. The names are kin: GiST is the generalized search tree, and GIN the generalized inverted index, in the same sense of leaving the keys to the data type.
>
> <br>

</details>

<details>
<summary><code>code</code></summary>

> <br>
>
> <!-- dd:code demo/gin.ts#OpClass through=Gin -->
> ```ts
> /** What a data type tells GIN about its values. */
> export interface OpClass<V, Q> {
>   /** The keys a stored value is filed under. */
>   extractValue(value: V): string[];
>   /** The keys a query looks up. */
>   extractQuery(query: Q): string[];
>   /**
>    * Given which of the query's keys a row has, in the order extractQuery
>    * gave them, could the row match? `recheck` asks for the real test on it.
>    */
>   consistent(check: boolean[], query: Q): { match: boolean; recheck: boolean };
> }
>
> export interface Gin<V, Q> {
>   ops: OpClass<V, Q>;
>   /**
>    * Each key and its posting list, the rows filed under it in order.
>    * Postgres keeps the keys in a B-tree, the entry tree.
>    */
>   entries: Map<string, number[]>;
>   /** New entries not yet merged into the posting lists, in arrival order. */
>   pending: { key: string; row: number }[];
>   /** Whether inserts go to the pending list (Postgres's `fastupdate`). */
>   fastupdate: boolean;
>   /** How many pending entries an insert may leave before it merges them. */
>   pendingLimit: number;
> }
>
> export function createGin<V, Q>(ops: OpClass<V, Q>, pendingLimit = 20): Gin<V, Q> {
>   return { ops, entries: new Map(), pending: [], fastupdate: true, pendingLimit };
> }
>
> /** What a search did: the rows, and the work it took to find them. */
> export interface Found {
>   rows: number[];
>   /** The posting list read for each query key, empty for a key not in the index. */
>   lists: { key: string; rows: number[] }[];
>   /** Pending entries scanned, every one of them, since they aren't sorted. */
>   scanned: number;
>   recheck: boolean;
> }
>
> /** Every row whose keys the operator class says could match. */
> export function search<V, Q>(gin: Gin<V, Q>, query: Q): Found {
>   const keys = gin.ops.extractQuery(query);
>   const has = new Map<number, Set<string>>();
>   const note = (key: string, row: number) => {
>     if (!has.has(row)) has.set(row, new Set());
>     has.get(row)!.add(key);
>   };
>   // One posting list per key. Postgres walks them in step instead of
>   // gathering every candidate first, and can skip ahead in the others when
>   // one key is rare.
>   const lists = keys.map((key) => ({ key, rows: gin.entries.get(key) ?? [] }));
>   for (const { key, rows } of lists) for (const row of rows) note(key, row);
>   // The pending list has no order, so a search reads all of it.
>   for (const e of gin.pending) if (keys.includes(e.key)) note(e.key, e.row);
>
>   const rows: number[] = [];
>   let recheck = false;
>   for (const [row, found] of [...has].sort((a, b) => a[0] - b[0])) {
>     const r = gin.ops.consistent(keys.map((k) => found.has(k)), query);
>     if (!r.match) continue;
>     rows.push(row);
>     recheck ||= r.recheck;
>   }
>   return { rows, lists, scanned: gin.pending.length, recheck };
> }
>
> /**
>  * Files a row under each of its keys. With fastupdate on, the entries are
>  * appended to the pending list, and merged once it passes its limit.
>  * Returns the posting lists the insert wrote to.
>  */
> export function insert<V, Q>(gin: Gin<V, Q>, value: V, row: number): string[] {
>   const keys = [...new Set(gin.ops.extractValue(value))];
>   if (!gin.fastupdate) {
>     for (const key of keys) addRows(gin, key, [row]);
>     return keys;
>   }
>   for (const key of keys) gin.pending.push({ key, row });
>   return gin.pending.length > gin.pendingLimit ? cleanup(gin) : [];
> }
>
> /**
>  * Merges the pending list into the posting lists, one write per key however
>  * many rows brought it, as VACUUM or gin_clean_pending_list() does.
>  */
> export function cleanup<V, Q>(gin: Gin<V, Q>): string[] {
>   const byKey = new Map<string, number[]>();
>   for (const { key, row } of gin.pending) byKey.set(key, [...(byKey.get(key) ?? []), row]);
>   gin.pending = [];
>   for (const [key, rows] of byKey) addRows(gin, key, rows);
>   return [...byKey.keys()];
> }
>
> function addRows<V, Q>(gin: Gin<V, Q>, key: string, rows: number[]) {
>   const list = gin.entries.get(key) ?? [];
>   gin.entries.set(key, [...new Set([...list, ...rows])].sort((a, b) => a - b));
> }
>
> // --- posting lists ------------------------------------------------------------
>
> /**
>  * A posting list as bytes: each row as its distance from the one before,
>  * seven bits a byte, with the high bit set on every byte but a number's last.
>  * Postgres packs a row's address (block and line) into one number first.
>  */
> export function encode(rows: number[]): number[] {
>   const bytes: number[] = [];
>   let last = 0;
>   for (const row of rows) {
>     let gap = row - last;
>     last = row;
>     while (gap >= 0x80) {
>       bytes.push((gap & 0x7f) | 0x80);
>       gap >>>= 7;
>     }
>     bytes.push(gap);
>   }
>   return bytes;
> }
>
> export function decode(bytes: number[]): number[] {
>   const rows: number[] = [];
>   let last = 0;
>   let gap = 0;
>   let shift = 0;
>   for (const b of bytes) {
>     gap |= (b & 0x7f) << shift;
>     shift += 7;
>     if (b & 0x80) continue;
>     last += gap;
>     rows.push(last);
>     gap = 0;
>     shift = 0;
>   }
>   return rows;
> }
>
> // --- words --------------------------------------------------------------------
>
> const STOP = new Set(["a", "an", "and", "the", "of", "in", "on", "with"]);
>
> /** The distinct words of a text, lowercased, without the commonest few. */
> export const words = (text: string) => [...new Set(text.toLowerCase().match(/[a-z0-9]+/g) ?? [])].filter((w) => !STOP.has(w));
>
> /** Full-text search over words, every word or any of them. */
> export const textOps: OpClass<string, { text: string; any: boolean }> = {
>   extractValue: words,
>   extractQuery: (q) => words(q.text),
>   // The keys are the words themselves, so a match on them is a match.
>   consistent: (check, q) => ({ match: check.length > 0 && (q.any ? check.some(Boolean) : check.every(Boolean)), recheck: false }),
> };
>
> // --- trigrams -----------------------------------------------------------------
>
> /** Three-letter pieces of each word, padded so its start and end count, as pg_trgm does. */
> export function trigrams(text: string): string[] {
>   const out = new Set<string>();
>   for (const word of text.toLowerCase().match(/[a-z0-9]+/g) ?? []) {
>     const padded = `  ${word} `;
>     for (let i = 0; i + 3 <= padded.length; i++) out.add(padded.slice(i, i + 3));
>   }
>   return [...out];
> }
>
> /** `LIKE '%text%'` over trigrams. A row with every trigram may still not hold the text. */
> export const likeOps: OpClass<string, string> = {
>   extractValue: trigrams,
>   // A wildcard may stand for part of a word, so a literal run's own ends
>   // aren't padded. A space inside the run is a real word boundary, and is
>   // padded the way stored values are.
>   extractQuery: (q) => {
>     const out = new Set<string>();
>     for (const run of q.toLowerCase().split(/[%_]/)) {
>       const parts = run.split(/[^a-z0-9]+/);
>       parts.forEach((w, i) => {
>         if (!w) return;
>         const padded = `${i > 0 ? "  " : ""}${w}${i < parts.length - 1 ? " " : ""}`;
>         for (let j = 0; j + 3 <= padded.length; j++) out.add(padded.slice(j, j + 3));
>       });
>     }
>     return [...out];
>   },
>   consistent: (check) => ({ match: check.every(Boolean), recheck: true }),
> };
> ```
> <!-- /dd:code -->
>
> <br>

</details>

## A search reads one posting list per key

A query is broken into keys the same way, and the search reads each key's posting list. Which rows match is the operator class's call: rows with every word, with any of them, or something subtler. The keys are usually exact, so few candidates are thrown out afterwards. What GIN can't do is return rows in an order. Postgres collects its matches into a bitmap and reads them in table order.

<!-- dd:figure gin-lookup -->
*Twelve recipes filed under their words. Each word looked up reads one posting list of row numbers, and the operator class's `consistent` decides from those lists which rows match.*
<!-- /dd:figure -->

<details>
<summary>In SQL</summary>

> <br>
>
> ```sql
> EXPLAIN (ANALYZE, BUFFERS)
> SELECT id FROM docs
> WHERE to_tsvector('english', body) @@ to_tsquery('english', 'garlic & tomato');
> ```
>
> The plan is always a `Bitmap Index Scan` on the GIN index under a `Bitmap Heap Scan` of the table. GIN has no plain index scan, so it can't serve `ORDER BY`, can't do an index-only scan, and reads every posting list in full before a `LIMIT` sees the first row.
>
> Every bitmap heap scan shows a `Recheck Cond`. `Rows Removed by Index Recheck` is the number that says whether it did anything. A bitmap that outgrows `work_mem` goes lossy, keeping whole table pages instead of rows. `EXPLAIN` shows that as `Heap Blocks: lossy=`, and every row on those pages is rechecked.
>
> A `tsvector` index keeps only the words, without the positions and weights a `tsvector` holds. Phrase queries like `'garlic <-> butter'` and weighted ones like `'garlic:A'` match on the words and are rechecked against the row.
>
> <br>

</details>

<details>
<summary>Internals</summary>

> <br>
>
> The class's `extractQuery` turns the query into keys. The scan walks each key's posting list or tree in step, in row order, and for each row found in any of them calls `consistent` with an array saying which of the keys it has. `consistent` returns whether the row could match and sets a recheck flag when its keys can't prove it.
>
> Some queries can match rows that hold none of their keys. `tags <@ '{a,b}'` is true of an empty array, and a text query of only a negation, `!garlic`, has no keys at all and is true of almost any row. `extractQuery` returns a search mode for these alongside its keys, and the scan also takes the rows that have no keys, or reads every entry.
>
> Since 9.4 a class can also supply `triConsistent`, which answers yes, no or maybe while some keys are still unknown. With it the scan skips ahead: for `rare & common`, once `rare`'s next row is far ahead, the rows before it in `common`'s list can't match, and the segments holding them are skipped without being decoded. This fast scan is why adding a frequent word to a query with a rare one costs little.
>
> Prefix queries such as `garl:*` are partial matches. The scan walks the entry tree from the prefix, testing each key with the class's `comparePartial`, and reads the lists of every key that passes.
>
> <br>

</details>

<details>
<summary><code>code</code></summary>

> <br>
>
> <!-- dd:code demo/gin.ts#search -->
> ```ts
> /** Every row whose keys the operator class says could match. */
> export function search<V, Q>(gin: Gin<V, Q>, query: Q): Found {
>   const keys = gin.ops.extractQuery(query);
>   const has = new Map<number, Set<string>>();
>   const note = (key: string, row: number) => {
>     if (!has.has(row)) has.set(row, new Set());
>     has.get(row)!.add(key);
>   };
>   // One posting list per key. Postgres walks them in step instead of
>   // gathering every candidate first, and can skip ahead in the others when
>   // one key is rare.
>   const lists = keys.map((key) => ({ key, rows: gin.entries.get(key) ?? [] }));
>   for (const { key, rows } of lists) for (const row of rows) note(key, row);
>   // The pending list has no order, so a search reads all of it.
>   for (const e of gin.pending) if (keys.includes(e.key)) note(e.key, e.row);
>
>   const rows: number[] = [];
>   let recheck = false;
>   for (const [row, found] of [...has].sort((a, b) => a[0] - b[0])) {
>     const r = gin.ops.consistent(keys.map((k) => found.has(k)), query);
>     if (!r.match) continue;
>     rows.push(row);
>     recheck ||= r.recheck;
>   }
>   return { rows, lists, scanned: gin.pending.length, recheck };
> }
> ```
> <!-- /dd:code -->
>
> <br>

</details>

## Inserts wait in a pending list

Inserting a row writes to the posting list of every key it holds, scattered across the index, so a document with 200 words means 200 updates. By default GIN puts that work off: new entries go to the end of an unsorted pending list[^pending-list] and are merged in bulk later. Searches stay correct meanwhile, but each one reads the whole pending list, so a long list slows them down.

<!-- dd:figure gin-pending -->
*Eight recipes already indexed. Insert more with fastupdate on and off, and see which posting lists each insert or cleanup writes to.*
<!-- /dd:figure -->

<details>
<summary>In SQL</summary>

> <br>
>
> The pending list is on by default. It is merged when it passes `gin_pending_list_limit`, 4 MB unless changed, by `VACUUM` and autovacuum's analyze, and by `gin_clean_pending_list()`. The insert that pushes the list past its limit pays for the whole merge, which shows up as an occasional slow `INSERT` among fast ones.[@gin-indexes]
>
> ```sql
> ALTER INDEX docs_body_idx SET (gin_pending_list_limit = 1024);  -- in kB
> ALTER INDEX posts_tags_idx SET (fastupdate = off);
> SELECT gin_clean_pending_list('docs_body_idx');
> ```
>
> Turning `fastupdate` off doesn't flush what is already pending. That waits for the next vacuum or a call to `gin_clean_pending_list()`. The `pgstattuple` extension's `pgstatginindex()` reports how many pages and entries are pending.
>
> Building an index all at once is far cheaper than inserting rows into it. `CREATE INDEX` collects entries in `maintenance_work_mem` and writes each key's list once per batch, so a larger setting can make a large build much faster. Since PostgreSQL 18, GIN builds can also run in parallel.
>
> <br>

</details>

<details>
<summary>Internals</summary>

> <br>
>
> The pending list is a chain of pages hanging off the index's metapage. An insert with fastupdate on writes its entries, grouped by row, to the tail page: one write, in one place. Cleanup reads the chain, gathers the entries by key in memory, and adds each key's rows to its posting list in one pass, so rows that share a word cost one update between them.[@the-gin-readme]
>
> Without the pending list, each key is a descent of the entry tree and a change to a posting list or tree, every page of it written to the write-ahead log. An `UPDATE` that changes an indexed column files the new row version under all of its keys, not just the ones that changed, and the old version's entries stay until vacuum removes them.
>
> A search scans the pending list before the main structure, page by page, holding a share lock on each. Only one cleanup runs at a time, and an insert that finds one already running leaves the list to it instead of waiting.[@the-gin-readme]
>
> <br>

</details>

<details>
<summary><code>code</code></summary>

> <br>
>
> <!-- dd:code demo/gin.ts#insert through=addRows -->
> ```ts
> /**
>  * Files a row under each of its keys. With fastupdate on, the entries are
>  * appended to the pending list, and merged once it passes its limit.
>  * Returns the posting lists the insert wrote to.
>  */
> export function insert<V, Q>(gin: Gin<V, Q>, value: V, row: number): string[] {
>   const keys = [...new Set(gin.ops.extractValue(value))];
>   if (!gin.fastupdate) {
>     for (const key of keys) addRows(gin, key, [row]);
>     return keys;
>   }
>   for (const key of keys) gin.pending.push({ key, row });
>   return gin.pending.length > gin.pendingLimit ? cleanup(gin) : [];
> }
>
> /**
>  * Merges the pending list into the posting lists, one write per key however
>  * many rows brought it, as VACUUM or gin_clean_pending_list() does.
>  */
> export function cleanup<V, Q>(gin: Gin<V, Q>): string[] {
>   const byKey = new Map<string, number[]>();
>   for (const { key, row } of gin.pending) byKey.set(key, [...(byKey.get(key) ?? []), row]);
>   gin.pending = [];
>   for (const [key, rows] of byKey) addRows(gin, key, rows);
>   return [...byKey.keys()];
> }
>
> function addRows<V, Q>(gin: Gin<V, Q>, key: string, rows: number[]) {
>   const list = gin.entries.get(key) ?? [];
>   gin.entries.set(key, [...new Set([...list, ...rows])].sort((a, b) => a - b));
> }
> ```
> <!-- /dd:code -->
>
> <br>

</details>

## Posting lists are stored as gaps between rows

A posting list holds its rows in order, so each can be stored as its distance from the one before.[@zobel2006] Neighbouring rows are close together, and a small gap takes a byte or two where a full row address takes six. Since PostgreSQL 9.4, GIN stores its lists this way, and indexes over common words became much smaller.

<!-- dd:figure gin-gaps -->
*Ten rows of one posting list, as table addresses, as packed numbers, as gaps from the row before, and as the bytes GIN stores. A word in most rows takes about a byte a row; a rare one, three.*
<!-- /dd:figure -->

<details>
<summary>In SQL</summary>

> <br>
>
> A GIN index can grow as large as its table, so its size is worth watching:
>
> ```sql
> SELECT pg_size_pretty(pg_relation_size('docs_body_idx'));
> ```
>
> The words in most rows make the longest lists. A text search configuration leaves out stop words like "the" for that reason, and they never reach the index. For a word that is in most rows anyway, the planner reads the column's statistics and scans the table instead of the index.
>
> <br>

</details>

<details>
<summary>Internals</summary>

> <br>
>
> A row address is a table block number and a line number on that block. GIN packs the pair into one integer, with 11 bits for the line, since an 8 kB page holds at most 291 rows. It stores the gaps between successive integers seven bits a byte, the high bit saying another byte follows.[@the-gin-readme] Rows on the same table page differ only in the line, so their gaps take a byte or two.
>
> Long lists are cut into segments of a few hundred bytes, each starting from a full address, so one can be rewritten or skipped without decoding the rest. The fast scan depends on that. Both the compression and the fast scan came in 9.4, from Alexander Korotkov and Heikki Linnakangas.
>
> <br>

</details>

<details>
<summary><code>code</code></summary>

> <br>
>
> <!-- dd:code demo/gin.ts#encode through=decode -->
> ```ts
> /**
>  * A posting list as bytes: each row as its distance from the one before,
>  * seven bits a byte, with the high bit set on every byte but a number's last.
>  * Postgres packs a row's address (block and line) into one number first.
>  */
> export function encode(rows: number[]): number[] {
>   const bytes: number[] = [];
>   let last = 0;
>   for (const row of rows) {
>     let gap = row - last;
>     last = row;
>     while (gap >= 0x80) {
>       bytes.push((gap & 0x7f) | 0x80);
>       gap >>>= 7;
>     }
>     bytes.push(gap);
>   }
>   return bytes;
> }
>
> export function decode(bytes: number[]): number[] {
>   const rows: number[] = [];
>   let last = 0;
>   let gap = 0;
>   let shift = 0;
>   for (const b of bytes) {
>     gap |= (b & 0x7f) << shift;
>     shift += 7;
>     if (b & 0x80) continue;
>     last += gap;
>     rows.push(last);
>     gap = 0;
>     shift = 0;
>   }
>   return rows;
> }
> ```
> <!-- /dd:code -->
>
> <br>

</details>

## JSON documents have two operator classes

The default class, `jsonb_ops`, files a document under each of its keys and each of its values separately. It can answer whether a key exists as well as what a document contains. `jsonb_path_ops` files a document under one hash for each value, taken together with the keys on the path to it. Its index is smaller and faster for containment, `@>`, but it can't say whether a key exists.[@jsonb-indexing]

<details>
<summary>In SQL</summary>

> <br>
>
> ```sql
> CREATE INDEX events_data_idx ON events USING gin (data jsonb_path_ops);
>
> SELECT id FROM events WHERE data @> '{"type": "signup", "plan": {"tier": "pro"}}';  -- uses it
> SELECT id FROM events WHERE data ? 'coupon';                                        -- can't
> ```
>
> With `jsonb_ops`, the containment query looks up `type`, `signup`, `plan`, `tier` and `pro` as five separate keys, and a document that holds all five in other places passes the index and fails the recheck. With `jsonb_path_ops` it looks up two hashes, one for `type` to `signup` and one for `plan` to `tier` to `pro`.
>
> An index on one field is smaller still when queries only ever look at that field. `CREATE INDEX ON events USING gin ((data -> 'tags'))` serves `data -> 'tags' ? 'urgent'`, and the expression in the query has to match the index's.
>
> `@?` and `@@` with a JSON path can use either class, but only for `==` tests along plain paths, such as `data @? '$.tags[*] ? (@ == "urgent")'`.
>
> <br>

</details>

<details>
<summary>Internals</summary>

> <br>
>
> `jsonb_ops` makes one key for each object key and each scalar value, each flagged as a key or a value, so `{"a": {"b": 1}}` gives `a`, `b` and `1`. Where they sat is lost, so every `@>` match is rechecked.
>
> `jsonb_path_ops` walks each path from the top of the document down to a scalar and hashes the keys along it together with the value into a 32-bit integer, so `{"a": {"b": 1}}` gives a single key. Different paths can collide on a hash, so it rechecks as well, but its keys are far more selective. It makes no key for a structure with no scalar in it, such as `{"a": {}}`, and a query for one has to read the whole index.[@jsonb-indexing]
>
> <br>

</details>

## Trigrams make substring searches indexable

A B-tree can serve `LIKE 'gar%'`, given the C collation or `text_pattern_ops`, but never `LIKE '%garlic%'`. The `pg_trgm` extension's GIN class files each string under its three-letter pieces, its trigrams, and a pattern is looked up by the trigrams inside it. Rows with every trigram are candidates, and the recheck runs the real `LIKE`. The same index serves `ILIKE` and regular expressions, for patterns with at least three letters in a row.

<!-- dd:figure gin-trigrams -->
*Twenty recipe names under a trigram index, searched with `ILIKE`. The pattern's trigrams are looked up, rows with every one are candidates, and the recheck throws out candidates that hold the trigrams but not the text, as "lemon chicken" shows.*
<!-- /dd:figure -->

<details>
<summary>In SQL</summary>

> <br>
>
> ```sql
> CREATE EXTENSION pg_trgm;
> CREATE INDEX recipes_name_trgm ON recipes USING gin (name gin_trgm_ops);
>
> SELECT name FROM recipes WHERE name ILIKE '%garlic%';
> SELECT show_trgm('garlic');  -- {"  g"," ga",arl,gar,"ic ",lic,rli}
> ```
>
> A pattern with no run of three letters has no trigrams to look up, so the index can't narrow it, and the planner falls back to reading the table. The `%` operator, true when two strings share enough of their trigrams, uses the same index. The `similarity()` function measures the same thing but can't use an index by itself.
>
> Ordering by `<->`, most similar first, needs `pg_trgm`'s [GiST](gist.md) class, `gist_trgm_ops`, because GIN can't return rows in an order.
>
> <br>

</details>

<details>
<summary>Internals</summary>

> <br>
>
> `pg_trgm` lowercases the string, splits it into words at anything that isn't a letter or digit, and pads each word with two spaces in front and one behind, so a word's start and end are trigrams of their own.[@pg-trgm] For `LIKE` it takes trigrams only from the pattern's literal runs, padding a side only where the pattern shows a word starts or ends. `consistent` asks for every one, with the recheck on.
>
> For a regular expression it builds the expression's automaton and turns it into a graph whose transitions are trigrams, and `consistent` follows that graph with the keys a row has. So `gar(lic|nish)` needs `gar` and the trigrams of one branch or the other.
>
> <br>

</details>

<details>
<summary><code>code</code></summary>

> <br>
>
> <!-- dd:code demo/gin.ts#trigrams through=likeOps -->
> ```ts
> /** Three-letter pieces of each word, padded so its start and end count, as pg_trgm does. */
> export function trigrams(text: string): string[] {
>   const out = new Set<string>();
>   for (const word of text.toLowerCase().match(/[a-z0-9]+/g) ?? []) {
>     const padded = `  ${word} `;
>     for (let i = 0; i + 3 <= padded.length; i++) out.add(padded.slice(i, i + 3));
>   }
>   return [...out];
> }
>
> /** `LIKE '%text%'` over trigrams. A row with every trigram may still not hold the text. */
> export const likeOps: OpClass<string, string> = {
>   extractValue: trigrams,
>   // A wildcard may stand for part of a word, so a literal run's own ends
>   // aren't padded. A space inside the run is a real word boundary, and is
>   // padded the way stored values are.
>   extractQuery: (q) => {
>     const out = new Set<string>();
>     for (const run of q.toLowerCase().split(/[%_]/)) {
>       const parts = run.split(/[^a-z0-9]+/);
>       parts.forEach((w, i) => {
>         if (!w) return;
>         const padded = `${i > 0 ? "  " : ""}${w}${i < parts.length - 1 ? " " : ""}`;
>         for (let j = 0; j + 3 <= padded.length; j++) out.add(padded.slice(j, j + 3));
>       });
>     }
>     return [...out];
>   },
>   consistent: (check) => ({ match: check.every(Boolean), recheck: true }),
> };
> ```
> <!-- /dd:code -->
>
> <br>

</details>

## GIN is the wrong choice for ordering and heavy writes

GIN is fastest when a query asks which rows contain something specific. It is slower to update than a B-tree or GiST and can't return rows in an order, so it serves no nearest-first queries and no `ORDER BY` with `LIMIT`. Where values overlap instead of containing parts, as time ranges and shapes do, [GiST](gist.md) is the index. For plain equality and order, it's a B-tree.

<details>
<summary>In SQL</summary>

> <br>
>
> | Question | Index | Why |
> |---|---|---|
> | rows containing these words, elements or keys | GIN | an exact list of rows for each key |
> | the same, on a table written far more than read | GiST, or GIN left with fastupdate on | GiST updates one entry per row, and the pending list batches GIN's |
> | `LIKE '%x%'` and similarity | GIN with `gin_trgm_ops` | faster lookups than GiST's trigram signatures |
> | most similar first, `ORDER BY name <-> 'x'` | GiST with `gist_trgm_ops` | GIN can't return rows in order |
> | overlapping ranges and shapes, exclusion constraints | GiST | GIN has no range or geometric classes and can't enforce constraints |
> | `=`, `<`, `BETWEEN`, `ORDER BY` | B-tree | ordered keys, one path per lookup |
>
> Full-text search can use GIN or GiST. GIN is the usual choice. GiST's text keys are lossy signatures that need every candidate rechecked, but it can be smaller and quicker to update.
>
> <br>

</details>

<details>
<summary>Internals</summary>

> <br>
>
> GIN's speed comes from exact keys. They are the parts of the values themselves, so a lookup reads only the lists it names and rarely needs a recheck. The price is paid on writes. An insert touches every key it holds, the pending list only postpones that, and a key found in most rows has a list as long as the table.
>
> GiST keeps one key per row and updates it in one place, but its inner keys blur as they cover more rows, so its searches go down more branches. An exclusion constraint needs an index that can be asked for conflicting rows one at a time, which GIN's bitmap-only scan can't do.
>
> <br>

</details>

---

Start here:

- [GIN Indexes](https://www.postgresql.org/docs/current/gin.html), PostgreSQL documentation: the built-in operator classes, the pending list and the support functions.
- [jsonb Indexing](https://www.postgresql.org/docs/current/datatype-json.html#JSON-INDEXING), PostgreSQL documentation: `jsonb_ops` against `jsonb_path_ops`.
- [pg_trgm](https://www.postgresql.org/docs/current/pgtrgm.html), PostgreSQL documentation: trigrams and the indexes over them.
- [The GIN README](https://github.com/postgres/postgres/blob/master/src/backend/access/gin/README), in the Postgres source: the page layouts, the pending list and concurrency.

Background:

- Justin Zobel and Alistair Moffat, "Inverted Files for Text Search Engines", ACM Computing Surveys, 2006.

[^posting-list]: The rows filed under one key in an inverted index, kept in row order.
[^operator-class]: The set of operators and functions that tells an index type how to handle one data type.
[^pending-list]: A GIN index's list of entries not yet merged into its posting lists.
