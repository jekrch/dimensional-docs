import { Component, StrictMode, useCallback, useDeferredValue, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { COBALT, DimDoc, EMBER, TEAL, markdownPage, memoryRoute, memoryStore, parseDimensional, themeAttrs, usePrefersDark, type RailState } from "../src/index";
import { cutVersion, formatDimensional, lintDimensional, type Diagnostic, type SourceReader } from "../src/tools/index";
import "../src/styles/dimensional.css";
import "./playground.css";
import { openFromGitHub, parseGitHubUrl } from "./playground/github";
import { decodeDoc, encodeDoc } from "./playground/share";
import webhooks from "./live/webhooks.md?raw";
import runbook from "./playground/runbook.md?raw";
import plain from "./playground/plain.md?raw";

/*
 * The playground: write or paste a document, or open one from GitHub, and
 * see it in the reader beside the editor, with lint, the short version,
 * the outline and the published form. Everything runs in the page; a
 * shared link carries the document in its hash.
 */

const EXAMPLES = [
  { id: "webhooks", name: "Webhook retries: a guide", file: "webhooks.md", text: webhooks },
  { id: "runbook", name: "Rotate a leaked key: a runbook, authoring form", file: "rotate-key.md", text: runbook },
  { id: "plain", name: "Thumbnailer: plain Markdown to convert", file: "README.md", text: plain },
] as const;

const DRAFT_KEY = "dd-playground.draft";
const VARIANT = { teal: TEAL, ember: EMBER, cobalt: COBALT } as const;
type Family = keyof typeof VARIANT;

function readStore(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}
function writeStore(key: string, v: string) {
  try {
    localStorage.setItem(key, v);
  } catch {
    /* fine without it */
  }
}

const hasFrontMatter = (s: string) => /^---\r?\n(?:(?!---)[^\n]*\n)*?dimensional:/.test(s);
const words = (s: string) => (s.replace(/<[^>]+>|^[>#|\s-]+|[`*_[\]()]/gm, " ").match(/[\p{L}\p{N}][\p{L}\p{N}'’.,-]*/gu) ?? []).length;
const fmt = (n: number) => n.toLocaleString("en");
const FRONT = /^---\r?\n[\s\S]*?\n---\r?\n/;

/** Adds front matter and a legend, so a plain file starts as a document lint can coach. */
function startDocument(src: string): string {
  let out = src;
  if (!/^---\r?\n/.test(out)) out = `---\ndimensional: 0.5\nlayers: explain\n---\n\n${out.replace(/^\s+/, "")}`;
  else if (!hasFrontMatter(out)) out = out.replace(/^---\r?\n/, "---\ndimensional: 0.5\nlayers: explain\n");
  if (!/^(?:Layers|Levels):|·\s*(?:Layers|Levels):/m.test(out)) {
    out = /^# .*$/m.test(out) ? out.replace(/^# .*$/m, (t) => `${t}\n\nGuide · Layers: overview · explanation · reference`) : out.replace(/^---\r?\n[\s\S]*?\n---\r?\n/, (fm) => `${fm}\n# Untitled\n\nGuide · Layers: overview · explanation · reference\n`);
  }
  return out;
}

class Boundary extends Component<{ children: ReactNode; resetKey: string }, { error: Error | null; key: string }> {
  state = { error: null as Error | null, key: this.props.resetKey };
  static getDerivedStateFromError(error: Error) {
    return { error };
  }
  static getDerivedStateFromProps(p: { resetKey: string }, s: { error: Error | null; key: string }) {
    return p.resetKey !== s.key ? { error: null, key: p.resetKey } : null;
  }
  render() {
    if (this.state.error)
      return (
        <div className="pg-empty" role="alert">
          <p>The reader couldn't show this version: {this.state.error.message}</p>
          <p>Keep editing; it tries again on every change. Lint, at left, usually says what's wrong.</p>
        </div>
      );
    return this.props.children;
  }
}

const NO_RAIL = (_: RailState) => {};

function Reader(props: { text: string; name: string; theme: (typeof VARIANT)[Family]; dark: boolean }) {
  const { text, name, theme, dark } = props;
  const doc = useMemo(() => parseDimensional(text), [text]);
  const page = useMemo(() => markdownPage(doc, { id: "doc" }), [doc]);
  const [route] = useState(() => memoryRoute({ page: "doc", step: null }));
  const [storage] = useState(memoryStore);
  // A new set of layers or sections is a new document to the reader.
  const shape = `${doc.levels.join("|")}#${doc.sections.map((s) => s.id).join("|")}`;
  if (!doc.sections.length && !doc.intro)
    return (
      <div className="pg-empty">
        <p>Nothing to show yet. A document is a `# Title`, then `## Sections`, each with a paragraph.</p>
      </div>
    );
  return (
    <DimDoc key={shape} title={doc.title || name} levels={doc.levels} route={route} storage={storage} host={{ mode: "embedded", sidebar: NO_RAIL }} theme={theme} colorMode={dark ? "dark" : "light"} search={false}>
      {page}
    </DimDoc>
  );
}

function Copy(props: { text: string; label?: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      className="pg-btn pg-btn-quiet"
      onClick={() => {
        void navigator.clipboard?.writeText(props.text).then(() => {
          setDone(true);
          setTimeout(() => setDone(false), 1400);
        });
      }}
    >
      {done ? "Copied" : (props.label ?? "Copy")}
    </button>
  );
}

function ConvertCard(props: { name: string; onStart: () => void }) {
  const prompt = `Turn ${props.name} into a dimensional doc. Keep everything it says.`;
  const install = "claude plugin marketplace add jekrch/dimensional-docs\nclaude plugin install dimensional-docs@dimensional-docs";
  return (
    <section className="pg-card" aria-labelledby="pg-convert">
      <h2 id="pg-convert">This is plain Markdown so far</h2>
      <p>
        A dimensional doc gives each section a short first layer and folds the rest beneath it. Lint can coach you once the file names its layers, or an agent can do the
        whole conversion and you check it.
      </p>
      <div className="pg-row">
        <button type="button" className="pg-btn" onClick={props.onStart}>
          Add front matter and a legend
        </button>
      </div>
      <p className="pg-small">Or ask an agent with the writing skill:</p>
      <div className="pg-snippet">
        <code>{prompt}</code>
        <Copy text={prompt} />
      </div>
      <details className="pg-details">
        <summary>Install the skill in Claude Code</summary>
        <div className="pg-snippet">
          <pre>{install}</pre>
          <Copy text={install} />
        </div>
      </details>
    </section>
  );
}

function Problems(props: { list: Diagnostic[]; onGo: (line: number) => void }) {
  const { list, onGo } = props;
  const errors = list.filter((d) => d.severity === "error").length;
  const warnings = list.length - errors;
  return (
    <section className="pg-problems" aria-labelledby="pg-problems-h">
      <h2 id="pg-problems-h">
        Lint{" "}
        <span className="pg-tally">
          {list.length ? `${errors} error${errors === 1 ? "" : "s"}, ${warnings} warning${warnings === 1 ? "" : "s"}` : "clean"}
        </span>
      </h2>
      {list.length ? (
        <ul>
          {list.map((d, i) => (
            <li key={i}>
              <button type="button" className={`pg-problem is-${d.severity}`} onClick={() => onGo(d.line)}>
                <span className="pg-line">{d.line > 0 ? `Ln ${d.line}` : "File"}</span>
                <span className="pg-msg">{d.message}</span>
                <span className="pg-rule">{d.rule}</span>
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="pg-small">Every check a script can make passes. Whether each layer reads well is still yours to judge: read the short version through.</p>
      )}
    </section>
  );
}

type Tab = "reader" | "short" | "outline" | "published";
const TABS: [Tab, string][] = [
  ["reader", "Reader"],
  ["short", "Short version"],
  ["outline", "Outline"],
  ["published", "Published"],
];

function App() {
  const [src, setSrc] = useState<string | null>(null);
  const [name, setName] = useState("doc.md");
  const [files, setFiles] = useState<Record<string, string>>({});
  const [tab, setTab] = useState<Tab>("reader");
  const [pane, setPane] = useState<"edit" | "preview">("edit");
  const [note, setNote] = useState<string | null>(null);
  const [ghOpen, setGhOpen] = useState(false);
  const [ghUrl, setGhUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const [caret, setCaret] = useState(1);
  const editor = useRef<HTMLTextAreaElement>(null);

  // The look the docs site was last left in.
  const [family] = useState<Family>(() => {
    const v = readStore("dd-demo.family");
    return v && v in VARIANT ? (v as Family) : "cobalt";
  });
  const [mode] = useState(() => readStore("dd-demo.mode") ?? "dark");
  const osDark = usePrefersDark();
  const dark = mode === "auto" ? osDark : mode !== "light";
  const pair = VARIANT[family];

  const flash = useCallback((s: string) => {
    setNote(s);
    setTimeout(() => setNote((n) => (n === s ? null : n)), 3200);
  }, []);

  const open = useCallback(
    async (url: string) => {
      const f = parseGitHubUrl(url);
      if (!f) {
        flash("That isn't a GitHub file link. Use one like github.com/owner/repo/blob/main/docs/guide.md.");
        return false;
      }
      setBusy(true);
      try {
        const got = await openFromGitHub(f);
        setSrc(got.text);
        setName(got.name);
        setFiles(got.files);
        const u = new URL(location.href);
        u.hash = "";
        u.searchParams.set("url", url);
        history.replaceState(null, "", u);
        flash(got.missing.length ? `Opened. ${got.missing.length} quoted file${got.missing.length === 1 ? "" : "s"} couldn't be read: ${got.missing.join(", ")}.` : `Opened ${f.owner}/${f.repo}/${f.path}.`);
        return true;
      } catch (e) {
        flash(e instanceof Error ? e.message : String(e));
        return false;
      } finally {
        setBusy(false);
      }
    },
    [flash],
  );

  // First load: a shared link, then a GitHub link, then the last draft, then the first example.
  useEffect(() => {
    const hash = new URLSearchParams(location.hash.slice(1)).get("doc");
    const url = new URLSearchParams(location.search).get("url");
    const fallback = () => {
      const draft = readStore(DRAFT_KEY);
      setSrc(draft ?? EXAMPLES[0].text);
      setName(draft ? (readStore(`${DRAFT_KEY}.name`) ?? "doc.md") : EXAMPLES[0].file);
    };
    if (hash) {
      decodeDoc(hash)
        .then((t) => {
          setSrc(t);
          setName(new URLSearchParams(location.hash.slice(1)).get("name") ?? "doc.md");
        })
        .catch((e) => {
          flash(e instanceof Error ? e.message : String(e));
          fallback();
        });
    } else if (url) {
      setGhUrl(url);
      void open(url).then((ok) => ok || fallback());
    } else fallback();
  }, [open, flash]);

  useEffect(() => {
    if (src === null) return;
    const t = setTimeout(() => {
      writeStore(DRAFT_KEY, src);
      writeStore(`${DRAFT_KEY}.name`, name);
    }, 400);
    return () => clearTimeout(t);
  }, [src, name]);

  const text = useDeferredValue(src ?? "");
  const out = useMemo(() => {
    const read: SourceReader | undefined = Object.keys(files).length ? (p) => files[p] ?? null : undefined;
    try {
      const published = formatDimensional(text, read ? { read } : {}).text;
      const short = cutVersion(published, "short");
      return {
        ok: true as const,
        diagnostics: lintDimensional(text, read ? { read } : {}),
        published,
        short,
        outline: cutVersion(published, "outline"),
        shortWords: words(short.replace(FRONT, "")),
        // Every layer of every section: what a reader who opened everything takes in.
        fileWords: words(published.replace(FRONT, "")),
      };
    } catch (e) {
      return { ok: false as const, error: e instanceof Error ? e.message : String(e) };
    }
  }, [text, files]);

  const goToLine = (line: number) => {
    const ta = editor.current;
    if (!ta || src === null) return;
    setPane("edit");
    const lines = src.split("\n");
    const at = Math.max(1, Math.min(line || 1, lines.length));
    const start = lines.slice(0, at - 1).reduce((n, l) => n + l.length + 1, 0);
    ta.focus();
    ta.setSelectionRange(start, start + lines[at - 1].length);
    const lh = parseFloat(getComputedStyle(ta).lineHeight) || 20;
    ta.scrollTop = Math.max(0, (at - 1) * lh - ta.clientHeight / 3);
    setCaret(at);
  };

  const share = async () => {
    if (src === null) return;
    const u = new URL(location.href);
    u.search = "";
    u.hash = new URLSearchParams({ doc: await encodeDoc(src), name }).toString();
    history.replaceState(null, "", u);
    try {
      await navigator.clipboard.writeText(u.toString());
      flash(u.toString().length > 30000 ? "Link copied. It's long, so some chat apps may cut it." : "Link copied. The document travels in the link; nothing is uploaded.");
    } catch {
      flash("The link is in the address bar.");
    }
  };

  const download = () => {
    if (!out.ok) return;
    const blob = new Blob([out.published], { type: "text/markdown" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = name.replace(/\.src\.md$/i, ".md").replace(/^(?!.*\.md$)(.*)$/i, "$1.md");
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };

  const pick = (id: string) => {
    const ex = EXAMPLES.find((e) => e.id === id);
    if (!ex) return;
    setSrc(ex.text);
    setName(ex.file);
    setFiles({});
    history.replaceState(null, "", location.pathname);
  };

  const plainFile = src !== null && !hasFrontMatter(src);

  return (
    <div className="dd-root pg" {...themeAttrs(pair, dark)} data-pane={pane}>
      <header className="pg-bar">
        <a className="pg-home" href="./">
          Dimensional Docs
        </a>
        <span className="pg-title">Playground</span>
        <div className="pg-tools">
          <label className="pg-select">
            <span className="pg-sr">Load an example</span>
            <select value="" onChange={(e) => pick(e.target.value)} aria-label="Load an example">
              <option value="" disabled>
                Examples…
              </option>
              {EXAMPLES.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.name}
                </option>
              ))}
            </select>
          </label>
          <button type="button" className="pg-btn pg-btn-quiet" aria-expanded={ghOpen} onClick={() => setGhOpen((v) => !v)}>
            Open from GitHub
          </button>
          <button type="button" className="pg-btn pg-btn-quiet" onClick={() => void share()}>
            Share link
          </button>
          <button type="button" className="pg-btn" onClick={download} disabled={!out.ok}>
            Download .md
          </button>
        </div>
      </header>
      {ghOpen && (
        <form
          className="pg-gh"
          onSubmit={(e) => {
            e.preventDefault();
            void open(ghUrl).then((ok) => ok && setGhOpen(false));
          }}
        >
          <label htmlFor="pg-gh-url">A Markdown file in a public repo</label>
          <input id="pg-gh-url" type="url" required placeholder="https://github.com/owner/repo/blob/main/docs/guide.md" value={ghUrl} onChange={(e) => setGhUrl(e.target.value)} />
          <button type="submit" className="pg-btn" disabled={busy}>
            {busy ? "Opening…" : "Open"}
          </button>
          <span className="pg-small">Files its code bindings quote are fetched from the same repo and ref.</span>
        </form>
      )}
      <div className="pg-panes" role="group" aria-label="Show">
        <button type="button" aria-pressed={pane === "edit"} onClick={() => setPane("edit")}>
          Edit
        </button>
        <button type="button" aria-pressed={pane === "preview"} onClick={() => setPane("preview")}>
          Preview
        </button>
      </div>
      <main className="pg-main">
        <div className="pg-left">
          <div className="pg-editor-head">
            <input className="pg-name" aria-label="File name" value={name} onChange={(e) => setName(e.target.value)} spellCheck={false} />
            <span className="pg-small">Ln {caret}</span>
          </div>
          <textarea
            ref={editor}
            className="pg-editor"
            aria-label="The document's Markdown"
            spellCheck={false}
            value={src ?? ""}
            onChange={(e) => setSrc(e.target.value)}
            onSelect={(e) => setCaret(e.currentTarget.value.slice(0, e.currentTarget.selectionStart).split("\n").length)}
            placeholder="Paste Markdown here, or pick an example."
          />
          <div className="pg-under">
            {plainFile && <ConvertCard name={name} onStart={() => setSrc((s) => startDocument(s ?? ""))} />}
            {out.ok ? <Problems list={out.diagnostics} onGo={goToLine} /> : <p className="pg-small">Lint stopped: {out.error}</p>}
          </div>
        </div>
        <div className="pg-right">
          <div className="pg-tabs" role="tablist" aria-label="Preview">
            {TABS.map(([id, label]) => (
              <button key={id} type="button" role="tab" id={`pg-tab-${id}`} aria-selected={tab === id} aria-controls="pg-view" onClick={() => setTab(id)}>
                {label}
              </button>
            ))}
            {out.ok && (
              <span className="pg-stat" title="Words in the short version, and in the whole file: every layer of every section">
                {fmt(out.shortWords)} words short · {fmt(out.fileWords)} in the file
              </span>
            )}
          </div>
          <div id="pg-view" className="pg-view" role="tabpanel" aria-labelledby={`pg-tab-${tab}`} tabIndex={tab === "reader" ? -1 : 0}>
            {!out.ok ? (
              <div className="pg-empty">
                <p>{out.error}</p>
              </div>
            ) : tab === "reader" ? (
              <Boundary resetKey={text}>
                <Reader text={out.published} name={name} theme={pair} dark={dark} />
              </Boundary>
            ) : (
              <div className="pg-text">
                <div className="pg-text-tools">
                  <span className="pg-small">
                    {tab === "short" && "Each section's first layer, in order: the document read closed. It should read as one piece."}
                    {tab === "outline" && "The headings alone: the document's contents page."}
                    {tab === "published" && "What the file should hold: <details> blocks that fold on GitHub with no build step."}
                  </span>
                  <Copy text={tab === "short" ? out.short : tab === "outline" ? out.outline : out.published} />
                </div>
                <pre>{tab === "short" ? out.short : tab === "outline" ? out.outline : out.published}</pre>
              </div>
            )}
          </div>
        </div>
      </main>
      <p className="pg-note" role="status" aria-live="polite">
        {note}
      </p>
    </div>
  );
}

createRoot(document.getElementById("app")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
