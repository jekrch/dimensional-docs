import { useMemo } from "react";
import { useDocState } from "../src/index";
import {
  KEYS,
  b64url,
  decodeJwt,
  linkAccount,
  pkceChallenge,
  redeemCode,
  signJwt,
  validateIdToken,
  type Account,
  type CheckName,
  type Claims,
  type IssuedCode,
  type JoseHeader,
  type KeyBy,
  type KeyPair,
} from "./oidc";

const ISSUER = "https://id.example.com";
const NOW = 1795000000;
const NONCE = "n-0S6_WzA2Mj";
const short = (s: string, n = 28) => (s.length > n ? `${s.slice(0, n)}…` : s);

// --- the code flow --------------------------------------------------------

type Attack = "none" | "steal" | "forge";
interface FlowState {
  step: number;
  pkce: boolean;
  attack: Attack;
}

type Lane = "front" | "back" | "user";
interface Msg {
  lane: Lane;
  route: string;
  title: string;
  text: string;
  bad?: boolean;
  verdict?: { ok: boolean; text: string }[];
}

const APP = { clientId: "shop-app", redirectUri: "com.example.shop:/callback" };
const VERIFIER = "dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk";
const ATTACKER_VERIFIER = "Mq0yNbS3x8kQvTj2hW5pRcLd7uGfZa9eYi4oBn6sKt1";
const CODE = "SplxlOBeZQQYbYS6WxSbIA";
const ATTACKER_CODE = "Qcb0Orv1zh30vL1MPRsbm";

const tokenRequest = (code: string, verifier?: string) =>
  [
    "POST /token",
    "Host: id.example.com",
    "",
    `grant_type=authorization_code&code=${code}`,
    `&client_id=${APP.clientId}&redirect_uri=com.example.shop%3A%2Fcallback`,
    ...(verifier ? [`&code_verifier=${verifier}`] : []),
  ].join("\n");

const verdictOf = (r: ReturnType<typeof redeemCode>, okText: string) => (r.ok ? { ok: true, text: okText } : { ok: false, text: `400 ${r.error}: ${r.why}` });

/** Runs the flow for a phone app through the miniature's token endpoint. */
function flowMessages(pkce: boolean, attack: Attack): Msg[] {
  const challenge = pkce ? pkceChallenge(VERIFIER) : undefined;
  const issued: IssuedCode = { code: CODE, ...APP, challenge, used: false };
  const out: Msg[] = [
    {
      lane: "front",
      route: "App → browser → provider",
      title: "Authorization request",
      text: [
        "GET /authorize?response_type=code",
        `  &client_id=${APP.clientId}`,
        "  &redirect_uri=com.example.shop%3A%2Fcallback",
        "  &scope=openid%20email",
        "  &state=af0ifjsldkj",
        `  &nonce=${NONCE}`,
        ...(challenge ? [`  &code_challenge=${challenge}`, "  &code_challenge_method=S256"] : []),
      ].join("\n"),
    },
    { lane: "user", route: "User at the provider", title: "Sign-in and consent", text: "The user signs in at id.example.com and agrees to share their email.\nThe shop app never sees the password." },
  ];

  if (attack === "forge") {
    const theirs: IssuedCode = { code: ATTACKER_CODE, ...APP, challenge: pkce ? pkceChallenge(ATTACKER_VERIFIER) : undefined, used: false };
    const r = redeemCode(theirs, { code: ATTACKER_CODE, ...APP, verifier: pkce ? VERIFIER : undefined });
    out.push({
      lane: "front",
      route: "Attacker → browser → app",
      title: "Forged callback",
      bad: true,
      text: `A link on the attacker's page opens the app with the attacker's own code:\n\ncom.example.shop:/callback?code=${ATTACKER_CODE}&state=x9fG2kq`,
      verdict: [
        { ok: false, text: "state x9fG2kq isn't the af0ifjsldkj this session sent: refused" },
        r.ok
          ? { ok: false, text: "An app that skipped the state check would redeem the code and sign the user in to the attacker's account" }
          : { ok: true, text: `Even without the state check: ${verdictOf(r, "").text}` },
      ],
    });
    return out;
  }

  out.push({ lane: "front", route: "Provider → browser → app", title: "Callback with a code", text: `HTTP/1.1 302 Found\nLocation: com.example.shop:/callback?code=${CODE}&state=af0ifjsldkj` });

  if (attack === "steal") {
    const r = redeemCode(issued, { code: CODE, ...APP });
    out.push({
      lane: "back",
      route: "Malicious app → provider",
      title: "Attacker tries the stolen code",
      bad: true,
      text: `Another app on the phone registered com.example.shop: too, got the same redirect, and tries the code:\n\n${tokenRequest(CODE)}`,
      verdict: [verdictOf(r, "200 OK: the malicious app has the user's ID and access tokens")],
    });
  }

  const r = redeemCode(issued, { code: CODE, ...APP, verifier: pkce ? VERIFIER : undefined });
  out.push({ lane: "back", route: "App → provider", title: "Token request", text: tokenRequest(CODE, pkce ? VERIFIER : undefined), verdict: [verdictOf(r, "200 OK")] });
  if (!r.ok) return out;

  const idToken = signJwt({ alg: "RS256", typ: "JWT", kid: KEYS.current.kid }, { iss: ISSUER, sub: "248289761001", aud: APP.clientId, exp: NOW + 300, iat: NOW, nonce: NONCE, email: "ana@example.com" }, KEYS.current);
  out.push({
    lane: "back",
    route: "Provider → app",
    title: "Tokens",
    text: `{\n  "access_token": "SlAV32hkKG",\n  "token_type": "Bearer",\n  "expires_in": 3600,\n  "id_token": "${short(idToken, 40)}"\n}`,
  });
  const checks = validateIdToken(idToken, { issuer: ISSUER, clientId: APP.clientId, nonce: NONCE, now: NOW, jwks: [KEYS.current.public], algs: ["RS256"] });
  const passed = checks.every((c) => c.ok);
  out.push({
    lane: "user",
    route: "In the app",
    title: "ID token checked, session started",
    text: checks.map((c) => `${c.ok ? "✓" : "✗"} ${c.name}`).join("  "),
    verdict: [{ ok: passed, text: passed ? "Signed in as sub 248289761001 at id.example.com" : "Refused" }],
  });
  return out;
}

