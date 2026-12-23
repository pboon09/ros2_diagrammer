import { HEIGHT, WIDTH, type Palette } from "./types.ts";

export interface Tech {
  bg: string;
  panel: string;
  panel2: string;
  ink: string;
  muted: string;
  subtle: string;
  line: string;
  grid: string;
  gridMajor: string;
  accent: string;
  accentSoft: string;
  accentFaint: string;
  ray: string;
  x: string;
  y: string;
  z: string;
}

export function tech(palette: Palette): Tech {
  return palette.dark
    ? {
        bg: "#141414",
        panel: "#1e1e1e",
        panel2: "#2a2a2a",
        ink: "#e8e8e8",
        muted: "#a8a8a8",
        subtle: "#6f6f6f",
        line: "#4d4d4d",
        grid: "rgba(255,255,255,0.045)",
        gridMajor: "rgba(255,255,255,0.09)",
        accent: palette.accent,
        accentSoft: "rgba(253,94,2,0.35)",
        accentFaint: "rgba(253,94,2,0.12)",
        ray: "rgba(253,94,2,0.16)",
        x: "#ff5f5f",
        y: "#3ddc84",
        z: "#5b8cff",
      }
    : {
        bg: "#f9f9f8",
        panel: "#ffffff",
        panel2: "#f0f0f0",
        ink: "#161616",
        muted: "#525252",
        subtle: "#8d8d8d",
        line: "#c6c6c6",
        grid: "rgba(0,0,0,0.04)",
        gridMajor: "rgba(0,0,0,0.085)",
        accent: palette.accent,
        accentSoft: "rgba(253,94,2,0.3)",
        accentFaint: "rgba(253,94,2,0.1)",
        ray: "rgba(253,94,2,0.13)",
        x: "#e5484d",
        y: "#30a46c",
        z: "#3e63dd",
      };
}

export function backdrop(ctx: CanvasRenderingContext2D, k: Tech, minor = 17, major = 68) {
  ctx.fillStyle = k.bg;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);
  ctx.lineWidth = 1;
  ctx.strokeStyle = k.grid;
  ctx.beginPath();
  for (let x = 0; x <= WIDTH; x += minor) {
    ctx.moveTo(Math.round(x) + 0.5, 0);
    ctx.lineTo(Math.round(x) + 0.5, HEIGHT);
  }
  for (let y = 0; y <= HEIGHT; y += minor) {
    ctx.moveTo(0, Math.round(y) + 0.5);
    ctx.lineTo(WIDTH, Math.round(y) + 0.5);
  }
  ctx.stroke();
  ctx.strokeStyle = k.gridMajor;
  ctx.beginPath();
  for (let x = 0; x <= WIDTH; x += major) {
    ctx.moveTo(Math.round(x) + 0.5, 0);
    ctx.lineTo(Math.round(x) + 0.5, HEIGHT);
  }
  for (let y = 0; y <= HEIGHT; y += major) {
    ctx.moveTo(0, Math.round(y) + 0.5);
    ctx.lineTo(WIDTH, Math.round(y) + 0.5);
  }
  ctx.stroke();
}

export function outline(ctx: CanvasRenderingContext2D, k: Tech, fill = k.panel, width = 1.5) {
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.strokeStyle = k.ink;
  ctx.lineWidth = width;
  ctx.lineJoin = "round";
  ctx.stroke();
}

export function capsule(ctx: CanvasRenderingContext2D, ax: number, ay: number, bx: number, by: number, r: number) {
  const a = Math.atan2(by - ay, bx - ax);
  ctx.beginPath();
  ctx.arc(ax, ay, r, a + Math.PI / 2, a - Math.PI / 2);
  ctx.arc(bx, by, r, a - Math.PI / 2, a + Math.PI / 2);
  ctx.closePath();
}

export function link(ctx: CanvasRenderingContext2D, k: Tech, ax: number, ay: number, bx: number, by: number, r: number, fill = k.panel) {
  capsule(ctx, ax, ay, bx, by, r);
  outline(ctx, k, fill);
  ctx.strokeStyle = k.line;
  ctx.lineWidth = 1;
  ctx.setLineDash([3, 3]);
  ctx.beginPath();
  ctx.moveTo(ax, ay);
  ctx.lineTo(bx, by);
  ctx.stroke();
  ctx.setLineDash([]);
}

