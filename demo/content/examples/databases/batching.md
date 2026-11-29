---
dimensional: 0.5
layers:
  - name: Overview
    holds: what batching saves and when it stops paying, in plain words
  - name: In practice
    holds: the SQL, driver calls, settings and measured numbers someone loading or reading data works with
  - name: Internals
    holds: what Postgres does for each statement, commit and row, and why a batch shares that work out
---

# Batching in Postgres

Example · Layers: overview · in practice · internals

At one row per statement, loading a million rows into Postgres would take a quarter of an hour on a laptop. Sending them ten thousand to a statement took four seconds, with the same rows, table and server. What changed was how often the program stopped to talk to the database, and the server's work per row. Each statement and each commit has a fixed cost, however few rows it carries. The sections below follow them through writes and reads.

## Each statement and each commit pays a fixed cost

Sending a statement means a round trip[^round-trip] to the database, and Postgres has to parse and plan it before it touches a row. Committing means waiting until the change is safe on disk. On the test laptop a statement cost about 0.35 milliseconds and a commit 0.61, while storing one row cost 0.005. A program that inserts one row per statement spends nearly all its time on overhead. A batch pays it once for many rows.

<!-- dd:figure batch-cost -->
*A million rows inserted at five batch sizes, with costs fitted to the test laptop. Each bar splits one load's time by where it went. Send each batch as one statement or as pipelined statements, move the database further away, or commit less often, and watch the overhead's share change. Where a setting was measured directly, the measured time sits beside the model's.*
<!-- /dd:figure -->

<details>
<summary>In practice</summary>

> <br>
>
> The numbers on this page come from PostgreSQL 19.0 on a laptop under WSL2, driven from Node.js with postgres.js 4.1. `fsync` and `synchronous_commit` were on, as they are by default, so every commit waited for the disk. The table had four columns and a primary key:
>
> ```sql
> CREATE TABLE items (
>   id   int PRIMARY KEY,
>   name text NOT NULL,
>   qty  int NOT NULL,
>   at   timestamptz NOT NULL
> );
> ```
>
> Each method ran three times on a fresh connection, and each figure here is the median. The three runs agreed within about 5%. Single runs that wait on many disk flushes occasionally came in at a third of their usual speed on this machine, which is why one run isn't enough. The "3 ms away" column sent the same traffic through a proxy that held each packet about a millisecond in each direction, for a measured round trip of 3.0 ms; without it, a `SELECT 1` took 0.38 ms there and back.
>
> | Method | Rows a second, same machine | 3 ms away |
> |---|---|---|
> | one row per statement, each its own transaction | 1,043 | 255 |
> | one row per statement, one transaction | 2,871 | 299 |
> | 10 rows per statement | 24,882 | 2,983 |
> | 100 rows per statement | 113,223 | 25,874 |
> | 1,000 rows per statement | 183,665 | 109,912 |
> | 10,000 rows per statement | 193,054 | 138,656 |
>
> The figure's model is four costs fitted to these runs: 0.35 ms for each statement the client waits for, 0.0055 ms for each further statement in a pipeline, 0.61 ms per commit and 0.005 ms per row, plus the network's round trip. It lands within about 10% of every measurement except one: ten-thousand-row statements through the proxy ran about a quarter slower than it predicts. The model is the code facet below.
>
> Other hardware gives other numbers. A cloud database's disk often takes a millisecond or more to flush, and its network adds a round trip a laptop doesn't have, so the differences between methods usually grow.
>
> <br>

</details>

<details>
<summary>Internals</summary>

> <br>
>
> A statement's fixed cost has a client half and a server half. The driver encodes the statement and its parameters into protocol messages, the kernel carries them, and the client waits for the reply. On the server the statement is parsed into a tree, checked against the catalog, rewritten for views and rules, and planned; then the executor starts, runs and shuts down. A prepared statement[^prepared] skips the parse, and after five runs may reuse a generic plan instead of planning again, but it still makes the round trip and starts the executor.
>
> When no transaction is open, Postgres wraps each statement in one of its own. At the end it writes a commit record to the write-ahead log[^wal] and waits for the log to reach disk before replying. That wait is the 0.61 ms; `wal_sync_method` was `fdatasync`, a system call that returns once the disk reports the data stored.
>
> Storing a row, by comparison, touches only memory. The row goes into a table page in shared buffers, its key into an index page, and a WAL record describing each change into the WAL buffers. None of it waits for the disk; the background writer and checkpoints write those pages later. That is why a row costs about a hundredth of a commit.
>
> <br>

</details>

<details>
<summary><code>code</code></summary>

