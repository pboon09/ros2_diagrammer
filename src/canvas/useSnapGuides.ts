import { useCallback, useRef, useState, type MutableRefObject } from "react";
import type { Edge, Node, NodeChange } from "@xyflow/react";
import type { Vec2 } from "../model/types.js";
import { useUiStore } from "../store/uiStore.js";

const SNAP_PX = 8;

type Box = { x: number; y: number; w: number; h: number };
type Guide = { axis: "x" | "y"; at: number; from: number; to: number };

interface DragSnap {
  id: string;
  start: Vec2;
  size: { w: number; h: number };
  lines: { moving: Vec2; fixed: Vec2 }[];
  others: Box[];
}

function pathEnds(edgeId: string): [Vec2, Vec2] | null {
  const path = document
    .querySelector(`.react-flow__edge[data-id="${CSS.escape(edgeId)}"] .react-flow__edge-path`)
    ?.getAttribute("d");
  const n = path?.match(/-?\d+(?:\.\d+)?/g)?.map(Number);
  if (!n || n.length < 4) return null;
  return [
    { x: n[0]!, y: n[1]! },
    { x: n[n.length - 2]!, y: n[n.length - 1]! },
  ];
}

function boxOf(node: Node): Box {
  return {
    x: node.position.x,
    y: node.position.y,
    w: node.measured?.width ?? node.width ?? 0,
    h: node.measured?.height ?? node.height ?? 0,
  };
}

export function useSnapGuides(
  nodesRef: MutableRefObject<Node[]>,
  edgesRef: MutableRefObject<Edge[]>,
  zoomRef: MutableRefObject<number>,
) {
  const drag = useRef<DragSnap | null>(null);
  const [guides, setGuides] = useState<Guide[]>([]);

  const startSnap = useCallback(
    (node: Node, dragged: Node[]) => {
      drag.current = null;
      if (node.type === "packageFrame") return;
      if (useUiStore.getState().membersOf(node.id).some((id) => id !== node.id)) return;
      const ids = new Set(dragged.map((n) => n.id));
      ids.add(node.id);
      const lines: DragSnap["lines"] = [];
      for (const edge of edgesRef.current) {
        const fromMe = edge.source === node.id;
        const toMe = edge.target === node.id;
        if (fromMe === toMe || ids.has(fromMe ? edge.target : edge.source)) continue;
        const ends = pathEnds(edge.id);
        if (!ends) continue;
        lines.push(fromMe ? { moving: ends[0], fixed: ends[1] } : { moving: ends[1], fixed: ends[0] });
      }
      const box = boxOf(node);
      drag.current = {
        id: node.id,
        start: { ...node.position },
        size: { w: box.w, h: box.h },
        lines,
        others: nodesRef.current
          .filter((n) => !ids.has(n.id) && n.type !== "packageFrame" && !n.hidden)
          .map(boxOf),
      };
    },
    [nodesRef, edgesRef],
  );

  const snapChanges = useCallback(
    (changes: NodeChange[]): NodeChange[] => {
      const d = drag.current;
      if (!d) return changes;
      const lead = changes.find(
        (c): c is Extract<NodeChange, { type: "position" }> =>
          c.type === "position" && c.id === d.id && !!c.dragging && !!c.position,
      );
      if (!lead?.position) return changes;
      const limit = SNAP_PX / zoomRef.current;
      const pos = lead.position;
      let best: Record<"x" | "y", { diff: number; guide: Guide | null } | null> = { x: null, y: null };
      const offer = (axis: "x" | "y", diff: number, guide: Guide | null) => {
        const current = best[axis];
        if (Math.abs(diff) <= limit && (!current || Math.abs(diff) < Math.abs(current.diff))) {
          best = { ...best, [axis]: { diff, guide } };
        }
      };

      for (const line of d.lines) {
        const mx = line.moving.x + pos.x - d.start.x;
        const my = line.moving.y + pos.y - d.start.y;
        const dx = line.fixed.x - mx;
        const dy = line.fixed.y - my;
        if (Math.abs(dx) > Math.abs(dy)) offer("y", dy, null);
        else offer("x", dx, null);
      }
      const lineLocked = { x: !!best.x, y: !!best.y };

      const me = { x: pos.x, y: pos.y, w: d.size.w, h: d.size.h };
      for (const o of d.others) {
        if (!lineLocked.x) for (const a of [me.x, me.x + me.w / 2, me.x + me.w]) {
          for (const b of [o.x, o.x + o.w / 2, o.x + o.w]) {
            offer("x", b - a, {
              axis: "x",
              at: b,
              from: Math.min(me.y, o.y),
              to: Math.max(me.y + me.h, o.y + o.h),
            });
          }
        }
        if (!lineLocked.y) for (const a of [me.y, me.y + me.h / 2, me.y + me.h]) {
          for (const b of [o.y, o.y + o.h / 2, o.y + o.h]) {
            offer("y", b - a, {
              axis: "y",
              at: b,
              from: Math.min(me.x, o.x),
              to: Math.max(me.x + me.w, o.x + o.w),
            });
          }
        }
      }

      const shift = { x: best.x?.diff ?? 0, y: best.y?.diff ?? 0 };
      const next = [best.x?.guide, best.y?.guide].filter((g): g is Guide => !!g);
      setGuides((prev) =>
        prev.length === next.length && prev.every((g, i) => JSON.stringify(g) === JSON.stringify(next[i]))
          ? prev
          : next,
      );
      if (!shift.x && !shift.y) return changes;
      return changes.map((c) =>
        c.type === "position" && c.dragging && c.position
          ? { ...c, position: { x: c.position.x + shift.x, y: c.position.y + shift.y } }
          : c,
      );
    },
    [zoomRef],
  );

  const stopSnap = useCallback(() => {
    drag.current = null;
    setGuides([]);
  }, []);

  return { guides, startSnap, snapChanges, stopSnap };
}
