import type { Palette } from "./types.ts";

export function readPalette(): Palette {
  const style = getComputedStyle(document.documentElement);
  const v = (name: string, fallback: string) => style.getPropertyValue(name).trim() || fallback;
  const dark = document.documentElement.dataset.theme === "dark";
  return {
    dark,
    accent: v("--brand-500", "#fd5e02"),
  };
}
