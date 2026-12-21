import { ROUTE, type Point } from "./world.ts";

export interface Pose {
  x: number;
  y: number;
  heading: number;
}

const legs = ROUTE.slice(0, -1).map((a, i) => {
  const b = ROUTE[i + 1]!;
  return { a, b, length: Math.hypot(b.x - a.x, b.y - a.y) };
});

export const ROUTE_LENGTH = legs.reduce((sum, leg) => sum + leg.length, 0);

export function pointAt(distance: number): { point: Point; leg: number } {
  const cycle = ROUTE_LENGTH * 2;
  let d = ((distance % cycle) + cycle) % cycle;
  const reverse = d > ROUTE_LENGTH;
  if (reverse) d = cycle - d;
  for (let i = 0; i < legs.length; i += 1) {
    const leg = legs[i]!;
    if (d <= leg.length || i === legs.length - 1) {
      const t = Math.min(1, d / leg.length);
      return {
        point: { x: leg.a.x + (leg.b.x - leg.a.x) * t, y: leg.a.y + (leg.b.y - leg.a.y) * t },
        leg: i,
      };
    }
    d -= leg.length;
  }
  return { point: ROUTE[0]!, leg: 0 };
}

export function poseAt(distance: number, previous: Pose | null): Pose {
  const { point } = pointAt(distance);
  const ahead = pointAt(distance + 14).point;
  const target = Math.atan2(ahead.y - point.y, ahead.x - point.x);
  if (!previous) return { ...point, heading: target };
  let delta = target - previous.heading;
  while (delta > Math.PI) delta -= Math.PI * 2;
  while (delta < -Math.PI) delta += Math.PI * 2;
  return { ...point, heading: previous.heading + delta * 0.18 };
}

export function plannedPath(distance: number, span: number, step = 8): Point[] {
  const points: Point[] = [];
  for (let s = 0; s <= span; s += step) points.push(pointAt(distance + s).point);
  return points;
}