const LANE_LABEL: Record<Lane, string> = { front: "through the browser", back: "server to server", user: "" };

/** The authorization code flow, step by step, with PKCE and two attacks. */
export function OidcFlow() {
  const [state, setState] = useDocState<FlowState>("oidc.flow", { step: 0, pkce: true, attack: "none" });
  const msgs = useMemo(() => flowMessages(state.pkce, state.attack), [state.pkce, state.attack]);
  const step = Math.min(state.step, msgs.length - 1);
  const set = (patch: Partial<FlowState>) => setState({ ...state, step, ...patch });
  const last = step === msgs.length - 1;

  return (
    <div className="flux oidc">
      <div className="oidc-controls">
        <div className="bloom-row oidc-seg" role="group" aria-label="Attack">
          {(
            [
              ["none", "No attack"],
              ["steal", "Steal the code"],
              ["forge", "Forge a callback"],
            ] as [Attack, string][]
          ).map(([a, label]) => (
            <button key={a} type="button" className="bloom-btn is-quiet" aria-pressed={state.attack === a} onClick={() => set({ attack: a, step: Math.min(step, 2) })}>
              {label}
            </button>
          ))}
        </div>
        <label className="flux-check">
          <input type="checkbox" checked={state.pkce} onChange={(e) => set({ pkce: e.target.checked })} /> PKCE
        </label>
      </div>
      <ol className="oidc-msgs">
        {msgs.slice(0, step + 1).map((m, i) => (
          <li key={`${state.attack}-${i}`} className="oidc-msg" data-lane={m.lane} data-bad={m.bad || undefined} data-current={i === step || undefined}>
            <span className="flux-obj-head">
              <span className="flux-kind">{i + 1}</span>
              <span className="flux-name">{m.title}</span>
              <span className="flux-tag">
                {m.route}
                {LANE_LABEL[m.lane] && ` · ${LANE_LABEL[m.lane]}`}
              </span>
            </span>
            {i === step && <pre className="flux-yaml oidc-wire">{m.text}</pre>}
            {m.verdict?.map((v, j) => (
              <span key={j} className="oidc-verdict" data-ok={v.ok}>
                {v.ok ? "✓" : "✗"} {v.text}
              </span>
            ))}
          </li>
        ))}
      </ol>
      <div className="flux-run">
        <button type="button" className="bloom-btn is-quiet" disabled={step === 0} onClick={() => set({ step: step - 1 })}>
          Back
        </button>
        <button type="button" className="bloom-btn" disabled={last} onClick={() => set({ step: step + 1 })}>
          Next
        </button>
        <button type="button" className="bloom-btn is-quiet" disabled={step === 0} onClick={() => set({ step: 0 })}>
          Start over
        </button>
        <span className="gist-stats" aria-live="polite">
          step {step + 1} of {msgs.length}
          {last && state.attack === "steal" && (state.pkce ? " · PKCE stopped the theft" : " · the thief won, and the real app was refused")}
        </span>
      </div>
    </div>
  );
}

