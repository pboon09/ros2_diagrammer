import { HEIGHT, WIDTH } from "../types.ts";

export { HEIGHT, WIDTH };

export interface Point {
  x: number;
  y: number;
}

export interface Segment {
  a: Point;
  b: Point;
}

const rect = (x: number, y: number, w: number, h: number): Segment[] => [
  { a: { x, y }, b: { x: x + w, y } },
  { a: { x: x + w, y }, b: { x: x + w, y: y + h } },
  { a: { x: x + w, y: y + h }, b: { x, y: y + h } },
  { a: { x, y: y + h }, b: { x, y } },
];

const polygon = (cx: number, cy: number, r: number, sides: number): Segment[] =>
  Array.from({ length: sides }, (_, i) => {
    const t0 = (i / sides) * Math.PI * 2;
    const t1 = ((i + 1) / sides) * Math.PI * 2;
    return {
      a: { x: cx + Math.cos(t0) * r, y: cy + Math.sin(t0) * r },
      b: { x: cx + Math.cos(t1) * r, y: cy + Math.sin(t1) * r },
    };
  });

export const WALLS: Segment[] = [
  ...rect(12, 12, WIDTH - 24, HEIGHT - 24),
  ...rect(150, 78, 70, 56),
  { a: { x: 318, y: 12 }, b: { x: 318, y: 120 } },
  { a: { x: 360, y: 168 }, b: { x: 468, y: 168 } },
  { a: { x: 12, y: 132 }, b: { x: 74, y: 132 } },
  ...polygon(424, 80, 16, 10),
  ...rect(250, 196, 34, 52),
];

export const ROUTE: Point[] = [
  { x: 44, y: 214 },
  { x: 108, y: 214 },
  { x: 108, y: 46 },
  { x: 280, y: 46 },
  { x: 280, y: 160 },
  { x: 330, y: 212 },
  { x: 520, y: 212 },
  { x: 520, y: 44 },
  { x: 360, y: 44 },
  { x: 360, y: 130 },
];

export function cross(a: Point, b: Point) {
  return a.x * b.y - a.y * b.x;
}

export function castRay(origin: Point, angle: number, range: number): number {
  const dir = { x: Math.cos(angle), y: Math.sin(angle) };
  let best = range;
  for (const wall of WALLS) {
    const edge = { x: wall.b.x - wall.a.x, y: wall.b.y - wall.a.y };
    const denom = cross(dir, edge);
    if (Math.abs(denom) < 1e-9) continue;
    const rel = { x: wall.a.x - origin.x, y: wall.a.y - origin.y };
    const t = cross(rel, edge) / denom;
    const u = cross(rel, dir) / denom;
    if (t > 0 && t < best && u >= 0 && u <= 1) best = t;
  }
  return best;
}
