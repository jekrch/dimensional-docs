import type { ColorMode } from "../core/theme";
import { Moon, Sun } from "./icons";

export function isColorMode(v: unknown): v is ColorMode {
  return v === "auto" || v === "light" || v === "dark";
}

/**
 * The masthead's colour switch: one button showing the look in use, each
 * press flipping between light and dark. Under `"auto"` it shows the
 * reader's system scheme and the first press leaves auto for the other one.
 * `onChange` gets the button, so the new look can spread out from it.
 */
export function ColorModeSwitch({
  dark,
  onChange,
  size = 16,
}: {
  dark: boolean;
  onChange: (mode: ColorMode, origin: HTMLElement) => void;
  size?: number;
}) {
  const Glyph = dark ? Moon : Sun;
  const label = `Colours: ${dark ? "Dark" : "Light"}. Switch to ${dark ? "light" : "dark"}`;
  return (
    <button
      type="button"
      className="dd-icon-btn dd-mode-btn"
      onClick={(e) => onChange(dark ? "light" : "dark", e.currentTarget)}
      aria-label={label}
      title={label}
    >
      <Glyph size={size} />
    </button>
  );
}