// --- validating a token ---------------------------------------------------

type Tamper = "aud" | "iss" | "exp" | "nonce" | "edit" | "none" | "attacker" | "rotate";
interface ValidateState {
  tampers: Tamper[];
  refetched: boolean;
}

const TAMPERS: { id: Tamper; label: string; what: string }[] = [
  { id: "aud", label: "Issued to another app", what: "a real token, but its aud is quiz-app" },
  { id: "iss", label: "From another tenant", what: "same provider and keys, another tenant's issuer" },
  { id: "exp", label: "Expired", what: "a real token from ten minutes ago" },
  { id: "nonce", label: "From another sign-in", what: "a real token carrying another session's nonce" },
  { id: "edit", label: "Edit sub", what: "sub changed after signing, signature kept" },
  { id: "none", label: "alg: none", what: "no signature, and a header asking for none" },
  { id: "attacker", label: "Attacker's key", what: "signed with the attacker's own key under the provider's kid" },
  { id: "rotate", label: "Provider rotates key", what: "signed with the provider's new key, 2027-02" },
];

const CHECKS: CheckName[] = ["format", "alg", "kid", "signature", "iss", "aud", "exp", "iat", "nonce"];

function buildToken(tampers: Tamper[]) {
  const has = (t: Tamper) => tampers.includes(t);
  const claims: Claims = {
    iss: has("iss") ? `${ISSUER}/t/other-tenant` : ISSUER,
    sub: "248289761001",
    aud: has("aud") ? "quiz-app" : "shop-web",
    exp: has("exp") ? NOW - 300 : NOW + 300,
    iat: has("exp") ? NOW - 600 : NOW,
    nonce: has("nonce") ? "Xk2-pQ81_vRd" : NONCE,
  };
  let key: KeyPair | null = has("rotate") ? KEYS.next : has("attacker") ? KEYS.attacker : KEYS.current;
  const header: JoseHeader = { alg: "RS256", typ: "JWT", kid: key.kid };
  if (has("none")) {
    header.alg = "none";
    delete header.kid;
    key = null;
  }
  let token = signJwt(header, claims, key);
  if (has("edit")) {
    const [h, , s] = token.split(".");
    token = `${h}.${b64url(JSON.stringify({ ...claims, sub: "1" }))}.${s}`;
  }
  return token;
}