> <br>
>
> <!-- dd:code demo/batching.ts#LoadCost through=loadTime -->
> ```ts
> /** What one load costs, in milliseconds, split by where the time went. */
> export interface LoadCost {
>   /** Waiting for the network, once per round trip the client waits out. */
>   network: number;
>   /** The driver and server's work per statement: send, parse, plan, start. */
>   statements: number;
>   /** Waiting for the write-ahead log to reach disk, once per commit. */
>   commits: number;
>   /** Storing the rows themselves. */
>   rows: number;
>   total: number;
>   /** How many statements, waits and commits the load took. */
>   statementCount: number;
>   waitCount: number;
>   commitCount: number;
> }
>
> /** Each statement commits on its own, each batch commits together, or the load is one transaction. */
> export type CommitMode = "statement" | "batch" | "once";
> /** A batch is one multi-row statement, or one-row statements pipelined. */
> export type SendMode = "statement" | "pipeline";
>
> /** Fitted to the measurements on the test machine. */
> export const COSTS = {
>   /** A statement the client waits for, over loopback: driver, kernel and server turnaround. */
>   statementMs: 0.35,
>   /** Each further statement inside a pipeline, with no wait of its own. */
>   pipelinedMs: 0.0055,
>   /** Per row inside a multi-row INSERT. */
>   rowMs: 0.005,
>   /** Per commit: the WAL flush, fdatasync on this disk. */
>   commitMs: 0.61,
> };
>
> /**
>  * Time to insert `rows` rows `batch` at a time. A batch is one multi-row
>  * statement, or `batch` one-row statements pipelined so the client waits once.
>  * With `commit: "once"` the load is wrapped in BEGIN and COMMIT.
>  */
> export function loadTime(rows: number, batch: number, networkMs: number, commit: CommitMode, send: SendMode = "statement"): LoadCost {
>   const batches = Math.ceil(rows / batch);
>   const waitCount = batches + (commit === "once" ? 2 : 0);
>   const pipelined = send === "pipeline" ? rows : 0;
>   const statementCount = send === "pipeline" ? rows + waitCount - batches : waitCount;
>   const commitCount = commit === "once" ? 1 : commit === "statement" && send === "pipeline" ? rows : batches;
>   const network = waitCount * networkMs;
>   const statements = waitCount * COSTS.statementMs + pipelined * COSTS.pipelinedMs;
>   const commits = commitCount * COSTS.commitMs;
>   const rowWork = rows * COSTS.rowMs;
>   return { network, statements, commits, rows: rowWork, total: network + statements + commits + rowWork, statementCount, waitCount, commitCount };
> }
> ```
> <!-- /dd:code -->
>
> <br>

</details>

## Batching statements removes the waits between them

A program can stop waiting a round trip per row in two ways. One statement can carry many rows, as a multi-row `INSERT` or as arrays sent as parameters. Or the driver can pipeline[^pipeline], sending many statements before reading any replies. Both removed nearly all the waiting: a thousand rows at a time ran at 184,000 rows a second as one statement and 92,000 pipelined. Pipelining is slower because the server still runs every statement.

<!-- dd:figure batch-wire -->
*Four rows inserted three ways, with time running down the page. One at a time, the client waits out a round trip for every row. Pipelined, the statements leave back to back and the waits overlap, but the server still runs four statements. As one statement, the rows travel and run together.*
<!-- /dd:figure -->

<details>
<summary>In practice</summary>

