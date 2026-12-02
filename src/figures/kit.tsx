/**
 * The figure kit: the parts every live figure needs, themed by the page's
 * tokens, so a figure is mostly its own drawing. Every part is plain React
 * and optional. Styles come from `@jekrch/dimensional-docs/figures.css`
 * (`dmdoc html` adds them to any page whose figures use the kit).
 */
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { useBox } from "../react/hooks";
import { tone, type Tone } from "./draw";

// --- Layout ------------------------------------------------------------------

export interface FrameProps {
  /** The figure's controls, in a row that wraps. */
  controls?: ReactNode;
  /** Prose under the drawing that changes with it, read aloud as it changes: a step's caption. */
  caption?: ReactNode;
  /** A `Legend`. */
  legend?: ReactNode;
  /** One line of figures under the drawing, read aloud as it changes. Wrap values in `<b>`. */
  readout?: ReactNode;
  children?: ReactNode;
}

/** A figure's box: controls above, the drawing, then caption, legend and readout. */
export function Frame({ controls, caption, legend, readout, children }: FrameProps) {
  return (
    <div className="dd-kit-frame">
      {controls ? <div className="dd-kit-controls">{controls}</div> : null}
      <div className="dd-kit-stage">{children}</div>
      {caption ? (
        <div className="dd-kit-caption" aria-live="polite">
          {caption}
        </div>
      ) : null}
      {legend}
      {readout ? (
        <p className="dd-kit-readout" aria-live="polite">
          {readout}
        </p>
      ) : null}
    </div>
  );
}

export interface CompareSide {
  label: ReactNode;
  children?: ReactNode;
}

/**
 * Two versions of one thing, labelled, one above the other. Draw both on one
 * scale worked out from both datasets, or the difference the figure exists
 * to show disappears.
 */
export function Compare({ a, b }: { a: CompareSide; b: CompareSide }) {
  return (
    <div className="dd-kit-compare">
      {[a, b].map((side, i) => (
        <div key={i} className="dd-kit-side">
          <div className="dd-kit-side-label">{side.label}</div>
          {side.children}
        </div>
      ))}
    </div>
  );
}

// --- Controls ----------------------------------------------------------------

/** A choice's option: the value itself, shown as text, or a value with its own label. */
export type ChoiceOption<T> = T | { id: T; label: ReactNode };

const isLabelled = <T,>(o: ChoiceOption<T>): o is { id: T; label: ReactNode } => typeof o === "object" && o !== null && "id" in o;

export interface ChoiceProps<T extends string | number> {
  label: string;
  options: readonly ChoiceOption<T>[];
  value: T;
  onChange: (value: T) => void;
}

