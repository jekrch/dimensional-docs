import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative, resolve, sep } from "node:path";
import { createInterface } from "node:readline";
import { parseDimensional } from "../parse/parse";
import { findInDocs, formatFind } from "../tools/find";
import { isDimensional } from "../tools/init";
import { cutVersion } from "../tools/versions";

/**
 * `dmdoc mcp`: the reading path as a Model Context Protocol server over
 * stdio, so any agent that speaks MCP (Claude, Cursor, Codex, Copilot…)
 * reads dimensional documents the way they're meant to be read: the
 * outline first, `find` to locate a section, then `open` that section
 * alone, at the layers it needs. Nothing here writes a file.
 *
 * The protocol is JSON-RPC 2.0, one message per line. Only the documents
 * the server was started on are served: a tool call naming any other file
 * is refused.
 */

export interface McpOptions {
  /** Files and directories to serve; directories are searched for dimensional `.md` files. */
  paths: string[];
  /** What the paths, and the names tools print, are relative to. */
  cwd: string;
  /** dmdoc's version, for the handshake. */
  version: string;
}

/** The protocol revisions this server answers to; it speaks the newest a client asks for. */
const PROTOCOLS = ["2025-06-18", "2025-03-26", "2024-11-05"];
const SKIP_DIRS = new Set(["node_modules", "dist", "build", "coverage", "out", "vendor"]);
const MAX_FILES = 5000;

const INSTRUCTIONS = `These are dimensional documents: every section opens with a short first layer, and its other layers (named in each document's legend, such as Explanation and Reference) tell the same section in more depth or for another reader. Read them in this order, and stop as soon as you can answer:
1. outline: every document's title, layers and numbered section headings. Headings are statements, so the outline alone says what each document claims.
2. find: which sections, and which layer of each, mention some words.
3. open: one section, with all its layers or only the ones named.
read gives a whole document at one layer: the first layer by default, which is the document in brief.`;

const TOOLS = [
  {
    name: "outline",
    description: "List the dimensional documents served, each with its title, its layers, and its sections numbered for `open`. Start here.",
    inputSchema: {
      type: "object",
      properties: { file: { type: "string", description: "One document, by its path or file name. All of them when left out." } },
    },
  },
  {
    name: "find",
    description:
      "Find which sections mention a query, best first, with the layer each hit is in and the section's number for `open`. Every word must appear in one block; put a phrase in double quotes to keep it together.",
    inputSchema: {
      type: "object",
      properties: {
        query: { type: "string" },
        limit: { type: "integer", minimum: 1, description: "At most this many sections (8 by default)." },
      },
      required: ["query"],
    },
  },
  {
    name: "open",
    description:
      "Open one section of a document with each of its layers in turn and its code, or only the layers named. Use after `outline` or `find`; a reader who has the first layer usually wants one deeper layer, not all of them.",
    inputSchema: {
      type: "object",
      properties: {
        file: { type: "string", description: "The document, by its path or file name." },
        section: { type: "string", description: "The section's number from `outline` or `find` (0 for the intro), its id, or its heading." },
        layers: { type: "array", items: { type: "string" }, description: "Only these layers, by name (`Reference`) or number (`2`)." },
      },
      required: ["file", "section"],
    },
  },
  {
    name: "read",
    description: "Read a whole document at one layer: the first layer by default, which is the whole document in brief, or every section at the layer named.",
    inputSchema: {
      type: "object",
      properties: {
        file: { type: "string", description: "The document, by its path or file name." },
        layer: { type: "string", description: "A layer's name (`Explanation`) or number; `full` for every section at its last layer." },
      },
      required: ["file"],
    },
  },
];

interface Doc {
  /** As tools print and take it: relative to cwd, with `/`. */
  name: string;
  path: string;
}

