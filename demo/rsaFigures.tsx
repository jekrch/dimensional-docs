import { useState, type ReactNode } from "react";
import { useDocState } from "../src/index";
import { decrypt, encrypt, gcd, isPrime, keyPair, modPow, sharedPrime, shorClassical, sign, verify } from "./rsa";

const fmt = (n: number | bigint) => n.toLocaleString("en");

// --- factoring records ------------------------------------------------------

interface FactorRecord {
  name: string;
  bits: number;
  /** Year with a fraction for the month, for placing the point. */
  when: number;
  date: string;
  note?: string;
}

// The RSA Factoring Challenge numbers with the dates they fell, from
// Wikipedia's "RSA numbers" table as of November 2026.
const RECORDS: FactorRecord[] = [
  { name: "RSA-100", bits: 330, when: 1991.25, date: "April 1991", note: "The first challenge number to fall, a few days after the list was published." },
  { name: "RSA-110", bits: 364, when: 1992.25, date: "April 1992" },
  { name: "RSA-120", bits: 397, when: 1993.42, date: "June 1993" },
  { name: "RSA-129", bits: 426, when: 1994.25, date: "April 1994", note: "From Martin Gardner's 1977 column. About 600 volunteers sieved over the internet for eight months. The message read “The Magic Words are Squeamish Ossifrage.”" },
  { name: "RSA-130", bits: 430, when: 1996.27, date: "April 1996" },
  { name: "RSA-140", bits: 463, when: 1999.08, date: "February 1999" },
  { name: "RSA-155", bits: 512, when: 1999.64, date: "August 1999", note: "512 bits, a key size many servers still used. Sixteen years later the FREAK attack found servers that would still accept 512-bit keys." },
  { name: "RSA-160", bits: 530, when: 2003.25, date: "April 2003" },
  { name: "RSA-576", bits: 576, when: 2003.92, date: "December 2003" },
  { name: "RSA-150", bits: 496, when: 2004.5, date: "2004" },
  { name: "RSA-200", bits: 663, when: 2005.35, date: "May 2005" },
  { name: "RSA-640", bits: 640, when: 2005.84, date: "November 2005" },
  { name: "RSA-768", bits: 768, when: 2009.95, date: "December 2009", note: "About 2,000 years of computing on one 2009 processor core, spread over many machines for two and a half years." },
  { name: "RSA-170", bits: 563, when: 2009.99, date: "December 2009" },
  { name: "RSA-180", bits: 596, when: 2010.35, date: "May 2010" },
  { name: "RSA-190", bits: 629, when: 2010.85, date: "November 2010" },
  { name: "RSA-704", bits: 704, when: 2012.5, date: "July 2012" },
  { name: "RSA-210", bits: 696, when: 2013.7, date: "September 2013" },
  { name: "RSA-220", bits: 729, when: 2016.36, date: "May 2016" },
  { name: "RSA-230", bits: 762, when: 2018.62, date: "August 2018" },
  { name: "RSA-240", bits: 795, when: 2019.88, date: "November 2019" },
  { name: "RSA-232", bits: 768, when: 2020.13, date: "February 2020" },
  { name: "RSA-250", bits: 829, when: 2020.16, date: "February 2020", note: "About 2,700 processor-core-years with CADO-NFS, the open-source factoring software. The record for six years." },
  { name: "RSA-260", bits: 862, when: 2026.67, date: "September 3, 2026", note: "Eric Lu at Cognition, with a GPU version of CADO-NFS built and run with the company's Devin coding agent. About 4,900 GPU-days on spare capacity." },
  { name: "RSA-896", bits: 896, when: 2026.72, date: "September 19, 2026", note: "Stephen Weis at Anthropic, with Claude porting CADO-NFS to GPUs and running it on up to 2,048 idle GPUs. About 30 GPU-years in ten days." },
  { name: "RSA-270", bits: 895, when: 2026.87, date: "November 12, 2026", note: "Eric Lu at Cognition again, filling the gap below RSA-896." },
];

const RW = 560;
const RH = 280;
const RPAD = { l: 44, r: 12, t: 14, b: 26 };
const rx = (year: number) => RPAD.l + ((year - 1990) / (2028 - 1990)) * (RW - RPAD.l - RPAD.r);
const ry = (bits: number) => RH - RPAD.b - ((bits - 300) / (2150 - 300)) * (RH - RPAD.t - RPAD.b);
const BEST = new Set(RECORDS.filter((r, i) => RECORDS.slice(0, i).every((s) => s.bits < r.bits)).map((r) => r.name));

