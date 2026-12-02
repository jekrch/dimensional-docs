import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { fmt, rng, scale } from "./draw";
import { Choice, Frame, Legend, Slider, Stepper, TableChart, Toggle } from "./kit";

describe("scale", () => {
  it("maps a linear domain onto a range, flipped ranges included", () => {
    const y = scale(0, 100, 200, 0);
    expect(y(0)).toBe(200);
    expect(y(50)).toBe(100);
    expect(y(100)).toBe(0);
  });

  it("gives round ticks across the domain", () => {
    expect(scale(0, 100, 0, 1).ticks(5)).toEqual([0, 20, 40, 60, 80, 100]);
    expect(scale(0, 1, 0, 1).ticks(4)).toEqual([0, 0.5, 1]);
    expect(scale(3, 3, 0, 10)(3)).toBe(5);
  });

  it("puts each power of ten on a log scale an equal step apart", () => {
    const x = scale(1, 1000, 0, 300, { log: true });
    expect(x(10)).toBeCloseTo(100);
    expect(x(100)).toBeCloseTo(200);
    expect(x.ticks()).toEqual([1, 10, 100, 1000]);
  });
});

describe("rng", () => {
  it("repeats for a seed and stays in [0, 1)", () => {
    const a = rng(7);
    const b = rng(7);
    const xs = Array.from({ length: 1000 }, a);
    expect(xs.slice(0, 5)).toEqual(Array.from({ length: 5 }, b));
    expect(Math.min(...xs)).toBeGreaterThanOrEqual(0);
    expect(Math.max(...xs)).toBeLessThan(1);
    expect(rng(8)()).not.toBe(rng(7)());
  });
});

describe("fmt", () => {
  it("says durations and sizes in the unit a reader would", () => {
    expect([8.5, 40, 720, 21600, 23400].map(fmt.duration)).toEqual(["8.5 s", "40 s", "12 min", "6 h", "6 h 30 min"]);
    expect([512, 1536, 20 * 1024 * 1024].map(fmt.bytes)).toEqual(["512 B", "1.5 KB", "20 MB"]);
    expect(fmt.count(12400.4)).toBe("12,400");
  });
});

describe("the kit on the server", () => {
  const html = (el: React.ReactElement) => renderToStaticMarkup(el);

  it("marks the chosen option and the switch's state for screen readers", () => {
    const choice = html(<Choice label="Cap" options={[{ id: 60, label: "1 min" }, 600]} value={600} onChange={() => {}} />);
    expect(choice).toContain('aria-label="Cap"');
    expect(choice).toMatch(/aria-pressed="false"[^>]*>1 min/);
    expect(choice).toMatch(/aria-pressed="true"[^>]*>600/);
    expect(html(<Toggle label="Jitter" value onChange={() => {}} />)).toContain('aria-checked="true"');
  });

  it("shows a slider's value in its own words", () => {
    const s = html(<Slider label="First gap" min={0} max={60} value={30} onChange={() => {}} format={(v) => `${v} s`} />);
    expect(s).toContain("<output>30 s</output>");
    expect(s).toContain("--dd-kit-fill:50%");
  });

  it("steps by hand, with no play button, and stops at either end", () => {
    const first = html(<Stepper count={4} value={0} onChange={() => {}} />);
    expect(first).toMatch(/aria-label="Previous step" disabled/);
    expect(first).toContain('aria-current="step"');
    expect(first).toContain("1 / 4");
    expect(first).not.toContain("Play");
    expect(html(<Stepper count={4} value={3} onChange={() => {}} />)).toMatch(/aria-label="Next step" disabled/);
  });

  it("frames a figure with its readout announced, and draws bars to their share of the longest", () => {
    const f = html(
      <Frame readout={<>Total <b>6 h</b></>} legend={<Legend items={[{ label: "gap", tone: 0 }]} />}>
        <svg />
      </Frame>,
    );
    expect(f).toContain('class="dd-kit-readout" aria-live="polite"');
    expect(f).toContain("var(--dd-kit-tone-0)");
    const bars = html(<TableChart rows={[{ label: "a", value: 200 }, { label: "b", value: 50 }]} />);
    expect(bars).toContain("width:100%");
    expect(bars).toContain("width:25%");
  });
});
