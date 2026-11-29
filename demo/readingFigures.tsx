import { type KeyboardEvent, type ReactNode } from "react";
import { useDocState } from "../src/index";

/*
 * Figures for the writing page. Command output is real, cut where the
 * figure marks it.
 */

const fmt = (n: number) => Math.round(n).toLocaleString("en");

/** A row of pressable options that behaves as one control: arrows move, the pressed one shows. */
export function Segmented<T extends string>(props: { label: string; value: T; options: { id: T; name: string }[]; onChange: (v: T) => void }) {
  const { label, value, options, onChange } = props;
  const move = (e: KeyboardEvent, by: number) => {
    e.preventDefault();
    const i = options.findIndex((o) => o.id === value);
    onChange(options[(i + by + options.length) % options.length].id);
  };
  return (
    <div
      className="rw-seg"
      role="radiogroup"
      aria-label={label}
      onKeyDown={(e) => {
        if (e.key === "ArrowRight" || e.key === "ArrowDown") move(e, 1);
        if (e.key === "ArrowLeft" || e.key === "ArrowUp") move(e, -1);
      }}
    >
      {options.map((o) => (
        <button key={o.id} type="button" role="radio" aria-checked={o.id === value} tabIndex={o.id === value ? 0 : -1} onClick={() => onChange(o.id)}>
          {o.name}
        </button>
      ))}
    </div>
  );
}