/** One of a few options, as a row of buttons. */
export function Choice<T extends string | number>({ label, options, value, onChange }: ChoiceProps<T>) {
  return (
    <div className="dd-kit-field">
      <span className="dd-kit-label">{label}</span>
      <div className="dd-kit-choice" role="group" aria-label={label}>
        {options.map((o) => {
          const id = isLabelled(o) ? o.id : o;
          return (
            <button key={String(id)} type="button" aria-pressed={id === value} onClick={() => onChange(id)}>
              {isLabelled(o) ? o.label : String(o)}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export interface SliderProps {
  label: string;
  min: number;
  max: number;
  step?: number;
  value: number;
  onChange: (value: number) => void;
  /** The value as shown beside the label, units included: `(v) => \`${v} s\``. */
  format?: (value: number) => string;
}

/** A number in a range, its value shown beside its label. */
export function Slider({ label, min, max, step = 1, value, onChange, format = String }: SliderProps) {
  const fill = `${max === min ? 0 : ((value - min) / (max - min)) * 100}%`;
  return (
    <label className="dd-kit-field dd-kit-slider">
      <span className="dd-kit-label">
        {label} <output>{format(value)}</output>
      </span>
      <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(+e.target.value)} style={{ "--dd-kit-fill": fill } as CSSProperties} />
    </label>
  );
}

export interface ToggleProps {
  label: string;
  value: boolean;
  onChange: (value: boolean) => void;
}

/** On or off, as a switch. */
export function Toggle({ label, value, onChange }: ToggleProps) {
  return (
    <button type="button" className="dd-kit-toggle" role="switch" aria-checked={value} onClick={() => onChange(!value)}>
      <span className="dd-kit-switch" aria-hidden="true" />
      {label}
    </button>
  );
}

export interface StepperProps {
  count: number;
  /** The current step, from 0. */
  value: number;
  onChange: (value: number) => void;
  /** What a step is called, for screen readers: "Step" by default. */
  label?: string;
}

/**
 * Previous and next, a dot per step and a count. The reader moves when
 * they're ready: a step that carries text to read has no autoplay.
 */
export function Stepper({ count, value, onChange, label = "Step" }: StepperProps) {
  return (
    <div className="dd-kit-stepper" role="group" aria-label={label}>
      <button type="button" className="dd-kit-btn" aria-label={`Previous ${label.toLowerCase()}`} disabled={value <= 0} onClick={() => onChange(value - 1)}>
        ‹
      </button>
      <ol className="dd-kit-dots">
        {Array.from({ length: count }, (_, i) => (
          <li key={i}>
            <button type="button" aria-label={`${label} ${i + 1}`} aria-current={i === value ? "step" : undefined} onClick={() => onChange(i)} />
          </li>
        ))}
      </ol>
      <button type="button" className="dd-kit-btn" aria-label={`Next ${label.toLowerCase()}`} disabled={value >= count - 1} onClick={() => onChange(value + 1)}>
        ›
      </button>
      <span className="dd-kit-count">
        {value + 1} / {count}
      </span>
    </div>
  );
}

/**
 * Moves `value` on by one every `ms` while playing, stopping at `count - 1`;
 * playing from the end starts again at 0. For motion that is the content,
 * such as a simulation over time, with `PlayPause`.
 */
export function usePlayer(count: number, value: number, onChange: (value: number) => void, ms = 1000): { playing: boolean; toggle: () => void } {
  const [playing, setPlaying] = useState(false);
  const change = useRef(onChange);
  change.current = onChange;
  useEffect(() => {
    if (!playing) return;
    if (value >= count - 1) {
      setPlaying(false);
      return;
    }
    const t = setTimeout(() => change.current(value + 1), ms);
    return () => clearTimeout(t);
  }, [playing, value, count, ms]);
  const toggle = () => {
    if (!playing && value >= count - 1) change.current(0);
    setPlaying(!playing);
  };
  return { playing, toggle };
}

/**
 * A play/pause button, driven by `usePlayer`. Only for motion that is the
 * content (a process unfolding in time, where speed or rhythm matters);
 * steps with text to read use `Stepper` alone.
 */
export function PlayPause({ playing, onToggle }: { playing: boolean; onToggle: () => void }) {
  return (
    <button type="button" className="dd-kit-btn dd-kit-play" aria-label={playing ? "Pause" : "Play"} onClick={onToggle}>
      <svg viewBox="0 0 12 12" width="12" height="12" aria-hidden="true">
        {playing ? <path d="M2.5 1.5h2.5v9H2.5zM7 1.5h2.5v9H7z" /> : <path d="M2.5 1.2 10.5 6l-8 4.8z" />}
      </svg>
    </button>
  );
}

// --- Keys and charts -----------------------------------------------------------

export interface LegendItem {
  label: string;
  tone: Tone;
  /** A bar (default), a hatched band for a range, or a dot. */
  shape?: "bar" | "band" | "dot";
}

/** What each tone means. */
export function Legend({ items }: { items: readonly LegendItem[] }) {
  return (
    <ul className="dd-kit-legend">
      {items.map((it) => (
        <li key={it.label}>
          <span className={`dd-kit-swatch is-${it.shape ?? "bar"}`} style={{ "--dd-kit-swatch": tone(it.tone) } as CSSProperties} />
          {it.label}
        </li>
      ))}
    </ul>
  );
}

export interface TableChartRow {
  label: string;
  value: number;
}

/** Labelled horizontal bars, longest first as given, each with its value. */
export function TableChart({ rows, highlight, format = (n) => n.toLocaleString("en") }: { rows: readonly TableChartRow[]; highlight?: (row: TableChartRow) => boolean; format?: (value: number) => string }) {
  const max = Math.max(0, ...rows.map((r) => r.value)) || 1;
  return (
    <div className="dd-kit-bars" role="img" aria-label={rows.map((r) => `${r.label} ${format(r.value)}`).join(", ")}>
      {rows.map((r) => (
        <div key={r.label} className="dd-kit-bar-row">
          <span className="dd-kit-bar-label">{r.label}</span>
          <span className="dd-kit-bar-track">
            <span className="dd-kit-bar" style={{ width: `${(Math.max(0, r.value) / max) * 100}%`, background: tone(highlight?.(r) ? 0 : 1) }} />
          </span>
          <span className="dd-kit-bar-val">{format(r.value)}</span>
        </div>
      ))}
    </div>
  );
}

// --- Sizing --------------------------------------------------------------------

/**
 * A ref for the element a drawing fills, and that element's width in pixels,
 * so an SVG is drawn at its real size. `fallback` is the width before the
 * first measure (and in a page rendered ahead of time).
 */
export function useWidth(fallback = 560): [(el: HTMLElement | null) => void, number] {
  const [el, setEl] = useState<HTMLElement | null>(null);
  const box = useBox(el);
  return [setEl, box?.width || fallback];
}
