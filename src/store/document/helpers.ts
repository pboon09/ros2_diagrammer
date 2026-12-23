import type { DiagramDocument, Vec2 } from "../../model/types.js";
import { APP_VERSION } from "../emptyDocument.js";

export const trackedKeys = ["doc"] as const;
export const ACCENT_COLOR = "#FD5E02";

export const touch = (doc: DiagramDocument): DiagramDocument => ({
  ...doc,
  document: { ...doc.document, updatedAt: new Date().toISOString(), appVersion: APP_VERSION },
});

const round = (p: Vec2): Vec2 => ({ x: Math.round(p.x), y: Math.round(p.y) });

export const patchVisual = <T extends { visual: { position: Vec2; end?: Vec2 } }>(
  item: T,
  position: Vec2,
): T => {
  const next = round(position);
  const end = item.visual.end
    ? {
        x: item.visual.end.x + (next.x - item.visual.position.x),
        y: item.visual.end.y + (next.y - item.visual.position.y),
      }
    : undefined;
  return {
    ...item,
    visual: { ...item.visual, position: next, ...(end ? { end } : {}) },
  };
};