> <br>
>
> Two shapes of statement carry many rows. A multi-row `VALUES` list is the familiar one, but its text changes with the row count, and every row adds parameters, up to the protocol's limit of 65,535 a statement. Arrays keep one statement for any number of rows, with one parameter per column:
>
> ```sql
> INSERT INTO items (id, name, qty, at)
> VALUES ($1, $2, $3, $4), ($5, $6, $7, $8), ($9, $10, $11, $12);
>
> INSERT INTO items (id, name, qty, at)
> SELECT * FROM unnest($1::int[], $2::text[], $3::int[], $4::timestamptz[]);
>
> UPDATE items SET qty = v.qty
> FROM unnest($1::int[], $2::int[]) AS v(id, qty)
> WHERE items.id = v.id;
>
> DELETE FROM items WHERE id = ANY($1::int[]);
> ```
>
> From application code, with pgx in Go, postgres.js in TypeScript and pgJDBC in Java, a batch as one statement:
>
> <!-- dd:tabs -->
> ```go
> const insertArrays = `
> INSERT INTO items (id, name, qty, at)
> SELECT * FROM unnest($1::int[], $2::text[], $3::int[], $4::timestamptz[])`
>
> // columns turns rows into one slice per column; pgx sends each as an array.
> func columns(rows []Item) []any {
> 	ids, names := make([]int32, len(rows)), make([]string, len(rows))
> 	qtys, ats := make([]int32, len(rows)), make([]time.Time, len(rows))
> 	for i, r := range rows {
> 		ids[i], names[i], qtys[i], ats[i] = r.ID, r.Name, r.Qty, r.At
> 	}
> 	return []any{ids, names, qtys, ats}
> }
>
> func insertBatch(ctx context.Context, conn *pgx.Conn, rows []Item) error {
> 	_, err := conn.Exec(ctx, insertArrays, columns(rows)...)
> 	return err
> }
> ```
>
> ```ts
> // One statement for the whole batch: one array per column. ISql takes a
> // connection or a transaction.
> async function insertBatch(sql: postgres.ISql, rows: Item[]) {
>   await sql`
>     INSERT INTO items (id, name, qty, at)
>     SELECT * FROM unnest(
>       ${rows.map((r) => r.id)}::int[], ${rows.map((r) => r.name)}::text[],
>       ${rows.map((r) => r.qty)}::int[], ${rows.map((r) => r.at.toISOString())}::timestamptz[])`;
> }
> ```
>
> ```java
> static final String INSERT_ARRAYS = """
>     INSERT INTO items (id, name, qty, at)
>     SELECT * FROM unnest(?::int[], ?::text[], ?::int[], ?::timestamptz[])""";
>
> // One statement for the whole batch: one array per column.
> static void insertBatch(Connection conn, List<Item> rows) throws SQLException {
>   try (PreparedStatement ps = conn.prepareStatement(INSERT_ARRAYS)) {
>     ps.setArray(1, conn.createArrayOf("int4", rows.stream().map(Item::id).toArray()));
>     ps.setArray(2, conn.createArrayOf("text", rows.stream().map(Item::name).toArray()));
>     ps.setArray(3, conn.createArrayOf("int4", rows.stream().map(Item::qty).toArray()));
>     ps.setArray(4, conn.createArrayOf("timestamptz", rows.stream().map(r -> r.at().toString()).toArray()));
>     ps.executeUpdate();
>   }
> }
> ```
> <!-- /dd:tabs -->
>
> And pipelined, through each driver's batch call:
>
> <!-- dd:tabs -->
> ```go
> // SendBatch pipelines the statements and runs them as one implicit transaction.
> func insertPipelined(ctx context.Context, conn *pgx.Conn, rows []Item) error {
> 	batch := &pgx.Batch{}
> 	for _, r := range rows {
> 		batch.Queue(`INSERT INTO items (id, name, qty, at) VALUES ($1, $2, $3, $4)`,
> 			r.ID, r.Name, r.Qty, r.At)
> 	}
> 	return conn.SendBatch(ctx, batch).Close()
> }
> ```
>
> ```ts
> // sql.batch pipelines the statements under one Sync: one implicit transaction.
> async function insertPipelined(rows: Item[]) {
>   await sql.batch(rows.map((r) => sql`INSERT INTO items VALUES (${r.id}, ${r.name}, ${r.qty}, ${r.at})`));
> }
> ```
>
> ```java
> // executeBatch sends the statements without waiting for each reply.
> static void insertPipelined(Connection conn, List<Item> rows) throws SQLException {
>   try (PreparedStatement ps =
>       conn.prepareStatement("INSERT INTO items (id, name, qty, at) VALUES (?, ?, ?, ?)")) {
>     for (Item r : rows) {
>       ps.setInt(1, r.id());
>       ps.setString(2, r.name());
>       ps.setInt(3, r.qty());
>       ps.setObject(4, r.at());
>       ps.addBatch();
>     }
>     ps.executeBatch();
>   }
> }
> ```
> <!-- /dd:tabs -->
>
> Rows a second, in one transaction, a thousand rows a batch:
>
> | Statement | One at a time | Pipelined | One statement | 3 ms away: one at a time, pipelined, one statement |
> |---|---|---|---|---|
> | `INSERT` | 2,871 | 92,098 | 202,046 (arrays), 183,665 (`VALUES`) | 299, 67,079, 119,072 |
> | `UPDATE` | 2,823 | 69,942 | 164,661 | 310, 54,879, 103,031 |
> | `DELETE` | 3,010 | 120,946 | 741,090 | 305, 79,799, 196,408 |
>
> Drivers differ in what their batch call sends:
>
> | Driver | Batch call | What it sends |
> |---|---|---|
> | postgres.js | `sql.batch()`; `Promise.all` over queries | pipelined statements under one `Sync`; pipelined statements with a `Sync` each |
> | psycopg 3 | `cursor.executemany()` | pipelined statements, since 3.1 |
> | psycopg2 | `psycopg2.extras.execute_values()` | multi-row `VALUES`, 100 rows a statement by default |
> | pgJDBC | `addBatch()` and `executeBatch()` | statements sent without waiting; multi-row `VALUES` with `reWriteBatchedInserts=true` |
> | pgx, in Go | `SendBatch()` | pipelined statements, run as one implicit transaction |
> | node-postgres | none | build the `VALUES` list or arrays yourself |
>
> An upsert batch must not name the same key twice. `INSERT ... ON CONFLICT DO UPDATE` fails with "command cannot affect row a second time" when two of its rows conflict with the same row, so remove duplicates before sending.
>
> <br>

</details>

<details>
<summary>Internals</summary>

> <br>
>
> Postgres speaks two query protocols. The simple one sends SQL text in a `Query` message and can't take parameters. The extended protocol splits a statement into `Parse`, which turns text into a prepared statement, `Bind`, which supplies parameters, and `Execute`, which runs it. A `Sync` closes the series and asks the server to report that it is ready.[@message-flow]
>
> Nothing stops a client sending many `Bind` and `Execute` pairs before reading a reply. That is pipelining, and libpq has offered it as pipeline mode since PostgreSQL 14.[@pipeline-mode] Without an explicit `BEGIN`, the statements before a `Sync` run as one implicit transaction, so a pipeline ending in one `Sync` also commits once. If a statement fails, the server skips every message up to the next `Sync`, so the rest of that series is discarded rather than run against a half-done transaction.
>
> A multi-row `VALUES` list is planned as one `Values Scan` feeding one insert, so parsing, planning and executor startup happen once per statement; a pipeline repeats `Bind` and executor startup for every row. Each distinct row count is a different statement text, though, and a driver that prepares statements keeps one per count. `unnest` avoids that, since its text and plan are the same for any length. The 65,535 limit comes from the `Bind` message, which counts its parameters in a 16-bit integer.
>
> <br>

</details>

## Fewer commits mean fewer waits for the disk

A commit returns only once its changes are in the write-ahead log[^wal] on disk, so a crash can't lose them. When each statement commits on its own, the default in many drivers, every row waits for that flush, and pipelining can't hide it. Pipelined one-row statements that each committed ran at 1,702 rows a second. Committing each thousand together raised that to 87,241.

