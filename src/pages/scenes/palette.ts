import type { Palette } from "./types.ts";

export function readPalette(): Palette {
  const style = getComputedStyle(document.documentElement);
  const v = (name: string, fallback: string) => style.getPropertyValue(name).trim() || fallback;
  const dark = document.documentElement.dataset.theme === "dark";
  return {
    dark,
    bg: dark ? "#141618" : "#f2f4f5",
    panel: dark ? "#22262a" : "#ffffff",
    ink: dark ? "#f2f2f2" : "#161616",
    muted: dark ? "#a8adb3" : "#525252",
    subtle: dark ? "#6f757b" : "#8d8d8d",
    grid: dark ? "rgba(255,255,255,0.06)" : "rgba(0,0,0,0.06)",
    border: dark ? "#3a3f44" : "#d0d4d8",
    accent: v("--brand-500", "#fd5e02"),
    publisher: v("--publisher", "#2d7d6a"),
    subscriber: v("--subscriber", "#2c6e8f"),
    service: v("--serviceServer", "#4a5d8f"),
    action: v("--actionServer", "#96613a"),
    red: "#e5484d",
    green: "#30a46c",
    blue: "#3e63dd",
    yellow: "#f5b400",
    mono: "ui-monospace, 'SF Mono', Menlo, Consolas, 'DejaVu Sans Mono', monospace",
    sans: "system-ui, -apple-system, 'Segoe UI', Ubuntu, Arial, sans-serif",
  };
}