/** One ID token, the tampering the reader chose, and the checks that catch it. */
export function OidcValidate() {
  const [state, setState] = useDocState<ValidateState>("oidc.tamper", { tampers: [], refetched: false });
  const token = useMemo(() => buildToken(state.tampers), [state.tampers]);
  const jwks = state.refetched ? [KEYS.current.public, KEYS.next.public] : [KEYS.current.public];
  const checks = validateIdToken(token, { issuer: ISSUER, clientId: "shop-web", nonce: NONCE, now: NOW, jwks, algs: ["RS256"] });
  const decoded = decodeJwt(token);
  const parts = token.split(".");
  const failed = checks.find((c) => !c.ok);
  const toggle = (t: Tamper) => {
    const on = state.tampers.includes(t);
    setState({ tampers: on ? state.tampers.filter((x) => x !== t) : [...state.tampers, t], refetched: t === "rotate" && on ? false : state.refetched });
  };
  const changed = (k: string) => {
    const has = (t: Tamper) => state.tampers.includes(t);
    return (k === "aud" && has("aud")) || (k === "iss" && has("iss")) || ((k === "exp" || k === "iat") && has("exp")) || (k === "nonce" && has("nonce"));
  };

  return (
    <div className="flux oidc">
      <div className="flux-actions" role="group" aria-label="Tamper with the token">
        {TAMPERS.map((t) => (
          <button key={t.id} type="button" className="bloom-btn is-quiet" aria-pressed={state.tampers.includes(t.id)} title={t.what} onClick={() => toggle(t.id)}>
            {t.label}
          </button>
        ))}
      </div>
      <p className="oidc-token" aria-label="The token">
        <span data-part="header">{parts[0]}</span>.<span data-part="claims">{parts[1]}</span>.<span data-part="sig">{parts[2] || "(empty)"}</span>
      </p>
      <div className="flux-panes">
        <section className="flux-pane" aria-label="Decoded">
          <h4 className="gin-label">Decoded</h4>
          <pre className="flux-yaml oidc-claims">
            {decoded && (
              <>
                {JSON.stringify(decoded.header)}
                {"\n"}
                {Object.entries(decoded.claims).map(([k, v]) => (
                  <span key={k} data-changed={changed(k) || (k === "sub" && state.tampers.includes("edit")) || undefined}>
                    {`${k}: ${JSON.stringify(v)}\n`}
                  </span>
                ))}
              </>
            )}
          </pre>
          <span className="gist-stats">
            JWKS kids: {jwks.map((k) => k.kid).join(", ")}{" "}
            <button type="button" className="bloom-btn is-quiet oidc-small" disabled={state.refetched || !state.tampers.includes("rotate")} onClick={() => setState({ ...state, refetched: true })}>
              Refetch JWKS
            </button>
          </span>
        </section>
        <section className="flux-pane" aria-label="Checks">
          <h4 className="gin-label">Checks</h4>
          <ul className="oidc-checks">
            {CHECKS.map((name) => {
              const c = checks.find((x) => x.name === name);
              return (
                <li key={name} data-state={c ? (c.ok ? "pass" : "fail") : "skipped"}>
                  <span className="oidc-mark">{c ? (c.ok ? "✓" : "✗") : "·"}</span>
                  <code>{name}</code> <span className="oidc-detail">{c ? c.detail : "not reached"}</span>
                </li>
              );
            })}
          </ul>
        </section>
      </div>
      <p className="gin-note" aria-live="polite">
        {failed ? `Refused at ${failed.name}. The app throws the token away, whatever it says.` : "Every check passes. The app signs in sub 248289761001."}
      </p>
    </div>
  );
}

// --- accounts -------------------------------------------------------------

type Person = "ana" | "ben" | "mallory";
type IdEvent = { t: "signin"; who: Person } | { t: "ana-email" } | { t: "mallory-claims" };

const PROVIDER_A = "https://id.example.com";
const PROVIDER_B = "https://login.example.org";
const PEOPLE: Record<Person, { name: string; iss: string; sub: string; email: string }> = {
  ana: { name: "Ana", iss: PROVIDER_A, sub: "a-1001", email: "ana@example.com" },
  ben: { name: "Ben", iss: PROVIDER_B, sub: "b-2002", email: "ben@example.com" },
  mallory: { name: "Mallory", iss: PROVIDER_B, sub: "b-6666", email: "mallory@example.net" },
};
const host = (iss: string) => iss.replace("https://", "");

interface Outcome {
  who: string;
  account: Account;
  created: boolean;
  wrong: boolean;
}

function replayAccounts(log: IdEvent[], keyBy: KeyBy) {
  const accounts: Account[] = [];
  const emails: Record<Person, string> = { ana: PEOPLE.ana.email, ben: PEOPLE.ben.email, mallory: PEOPLE.mallory.email };
  let last: Outcome | null = null;
  let note = "";
  for (const e of log) {
    if (e.t === "ana-email") {
      emails.ana = "ana@newmail.example";
      note = "Ana changed her email at id.example.com.";
      last = null;
    } else if (e.t === "mallory-claims") {
      emails.mallory = "ana@example.com";
      note = "Mallory set her email at login.example.org to ana@example.com. Nobody checked.";
      last = null;
    } else {
      const p = PEOPLE[e.who];
      const { account, created } = linkAccount(accounts, { iss: p.iss, sub: p.sub, email: emails[e.who], name: p.name }, keyBy);
      last = { who: p.name, account, created, wrong: account.name !== p.name };
      note = "";
    }
  }
  const counts = new Map<string, number>();
  accounts.forEach((a) => counts.set(a.name, (counts.get(a.name) ?? 0) + 1));
  return { accounts, last, note, emails, dupes: [...counts].filter(([, n]) => n > 1).map(([name]) => name) };
}