<details>
<summary>In practice</summary>

> <br>
>
> Drivers that commit each statement by default, called autocommit, include pgJDBC, node-postgres, postgres.js and Go's `database/sql`. psycopg is the exception: it opens a transaction at the first statement and waits for `commit()`. To batch commits elsewhere, open the transaction yourself:
>
> ```sql
> BEGIN;
> INSERT INTO items ...;  -- as many statements as the batch holds
> COMMIT;
> ```
>
> In code, the transaction goes around the batches:
>
> <!-- dd:tabs -->
> ```go
> func load(ctx context.Context, conn *pgx.Conn, rows []Item) error {
> 	return pgx.BeginFunc(ctx, conn, func(tx pgx.Tx) error {
> 		for chunk := range slices.Chunk(rows, 1000) {
> 			if _, err := tx.Exec(ctx, insertArrays, columns(chunk)...); err != nil {
> 				return err // BeginFunc rolls the whole load back
> 			}
> 		}
> 		return nil // and commits once here
> 	})
> }
> ```
>
> ```ts
> async function load(rows: Item[]) {
>   // Commits once when the callback returns; rolls everything back if it throws.
>   await sql.begin(async (tx) => {
>     for (let i = 0; i < rows.length; i += 1000) await insertBatch(tx, rows.slice(i, i + 1000));
>   });
> }
> ```
>
> ```java
> static void load(Connection conn, List<Item> rows) throws SQLException {
>   conn.setAutoCommit(false);
>   try {
>     for (int i = 0; i < rows.size(); i += 1000) {
>       insertBatch(conn, rows.subList(i, Math.min(i + 1000, rows.size())));
>     }
>     conn.commit(); // one commit for the whole load
>   } catch (SQLException e) {
>     conn.rollback();
>     throw e;
>   } finally {
>     conn.setAutoCommit(true);
>   }
> }
> ```
> <!-- /dd:tabs -->
>
> | How rows were sent | Commits | Rows a second, same machine | 3 ms away |
> |---|---|---|---|
> | one row per statement | each row | 1,043 | 255 |
> | one row per statement | once | 2,871 | 299 |
> | pipelined, a `Sync` per statement | each row | 1,702 | 1,654 |
> | pipelined, a `Sync` per thousand | each thousand | 87,241 | 65,658 |
> | pipelined | once | 92,098 | 67,079 |
> | a thousand rows per statement, as arrays | each thousand | 180,804 | 110,771 |
> | a thousand rows per statement, as arrays | once | 202,046 | 119,072 |
>
> Pipelining hid the network entirely when each row committed, since 3 ms away ran as fast as the same machine; the disk was the limit.
>
> Where losing the last moment of work in a crash is acceptable, a transaction can skip the wait:
>
> ```sql
> SET LOCAL synchronous_commit = off;
> ```
>
> The commit then returns before the flush. A crash can lose the transactions of the last fraction of a second, up to three times `wal_writer_delay`, which makes 600 ms by default, but it never corrupts the database.[@asynchronous-commit] Under synchronous replication a commit also waits for a standby to confirm, so each one costs a network round trip on top of the flush, and batching commits saves more.
>
> <br>

</details>

<details>
<summary>Internals</summary>

> <br>
>
> Postgres writes every change to the write-ahead log before it changes the data files, so after a crash it can replay the log. Writing a log record only puts it in the WAL buffers in memory. A commit writes a commit record and calls `XLogFlush`, which writes the log out to that record, calls `fdatasync` or whatever `wal_sync_method` names, and returns once the disk has it.
>
> A flush writes everything in the log up to its point, not only its own transaction's records. When many sessions commit at once, one flush often carries several commits, and the others find their records already on disk. This is group commit. `commit_delay` makes a committing session wait some microseconds for others to join when at least `commit_siblings` other transactions are open.[@wal-configuration] A server with many clients committing small transactions therefore does better than one client committing as many in a row, as the next section measures. A single loader has nobody to share flushes with, so it has to batch.
>
> After the flush the commit marks the transaction committed in the commit log, `pg_xact`, and other sessions begin to see its rows.
>
> <br>

</details>

## Server CPU per row decides how far writes scale

Batching also cuts the work the server does. A one-row statement cost the server about 50 microseconds of CPU, or 108 when it also committed. A pipelined row cost 7.4, and a row inside a thousand-row statement about 3. Waiting costs the server nothing, but its CPU is shared by every client. With sixteen clients, one-row commits reached 8,865 rows a second; thousand-row statements reached 672,998 using five and a half cores.

<details>
<summary>In practice</summary>