function RsaRecords() {
  const [pick, setPick] = useDocState<string>("rsa.record", "RSA-896");
  const picked = RECORDS.find((r) => r.name === pick);
  const steps = RECORDS.filter((r) => BEST.has(r.name));

  return (
    <div className="rsa">
      <svg className="rsa-chart" viewBox={`0 0 ${RW} ${RH}`} role="img" aria-label="RSA challenge numbers factored by year, in bits, against the 1024-bit and 2048-bit key sizes">
        {[500, 1000, 1500, 2000].map((b) => (
          <g key={b}>
            <line className="rsa-grid" x1={RPAD.l} x2={RW - RPAD.r} y1={ry(b)} y2={ry(b)} />
            <text className="rsa-axis" x={RPAD.l - 6} y={ry(b) + 3} textAnchor="end">
              {b}
            </text>
          </g>
        ))}
        {[1990, 2000, 2010, 2020].map((y) => (
          <text key={y} className="rsa-axis" x={rx(y)} y={RH - 8} textAnchor="middle">
            {y}
          </text>
        ))}
        <text className="rsa-axis" x={rx(2026.5)} y={RH - 8} textAnchor="middle">
          2026
        </text>
        {[
          { bits: 2048, label: "2048 bits: the usual key today, unfactored" },
          { bits: 1024, label: "1024 bits: retired, but still in use" },
        ].map((l) => (
          <g key={l.bits}>
            <line className="rsa-target" x1={RPAD.l} x2={RW - RPAD.r} y1={ry(l.bits)} y2={ry(l.bits)} />
            <text className="rsa-target-label" x={RPAD.l + 6} y={ry(l.bits) - 5}>
              {l.label}
            </text>
          </g>
        ))}
        <polyline className="rsa-front" points={steps.map((r, i) => `${rx(r.when)},${ry(i ? steps[i - 1].bits : r.bits)} ${rx(r.when)},${ry(r.bits)}`).join(" ")} />
        {RECORDS.map((r) => (
          <circle
            key={r.name}
            className="rsa-point"
            data-best={BEST.has(r.name) || undefined}
            data-on={r.name === pick || undefined}
            cx={rx(r.when)}
            cy={ry(r.bits)}
            r={r.name === pick ? 6 : 4}
            tabIndex={0}
            role="button"
            aria-label={`${r.name}, ${r.bits} bits, ${r.date}`}
            onClick={() => setPick(r.name)}
            onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), setPick(r.name))}
          />
        ))}
      </svg>
      <div className="rsa-readout" aria-live="polite">
        {picked ? (
          <>
            <p className="rsa-readout-head">
              <strong>{picked.name}</strong> · {picked.bits} bits · {picked.date}
            </p>
            <p className="rsa-readout-body">{picked.note ?? (BEST.has(picked.name) ? "A new record when it fell." : "Smaller than the record at the time; finished later.")}</p>
          </>
        ) : null}
      </div>
    </div>
  );
}

// --- a toy key pair -----------------------------------------------------------

const SMALL_PRIMES = Array.from({ length: 240 }, (_, i) => i + 11).filter(isPrime);
const EXPONENTS = [3, 17, 65537];
type ToyMode = "lock" | "sign";
interface Toy {
  p: number;
  q: number;
  e: number;
  m: number;
  mode: ToyMode;
}

