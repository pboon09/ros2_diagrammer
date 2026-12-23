import type { HandleSide, Vec2 } from "../model/types.js";

export type Side = Exclude<HandleSide, "auto">;

export interface Anchor {
  point: Vec2;
  side: Side;
}

interface MovableSegment {
  index: number;
  axis: "x" | "y";
  midpoint: Vec2;
  base: number;
}

export interface Route {
  points: Vec2[];
  movable: MovableSegment[];
}

const STUB = 20;
const HORIZONTAL_LABEL_BIAS = 1.6;
const NORMAL: Record<Side, Vec2> = {
  left: { x: -1, y: 0 },
  right: { x: 1, y: 0 },
  top: { x: 0, y: -1 },
  bottom: { x: 0, y: 1 },
};

const horizontal = (side: Side) => side === "left" || side === "right";
const step = (point: Vec2, side: Side): Vec2 => ({
  x: point.x + NORMAL[side].x * STUB,
  y: point.y + NORMAL[side].y * STUB,
});

export function route(source: Anchor, target: Anchor, offsets: number[] = []): Route {
  const a = step(source.point, source.side);
  const b = step(target.point, target.side);
  const movable: MovableSegment[] = [];
  const middle: Vec2[] = [];

  if (horizontal(source.side) === horizontal(target.side)) {
    const axis = horizontal(source.side) ? "x" : "y";
    const base = axis === "x" ? (a.x + b.x) / 2 : (a.y + b.y) / 2;
    const value = base + (offsets[0] ?? 0);
    if (axis === "x") {
      middle.push({ x: value, y: a.y }, { x: value, y: b.y });
      movable.push({ index: 0, axis: "x", midpoint: { x: value, y: (a.y + b.y) / 2 }, base });
    } else {
      middle.push({ x: a.x, y: value }, { x: b.x, y: value });
      movable.push({ index: 0, axis: "y", midpoint: { x: (a.x + b.x) / 2, y: value }, base });
    }
  } else {
    middle.push(horizontal(source.side) ? { x: b.x, y: a.y } : { x: a.x, y: b.y });
  }

  return { points: [source.point, a, ...middle, b, target.point], movable };
}

const RADIUS = 8;

export function toPath(points: Vec2[]): string {
  if (points.length < 2) return "";
  const parts = [`M ${points[0]!.x} ${points[0]!.y}`];
  for (let i = 1; i < points.length - 1; i += 1) {
    const previous = points[i - 1]!;
    const corner = points[i]!;
    const next = points[i + 1]!;
    const inLength = Math.hypot(corner.x - previous.x, corner.y - previous.y);
    const outLength = Math.hypot(next.x - corner.x, next.y - corner.y);
    const radius = Math.min(RADIUS, inLength / 2, outLength / 2);
    if (radius < 0.5) {
      parts.push(`L ${corner.x} ${corner.y}`);
      continue;
    }
    const from = {
      x: corner.x + ((previous.x - corner.x) / inLength) * radius,
      y: corner.y + ((previous.y - corner.y) / inLength) * radius,
    };
    const to = {
      x: corner.x + ((next.x - corner.x) / outLength) * radius,
      y: corner.y + ((next.y - corner.y) / outLength) * radius,
    };
    parts.push(`L ${from.x} ${from.y}`, `Q ${corner.x} ${corner.y} ${to.x} ${to.y}`);
  }
  const last = points[points.length - 1]!;
  parts.push(`L ${last.x} ${last.y}`);
  return parts.join(" ");
}

export function midpointOf(points: Vec2[]): Vec2 {
  if (points.length < 2) return points[0] ?? { x: 0, y: 0 };
  let best = { horizontal: false, length: -1, a: points[0]!, b: points[1]! };
  for (let i = 0; i < points.length - 1; i += 1) {
    const a = points[i]!;
    const b = points[i + 1]!;
    const horizontal = Math.abs(a.y - b.y) < 0.5;
    const length = Math.hypot(b.x - a.x, b.y - a.y);
    const score = horizontal ? length * HORIZONTAL_LABEL_BIAS : length;
    const bestScore = best.horizontal ? best.length * HORIZONTAL_LABEL_BIAS : best.length;
    if (score > bestScore) best = { horizontal, length, a, b };
  }
  return { x: (best.a.x + best.b.x) / 2, y: (best.a.y + best.b.y) / 2 };
}