function AccountsColumn({ log, keyBy }: { log: IdEvent[]; keyBy: KeyBy }) {
  const { accounts, last, note, dupes } = replayAccounts(log, keyBy);
  const split = !!last && last.created && dupes.includes(last.who);
  return (
    <section className="flux-pane" aria-label={keyBy === "email" ? "Keyed on email" : "Keyed on issuer and subject"}>
      <h4 className="gin-label">{keyBy === "email" ? "App keyed on email" : "App keyed on issuer + sub"}</h4>
      <ul className="flux-objs">
        {accounts.map((a) => (
          <li key={a.id} className="flux-obj" data-state={last?.account === a ? (last.wrong ? "doomed" : last.created ? "created" : "configured") : undefined}>
            <span className="flux-obj-head">
              <span className="flux-kind">#{a.id}</span>
              <span className="flux-name">{a.name}'s account</span>
              <span className="flux-tag">{a.email}</span>
            </span>
            <span className="flux-fields">
              {a.logins.map((l) => {
                const [iss, sub] = l.split("#");
                return (
                  <span key={l} className="flux-field">
                    {host(iss)} · {sub}
                  </span>
                );
              })}
            </span>
          </li>
        ))}
        {!accounts.length && <li className="gist-stats">No accounts yet.</li>}
      </ul>
      <p className="oidc-verdict" data-ok={last ? !last.wrong && !split : undefined} aria-live="polite">
        {last
          ? last.wrong
            ? `✗ ${last.who} was signed in to ${last.account.name}'s account`
            : split
              ? `✗ ${last.who} got a second, empty account`
              : `✓ ${last.who} ${last.created ? "got a new account" : "is back in their own account"}`
          : note}
        {!split && dupes.length > 0 && ` · ${dupes.join(", ")} has two accounts`}
      </p>
    </section>
  );
}

/** The same sign-ins against an app that keys on email and one that keys on (iss, sub). */
export function OidcIdentity() {
  const [log, setLog] = useDocState<IdEvent[]>("oidc.link", []);
  const push = (e: IdEvent) => setLog([...log, e]);
  const did = (t: IdEvent["t"]) => log.some((e) => e.t === t);
  const { emails } = replayAccounts(log, "sub");

  return (
    <div className="flux oidc">
      <div className="flux-actions" role="group" aria-label="Sign in">
        {(Object.keys(PEOPLE) as Person[]).map((p) => (
          <button key={p} type="button" className="bloom-btn is-quiet" onClick={() => push({ t: "signin", who: p })}>
            {PEOPLE[p].name} signs in
          </button>
        ))}
      </div>
      <div className="flux-actions" role="group" aria-label="Change a profile at a provider">
        <button type="button" className="bloom-btn is-quiet" disabled={did("ana-email")} onClick={() => push({ t: "ana-email" })}>
          Ana changes her email
        </button>
        <button type="button" className="bloom-btn is-quiet" disabled={did("mallory-claims")} onClick={() => push({ t: "mallory-claims" })}>
          Mallory claims ana@example.com
        </button>
        <button type="button" className="bloom-btn is-quiet" disabled={!log.length} onClick={() => setLog([])}>
          Start over
        </button>
      </div>
      <p className="gist-stats">
        {(Object.keys(PEOPLE) as Person[]).map((p, i) => (
          <span key={p}>
            {i > 0 && " · "}
            {PEOPLE[p].name}: {host(PEOPLE[p].iss)}, sub {PEOPLE[p].sub}, {emails[p]}
          </span>
        ))}
      </p>
      <div className="flux-panes">
        <AccountsColumn log={log} keyBy="email" />
        <AccountsColumn log={log} keyBy="sub" />
      </div>
    </div>
  );
}

export const OIDC_FIGURES = {
  "oidc-flow": OidcFlow,
  "oidc-validate": OidcValidate,
  "oidc-identity": OidcIdentity,
};
