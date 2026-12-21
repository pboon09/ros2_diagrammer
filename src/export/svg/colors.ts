import { resolvedColor } from "../../components/ColorPicker.tsx";

let probe: CanvasRenderingContext2D | null = null;
const colorCache = new Map<string, { hex: string; alpha: number } | null>();

export function solid(css: string | null | undefined): { hex: string; alpha: number } | null {
  if (!css || css === "none" || css === "transparent") return null;
  const cached = colorCache.get(css);
  if (cached !== undefined) return cached;
  probe ??= Object.assign(document.createElement("canvas"), { width: 1, height: 1 }).getContext("2d", {
    willReadFrequently: true,
  });
  if (!probe) return null;
  probe.clearRect(0, 0, 1, 1);
  probe.fillStyle = "#000";
  probe.fillStyle = css;
  probe.fillRect(0, 0, 1, 1);
  const [r, g, b, a] = probe.getImageData(0, 0, 1, 1).data as unknown as number[];
  const result =
    a === 0 ? null : { hex: `#${[r, g, b].map((v) => v!.toString(16).padStart(2, "0")).join("")}`, alpha: +(a! / 255).toFixed(3) };
  colorCache.set(css, result);
  return result;
}

export const paint = (attr: "fill" | "stroke", css: string | null | undefined) => {
  const c = solid(css);
  if (!c) return attr === "fill" ? ` fill="none"` : "";
  return ` ${attr}="${c.hex}"${c.alpha < 1 ? ` ${attr}-opacity="${c.alpha}"` : ""}`;
};

export const token = (value: string) => solid(resolvedColor(value))?.hex ?? resolvedColor(value);
