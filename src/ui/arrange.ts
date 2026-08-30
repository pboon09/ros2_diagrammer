import type { DiagramDocument, Vec2 } from "../model/types.js";
import { transaction, useDocumentStore } from "../store/documentStore.js";

export type AlignMode = "left" | "center" | "right" | "top" | "middle" | "bottom";
export type DistributeAxis = "horizontal" | "vertical";

interface Placed {
  id: string;
  position: Vec2;
  size: { width: number; height: number };
}

/** A node card's height is content-driven, so its box is approximated by its width. */
function boxes(doc: DiagramDocument, ids: string[]): Placed[] {
  const set = new Set(ids);
  const out: Placed[] = [];
  for (const p of doc.packages) if (set.has(p.id)) out.push({ id: p.id, position: p.visual.position, size: p.visual.size });
  for (const n of doc.nodes) {
    if (!set.has(n.id)) continue;
    const rows = doc.endpoints.filter((e) => e.nodeId === n.id).length;
    out.push({
      id: n.id,
      position: n.visual.position,
      size: { width: n.visual.width, height: 46 + rows * 22 },
    });
  }
  for (const d of doc.devices) if (set.has(d.id)) out.push({ id: d.id, position: d.visual.position, size: d.visual.size });
  for (const f of doc.files) if (set.has(f.id)) out.push({ id: f.id, position: f.visual.position, size: f.visual.size });
  for (const a of doc.annotations) if (set.has(a.id)) out.push({ id: a.id, position: a.visual.position, size: a.visual.size });
  return out;
}

export function alignElements(ids: string[], mode: AlignMode) {
  const store = useDocumentStore.getState();
  const items = boxes(store.doc, ids);
  if (items.length < 2) return;

  const left = Math.min(...items.map((i) => i.position.x));
  const right = Math.max(...items.map((i) => i.position.x + i.size.width));
  const top = Math.min(...items.map((i) => i.position.y));
  const bottom = Math.max(...items.map((i) => i.position.y + i.size.height));

  const moves = items.map((item) => {
    const { x, y } = item.position;
    switch (mode) {
      case "left":
        return { id: item.id, position: { x: left, y } };
      case "right":
        return { id: item.id, position: { x: right - item.size.width, y } };
      case "center":
        return { id: item.id, position: { x: Math.round((left + right) / 2 - item.size.width / 2), y } };
      case "top":
        return { id: item.id, position: { x, y: top } };
      case "bottom":
        return { id: item.id, position: { x, y: bottom - item.size.height } };
      case "middle":
        return { id: item.id, position: { x, y: Math.round((top + bottom) / 2 - item.size.height / 2) } };
    }
  });
  transaction(() => store.moveElements(moves));
}

/** Equal gaps between the outermost two, which stay where they are. */
export function distributeElements(ids: string[], axis: DistributeAxis) {
  const store = useDocumentStore.getState();
  const items = boxes(store.doc, ids);
  if (items.length < 3) return;

  const horizontal = axis === "horizontal";
  const sorted = [...items].sort((a, b) =>
    horizontal ? a.position.x - b.position.x : a.position.y - b.position.y,
  );
  const first = sorted[0]!;
  const last = sorted[sorted.length - 1]!;
  const span = horizontal
    ? last.position.x + last.size.width - first.position.x
    : last.position.y + last.size.height - first.position.y;
  const used = sorted.reduce((sum, i) => sum + (horizontal ? i.size.width : i.size.height), 0);
  const gap = (span - used) / (sorted.length - 1);

  let cursor = horizontal ? first.position.x : first.position.y;
  const moves = sorted.map((item) => {
    const position = horizontal
      ? { x: Math.round(cursor), y: item.position.y }
      : { x: item.position.x, y: Math.round(cursor) };
    cursor += (horizontal ? item.size.width : item.size.height) + gap;
    return { id: item.id, position };
  });
  transaction(() => store.moveElements(moves));
}