export function joint(ctx: CanvasRenderingContext2D, k: Tech, x: number, y: number, r: number, active = 0) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  outline(ctx, k, k.panel2);
  ctx.beginPath();
  ctx.arc(x, y, r * 0.42, 0, Math.PI * 2);
  ctx.fillStyle = active > 0 ? k.accent : k.ink;
  ctx.fill();
  if (active > 0) {
    ctx.save();
    ctx.globalAlpha = active;
    ctx.strokeStyle = k.accent;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(x, y, r + 3, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
}

export function tfAxes(ctx: CanvasRenderingContext2D, k: Tech, x: number, y: number, angle: number, length = 16, width = 1.6) {
  ctx.save();
  ctx.lineCap = "round";
  ctx.lineWidth = width;
  ctx.strokeStyle = k.x;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x + Math.cos(angle) * length, y + Math.sin(angle) * length);
  ctx.stroke();
  ctx.strokeStyle = k.y;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x + Math.cos(angle - Math.PI / 2) * length, y + Math.sin(angle - Math.PI / 2) * length);
  ctx.stroke();
  ctx.fillStyle = k.z;
  ctx.beginPath();
  ctx.arc(x, y, width * 1.1, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

export function ground(ctx: CanvasRenderingContext2D, k: Tech, y: number, x0 = 0, x1 = WIDTH, offset = 0) {
  ctx.save();
  ctx.strokeStyle = k.ink;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(x0, y + 0.5);
  ctx.lineTo(x1, y + 0.5);
  ctx.stroke();
  ctx.beginPath();
  ctx.rect(x0, y + 1, x1 - x0, HEIGHT - y);
  ctx.clip();
  ctx.strokeStyle = k.line;
  ctx.lineWidth = 1;
  ctx.beginPath();
  const start = x0 - ((offset % 10) + 10) % 10 - 20;
  for (let x = start; x < x1 + 20; x += 10) {
    ctx.moveTo(x, y + 12);
    ctx.lineTo(x + 10, y + 2);
  }
  ctx.stroke();
  ctx.restore();
}

export function ring(ctx: CanvasRenderingContext2D, x: number, y: number, age: number, max: number, color: string, width = 1.5) {
  if (age <= 0 || age >= 1) return;
  ctx.save();
  ctx.globalAlpha = 1 - age;
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.arc(x, y, max * age, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

export function target(ctx: CanvasRenderingContext2D, k: Tech, x: number, y: number, r: number, t: number, reached = 0) {
  ctx.save();
  ctx.strokeStyle = reached > 0 ? k.accent : k.muted;
  ctx.lineWidth = 1.5;
  ctx.setLineDash([4, 3]);
  ctx.lineDashOffset = -t * 12;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.beginPath();
  ctx.moveTo(x - r - 4, y);
  ctx.lineTo(x - r * 0.4, y);
  ctx.moveTo(x + r * 0.4, y);
  ctx.lineTo(x + r + 4, y);
  ctx.moveTo(x, y - r - 4);
  ctx.lineTo(x, y - r * 0.4);
  ctx.moveTo(x, y + r * 0.4);
  ctx.lineTo(x, y + r + 4);
  ctx.stroke();
  if (reached > 0) {
    ctx.globalAlpha = reached;
    ctx.fillStyle = k.accentFaint;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

export function doneBadge(ctx: CanvasRenderingContext2D, k: Tech, x: number, y: number, s: number) {
  if (s <= 0) return;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);
  ctx.fillStyle = k.accent;
  ctx.beginPath();
  ctx.arc(0, 0, 9, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "#ffffff";
  ctx.lineWidth = 2;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.beginPath();
  ctx.moveTo(-4, 0.5);
  ctx.lineTo(-1, 3.5);
  ctx.lineTo(4.5, -3);
  ctx.stroke();
  ctx.restore();
}

export function corners(ctx: CanvasRenderingContext2D, k: Tech, x: number, y: number, w: number, h: number, len = 8, color = k.subtle, width = 1.2) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.beginPath();
  for (const [cx, cy, dx, dy] of [
    [x, y, 1, 1],
    [x + w, y, -1, 1],
    [x, y + h, 1, -1],
    [x + w, y + h, -1, -1],
  ] as const) {
    ctx.moveTo(cx + dx * len, cy);
    ctx.lineTo(cx, cy);
    ctx.lineTo(cx, cy + dy * len);
  }
  ctx.stroke();
  ctx.restore();
}