function RsaToy() {
  const [s, setS] = useDocState<Toy>("rsa.toy", { p: 61, q: 53, e: 17, m: 65, mode: "lock" });
  const key = keyPair(BigInt(s.p), BigInt(s.q), BigInt(s.e));
  const set = (patch: Partial<Toy>) => setS({ ...s, ...patch });

  let body: ReactNode;
  if ("error" in key) {
    body = <p className="rsa-warn">{key.error}. Pick other primes or another e.</p>;
  } else {
    const m = BigInt(s.m);
    const tooBig = m >= key.n;
    const c = encrypt(m, key);
    const back = decrypt(c, key);
    const sig = sign(m, key);
    const noWrap = !tooBig && m > 1n && m ** BigInt(Math.min(s.e, 64)) < key.n && s.e < 64;
    body = (
      <>
        <dl className="rsa-keys">
          <div>
            <dt>Public key</dt>
            <dd>
              n = {s.p} × {s.q} = <b>{fmt(key.n)}</b>, e = <b>{fmt(key.e)}</b>
            </dd>
          </div>
          <div>
            <dt>Private key</dt>
            <dd>
              d = <b>{fmt(key.d)}</b>, because {fmt(key.e)} × {fmt(key.d)} leaves 1 when divided by φ = ({s.p} − 1)({s.q} − 1) = {fmt(key.phi)}
            </dd>
          </div>
        </dl>
        {tooBig ? (
          <p className="rsa-warn">The message has to be smaller than n = {fmt(key.n)}. Real systems split or hash longer messages.</p>
        ) : s.mode === "lock" ? (
          <ol className="rsa-steps">
            <li>
              <span className="rsa-step-name">Lock with the public key</span>
              <code>
                {fmt(m)}<sup>{fmt(key.e)}</sup> mod {fmt(key.n)} = <b>{fmt(c)}</b>
              </code>
            </li>
            <li>
              <span className="rsa-step-name">Unlock with the private key</span>
              <code>
                {fmt(c)}<sup>{fmt(key.d)}</sup> mod {fmt(key.n)} = <b>{fmt(back)}</b>
              </code>
              <span className="rsa-ok">{back === m ? "the message is back" : "mismatch"}</span>
            </li>
          </ol>
        ) : (
          <ol className="rsa-steps">
            <li>
              <span className="rsa-step-name">Sign with the private key</span>
              <code>
                {fmt(m)}<sup>{fmt(key.d)}</sup> mod {fmt(key.n)} = <b>{fmt(sig)}</b>
              </code>
            </li>
            <li>
              <span className="rsa-step-name">Anyone checks with the public key</span>
              <code>
                {fmt(sig)}<sup>{fmt(key.e)}</sup> mod {fmt(key.n)} = <b>{fmt(modPow(sig, key.e, key.n))}</b>
              </code>
              <span className="rsa-ok">{verify(m, sig, key) ? "matches the message, so the signature holds" : "no match"}</span>
            </li>
          </ol>
        )}
        {noWrap && s.mode === "lock" ? (
          <p className="rsa-warn">
            {fmt(m)}<sup>{s.e}</sup> is smaller than n, so the remainder never wrapped: the locked number is just {fmt(m)}<sup>{s.e}</sup>, and anyone can take its root to read
            the message. Real RSA pads every message with random bytes first.
          </p>
        ) : null}
      </>
    );
  }

  return (
    <div className="rsa">
      <div className="rsa-controls">
        <label>
          p
          <select className="rsa-select" value={s.p} onChange={(e) => set({ p: Number(e.target.value) })}>
            {SMALL_PRIMES.map((p) => (
              <option key={p}>{p}</option>
            ))}
          </select>
        </label>
        <label>
          q
          <select className="rsa-select" value={s.q} onChange={(e) => set({ q: Number(e.target.value) })}>
            {SMALL_PRIMES.map((p) => (
              <option key={p}>{p}</option>
            ))}
          </select>
        </label>
        <label>
          e
          <select className="rsa-select" value={s.e} onChange={(e) => set({ e: Number(e.target.value) })}>
            {EXPONENTS.map((e) => (
              <option key={e}>{e}</option>
            ))}
          </select>
        </label>
        <label>
          message
          <input
            className="bloom-input rsa-num"
            type="number"
            min={0}
            value={s.m}
            onChange={(e) => set({ m: Math.max(0, Math.floor(Number(e.target.value) || 0)) })}
          />
        </label>
      </div>
      <div className="gin-tabs" role="group" aria-label="What to do with the key">
        {(["lock", "sign"] as ToyMode[]).map((mode) => (
          <button key={mode} type="button" className="bloom-btn is-quiet" aria-pressed={s.mode === mode} onClick={() => set({ mode })}>
            {mode === "lock" ? "Lock and unlock" : "Sign and check"}
          </button>
        ))}
      </div>
      {body}
    </div>
  );
}

// --- keys that share a prime -------------------------------------------------

