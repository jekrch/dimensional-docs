export interface DepthSwitchProps {
  levels: string[];
  /** The pressed level, or -1 when sections have been mixed by hand. */
  pressed: number;
  onChange: (d: number) => void;
  /** The group's accessible name; "Layer" by default. */
  label?: string;
  /** Each segment's tooltip; "Every section at <level> (D)" by default. */
  hint?: (level: string) => string;
  /** The smaller size a section's heading carries. */
  compact?: boolean;
  /**
   * When mixed, the shallowest and deepest levels the sections are at: the
   * rule runs solid to the first and dashed on to the second. Without it a
   * mixed switch dashes its whole rule.
   */
  spread?: readonly [number, number];
}

/**
 * A layer switch: the levels in a row over a hairline rule, which fills from
 * the shallowest level to the chosen one, so the strip reads as how deep the
 * reader has gone. Every level is always there in the same place, so the
 * reader's pointer never lands on a different control after a click. The
 * page's switch sets every section at once; when sections have been switched
 * one by one into a mix, none is pressed and the rule turns dashed across the
 * levels in use. A section's own is the same control, compact, at the top
 * right of the section.
 */
export function DepthSwitch({ levels, pressed, onChange, label = "Layer", hint, compact, spread }: DepthSwitchProps) {
  const mixed = pressed < 0;
  const style = {
    "--n": levels.length,
    "--at": Math.max(0, pressed),
    ...(mixed && spread ? { "--lo": spread[0], "--hi": spread[1] } : {}),
  } as React.CSSProperties;
  return (
    <div className={`dd-depth${compact ? " is-compact" : ""}`} role="group" aria-label={label} data-mixed={mixed || undefined} style={style}>
      <span className="dd-depth-thumb" aria-hidden="true" />
      <span className="dd-depth-reach" aria-hidden="true" />
      {levels.map((l, i) => (
        <button
          key={l}
          type="button"
          aria-pressed={pressed === i}
          onClick={() => pressed !== i && onChange(i)}
          title={hint ? hint(l) : `Every section at ${l} (D)`}
        >
          {l}
        </button>
      ))}
    </div>
  );
}