> <br>
>
> CPU was read from `/proc` for the server process serving each connection, and from Node.js for the client, over the runs in §1 to §3:
>
> | Method | Server CPU per row | Client CPU per row |
> |---|---|---|
> | one row per statement, each its own transaction | 108 µs | 134 µs |
> | one row per statement, one transaction | 50 µs | 97 µs |
> | pipelined, one transaction | 7.4 µs | 8.6 µs |
> | 10 rows per statement | 7.8 µs | 12 µs |
> | 1,000 rows per statement, `VALUES` | 3.2 µs | 2.0 µs |
> | 1,000 rows per statement, arrays | 2.7 µs | 2.1 µs |
> | 10,000 rows per statement, arrays | 2.3 µs | 2.0 µs |
>
> At 50 µs, one core can serve about 20,000 one-row statements a second; at 2.7 µs, about 370,000 rows. The client side scales the same way, so batching also lets fewer application servers keep the database busy.
>
> To see it under load, 1, 4 and 16 client processes each inserted into their own range of keys for five seconds:
>
> | Clients | One row, each commits | Server cores | Pipelined, each commits | 1,000-row arrays, each commits | Server cores |
> |---|---|---|---|---|---|
> | 1 | 1,070 | 0.11 | 1,654 | 177,527 | 0.49 |
> | 4 | 3,162 | 0.42 | 3,177 | 522,195 | 1.89 |
> | 16 | 8,865 | 1.55 | 10,687 | 672,998 | 5.46 |
>
> One-row commits rose with clients only through group commit, and their server CPU per row rose from 106 µs to 174. Matching the batched rate one row at a time would take over a hundred cores. The clients ran on the same laptop, sharing its 16 hardware threads with the server, so the 16-client row understates what a separate server would do.
>
> <br>

</details>

<details>
<summary>Internals</summary>

> <br>
>
> A statement's server CPU goes to reading its messages, converting its parameters, finding its prepared plan, taking a snapshot, locking the table and its indexes for the statement, starting and stopping the executor, and writing the reply, with a system call to receive and another to send. A pipelined statement skips the wait but not this work. A multi-row statement does it once for all its rows, leaving each row only its own insertion and WAL record.
>
> A commit adds more: a transaction ID, a commit record, and an update to the shared list of running transactions under `ProcArrayLock`. WAL records go in under one of a few WAL insertion locks. With many sessions committing small transactions, they queue on these, which is part of why CPU per row climbed with clients. The rest is the laptop's cores being shared by twice as many busy processes as it has.
>
> <br>

</details>

## Reading in batches keeps memory flat and round trips few

Reads pay the same costs in reverse. Looking up ten thousand rows one query at a time took 3.3 seconds; pipelined, 142 milliseconds; as one query carrying all the keys, 21. A result too large to hold at once can be read through a cursor[^cursor] a batch at a time. Fetching a thousand at a time kept round trips few while the program held only that many. Most drivers otherwise read the whole result into memory first.

<details>
<summary>In practice</summary>

> <br>
>
> One query per key, often called N+1, usually hides in a loop over earlier results. One query with an array replaces it:
>
> ```sql
> SELECT * FROM big WHERE id = ANY($1::int[]);
> ```
>
> Ten thousand lookups by key in a 200,000-row table:
>
> | Method | Same machine | 3 ms away | Server CPU |
> |---|---|---|---|
> | one query at a time | 3.3 s | 32 s | 510 ms |
> | pipelined | 142 ms | 333 ms | 120 ms |
> | one query, `= ANY` | 21 ms | 31 ms | 10 ms |
>
> In SQL, a cursor is declared inside a transaction and fetched from in batches:
>
> ```sql
> BEGIN;
> DECLARE c NO SCROLL CURSOR FOR SELECT * FROM big;
> FETCH 1000 FROM c;  -- repeat until it returns fewer than 1,000 rows
> CLOSE c;
> COMMIT;
> ```
>
> Reading the whole table at three fetch sizes, and all at once:
>
> | Fetch size | Fetches | Same machine | 3 ms away |
> |---|---|---|---|
> | 100 | 2,001 | 822 ms | 6.6 s |
> | 1,000 | 201 | 211 ms | 900 ms |
> | 10,000 | 21 | 102 ms | 196 ms |
> | everything at once | 1 | 72 ms | 138 ms |
>
> Drivers wrap the cursor:
>
> | Driver | Batched read |
> |---|---|
> | postgres.js | `` sql`...`.cursor(n) `` |
> | pgJDBC | `setFetchSize(n)`, which only takes effect with autocommit off |
> | psycopg 3 | a named cursor, `conn.cursor(name="...")`, fetching `itersize` rows at a time |
> | node-postgres | the `pg-cursor` or `pg-query-stream` package |
> | libpq | single-row mode, or chunked rows mode since PostgreSQL 17 |
>
> In code, a lookup by many keys and a read of a whole table:
>
> <!-- dd:tabs -->
> ```go
> func lookup(ctx context.Context, conn *pgx.Conn, ids []int32) ([]Row, error) {
> 	rows, _ := conn.Query(ctx, `SELECT id, name, qty FROM big WHERE id = ANY($1)`, ids)
> 	return pgx.CollectRows(rows, pgx.RowToStructByPos[Row])
> }
>
> // pgx reads a result off the connection as you iterate, so a big one needs no cursor.
> func each(ctx context.Context, conn *pgx.Conn, handle func(Row)) error {
> 	rows, _ := conn.Query(ctx, `SELECT id, name, qty FROM big`)
> 	var r Row
> 	_, err := pgx.ForEachRow(rows, []any{&r.ID, &r.Name, &r.Qty}, func() error {
> 		handle(r)
> 		return nil
> 	})
> 	return err
> }
> ```
>
> ```ts
> async function lookup(ids: number[]) {
>   return sql<Row[]>`SELECT id, name, qty FROM big WHERE id = ANY(${ids}::int[])`;
> }
>
> // A cursor fetches the result a thousand rows at a time.
> async function each(handle: (row: Row) => void) {
>   await sql<Row[]>`SELECT id, name, qty FROM big`.cursor(1000, (rows) => rows.forEach(handle));
> }
> ```
>
> ```java
> static List<Row> lookup(Connection conn, Integer[] ids) throws SQLException {
>   try (PreparedStatement ps =
>       conn.prepareStatement("SELECT id, name, qty FROM big WHERE id = ANY(?)")) {
>     ps.setArray(1, conn.createArrayOf("int4", ids));
>     try (ResultSet rs = ps.executeQuery()) {
>       List<Row> out = new ArrayList<>();
>       while (rs.next()) out.add(new Row(rs.getInt(1), rs.getString(2), rs.getInt(3)));
>       return out;
>     }
>   }
> }
>
> // pgJDBC reads the whole result first unless autocommit is off and a fetch size is set.
> static void each(Connection conn, Consumer<Row> handle) throws SQLException {
>   conn.setAutoCommit(false);
>   try (PreparedStatement ps = conn.prepareStatement("SELECT id, name, qty FROM big")) {
>     ps.setFetchSize(1000);
>     try (ResultSet rs = ps.executeQuery()) {
>       while (rs.next()) handle.accept(new Row(rs.getInt(1), rs.getString(2), rs.getInt(3)));
>     }
>     conn.commit();
>   } finally {
>     conn.setAutoCommit(true);
>   }
> }
> ```
> <!-- /dd:tabs -->
>
> <br>