const POOL = (() => {
  const out: bigint[] = [];
  for (let n = 10007; out.length < 24; n += 2) if (isPrime(n)) out.push(BigInt(n));
  return out;
})();
const DEVICES = 8;
// With weak randomness at first boot, several devices land on the same first
// prime; each still picks its own second one.
const WEAK_FIRST = [0, 1, 2, 0, 3, 1, 4, 0];
const moduli = (weak: boolean) =>
  Array.from({ length: DEVICES }, (_, i) => (weak ? POOL[WEAK_FIRST[i]] * POOL[8 + i] : POOL[2 * i] * POOL[2 * i + 1]));

function RsaSharedPrime() {
  const [weak, setWeak] = useDocState<boolean>("rsa.weak", true);
  const [ran, setRan] = useState(false);
  const ns = moduli(weak);
  const pairs: [number, number][] = [];
  for (let i = 0; i < DEVICES; i++) for (let j = i + 1; j < DEVICES; j++) pairs.push([i, j]);
  const hits = ran ? pairs.filter(([i, j]) => sharedPrime(ns[i], ns[j])) : [];
  const broken = new Map<number, bigint>();
  for (const [i, j] of hits) {
    const p = gcd(ns[i], ns[j]);
    broken.set(i, p);
    broken.set(j, p);
  }

  return (
    <div className="rsa">
      <div className="rsa-controls">
        <div className="gin-tabs" role="group" aria-label="How the devices made their keys">
          {[
            { v: false, label: "Good random numbers" },
            { v: true, label: "Weak randomness at first boot" },
          ].map((o) => (
            <button key={String(o.v)} type="button" className="bloom-btn is-quiet" aria-pressed={weak === o.v} onClick={() => (setWeak(o.v), setRan(false))}>
              {o.label}
            </button>
          ))}
        </div>
        <button type="button" className="bloom-btn" onClick={() => setRan(true)} disabled={ran}>
          Compare every pair
        </button>
      </div>
      <ul className="rsa-devices">
        {ns.map((n, i) => {
          const p = broken.get(i);
          return (
            <li key={i} className="rsa-device" data-broken={p ? true : undefined}>
              <span className="rsa-device-name">Router {i + 1}</span>
              <code>n = {fmt(n)}</code>
              <span className="rsa-device-state">{p ? `= ${fmt(p)} × ${fmt(n / p)}: private key rebuilt` : ran ? "no prime in common with any other" : "public key"}</span>
            </li>
          );
        })}
      </ul>
      <p className="gist-stats" aria-live="polite">
        {ran
          ? `${pairs.length} greatest-common-divisor checks, each a few dozen steps of Euclid's algorithm · ${hits.length} pair${hits.length === 1 ? "" : "s"} share a prime · ${broken.size} of ${DEVICES} keys broken`
          : `${DEVICES} public keys, as anyone scanning the internet would collect them`}
      </p>
    </div>
  );
}

// --- qubits needed ------------------------------------------------------------

const ESTIMATES = [
  { year: "2012", who: "Fowler et al.", qubits: 1e9, label: "about 1 billion", time: "" },
  { year: "2019", who: "Gidney and Ekerå", qubits: 2e7, label: "20 million", time: "8 hours" },
  { year: "2025", who: "Gidney", qubits: 1e6, label: "under 1 million", time: "under a week" },
  { year: "2026", who: "Alice & Bob", qubits: 22593, label: "22,593", time: "3.1 days", vendor: true },
];
const QW = 560;
const QL = 168;
const QR = 120;
const qx = (q: number) => QL + ((Math.log10(q) - 2) / 7) * (QW - QL - QR);
const QROW = 34;
const QH = 22 + (ESTIMATES.length + 1) * QROW;

