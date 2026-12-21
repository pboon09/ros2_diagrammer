import type { DiagramDocument } from "../../model/types.js";

export type Box = { x: number; y: number; w: number; h: number };

export interface Live {
  toFlow: (sx: number, sy: number) => { x: number; y: number };
  zoom: number;
  node: (id: string) => HTMLElement | null;
}

export function live(): Live | null {
  const viewport = document.querySelector<HTMLElement>(".react-flow__viewport");
  const pane = viewport?.parentElement;
  if (!viewport || !pane) return null;
  const m = new DOMMatrix(getComputedStyle(viewport).transform);
  const origin = pane.getBoundingClientRect();
  const zoom = m.a || 1;
  return {
    zoom,
    toFlow: (sx, sy) => ({ x: (sx - origin.left - m.e) / zoom, y: (sy - origin.top - m.f) / zoom }),
    node: (id) => document.querySelector<HTMLElement>(`.react-flow__node[data-id="${CSS.escape(id)}"]`),
  };
}

export function boxOf(el: Element, geo: Live): Box {
  const r = el.getBoundingClientRect();
  const p = geo.toFlow(r.left, r.top);
  return { x: p.x, y: p.y, w: r.width / geo.zoom, h: r.height / geo.zoom };
}

export const round = (n: number) => Math.round(n * 100) / 100;

export const keeper = (doc: DiagramDocument, options: { selectionOnly: boolean; selection: string[] }) => {
  const kept = new Set(options.selection);
  return (id: string) => {
    if (!options.selectionOnly) return true;
    if (kept.has(id)) return true;
    return doc.packages.some((p) => p.id === id) && doc.nodes.some((n) => n.packageId === id && kept.has(n.id));
  };
};