</details>

<details>
<summary>Internals</summary>

> <br>
>
> Without a cursor, the server runs the query to the end and streams every row to the client as it goes. It holds little itself. The client library collects the rows, and libpq returns nothing until the last one has arrived, so that is where the memory goes.
>
> A cursor names a portal, a query paused partway through. The extended protocol can do the same without SQL: `Execute` takes a row limit, and the server answers with that many rows and a `PortalSuspended` message, picking up where it stopped at the next `Execute`. That is how pgJDBC implements its fetch size. Either way the portal lives only as long as its transaction. A cursor declared `WITH HOLD` survives the commit by copying the rest of its result aside when the transaction commits.
>
> The planner treats a cursor's query differently. It assumes only a fraction of the rows will be fetched, `cursor_tuple_fraction`, 0.1 by default, so it favours plans that return the first rows quickly over plans that finish soonest.
>
> <br>

</details>

## Page by the last key, not by offset

Reading a table page by page with `OFFSET` makes the server walk past every row before the page and throw them away, so each page costs more than the last. Asking for the rows after the last key seen starts each page with an index lookup instead. Over two hundred pages of a thousand rows, offsets took 1.5 seconds and 1.3 seconds of server CPU; keys took 0.21 seconds and 0.08.

<!-- dd:figure batch-pages -->
*A table of 20,000 rows read 1,000 at a time. Move to a later page and compare how many index entries each query walks to return the same thousand rows.*
<!-- /dd:figure -->

<details>
<summary>In practice</summary>

> <br>
>
> The keyset query keeps the last key of each page and asks for what comes after it:
>
> ```sql
> SELECT * FROM items WHERE id > $1 ORDER BY id LIMIT 1000;
> ```
>
> As a loop over the whole table:
>
> <!-- dd:tabs -->
> ```go
> func pages(ctx context.Context, conn *pgx.Conn, handle func([]Row)) error {
> 	last := int32(0)
> 	for {
> 		rows, _ := conn.Query(ctx,
> 			`SELECT id, name, qty FROM big WHERE id > $1 ORDER BY id LIMIT 1000`, last)
> 		page, err := pgx.CollectRows(rows, pgx.RowToStructByPos[Row])
> 		if err != nil || len(page) == 0 {
> 			return err
> 		}
> 		handle(page)
> 		last = page[len(page)-1].ID
> 	}
> }
> ```
>
> ```ts
> async function pages(handle: (page: Row[]) => void) {
>   for (let last = 0; ; ) {
>     const page = await sql<Row[]>`SELECT id, name, qty FROM big WHERE id > ${last} ORDER BY id LIMIT 1000`;
>     if (page.length === 0) return;
>     handle(page);
>     last = page[page.length - 1].id;
>   }
> }
> ```
>
> ```java
> static void pages(Connection conn, Consumer<List<Row>> handle) throws SQLException {
>   try (PreparedStatement ps = conn.prepareStatement(
>       "SELECT id, name, qty FROM big WHERE id > ? ORDER BY id LIMIT 1000")) {
>     int last = 0;
>     while (true) {
>       ps.setInt(1, last);
>       List<Row> page = new ArrayList<>();
>       try (ResultSet rs = ps.executeQuery()) {
>         while (rs.next()) page.add(new Row(rs.getInt(1), rs.getString(2), rs.getInt(3)));
>       }
>       if (page.isEmpty()) return;
>       handle.accept(page);
>       last = page.get(page.size() - 1).id();
>     }
>   }
> }
> ```
> <!-- /dd:tabs -->
>
> When the order isn't unique, add a unique column to break ties and compare both at once. An index on the same columns answers the row comparison as one range:[@winand-no-offset]
>
> ```sql
> CREATE INDEX ON items (at, id);
> SELECT * FROM items WHERE (at, id) > ($1, $2) ORDER BY at, id LIMIT 1000;
> ```
>
> The same shape suits jobs that update or delete in chunks. Each chunk is a short transaction over one range of keys, and the job can stop and resume from the last key it finished.
>
> Keyset paging can't jump to page 37, only to the next page, which suits batch reads and endless scrolling better than numbered links. Rows inserted behind the current position are skipped and rows inserted ahead are picked up, where `OFFSET` would shift every later page by one.
>
> Measured 3 ms away, the same 200 pages took 2.2 s with `OFFSET` and 0.92 s with keys. Round trips, the same for both, take up most of the second figure. The server CPU, 1,330 ms against 80, is what limits how many clients can page at once.
>
> <br>