/** The documents the paths name: each file given, and each dimensional `.md` file under each directory. */
export function discoverDocs(paths: string[], cwd: string): Doc[] {
  const out = new Map<string, Doc>();
  const add = (path: string) => {
    if (out.size >= MAX_FILES) return;
    const name = relative(cwd, path).split(sep).join("/") || path;
    out.set(path, { name, path });
  };
  const walk = (dir: string) => {
    let entries: import("node:fs").Dirent[];
    try {
      entries = readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const e of entries.sort((a, b) => a.name.localeCompare(b.name))) {
      const p = join(dir, e.name);
      if (e.isDirectory()) {
        if (!e.name.startsWith(".") && !SKIP_DIRS.has(e.name)) walk(p);
      } else if (e.isFile() && /\.md$/i.test(e.name) && !/\.(short|full|outline)\.md$/i.test(e.name)) {
        try {
          if (isDimensional(readFileSync(p, "utf8"))) add(p);
        } catch {
          /* unreadable: not served */
        }
      }
    }
  };
  for (const given of paths.length ? paths : ["."]) {
    const p = resolve(cwd, given);
    if (!existsSync(p)) throw new Error(`mcp: no such file or directory: ${given}`);
    if (statSync(p).isDirectory()) walk(p);
    else add(p);
  }
  return [...out.values()];
}

/** A tool's failure, shown to the model as the call's result. */
class ToolError extends Error {}

