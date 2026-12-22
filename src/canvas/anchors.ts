import { Position } from "@xyflow/react";
import type { HandleSide, Vec2 } from "../model/types.js";

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export const SIDE_LETTER: Record<Exclude<HandleSide, "auto">, string> = {
  left: "l",
  right: "r",
  top: "t",
  bottom: "b",
};

export const sideFromHandleId = (
  handleId: string | null | undefined,
): Exclude<HandleSide, "auto"> | undefined => {
  const match = /^([lrtb])-(in|out)$/.exec(handleId ?? "");
  if (!match) return undefined;
  return ({ l: "left", r: "right", t: "top", b: "bottom" } as const)[
    match[1] as "l" | "r" | "t" | "b"
  ];
};

const SIDE_POSITION: Record<Exclude<HandleSide, "auto">, Position> = {
  left: Position.Left,
  right: Position.Right,
  top: Position.Top,
  bottom: Position.Bottom,
};

export function facingSides(
  a: Rect,
  b: Rect,
  previous?: "h" | "v",
): [Exclude<HandleSide, "auto">, Exclude<HandleSide, "auto">] {
  const gapX = Math.max(b.x - (a.x + a.width), a.x - (b.x + b.width));
  const gapY = Math.max(b.y - (a.y + a.height), a.y - (b.y + b.height));
  const keep = (previous === "h" && gapX > 0) || (previous === "v" && gapY > 0);
  if (keep ? previous === "h" : gapX >= gapY) {
    return b.x + b.width / 2 >= a.x + a.width / 2 ? ["right", "left"] : ["left", "right"];
  }
  return b.y + b.height / 2 >= a.y + a.height / 2 ? ["bottom", "top"] : ["top", "bottom"];
}

export function anchorPoint(
  rect: Rect,
  side: Exclude<HandleSide, "auto">,
  offset: number,
): { point: Vec2; position: Position } {
  const t = Math.min(1, Math.max(0, offset));
  const point =
    side === "left"
      ? { x: rect.x, y: rect.y + rect.height * t }
      : side === "right"
        ? { x: rect.x + rect.width, y: rect.y + rect.height * t }
        : side === "top"
          ? { x: rect.x + rect.width * t, y: rect.y }
          : { x: rect.x + rect.width * t, y: rect.y + rect.height };
  return { point, position: SIDE_POSITION[side] };
}

export function nearestAnchor(
  rect: Rect,
  at: Vec2,
): { side: Exclude<HandleSide, "auto">; offset: number } {
  const distances: [Exclude<HandleSide, "auto">, number, number][] = [
    ["left", Math.abs(at.x - rect.x), (at.y - rect.y) / Math.max(1, rect.height)],
    ["right", Math.abs(at.x - (rect.x + rect.width)), (at.y - rect.y) / Math.max(1, rect.height)],
    ["top", Math.abs(at.y - rect.y), (at.x - rect.x) / Math.max(1, rect.width)],
    ["bottom", Math.abs(at.y - (rect.y + rect.height)), (at.x - rect.x) / Math.max(1, rect.width)],
  ];
  distances.sort((a, b) => a[1] - b[1]);
  const [side, , offset] = distances[0]!;
  return { side, offset: Math.min(1, Math.max(0, offset)) };
}

export function rowSnapOffsets(elementId: string): number[] {
  const node = document.querySelector<HTMLElement>(`[data-id="${elementId}"]`);
  const card = node?.querySelector<HTMLElement>(".node-card");
  if (!node || !card) return [];
  const cardRect = card.getBoundingClientRect();
  if (cardRect.height === 0) return [];
  return Array.from(node.querySelectorAll<HTMLElement>(".endpoint-row")).map((row) => {
    const rect = row.getBoundingClientRect();
    return (rect.top + rect.height / 2 - cardRect.top) / cardRect.height;
  });
}

export function snapOffset(offset: number, snaps: number[], height: number): number {
  const tolerance = height > 0 ? 6 / height : 0;
  let best = offset;
  let bestDistance = tolerance;
  for (const snap of snaps) {
    const distance = Math.abs(snap - offset);
    if (distance < bestDistance) {
      bestDistance = distance;
      best = snap;
    }
  }
  return best;
}
