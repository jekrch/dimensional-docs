# Writing live figures

Read this when a document gets a live figure. It covers the figure kit, which supplies the parts every figure needs, and five recipes to start from. Spend your effort on the drawing and the model behind it; don't rebuild controls, legends or their styles.

## Pick the cheapest form that shows it

1. **Fallback only.** A sentence, a table or an image in the `::: figure` body. Often enough, and it's what most readers outside the web page see anyway.
2. **A figure built from the kit.** One of the recipes below: kit controls, a `Frame`, and a drawing of your own.
3. **A fully bespoke figure.** Only when the kit's parts don't fit. Mix kit parts in where they do.

Keep the model in a plain `<name>.ts` with no React in it: the numbers, the simulation, the steps as data. The `.figures.tsx` module then holds only state, kit calls and drawing, and the model can be tested and reused.

## The kit

```tsx
import { useDocState, type FigureRegistry } from "@jekrch/dimensional-docs";
import { Choice, Compare, Frame, Legend, PlayPause, Slider, Stepper, TableChart, Toggle, fmt, rng, scale, tone, usePlayer, useWidth } from "@jekrch/dimensional-docs/figures";
```

`dmdoc html` supplies both from the page and adds the kit's styles itself; nothing needs installing. In a Vite site, also import `@jekrch/dimensional-docs/figures.css` once.

| Part | Use |
|---|---|
| `Frame` | The figure's box. `controls` (a row that wraps), the drawing as children, `caption` (prose that changes with the drawing), `legend`, `readout` (one line of figures; wrap values in `<b>`). Caption and readout are announced to screen readers as they change. |
| `Choice` | One of a few options as buttons. `options` are values (`["Day", "Week"]`) or `{ id, label }`. |
| `Slider` | A number in a range. `format` shows the value with its unit beside the label. |
| `Toggle` | On or off, as a switch. |
| `Stepper` | Previous, next, a dot per step, and a count. For walking through steps at the reader's pace. |
| `PlayPause` + `usePlayer(count, value, onChange, ms)` | Plays a counter forward on a timer. Only for motion that is the content (see the animation recipe). |
| `Legend` | `items: { label, tone, shape? }`; `shape` is `"bar"`, `"band"` (a range) or `"dot"`. |
| `Compare` | Two labelled versions, one above the other: `a={{ label, children }}`, `b={…}`. |
| `TableChart` | Labelled horizontal bars from `rows: { label, value }`, with `highlight(row)` for the one that matters. |
| `useWidth()` | `[ref, width]`: put `ref` on the element the drawing fills and draw the SVG at `width` pixels. |
| `scale(d0, d1, r0, r1, { log? })` | A domain-to-pixels map with `.ticks(n)`. Flip `r0` and `r1` for a y axis. |
| `tone(0 \| 1 \| 2)` | Colours that follow the theme: 0 the accent (what the figure is about), 1 a quiet ink (context), 2 a pale accent (ranges, fills). |
| `rng(seed)` | A repeatable random sequence, so a simulation draws the same on every load. |
| `fmt.duration(sec)`, `fmt.count(n)`, `fmt.bytes(n)` | Values in the unit a reader would say. |

Inside a `Frame`, SVG text is already set in the theme's small mono type. The class `dd-kit-move` on an SVG group eases it to a new `transform` and stays still for readers who ask for reduced motion. Keep each figure's state in one `useDocState` object under a key unique to the figure, so it survives a change of depth.

## Recipes

### Parameter explorer

A model with a few inputs, drawn so the reader sees what each input does.