</details>

<details>
<summary>Internals</summary>

> <br>
>
> `OFFSET` is a `Limit` node over the scan beneath it. It pulls rows from an index scan and discards the first n, so each skipped row is still found in the index and, unless the scan is index-only, fetched from the table. Page p of k rows walks pk entries, and reading all n pages walks about kn²/2.
>
> Skipping a row costs less than returning one, since it is never formatted or sent, which is why the measured time ratio was about 7 to 1 rather than the 100 to 1 the entry counts suggest. But the cost of a page keeps growing with its position, and so with the table.
>
> A keyset query descends the B-tree to the first key past `$1`, a few page reads however deep into the table it starts, and reads forward from there.
>
> <br>

</details>

## For bulk loads, COPY skips the SQL per row

When data arrives as a file or a stream, `COPY` loads it as one statement with no SQL per row. Postgres fills a page[^page] with several rows at a time and logs each page as one record. A million rows took 1.7 seconds with `COPY` and 3.9 with ten-thousand-row `INSERT`s, and wrote nearly a third less write-ahead log[^wal]. Indexes narrow the gap, since each row's index entries are still added one at a time.

<details>
<summary>In practice</summary>

> <br>
>
> Drivers stream `COPY FROM STDIN` from the program's own data; psycopg 3 has `cursor.copy()`, and node-postgres the `pg-copy-streams` package:
>
> <!-- dd:tabs -->
> ```go
> func copyIn(ctx context.Context, conn *pgx.Conn, rows []Item) (int64, error) {
> 	return conn.CopyFrom(ctx, pgx.Identifier{"items"}, []string{"id", "name", "qty", "at"},
> 		pgx.CopyFromSlice(len(rows), func(i int) ([]any, error) {
> 			r := rows[i]
> 			return []any{r.ID, r.Name, r.Qty, r.At}, nil
> 		}))
> }
> ```
>
> ```ts
> // COPY's text format: a tab between values, so escape tabs, newlines and backslashes.
> const text = (v: string) => v.replace(/[\\\t\n\r]/g, (c) => ({ "\\": "\\\\", "\t": "\\t", "\n": "\\n", "\r": "\\r" })[c]!);
>
> async function copyIn(rows: Item[]) {
>   const copy = await sql`COPY items (id, name, qty, at) FROM STDIN`.writable();
>   const lines = rows.map((r) => `${r.id}\t${text(r.name)}\t${r.qty}\t${r.at.toISOString()}\n`);
>   await pipeline(Readable.from(lines), copy);
> }
> ```
>
> ```java
> static long copyIn(Connection conn, List<Item> rows) throws Exception {
>   CopyManager copy = conn.unwrap(PGConnection.class).getCopyAPI();
>   StringBuilder data = new StringBuilder();
>   for (Item r : rows) {
>     data.append(r.id()).append('\t').append(text(r.name())).append('\t')
>         .append(r.qty()).append('\t').append(r.at()).append('\n');
>   }
>   return copy.copyIn("COPY items (id, name, qty, at) FROM STDIN", new StringReader(data.toString()));
> }
>
> // COPY's text format: a tab between values, so escape tabs, newlines and backslashes.
> static String text(String v) {
>   return v.replace("\\", "\\\\").replace("\t", "\\t").replace("\n", "\\n").replace("\r", "\\r");
> }
> ```
> <!-- /dd:tabs -->
>
> A million rows into the `items` table, alone and with two more indexes:
>
> | Method | Primary key only | Server CPU | With two indexes | Server CPU | WAL, key only |
> |---|---|---|---|---|---|
> | pipelined, one transaction | 11.0 s | 7.4 s | 16.2 s | 12.4 s | 147 MB |
> | 1,000-row `VALUES` | 5.8 s | 3.2 s | 9.5 s | 6.7 s | 147 MB |
> | 10,000-row arrays | 3.9 s | 2.3 s | 7.7 s | 5.9 s | 147 MB |
> | `COPY` | 1.7 s | 1.6 s | 5.2 s | 5.0 s | 102 MB |
>
> For the largest loads the PostgreSQL manual adds more.[@populating-a-database] Create indexes and foreign keys after the load rather than before, raise `maintenance_work_mem` for the index builds and `max_wal_size` so checkpoints don't interrupt, and run `ANALYZE` afterwards. A table created or truncated in the same transaction can be loaded with `COPY ... WITH (FREEZE)`, so `VACUUM` never has to freeze its rows later.
>
> `COPY` is all or nothing: one malformed row fails the load. Since PostgreSQL 17, `ON_ERROR ignore` skips rows whose values don't convert.[@copy] To upsert, `COPY` into a staging table and then `INSERT ... SELECT ... ON CONFLICT` from it.
>
> <br>

</details>

<details>
<summary>Internals</summary>

