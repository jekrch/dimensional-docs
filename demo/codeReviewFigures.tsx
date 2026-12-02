import { useDocState } from "../src/index";
import { Choice, Frame, Legend, Toggle, tone } from "../src/figures";
import "../src/styles/figures.css";

// --- the path a change takes ---------------------------------------------------

type Kind = "docs" | "flagged" | "product" | "updater" | "ci" | "high";
type Who = "agent" | "auto" | "person";

const KINDS: { id: Kind; label: string }[] = [
  { id: "docs", label: "Docs fix" },
  { id: "flagged", label: "Feature behind a flag" },
  { id: "product", label: "Product change" },
  { id: "updater", label: "Auto-updater" },
  { id: "ci", label: "CI workflow" },
  { id: "high", label: "Highest-risk code" },
];

/** The article's tiers: what it says each kind of change needs from people. */
const TIER: Record<Kind, { tier: string; people: 0 | 1 | 2; why: string }> = {
  docs: { tier: "Low", people: 0, why: "Docs and copy are low risk." },
  flagged: { tier: "Low", people: 0, why: "An additive change behind a flag is low risk." },
  product: { tier: "Medium", people: 1, why: "An ordinary product change is medium risk." },
  updater: { tier: "Medium", people: 1, why: "The auto-updater is a sensitive area, which puts it at medium risk." },
  ci: { tier: "Always a person", people: 1, why: "Every CI workflow file needs a person, whatever its tier." },
  high: { tier: "High", people: 2, why: "The highest-risk code needs two people." },
};

const WHO_LABEL: Record<Who, string> = { agent: "agent", auto: "automated", person: "a person" };
const WHO_TONE: Record<Who, 0 | 1 | 2> = { agent: 1, auto: 1, person: 0 };

interface Step {
  phase: string;
  name: string;
  who: Who;
  note: string;
  approval?: boolean;
}

function steps(kind: Kind, trusted: boolean, pushed: boolean): Step[] {
  const t = TIER[kind];
  let note: string;
  let who: Who = "person";
  if (!trusted && t.people < 2) {
    note = `${t.why} Off the trusted list the lighter paths are closed, so a second person must approve as well as you.`;
  } else if (t.people === 0) {
    note = `${t.why} No person needs to approve once the AI and security reviews are green.`;
    who = "auto";
  } else if (kind === "ci") {
    note = `${t.why} At least one person approves.`;
  } else if (t.people === 1) {
    note = `${t.why} One person approves, and as the one who directed the agent, that can be you.`;
  } else {
    note = `${t.why} Two people approve, and you count as one of them.`;
  }
  const needsApproval = who === "person";
  if (pushed) {
    note += needsApproval
      ? " The agent's later push is a commit the system can't vouch for, so the approval has to be given again."
      : " The checks run again on the agent's new commit.";
  }

  return [
    { phase: "Before the pull request", name: "Verification", who: "agent", note: "Tests, build and linter run; a second agent reviews the diff in a fresh context." },
    { phase: "On every pull request", name: "Required CI", who: "auto", note: "Lint, types, tests on every platform, build and packaging. Red blocks the merge." },
    { phase: "On every pull request", name: "Claude code review", who: "auto", note: "Agents hunt for bugs in parallel and vote on each finding. An open finding blocks the merge." },
    { phase: "On every pull request", name: "Security review", who: "auto", note: "A separate pass that blocks the same way." },
    { phase: "On every pull request", name: `Approval · ${t.tier}`, who, note, approval: true },
    { phase: "Merging", name: "Merge queue", who: "auto", note: "Every check runs again on the latest code with the change applied." },
    {
      phase: "After the merge",
      name: kind === "docs" ? "Release" : "Flag, then gradual release",
      who: "auto",
      note: kind === "docs" ? "Released to the latest channel first; stable trails it." : "On for Anthropic staff first, then the latest channel; stable trails it.",
    },
    { phase: "After the merge", name: "Watch, fix forward or roll back", who: "person", note: "You and on-call watch. Flags turn off fast and broken builds are reverted." },
  ];
}

function approvers(kind: Kind, trusted: boolean): string {
  const t = TIER[kind];
  if (!trusted && t.people < 2) return "you and a second person";
  if (t.people === 0) return "none";
  if (kind === "ci") return "at least one";
  return t.people === 1 ? "one, who can be you" : "two, you and one other";
}

/** The article's path for a change, with the approval step worked out from its tier rules. */
function ReviewPath() {
  const [kind, setKind] = useDocState<Kind>("cr.kind", "product");
  const [trusted, setTrusted] = useDocState<boolean>("cr.trusted", true);
  const [pushed, setPushed] = useDocState<boolean>("cr.pushed", false);
  const list = steps(kind, trusted, pushed);

  return (
    <Frame
      controls={
        <>
          <Choice label="Change" options={KINDS} value={kind} onChange={setKind} />
          <Toggle label="You're on the trusted list" value={trusted} onChange={setTrusted} />
          <Toggle label="An agent pushed after approval" value={pushed} onChange={setPushed} />
        </>
      }
      legend={
        <Legend
          items={[
            { label: "machines decide", tone: 1, shape: "dot" },
            { label: "a person decides", tone: 0, shape: "dot" },
          ]}
        />
      }
      readout={
        <>
          An agent wrote it and you directed it. People who must approve: <b>{approvers(kind, trusted)}</b>
        </>
      }
    >
      <ol className="cr-path">
        {list.map((s, i) => (
          <li key={i} className="cr-step" data-approval={s.approval || undefined} data-who={s.who}>
            {i === 0 || list[i - 1].phase !== s.phase ? <span className="cr-phase">{s.phase}</span> : null}
            <span className="cr-dot" style={{ background: tone(WHO_TONE[s.who]) }} aria-hidden="true" />
            <span className="cr-name">
              {s.name} <span className="cr-who">{WHO_LABEL[s.who]}</span>
            </span>
            <span className="cr-note">{s.note}</span>
          </li>
        ))}
      </ol>
    </Frame>
  );
}

// --- review rounds before and after -------------------------------------------

const ROUNDS = [
  { label: "Pass after one round of review and fixes", before: 65, after: 78, max: 100, unit: "%", better: "higher" },
  { label: "Need five or more rounds", before: 8.9, after: 1.5, max: 10, unit: "%", better: "lower" },
  { label: "Mean reviews to pass", before: 2.08, after: 1.32, max: 2.5, unit: "", better: "lower" },
] as const;

/** The article's before-and-after figures for the convergence changes, each on its own scale. */
function ReviewRounds() {
  return (
    <Frame
      legend={
        <Legend
          items={[
            { label: "before", tone: 2, shape: "bar" },
            { label: "after the convergence changes", tone: 0, shape: "bar" },
          ]}
        />
      }
    >
      <div className="cr-rounds">
        {ROUNDS.map((r) => (
          <figure key={r.label} className="cr-metric">
            <figcaption>
              {r.label} <span className="cr-better">({r.better} is better; scale 0–{r.max}{r.unit})</span>
            </figcaption>
            {(["before", "after"] as const).map((side) => (
              <div key={side} className="cr-bar-row">
                <span className="cr-bar-track">
                  <span className="cr-bar" style={{ width: `${(r[side] / r.max) * 100}%`, background: tone(side === "before" ? 2 : 0) }} />
                </span>
                <span className="cr-bar-val">
                  {r[side]}
                  {r.unit}
                </span>
              </div>
            ))}
          </figure>
        ))}
      </div>
    </Frame>
  );
}

export const CODE_REVIEW_FIGURES = {
  "review-path": ReviewPath,
  "review-rounds": ReviewRounds,
};