/** The tools, over a list of documents that's read again on every call, so edits show at once. */
export function mcpTools(docs: () => Doc[]) {
  const pick = (file: unknown): Doc => {
    const all = docs();
    if (typeof file !== "string" || !file.trim()) throw new ToolError("Name a document: `file`, as `outline` lists it.");
    const want = file.trim().replace(/\\/g, "/").replace(/^\.\//, "");
    const exact = all.find((d) => d.name === want);
    if (exact) return exact;
    // A file name, or the end of a path, is enough when only one document has it.
    const hits = all.filter((d) => d.name.endsWith("/" + want));
    if (hits.length === 1) return hits[0];
    if (hits.length) throw new ToolError(`\`${file}\` matches several documents: ${hits.map((d) => d.name).join(", ")}.`);
    throw new ToolError(`No document \`${file}\`. Served: ${all.map((d) => d.name).join(", ") || "none"}.`);
  };
  const text = (d: Doc) => readFileSync(d.path, "utf8");

  const outline = (args: Record<string, unknown>): string => {
    const list = args.file !== undefined ? [pick(args.file)] : docs();
    if (!list.length) return "No dimensional documents are served.";
    return list
      .map((d) => {
        const doc = parseDimensional(text(d));
        const lines = [`${d.name}: ${doc.title || "(untitled)"}`, `Layers: ${doc.levels.join(" · ")}`];
        if (doc.intro) lines.push("  0. (intro)");
        doc.sections.forEach((s, i) => lines.push(`  ${i + 1}. ${s.heading}`));
        return lines.join("\n");
      })
      .join("\n\n");
  };

  const find = (args: Record<string, unknown>): string => {
    if (typeof args.query !== "string" || !args.query.trim()) throw new ToolError("Give a `query`.");
    const limit = args.limit === undefined ? 8 : Number(args.limit);
    if (!Number.isInteger(limit) || limit < 1) throw new ToolError("`limit` is a whole number from 1.");
    const found = findInDocs(
      docs().map((d) => ({ file: d.name, src: text(d) })),
      args.query,
      { limit },
    );
    return found.length ? formatFind(found) : `No section mentions "${args.query}".`;
  };

  const open = (args: Record<string, unknown>): string => {
    const d = pick(args.file);
    const section = args.section === undefined ? "" : String(args.section);
    if (!section.trim()) throw new ToolError("Name a `section`: its number from `outline`, its id or its heading.");
    const layers = Array.isArray(args.layers) ? args.layers.map(String).filter((l) => l.trim()) : undefined;
    return cutVersion(text(d), layers?.length ? { path: section, layers } : { path: section });
  };

  const read = (args: Record<string, unknown>): string => {
    const d = pick(args.file);
    const layer = args.layer === undefined ? "" : String(args.layer).trim();
    if (!layer) return cutVersion(text(d), "short");
    if (layer.toLowerCase() === "full") return cutVersion(text(d), "full");
    const n = Number(layer);
    return cutVersion(text(d), { layer: Number.isInteger(n) && n > 0 ? n : layer });
  };

  const byName: Record<string, (a: Record<string, unknown>) => string> = { outline, find, open, read };
  return (name: string, args: Record<string, unknown>) => {
    const tool = byName[name];
    if (!tool) return { content: [{ type: "text", text: `No tool \`${name}\`.` }], isError: true };
    try {
      return { content: [{ type: "text", text: tool(args ?? {}) }] };
    } catch (e) {
      return { content: [{ type: "text", text: e instanceof Error ? e.message : String(e) }], isError: true };
    }
  };
}

type Message = { jsonrpc?: string; id?: string | number | null; method?: string; params?: Record<string, unknown> };

/**
 * Answers one JSON-RPC message: the response, or null for a notification.
 * The transport is the caller's.
 */
export function mcpHandler(opts: McpOptions) {
  const call = mcpTools(() => discoverDocs(opts.paths, opts.cwd));
  const ok = (id: Message["id"], result: unknown) => ({ jsonrpc: "2.0", id, result });
  const fail = (id: Message["id"], code: number, message: string) => ({ jsonrpc: "2.0", id: id ?? null, error: { code, message } });

  return (msg: Message): object | null => {
    if (!msg || typeof msg !== "object" || typeof msg.method !== "string") {
      return msg && typeof msg === "object" && "id" in msg ? fail(msg.id, -32600, "Invalid request") : null;
    }
    const isRequest = msg.id !== undefined && msg.id !== null;
    if (!isRequest) return null; // notifications/initialized, cancellations: nothing to answer
    switch (msg.method) {
      case "initialize": {
        const asked = typeof msg.params?.protocolVersion === "string" ? msg.params.protocolVersion : "";
        return ok(msg.id, {
          protocolVersion: PROTOCOLS.includes(asked) ? asked : PROTOCOLS[0],
          capabilities: { tools: { listChanged: false } },
          serverInfo: { name: "dmdoc", version: opts.version },
          instructions: INSTRUCTIONS,
        });
      }
      case "ping":
        return ok(msg.id, {});
      case "tools/list":
        return ok(msg.id, { tools: TOOLS });
      case "tools/call": {
        const name = msg.params?.name;
        if (typeof name !== "string") return fail(msg.id, -32602, "tools/call needs a tool `name`.");
        return ok(msg.id, call(name, (msg.params?.arguments as Record<string, unknown>) ?? {}));
      }
      default:
        return fail(msg.id, -32601, `Method not found: ${msg.method}`);
    }
  };
}

/** Serves MCP on stdin and stdout until stdin closes. Logs go to stderr; stdout carries only messages. */
export function serveMcp(opts: McpOptions, err: (s: string) => void): Promise<number> {
  // Fail early, before a client connects, if a path is wrong.
  const found = discoverDocs(opts.paths, opts.cwd);
  err(`dmdoc mcp: serving ${found.length} document${found.length === 1 ? "" : "s"} from ${opts.paths.join(", ") || "."}\n`);
  const handle = mcpHandler(opts);
  const send = (m: object) => process.stdout.write(JSON.stringify(m) + "\n");
  const rl = createInterface({ input: process.stdin, crlfDelay: Infinity });
  rl.on("line", (line) => {
    if (!line.trim()) return;
    let msg: unknown;
    try {
      msg = JSON.parse(line);
    } catch {
      send({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } });
      return;
    }
    if (Array.isArray(msg)) {
      const out = msg.map((m) => handle(m as Message)).filter((r): r is object => r !== null);
      if (out.length) send(out);
    } else {
      const r = handle(msg as Message);
      if (r) send(r);
    }
  });
  return new Promise((done) => rl.on("close", () => done(0)));
}
