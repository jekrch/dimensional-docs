/**
 * `@jekrch/dimensional-docs/figures`: the figure kit. Controls, a frame,
 * legends and drawing helpers, themed by the page, so a live figure is
 * mostly its own drawing. Import the styles once with
 * `@jekrch/dimensional-docs/figures.css`; `dmdoc html` adds them itself.
 */
export { Choice, Compare, Frame, Legend, PlayPause, Slider, Stepper, TableChart, Toggle, usePlayer, useWidth } from "./kit";
export type { ChoiceOption, ChoiceProps, CompareSide, FrameProps, LegendItem, SliderProps, StepperProps, TableChartRow, ToggleProps } from "./kit";
export { fmt, rng, scale, tone } from "./draw";
export type { Scale, Tone } from "./draw";