```tsx
function RetryGaps() {
  const [s, set] = useDocState("retry", { base: 30, cap: 21600, jitter: false });
  const [ref, W] = useWidth();
  const gaps = retryGaps(s); // from retries.ts
  const y = scale(1, 21600, 200, 10, { log: true });
  return (
    <Frame
      controls={<>
        <Slider label="First gap" min={1} max={60} value={s.base} onChange={(base) => set({ ...s, base })} format={(v) => `${v} s`} />
        <Choice label="Cap" options={[{ id: 3600, label: "1 h" }, { id: 21600, label: "6 h" }]} value={s.cap} onChange={(cap) => set({ ...s, cap })} />
        <Toggle label="Random jitter" value={s.jitter} onChange={(jitter) => set({ ...s, jitter })} />
      </>}
      readout={<>12 retries wait <b>{fmt.duration(total(gaps))}</b> in all</>}
    >
      <div ref={ref}><svg width={W} height={220}>{/* bars at y(gap), filled with tone(0) */}</svg></div>
    </Frame>
  );
}
```

### Step-through

A protocol, pipeline or request flow, one step at a time. Steps are data; the figure draws the current one. The reader moves with `Stepper` when they've read the caption, so a step-through has no play button. A branch is a second list, picked by a `Toggle` or `Choice`.

```tsx
const steps = s.refused ? REFUSED : ALLOWED; // [{ at, title, text }], in flow.ts
const cur = steps[s.step];
<Frame
  controls={<>
    <Stepper count={steps.length} value={s.step} onChange={(step) => set({ ...s, step })} />
    <Toggle label="Bucket empty" value={s.refused} onChange={(refused) => set({ refused, step: 0 })} />
  </>}
  caption={<><b>{cur.title}</b> {cur.text}</>}
>
  {/* stations, and a mark in <g className="dd-kit-move" style={{ transform: `translate(${x(cur.at)}px, 80px)` }}> */}
</Frame>
```

### Compare

This versus that. Work out one scale from both datasets and pass it to both drawings. Each scaled to its own data, a small spike looks as tall as a large one and the difference disappears.

```tsx
const max = Math.max(...plain, ...jittered);
<Frame readout={<>Peak <b>{peak(plain)}</b> without jitter, <b>{peak(jittered)}</b> with it</>}>
  <div ref={ref}>
    <Compare a={{ label: "Without jitter", children: <Bars data={plain} max={max} W={W} /> }} b={{ label: "With jitter", children: <Bars data={jittered} max={max} W={W} /> }} />
  </div>
</Frame>
```

### Chart from data

A small table, as bars. Give the same table as the figure's fallback, so readers without the figure still get the numbers.

```tsx
<Frame legend={<Legend items={[{ label: "this release", tone: 0 }, { label: "earlier", tone: 1 }]} />}>
  <TableChart rows={ROWS} highlight={(r) => r.label === "0.4"} />
</Frame>
```

For axes, lines or dots, draw an SVG at `useWidth()`'s width with `scale`, its `.ticks()` as gridlines, and `tone(0)` for the one series that matters.

### Animation

Only where the motion is the content: a process unfolding in time, where speed, rhythm or order is what the reader should notice, such as a queue filling and draining or a wave moving through a network. Use `PlayPause` with `usePlayer`, and give a `Slider` or `Stepper` for the same counter so the reader can stop on any moment. Captions that the reader needs to read belong in a step-through instead.

```tsx
const [t, setT] = useDocState("queue.t", 0);
const player = usePlayer(60, t, setT, 250); // 60 ticks, 250 ms each
<Frame controls={<><PlayPause playing={player.playing} onToggle={player.toggle} /><Slider label="Time" min={0} max={59} value={t} onChange={setT} format={(v) => `${v} s`} /></>}>
  {/* draw the queue at time t */}
</Frame>
```

## Rules

- Colour with `tone()` or the theme's tokens (`var(--dd-accent)`, `var(--dd-ink)`, `var(--dd-ink-muted)`, `var(--dd-border)`, `var(--dd-surface)`), never fixed colours.
- Draw at the measured width; at narrow widths drop alternate labels rather than shrinking text.
- No heavy work when a figure mounts: a section's figures remount as it changes layer. Memoise simulations on their inputs.
- Instructions for the figure belong in the figure (a control's label, a caption), never in the prose around it.
