import { HEIGHT, WIDTH, type Palette } from "./types.ts";

export const clamp = (v: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const easeInOut = (t: number) => {
  const c = clamp(t);
  return c < 0.5 ? 4 * c * c * c : 1 - Math.pow(-2 * c + 2, 3) / 2;
};
export const easeOut = (t: number) => 1 - Math.pow(1 - clamp(t), 3);
export const phase = (t: number, start: number, end: number) => clamp((t - start) / (end - start));

export function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let r = Math.imul(a ^ (a >>> 15), 1 | a);
    r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r;
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

export function clear(ctx: CanvasRenderingContext2D, palette: Palette, color = palette.bg) {
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);
}

export function gridLines(ctx: CanvasRenderingContext2D, palette: Palette, step = 40) {
  ctx.strokeStyle = palette.grid;
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let x = 0; x <= WIDTH; x += step) {
    ctx.moveTo(x + 0.5, 0);
    ctx.lineTo(x + 0.5, HEIGHT);
  }
  for (let y = 0; y <= HEIGHT; y += step) {
    ctx.moveTo(0, y + 0.5);
    ctx.lineTo(WIDTH, y + 0.5);
  }
  ctx.stroke();
}

export function axes(
  ctx: CanvasRenderingContext2D,
  palette: Palette,
  x: number,
  y: number,
  angle: number,
  length = 18,
  width = 2,
) {
  ctx.save();
  ctx.lineCap = "round";
  ctx.lineWidth = width;
  ctx.strokeStyle = palette.red;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x + Math.cos(angle) * length, y + Math.sin(angle) * length);
  ctx.stroke();
  ctx.strokeStyle = palette.green;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x + Math.cos(angle + Math.PI / 2) * length, y + Math.sin(angle + Math.PI / 2) * length);
  ctx.stroke();
  ctx.fillStyle = palette.blue;
  ctx.beginPath();
  ctx.arc(x, y, width * 0.9, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

export function label(
  ctx: CanvasRenderingContext2D,
  palette: Palette,
  text: string,
  x: number,
  y: number,
  options: { align?: CanvasTextAlign; color?: string; size?: number; mono?: boolean; weight?: number } = {},
) {
  ctx.save();
  ctx.font = `${options.weight ?? 400} ${options.size ?? 10}px ${options.mono === false ? palette.sans : palette.mono}`;
  ctx.textAlign = options.align ?? "left";
  ctx.textBaseline = "middle";
  ctx.fillStyle = options.color ?? palette.muted;
  ctx.fillText(text, x, y);
  ctx.restore();
}
