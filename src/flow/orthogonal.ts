import type { HandleSide, Vec2 } from "../model/types.js";

export type Side = Exclude<HandleSide, "auto">;

export interface Anchor {
  point: Vec2;
  side: Side;
}

export interface MovableSegment {
  /** Index into `offsets`, which is what the store keeps. */
  index: number;
  /** A vertical segment moves along x; a horizontal one along y. */
  axis: "x" | "y";
  midpoint: Vec2;
  /** Where this segment sits with no adjustment, so a drag can store a delta. */
  base: number;
}

export interface Route {
  points: Vec2[];
  movable: MovableSegment[];
}

/** How far the line runs straight out of an anchor before it may turn. */
const STUB = 20;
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

/**
 * An orthogonal route as a short list of corners. Offsets are deltas from the
 * default position of each movable segment, so moving either element carries
 * the user's adjustment with it instead of discarding it.
 */
export function route(source: Anchor, target: Anchor, offsets: number[] = []): Route {
  const a = step(source.point, source.side);
  const b = step(target.point, target.side);
  const movable: MovableSegment[] = [];
  const middle: Vec2[] = [];

  if (horizontal(source.side) === horizontal(target.side)) {
    // Facing the same way: one crossing segment between the two stubs, and
    // that segment is what the user drags.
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
    // An elbow: both of its segments touch a stub, so neither may move.
    middle.push(horizontal(source.side) ? { x: b.x, y: a.y } : { x: a.x, y: b.y });
  }

  return { points: [source.point, a, ...middle, b, target.point], movable };
}

/** Corner radius, shrunk when a segment is too short to carry a full arc. */
const RADIUS = 8;

/** The polyline as an SVG path, with rounded corners so it reads as drawn. */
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

/** The label sits on the middle of the drawn chain. */
export function midpointOf(points: Vec2[]): Vec2 {
  const index = Math.max(0, Math.floor((points.length - 1) / 2));
  const a = points[index]!;
  const b = points[Math.min(index + 1, points.length - 1)]!;
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
}