function RsaQubits() {
  return (
    <div className="rsa">
      <svg className="rsa-chart" viewBox={`0 0 ${QW} ${QH}`} role="img" aria-label="Estimated physical qubits to factor 2048-bit RSA, by year, on a log scale, against today's machines">
        {[2, 3, 4, 5, 6, 7, 8, 9].map((p) => (
          <g key={p}>
            <line className="rsa-grid" x1={qx(10 ** p)} x2={qx(10 ** p)} y1={10} y2={QH - 16} />
            <text className="rsa-axis" x={qx(10 ** p)} y={QH - 4} textAnchor="middle">
              {p < 3 ? 10 ** p : p < 6 ? `${10 ** (p - 3)}k` : p < 9 ? `${10 ** (p - 6)}M` : "1B"}
            </text>
          </g>
        ))}
        {ESTIMATES.map((e, i) => {
          const y = 14 + i * QROW;
          return (
            <g key={e.year}>
              <text className="rsa-bar-label" x={QL - 8} y={y + 10} textAnchor="end">
                {e.year} · {e.who}
              </text>
              <rect className="rsa-bar" data-vendor={e.vendor || undefined} x={QL} y={y} width={qx(e.qubits) - QL} height={14} rx={2} />
              <text className="rsa-bar-value" x={qx(e.qubits) + 6} y={y + 11}>
                {e.label}
                {e.time ? `, ${e.time}` : ""}
              </text>
            </g>
          );
        })}
        {(() => {
          const y = 14 + ESTIMATES.length * QROW;
          return (
            <g>
              <text className="rsa-bar-label" x={QL - 8} y={y + 10} textAnchor="end">
                Built so far
              </text>
              <rect className="rsa-built" x={qx(100)} y={y} width={qx(1000) - qx(100)} height={14} rx={2} />
              <text className="rsa-bar-value" x={qx(1000) + 6} y={y + 11}>
                100 to 1,000 usable
              </text>
            </g>
          );
        })()}
      </svg>
      <p className="gist-stats">
        Physical qubits, log scale: each grid line is ten times the last. The 2026 figure assumes a different kind of qubit from the others and comes from the company that builds it.
      </p>
    </div>
  );
}

// --- the period Shor's algorithm finds ----------------------------------------

const SHOR_NS = [15, 21, 33, 35, 39, 51, 55, 77, 91];

function RsaShor() {
  const [s, setS] = useDocState<{ n: number; a: number }>("rsa.shor", { n: 15, a: 7 });
  const as = Array.from({ length: s.n - 3 }, (_, i) => i + 2);
  const a = as.includes(s.a) ? s.a : 2;
  const result = shorClassical(BigInt(s.n), BigInt(a));
  const r = result.r;
  const shown = r ? Array.from({ length: Math.min(Math.max(3 * r, 12), 48) }, (_, x) => Number(modPow(BigInt(a), BigInt(x), BigInt(s.n)))) : [];
  const W = 560;
  const H = 120;
  const bw = shown.length ? W / shown.length : 0;

  return (
    <div className="rsa">
      <div className="rsa-controls">
        <label>
          n
          <select className="rsa-select" value={s.n} onChange={(e) => setS({ n: Number(e.target.value), a: s.a })}>
            {SHOR_NS.map((n) => (
              <option key={n}>{n}</option>
            ))}
          </select>
        </label>
        <label>
          a
          <select className="rsa-select" value={a} onChange={(e) => setS({ n: s.n, a: Number(e.target.value) })}>
            {as.map((v) => (
              <option key={v}>{v}</option>
            ))}
          </select>
        </label>
      </div>
      {shown.length ? (
        <svg className="rsa-chart" viewBox={`0 0 ${W} ${H + 16}`} role="img" aria-label={`${a} to the power x, mod ${s.n}, for x from 0: the values repeat every ${r} steps`}>
          {shown.map((v, x) => (
            <g key={x}>
              <rect className="rsa-power" data-first={x < r || undefined} x={x * bw + 1} y={H - (v / s.n) * H} width={Math.max(bw - 2, 1)} height={(v / s.n) * H} rx={1} />
              {bw > 16 ? (
                <text className="rsa-axis" x={x * bw + bw / 2} y={H + 12} textAnchor="middle">
                  {v}
                </text>
              ) : null}
            </g>
          ))}
        </svg>
      ) : null}
      <p className="gist-stats" aria-live="polite">
        {r ? `${a}^x mod ${s.n} repeats every ${r} steps (the first period is highlighted). ` : ""}
        {!r && result.factors
          ? `${a} already shares the factor ${result.factors[0]} with ${s.n}, so no period is needed: ${s.n} = ${result.factors[0]} × ${result.factors[1]}. Pick an a that shares nothing with n.`
          : result.factors
            ? `${result.why} give ${result.factors[0]} × ${result.factors[1]} = ${s.n}.`
            : `${result.why}.`}
      </p>
    </div>
  );
}

export const RSA_FIGURES = {
  "rsa-records": RsaRecords,
  "rsa-toy": RsaToy,
  "rsa-shared-prime": RsaSharedPrime,
  "rsa-qubits": RsaQubits,
  "rsa-shor": RsaShor,
};