> <br>
>
> `INSERT` puts rows into the table one at a time: find a page with room, lock it, add the row, write a WAL record, unlock. `COPY` buffers rows instead, up to 1,000 rows or 64 kB for each table, and hands each buffer to `heap_multi_insert`. That fills a page with as many rows as fit while holding its lock once, and writes one `XLOG_HEAP2_MULTI_INSERT` record per page, which is where the smaller WAL comes from. Its writes go through a 16 MB ring of buffers, so a big load doesn't push the rest of the database out of shared buffers.
>
> The batching stops at the table. After each buffer is written, its rows' index entries are inserted one at a time. `COPY` also falls back to one row at a time when the table has `BEFORE` or `INSTEAD OF` row triggers, or when a column default or the `WHERE` clause calls a volatile function other than `nextval`.
>
> <br>

</details>

## Past a few thousand rows, bigger batches cost more

Larger batches spread the fixed costs thinner, and the farther away the database, the larger the batch that still pays. Past a few thousand rows they start to cost. A long transaction holds its locks and keeps `VACUUM` from clearing dead rows[^dead-row] anywhere in the database. One bad row rolls back the whole batch, and client and server both hold it in memory. Batches that each take tens of milliseconds get nearly all the gain.

<details>
<summary>In practice</summary>

> <br>
>
> Going from a thousand rows a statement to ten thousand made arrays 24% faster on the same machine and 74% faster 3 ms away, where each statement's wait is a larger share. With the model's costs on one machine, the fixed share of the time is 88% at 10 rows a statement, 41% at 100, 7% at 1,000 and under 1% at 10,000.
>
> Memory grows with the batch. A 10,000-row `VALUES` statement peaked at 16.4 MB of server memory, the same rows as arrays at 3.5 MB; at a thousand rows, 1.7 MB and 0.4 MB. A statement takes at most 65,535 parameters, so a four-column `VALUES` list stops at 16,383 rows.
>
> Errors need a plan. Cheapest first:
>
> - Check rows before sending them.
> - Let the statement skip conflicts with `ON CONFLICT DO NOTHING`.
> - When a batch fails, split it in half and retry each half. A bad row is found in a few rounds, and the good rows still commit.
>
> A `SAVEPOINT` before each row also isolates errors, but each one opens a subtransaction, and more than 64 in one transaction slow every other session down.
>
> Split a long job into batches that each commit, and make it resumable from the last key it finished (§6). `idle_in_transaction_session_timeout` ends sessions that leave a transaction open and idle. Logical replication sends a transaction to subscribers only once it commits, unless the subscription streams transactions in progress (`streaming = on`, since PostgreSQL 14), so one huge transaction arrives as one huge burst.
>
> <br>

</details>

<details>
<summary>Internals</summary>

> <br>
>
> `VACUUM` can remove a dead row only once no running transaction could still see it. The oldest snapshot still in use sets that horizon, so a transaction open for twenty minutes keeps every row deleted or updated in those twenty minutes, in every table, until it ends. Tables that churn grow, and their indexes with them.
>
> Locks last until commit. Every row a batch updates or deletes stays locked against other writers until the batch commits, and two batches that lock the same rows in different orders can deadlock.
>
> The server parses a `VALUES` list into a tree with a node for every value and plans it, which is why its memory grew with the batch; `unnest` arrives as a few arrays unpacked at run time.
>
> Each `SAVEPOINT` opens a subtransaction. A session caches the IDs of up to 64 of them in shared memory. Past that its cache overflows, and every other session's visibility checks have to look the IDs up in `pg_subtrans` until the transaction ends.
>
> <br>

</details>

---

Start here:

- [Populating a Database](https://www.postgresql.org/docs/current/populate.html), PostgreSQL documentation: transactions, `COPY`, indexes and settings for large loads.
- [Pipeline Mode](https://www.postgresql.org/docs/current/libpq-pipeline-mode.html), PostgreSQL documentation: libpq's pipelining and how an error aborts the rest of a pipeline.
- [Message Flow](https://www.postgresql.org/docs/current/protocol-flow.html), PostgreSQL documentation: the extended query protocol, `Sync` and suspended portals.
- [COPY](https://www.postgresql.org/docs/current/sql-copy.html), PostgreSQL documentation: formats, `FREEZE` and `ON_ERROR`.

Commits:

- [Asynchronous Commit](https://www.postgresql.org/docs/current/wal-async-commit.html), PostgreSQL documentation: what `synchronous_commit = off` risks.
- [WAL Configuration](https://www.postgresql.org/docs/current/wal-configuration.html), PostgreSQL documentation: `commit_delay`, `commit_siblings` and how commits flush.

Paging:

- [@winand-no-offset] Markus Winand, [We need tool support for keyset pagination](https://use-the-index-luke.com/no-offset), Use The Index, Luke!

[^round-trip]: The time for a message to reach the database and its reply to come back: a fraction of a millisecond on one machine, about a millisecond across a data centre, tens of milliseconds across a continent.
[^prepared]: A statement the server has parsed once and keeps under a name, so later runs send only its parameters.
[^wal]: Postgres's log of every change, written to disk before a change counts as committed, so that after a crash the database can be rebuilt by replaying it.
[^pipeline]: To send several requests without waiting for the reply to each, then read the replies in order.
[^cursor]: A query the server keeps open so a client can fetch its rows a batch at a time.
[^page]: The 8 kB block Postgres keeps table and index rows in, and the unit it reads, writes and logs.
[^dead-row]: An old version of a row, left behind by an update or delete, that Postgres keeps until no transaction could still need it. `VACUUM`, its cleanup process, then frees the space.
