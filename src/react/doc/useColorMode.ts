import { useCallback, useState } from "react";
import { flushSync } from "react-dom";
import type { StorageAdapter } from "../../core/adapters";
import { DEFAULT_THEME, isSchemePair, type ColorMode } from "../../core/theme";
import { transitionTheme } from "../../core/themeTransition";
import { isColorMode } from "../ColorModeSwitch";
import { useOuterTheme, usePrefersDark, useTheme } from "../theme";
import type { DimDocProps } from "./types";

/**
 * The colour mode (light, dark or auto) and the theme it resolves to. Kept
 * in `storage` unless the host holds it (`colorMode`); a change that flips
 * the look spreads out from the control that made it.
 */
export function useColorMode(
  props: Pick<DimDocProps, "colorMode" | "theme" | "colorModeSwitch" | "onColorModeChange">,
  storage: StorageAdapter,
) {
  const [ownColorMode, setOwnColorMode] = useState<ColorMode>(() => {
    const m = storage.get<unknown>("colorMode", "auto");
    return isColorMode(m) ? m : "auto";
  });
  const colorMode = props.colorMode ?? ownColorMode;
  // A document inside another with no theme of its own wears the outer one's,
  // tokens and all, and flips with it.
  const outer = useOuterTheme();
  const inherits = props.theme === undefined && outer !== null;
  const choice = props.theme ?? DEFAULT_THEME;
  const own = useTheme(inherits ? undefined : choice, colorMode);
  const theme = inherits ? outer : own;
  const prefersDark = usePrefersDark();
  const colorModeSwitch = !inherits && !!props.colorModeSwitch && isSchemePair(choice);
  const { onColorModeChange } = props;
  const controlledColorMode = props.colorMode !== undefined;
  const changeColorMode = useCallback(
    (next: ColorMode, origin: HTMLElement) => {
      const apply = () => {
        if (!controlledColorMode) {
          setOwnColorMode(next);
          storage.set("colorMode", next);
        }
        onColorModeChange?.(next);
      };
      const isDark = (m: ColorMode) => (m === "auto" ? prefersDark : m === "dark");
      // Auto to the side the system is already on looks the same: no reveal.
      if (isDark(next) === isDark(colorMode)) apply();
      else void transitionTheme(() => flushSync(apply), { origin });
    },
    [controlledColorMode, onColorModeChange, storage, prefersDark, colorMode],
  );
  return { colorMode, theme, prefersDark, colorModeSwitch, changeColorMode };
}
