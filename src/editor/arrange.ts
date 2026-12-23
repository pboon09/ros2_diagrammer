import type { DiagramDocument, Vec2 } from "../model/types.js";
import { transaction, useDocumentStore } from "../store/documentStore.js";
import { useUiStore } from "../store/uiStore.js";
import { NODE_CARD_FALLBACK_HEIGHT } from "../canvas/canvasConfig.js";

export type AlignMode = "left" | "center" | "right" | "top" | "middle" | "bottom";
type DistributeAxis = "horizontal" | "vertical";

interface Unit {
  box: { x: number; y: number; width: number; height: number };
  members: string[];
}

function positionOf(doc: DiagramDocument, id: string): Vec2 | null {
  const item = [...doc.nodes, ...doc.devices, ...doc.files, ...doc.annotations].find((e) => e.id === id);
  return item ? item.visual.position : null;
}

function modelSize(doc: DiagramDocument, id: string): { width: number; height: number } {
  const node = doc.nodes.find((n) => n.id === id);
  if (node) return { width: node.visual.width, height: NODE_CARD_FALLBACK_HEIGHT };
  const other = [...doc.devices, ...doc.files, ...doc.annotations].find((e) => e.id === id);
  return other ? other.visual.size : { width: 0, height: 0 };
}

function renderedBox(id: string) {
  const el = document.querySelector<HTMLElement>(`.react-flow__node[data-id="${CSS.escape(id)}"]`);
  if (!el) return null;
  const m = el.style.transform.match(/translate\((-?[\d.]+)px,\s*(-?[\d.]+)px\)/);
  return {
    x: m ? Number(m[1]) : 0,
    y: m ? Number(m[2]) : 0,
    width: el.offsetWidth,
    height: el.offsetHeight,
  };
}

function elementBox(doc: DiagramDocument, id: string) {
  const position = positionOf(doc, id);
  if (!position) return null;
  const size = renderedBox(id) ?? modelSize(doc, id);
  return { x: position.x, y: position.y, width: size.width, height: size.height };
}

function union(boxes: Unit["box"][]): Unit["box"] {
  const left = Math.min(...boxes.map((b) => b.x));
  const top = Math.min(...boxes.map((b) => b.y));
  const right = Math.max(...boxes.map((b) => b.x + b.width));
  const bottom = Math.max(...boxes.map((b) => b.y + b.height));
  return { x: left, y: top, width: right - left, height: bottom - top };
}

function units(doc: DiagramDocument, ids: string[]): Unit[] {
  const ui = useUiStore.getState();
  const free = ids.filter((id) => !ui.isLocked(id));
  const out: Unit[] = [];
  const taken = new Set<string>();

  for (const pkg of doc.packages) {
    if (!free.includes(pkg.id)) continue;
    const members = [
      ...doc.nodes.filter((n) => n.packageId === pkg.id).map((n) => n.id),
      ...doc.files.filter((f) => f.packageId === pkg.id).map((f) => f.id),
    ].filter((id) => !ui.isLocked(id));
    const box = renderedBox(pkg.id);
    if (!box || !members.length) continue;
    members.forEach((id) => taken.add(id));
    out.push({ box, members });
  }

  for (const id of free) {
    if (taken.has(id) || doc.packages.some((p) => p.id === id)) continue;
    const members = ui.membersOf(id).filter((m) => !taken.has(m) && !ui.isLocked(m));
    const boxes = members.map((m) => elementBox(doc, m)).filter((b): b is Unit["box"] => !!b);
    if (!boxes.length) continue;
    members.forEach((m) => taken.add(m));
    out.push({ box: union(boxes), members });
  }
  return out;
}

function apply(doc: DiagramDocument, placed: { unit: Unit; x: number; y: number }[]) {
  const moves: { id: string; position: Vec2 }[] = [];
  for (const { unit, x, y } of placed) {
    const dx = Math.round(x - unit.box.x);
    const dy = Math.round(y - unit.box.y);
    if (!dx && !dy) continue;
    for (const id of unit.members) {
      const p = positionOf(doc, id);
      if (p) moves.push({ id, position: { x: p.x + dx, y: p.y + dy } });
    }
  }
  if (moves.length) transaction(() => useDocumentStore.getState().moveElements(moves));
}

export function alignElements(ids: string[], mode: AlignMode) {
  const doc = useDocumentStore.getState().doc;
  const items = units(doc, ids);
  if (items.length < 2) return;
  const all = union(items.map((u) => u.box));
  const right = all.x + all.width;
  const bottom = all.y + all.height;

  apply(
    doc,
    items.map((unit) => {
      const { x, y, width, height } = unit.box;
      switch (mode) {
        case "left":
          return { unit, x: all.x, y };
        case "right":
          return { unit, x: right - width, y };
        case "center":
          return { unit, x: all.x + all.width / 2 - width / 2, y };
        case "top":
          return { unit, x, y: all.y };
        case "bottom":
          return { unit, x, y: bottom - height };
        case "middle":
          return { unit, x, y: all.y + all.height / 2 - height / 2 };
      }
    }),
  );
}

export function distributeElements(ids: string[], axis: DistributeAxis) {
  const doc = useDocumentStore.getState().doc;
  const items = units(doc, ids);
  if (items.length < 3) return;

  const horizontal = axis === "horizontal";
  const start = (u: Unit) => (horizontal ? u.box.x : u.box.y);
  const length = (u: Unit) => (horizontal ? u.box.width : u.box.height);
  const sorted = [...items].sort((a, b) => start(a) - start(b));
  const first = sorted[0]!;
  const last = sorted[sorted.length - 1]!;
  const span = start(last) + length(last) - start(first);
  const used = sorted.reduce((sum, u) => sum + length(u), 0);
  const gap = (span - used) / (sorted.length - 1);

  let cursor = start(first);
  apply(
    doc,
    sorted.map((unit) => {
      const at = cursor;
      cursor += length(unit) + gap;
      return horizontal ? { unit, x: at, y: unit.box.y } : { unit, x: unit.box.x, y: at };
    }),
  );
}