/** Inline `code` spans, with any of `marks` highlighted. */
function Rich({ text, marks = [] }: { text: string; marks?: string[] }) {
  const parts = text.split(/(`[^`]+`)/g).filter(Boolean);
  const mark = (s: string, key: string): ReactNode => {
    const hit = marks.find((m) => m && s.includes(m));
    if (!hit) return s;
    const i = s.indexOf(hit);
    return (
      <span key={key}>
        {s.slice(0, i)}
        <mark>{hit}</mark>
        {mark(s.slice(i + hit.length), key + "+")}
      </span>
    );
  };
  return (
    <>
      {parts.map((p, i) =>
        p.startsWith("`") ? (
          <code key={i} className={marks.some((m) => m && p.slice(1, -1).includes(m.replace(/`/g, ""))) ? "is-marked" : undefined}>
            {p.slice(1, -1)}
          </code>
        ) : (
          mark(p, String(i))
        ),
      )}
    </>
  );
}

// --- A terminal pane ----------------------------------------------------------------

type TermLine = { k: "cmd" | "out" | "more" | "say"; text: string; hit?: boolean };

/** Commands and what they print, at a fixed height so switching never moves the page. */
function Term({ lines, label, rows }: { lines: TermLine[]; label: string; rows?: number }) {
  return (
    <div className="rw-term" role="group" aria-label={label} style={rows ? { height: `calc(${rows} * 1.55em + 20px)` } : undefined}>
      {lines.map((l, i) => (
        <div key={i} className={`rw-term-line is-${l.k}`} data-hit={l.hit || undefined}>
          {l.k === "cmd" && <span className="rw-term-prompt" aria-hidden="true">$ </span>}
          {l.k === "say" ? <Rich text={l.text} /> : l.text || " "}
        </div>
      ))}
    </div>
  );
}

const out = (text: string, hit?: boolean): TermLine => ({ k: "out", text, hit });

// --- One file, four reads -------------------------------------------------------------

// The format's spec (docs/dimensional-docs.md) on 2026-11-27. Words are `wc -w` over
// each command's output; the excerpts are its first lines, cut where marked.
const READS = [
  {
    id: "outline",
    name: "Outline",
    cmd: "dmdoc versions spec.md --outline",
    words: 64,
    says: "the headings, which state what the document claims. It is the document's contents page.",
    out: [
      "# Dimensional Documentation",
      "",
      "1. Each section keeps its other layers beside its first",
      "2. Each document declares what its layers hold",
      "3. The first layer reads through, and each layer stands alone",
      "4. One file yields every version and folds on most platforms",
      "5. Models write the first layer first and read it first",
      "6. Restating, shared models and inline folding are still open",
    ],
    more: "",
  },
  {
    id: "short",
    name: "First layers",
    cmd: "dmdoc versions spec.md",
    words: 547,
    says: "every section's first layer, start to finish: the whole argument in brief, and what most readers need.",
    out: [
      "# Dimensional Documentation",
      "",
      "Dimensional documentation keeps several versions of a document in one Markdown file. Read with every block closed, it is the first layer: a short version that runs start to finish. …",
      "",
      "## Each section keeps its other layers beside its first",
      "",
      "A section's first layer is ordinary prose under a heading that states its point. Each other layer sits after it in a `<details>` block named after the layer. …",
    ],
    more: "… and five more sections, a paragraph each",
  },
  {
    id: "path",
    name: "One section",
    cmd: "dmdoc versions spec.md --path 4",
    words: 415,
    says: "section 4 with every layer in turn and its code. This is what a reader gets who opens just that section.",
    out: [
      "## One file yields every version and folds on most platforms",
      "",
      "### Overview",
      "A short script cuts the file into versions: the first layer, the document at any other layer, an outline of headings, or one section with each of its layers in turn. …",
      "",
      "### Explanation",
      "Every tag sits on its own line and every content line is quoted, so extraction needs no Markdown parser. …",
      "",
      "### Reference",
    ],
    more: "… a table of fourteen platforms and what each needs",
  },
  {
    id: "file",
    name: "Whole file",
    cmd: "cat spec.md",
    words: 3886,
    says: "every layer of every section, with the fold markup. This is what reading everything costs.",
    out: [
      "---",
      "dimensional: 0.5",
      "layers: explain",
      "---",
      "",
      "# Dimensional Documentation",
      "",
      "Dimensional documentation keeps several versions of a document in one Markdown file. …",
      "",
      "<details>",
      "<summary>Explanation</summary>",
    ],
    more: "… 332 lines in all",
  },
] as const;

const readingTime = (words: number) => {
  const min = words / 230;
  if (min < 1) return `${Math.max(10, Math.round((min * 60) / 10) * 10)} seconds`;
  if (min < 5) return `${Math.round(min * 2) / 2} minutes`.replace(".5", "½");
  return `${Math.round(min)} minutes`;
};

export function RwVersions() {
  const [pick, setPick] = useDocState<string>("rw.read", "outline");
  const max = READS[READS.length - 1].words;
  const at = Math.max(0, READS.findIndex((v) => v.id === pick));
  const on = READS[at];
  const go = (i: number) => setPick(READS[(i + READS.length) % READS.length].id);
  return (
    <div className="rw-card">
      <div
        className="rw-bars"
        role="radiogroup"
        aria-label="Read of the format's spec"
        onKeyDown={(e) => {
          if (e.key === "ArrowDown" || e.key === "ArrowRight") (e.preventDefault(), go(at + 1));
          if (e.key === "ArrowUp" || e.key === "ArrowLeft") (e.preventDefault(), go(at - 1));
        }}
      >
        {READS.map((v, i) => (
          <button
            key={v.id}
            type="button"
            role="radio"
            aria-checked={i === at}
            tabIndex={i === at ? 0 : -1}
            className="rw-bar-row"
            onClick={() => go(i)}
          >
            <span className="rw-bar-name">{v.name}</span>
            <span className="rw-bar-track">
              <span className="rw-bar" style={{ width: `max(4px, ${(v.words / max) * 100}%)` }} />
            </span>
            <span className="rw-bar-value">{fmt(v.words)}</span>
          </button>
        ))}
      </div>
      <Term
        label={`What ${on.cmd} prints`}
        rows={13}
        lines={[{ k: "cmd", text: on.cmd }, ...on.out.map((t) => out(t)), ...(on.more ? [{ k: "more" as const, text: on.more }] : [])]}
      />
      <p className="rw-readout" aria-live="polite">
        <strong>{on.name}</strong>: {fmt(on.words)} words, about {readingTime(on.words)} to read. It gives {on.says}
      </p>
      <p className="rw-foot">The format's spec on 2026-11-27. Words are wc -w over each command's output.</p>
    </div>
  );
}

// --- The writing skill, step by step --------------------------------------------------

const STEPS = [
  { name: "Model", says: "“What is this?” is the reader's question, so the model is `explain`: overview, explanation, reference. The front matter names it and the legend lists its layers." },
  { name: "First layers", says: "Every heading and first layer, and nothing else yet. The skill reads them straight through as one piece before going on." },
  { name: "Deeper layers", says: "Each `:::` block is written against its section's first layer, adding what that leaves out instead of saying it again at length." },
  { name: "Format & lint", says: "`format` folds the fences into `<details>` blocks, `lint` prints nothing when the document is clean, and the short version gets one more read." },
];

// The document's source in the authoring form, each line tagged with the step that writes it.
const SOURCE: [number, string][] = [
  [0, "---"],
  [0, "layers: explain"],
  [0, "---"],
  [0, ""],
  [0, "# Rate limits keep one tenant from starving the rest"],
  [0, "Design doc · Layers: overview · explanation · reference"],
  [1, ""],
  [1, "## Each tenant gets a token bucket per endpoint"],
  [1, "Every request takes a token from its tenant's bucket for that endpoint; an empty bucket means a 429 with a retry time."],
  [2, "::: explanation"],
  [2, "A token bucket allows short bursts without letting a steady overload through. Each holds up to `burst` tokens and refills at `refill_per_sec`, counted in Redis with `INCRBY`."],
  [2, ":::"],
  [1, ""],
  [1, "## Large customers can raise their limits without a deploy"],
  [1, "Overrides live in the tenant config and take effect on the next refill."],
  [2, "::: explanation"],
  [2, "An override replaces `burst` and `refill_per_sec` for one tenant and endpoint."],
  [2, ":::"],
];

const CHECKS: TermLine[] = [
  { k: "cmd", text: "dmdoc format ratelimits.md --write" },
  { k: "cmd", text: "dmdoc lint ratelimits.md && echo clean" },
  out("clean"),
  { k: "cmd", text: "dmdoc versions ratelimits.md" },
];

export function RwSkillSteps() {
  const [step, setStep] = useDocState<number>("rw.step", 0);
  const go = (n: number) => setStep(Math.max(0, Math.min(STEPS.length - 1, n)));
  const last = step === STEPS.length - 1;
  return (
    <div className="rw-card rw-steps">
      <p className="rw-ask">
        <span>You</span> “Write up a design doc for our rate limits as a dimensional doc, from these notes.”
      </p>
      <ol
        className="rw-step-list"
        aria-label="The writing skill's steps"
        onKeyDown={(e) => {
          if (e.key === "ArrowRight") (e.preventDefault(), go(step + 1));
          if (e.key === "ArrowLeft") (e.preventDefault(), go(step - 1));
        }}
      >
        {STEPS.map((s, i) => (
          <li key={s.name}>
            <button type="button" aria-current={i === step ? "step" : undefined} data-done={i < step ? "" : undefined} onClick={() => go(i)}>
              <span className="rw-step-n">{i + 1}</span>
              <span className="rw-step-name">{s.name}</span>
            </button>
          </li>
        ))}
      </ol>
      <div className="rw-src" aria-label="ratelimits.md so far">
        <div className="rw-src-name">ratelimits.md</div>
        {SOURCE.map(([at, text], i) => (
          <div key={i} className="rw-src-line" data-at={at === step ? "now" : at < step ? "done" : "later"} aria-hidden={at > step || undefined}>
            {text || " "}
          </div>
        ))}
      </div>
      <div className="rw-step-check" data-on={last || undefined} aria-hidden={!last || undefined}>
        <Term label="The checks" lines={CHECKS} />
      </div>
      <div className="rw-step-foot">
        <p className="rw-step-says" aria-live="polite">
          <Rich text={STEPS[step].says} />
        </p>
        <div className="rw-step-nav">
          <button type="button" className="bloom-btn is-quiet" onClick={() => go(step - 1)} disabled={step === 0}>
            Back
          </button>
          <button type="button" className="bloom-btn" onClick={() => go(step + 1)} disabled={last}>
            Next step
          </button>
        </div>
      </div>
    </div>
  );
}
