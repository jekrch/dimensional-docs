/**
 * Drawing helpers for figures: scales, a repeatable random sequence, the
 * kit's palette and the units a reader expects. No React, no DOM.
 */

/** A map from a domain to a range of pixels, with ticks for its axis. */
export interface Scale {
  (x: number): number;
  /** Round values across the domain: about `n` of them, or each power of ten on a log scale. */
  ticks(n?: number): number[];
}

/** A linear scale from `[d0, d1]` to `[r0, r1]`, or a log scale with `{ log: true }` (domain above 0). */
export function scale(d0: number, d1: number, r0: number, r1: number, opts: { log?: boolean } = {}): Scale {
  const f = opts.log ? Math.log10 : (x: number) => x;
  const a = f(d0);
  const b = f(d1);
  const s = ((x: number) => (b === a ? (r0 + r1) / 2 : r0 + ((f(x) - a) / (b - a)) * (r1 - r0))) as Scale;
  s.ticks = (n = 5) => {
    const out: number[] = [];
    if (opts.log) {
      for (let p = Math.ceil(Math.min(a, b)); p <= Math.floor(Math.max(a, b)); p++) out.push(10 ** p);
      return out;
    }
    const lo = Math.min(d0, d1);
    const hi = Math.max(d0, d1);
    const raw = (hi - lo) / Math.max(1, n);
    if (!(raw > 0)) return [lo];
    const mag = 10 ** Math.floor(Math.log10(raw));
    const step = [1, 2, 5, 10].map((m) => m * mag).find((v) => v >= raw * 0.999) ?? raw;
    for (let i = Math.ceil(lo / step); i * step <= hi + step * 1e-9; i++) out.push(+(i * step).toPrecision(12));
    return out;
  };
  return s;
}

/**
 * A repeatable random sequence in [0, 1), so a simulation draws the same on
 * every load and in a page rendered ahead of time.
 */
export function rng(seed = 1): () => number {
  let s = Math.abs(Math.floor(seed)) % 2147483647 || 1;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

/**
 * The kit's three tones: 0 the accent, for what the figure is about; 1 a
 * quiet ink, for context; 2 a pale accent, for ranges and fills. Each is a
 * CSS colour that follows the theme.
 */
export type Tone = 0 | 1 | 2;
export const tone = (t: Tone): string => `var(--dd-kit-tone-${t})`;

/** Numbers and durations as a reader would say them. */
export const fmt = {
  /** `12,400` */
  count: (n: number): string => Math.round(n).toLocaleString("en"),
  /** Seconds in the largest unit that reads naturally: `8.5 s`, `40 s`, `12 min`, `6 h 30 min`. */
  duration(sec: number): string {
    if (sec < 60) return `${+sec.toFixed(sec < 10 ? 1 : 0)} s`;
    const min = Math.round(sec / 60);
    if (min < 60) return `${min} min`;
    const h = Math.floor(min / 60);
    const m = min % 60;
    return m ? `${h} h ${m} min` : `${h} h`;
  },
  /** Bytes in binary units: `512 B`, `1.5 KB`, `20 MB`. */
  bytes(n: number): string {
    const units = ["B", "KB", "MB", "GB", "TB"];
    let i = 0;
    while (n >= 1024 && i < units.length - 1) {
      n /= 1024;
      i++;
    }
    return `${i === 0 || n >= 10 ? Math.round(n) : +n.toFixed(1)} ${units[i]}`;
  },
};
