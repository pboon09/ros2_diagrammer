import { Position } from "@xyflow/react";
import type { HandleSide, Vec2 } from "../model/types.js";

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/**
 * Handles are registered under one letter per side. Storing the readable name
 * and rendering the letter is what silently dropped every physical edge: an
 * edge asking for "right-out" matches no handle, so React Flow discards it.
 */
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

/** The point on `side`, `offset` of the way along it, and which way it faces. */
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

/**
 * Which side a point is nearest, and how far along it — used when an endpoint
 * is dragged around the element rather than along one edge of it.
 */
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

/**
 * Row centres on a node card, as offsets down its left or right side, so a
 * dragged endpoint clicks onto the row a reader would expect it to point at.
 */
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

/** Within 6px of a row centre, take the row centre. */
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
