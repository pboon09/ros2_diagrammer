import { ROLE_ORDER } from "../../canvas/roles.js";
import type { DiagramDocument } from "../../model/types.js";
import { boxOf, keeper, live } from "./geometry.js";
import type { Box } from "./geometry.js";
import { CARD_HEADER, ROW, SECTION_HEAD, SECTION_TAIL } from "./shared.js";

export function contentBounds(
  doc: DiagramDocument,
  options: { padding: number; selectionOnly: boolean; selection: string[] },
): { x: number; y: number; width: number; height: number } | null {
  const keep = keeper(doc, options);
  const geo = live();
  const boxes: Box[] = [];
  if (geo) {
    for (const el of Array.from(document.querySelectorAll<HTMLElement>(".react-flow__node[data-id]"))) {
      if (keep(el.dataset.id!)) boxes.push(boxOf(el, geo));
    }
    for (const g of Array.from(document.querySelectorAll<SVGGElement>("[data-export-edge]"))) {
      if (!keep(g.dataset.source!) || !keep(g.dataset.target!)) continue;
      const path = g.parentElement?.querySelector<SVGPathElement>("path.react-flow__edge-path");
      if (path) {
        const bb = path.getBBox();
        boxes.push({ x: bb.x, y: bb.y, w: bb.width, h: bb.height });
      }
    }
  } else {
    for (const b of fallbackBoxes(doc, keep)) boxes.push(b);
  }
  if (boxes.length === 0) return null;
  const minX = Math.min(...boxes.map((b) => b.x)) - options.padding;
  const minY = Math.min(...boxes.map((b) => b.y)) - options.padding;
  const maxX = Math.max(...boxes.map((b) => b.x + b.w)) + options.padding;
  const maxY = Math.max(...boxes.map((b) => b.y + b.h)) + options.padding;
  return { x: Math.floor(minX), y: Math.floor(minY), width: Math.ceil(maxX - minX), height: Math.ceil(maxY - minY) };
}

export function cardHeight(doc: DiagramDocument, nodeId: string) {
  const endpoints = doc.endpoints.filter((e) => e.nodeId === nodeId);
  let height = CARD_HEADER;
  for (const role of ROLE_ORDER) {
    const rows = endpoints.filter((e) => e.role === role).length;
    if (rows) height += SECTION_HEAD + rows * ROW + SECTION_TAIL;
  }
  return height;
}

function fallbackBoxes(doc: DiagramDocument, keep: (id: string) => boolean): Box[] {
  const boxes: Box[] = [];
  for (const a of doc.annotations) if (keep(a.id)) boxes.push({ x: a.visual.position.x, y: a.visual.position.y, w: a.visual.size.width, h: a.visual.size.height });
  for (const d of doc.devices) if (keep(d.id)) boxes.push({ x: d.visual.position.x, y: d.visual.position.y, w: d.visual.size.width, h: d.visual.size.height });
  for (const f of doc.files) if (keep(f.id)) boxes.push({ x: f.visual.position.x, y: f.visual.position.y, w: f.visual.size.width, h: f.visual.size.height });
  for (const n of doc.nodes) if (keep(n.id)) boxes.push({ x: n.visual.position.x, y: n.visual.position.y, w: n.visual.width, h: cardHeight(doc, n.id) });
  return boxes;
}
