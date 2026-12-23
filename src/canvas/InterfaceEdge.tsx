import { memo, useState } from "react";
import {
  BaseEdge,
  EdgeLabelRenderer,
  useReactFlow,
  useStore,
  type EdgeProps,
  type ReactFlowState,
} from "@xyflow/react";
import type { LineLayout, Vec2 } from "../model/types.js";
import { useDocumentStore } from "../store/documentStore.js";
import { useUiStore } from "../store/uiStore.js";
import { midpointOf, toPath } from "./orthogonal.js";
import { compress, routeLinks, type Box, type Link, type LinkEnd, type Routing } from "./interfaceRouter.js";
import { useRowOffsets } from "./rowOffsets.js";
import { trackPointer } from "./usePaneInteractions.js";

type PieceEnd = { kind: "row"; endpointId: string; nodeId: string } | { kind: "junction"; id: string };

export interface InterfaceEdgeData extends Record<string, unknown> {
  from: PieceEnd;
  to: PieceEnd;
  net: string;
  color: string;
  label: string | null;
  title: string;
  dot: boolean;
  focus: { endpointId: string; nodeId: string };
}

const OBSTACLE_TYPES = new Set(["rosNode", "device", "file"]);
const HEADER_FALLBACK = 24;
const STUB = 18;
const MIN_END_HANDLE_LENGTH = 28;
const MIN_MID_HANDLE_LENGTH = 12;
const FLIP_BUTTON_OFFSET = 14;
const EMPTY_LAYOUT: LineLayout = { sides: {}, routes: {} };

const lastSides = new Map<string, "left" | "right">();

function shiftRoute(route: Vec2[], delta: Vec2): Vec2[] {
  const n = route.length;
  const weight = (i: number) => (i + 1) / (n + 1);
  const shifted = route.map((p) => ({ ...p }));
  for (const axis of ["x", "y"] as const) {
    let i = 0;
    while (i < n) {
      let j = i;
      while (j + 1 < n && Math.abs(route[j + 1]![axis] - route[i]![axis]) < 0.5) j += 1;
      const w = (weight(i) + weight(j)) / 2;
      for (let k = i; k <= j; k += 1) shifted[k]![axis] = route[k]![axis] + w * delta[axis];
      i = j + 1;
    }
  }
  return shifted;
}

const crosses = (box: Box | undefined, x: number) => !!box && x > box.x && x < box.x + box.w;

let cache: {
  nodes: unknown;
  edges: unknown;
  version: number;
  layout: LineLayout;
  routing: Routing;
} | null = null;

function compute(
  state: ReactFlowState,
  version: number,
  byNode: Record<string, Record<string, number>>,
  layout: LineLayout,
): Routing {
  if (
    cache &&
    cache.nodes === state.nodes &&
    cache.edges === state.edges &&
    cache.version === version &&
    cache.layout === layout
  ) {
    return cache.routing;
  }
  const boxes = new Map<string, Box>();
  for (const node of state.nodeLookup.values()) {
    if (!OBSTACLE_TYPES.has(node.type ?? "") || node.hidden) continue;
    const width = node.measured?.width ?? node.width ?? 0;
    const height = node.measured?.height ?? node.height ?? 0;
    if (!width || !height) continue;
    const p = node.internals.positionAbsolute;
    boxes.set(node.id, { x: p.x, y: p.y, w: width, h: height });
  }
  const endOf = (end: PieceEnd): LinkEnd | null => {
    if (end.kind === "junction") return end;
    const box = boxes.get(end.nodeId);
    if (!box) return null;
    const offset = byNode[end.nodeId]?.[end.endpointId];
    const side = layout.sides[end.endpointId];
    return {
      kind: "row",
      node: end.nodeId,
      y: box.y + (offset ?? Math.min(box.h / 2, HEADER_FALLBACK)),
      ...(side ? { side } : {}),
    };
  };
  const links: Link[] = [];
  for (const edge of state.edges) {
    if (edge.type !== "iface" || edge.hidden) continue;
    const data = edge.data as InterfaceEdgeData;
    const source = endOf(data.from);
    const target = endOf(data.to);
    if (!source || !target) continue;
    const stored = layout.routes[edge.id];
    const anchorEnd = source.kind === "row" ? source : target.kind === "row" ? target : null;
    const anchorBox = anchorEnd && anchorEnd.kind === "row" ? boxes.get(anchorEnd.node) : undefined;
    const otherEnd = anchorEnd === source ? target : source;
    const otherBox = otherEnd.kind === "row" ? boxes.get(otherEnd.node) : undefined;
    const savedEnd = layout.routeEnds?.[edge.id];
    let route = stored && anchorBox ? stored.map((p) => ({ x: p.x + anchorBox.x, y: p.y + anchorBox.y })) : undefined;
    if (route && anchorBox && otherBox && savedEnd) {
      route = shiftRoute(route, {
        x: otherBox.x - anchorBox.x - savedEnd.x,
        y: otherBox.y - anchorBox.y - savedEnd.y,
      });
    }
    if (
      route?.length &&
      ((source.kind === "row" && crosses(boxes.get(source.node), route[0]!.x)) ||
        (target.kind === "row" && crosses(boxes.get(target.node), route[route.length - 1]!.x)))
    ) {
      route = undefined;
    }
    if (!route) {
      for (const [end, other] of [
        [source, target],
        [target, source],
      ] as const) {
        if (end.kind !== "row" || end.side || other.kind !== "row") continue;
        const box = boxes.get(end.node)!;
        const far = boxes.get(other.node)!;
        const previous = lastSides.get(`${edge.id}|${end.node}`);
        const prefer = far.x >= box.x + box.w ? "right" : far.x + far.w <= box.x ? "left" : previous;
        if (prefer) end.prefer = prefer;
      }
    }
    links.push({ id: edge.id, net: data.net, source, target, ...(route ? { route } : {}) });
  }
  const routing = routeLinks(boxes, links);
  for (const link of links) {
    const points = routing.links.get(link.id)?.points;
    if (!points || points.length < 2) continue;
    for (const [end, at] of [
      [link.source, points[0]!],
      [link.target, points[points.length - 1]!],
    ] as const) {
      if (end.kind !== "row") continue;
      const box = boxes.get(end.node)!;
      lastSides.set(`${link.id}|${end.node}`, at.x > box.x + box.w / 2 ? "right" : "left");
    }
  }
  cache = { nodes: state.nodes, edges: state.edges, version, layout, routing };
  return routing;
}

function useRouting(): Routing {
  const version = useRowOffsets((s) => s.version);
  const byNode = useRowOffsets((s) => s.byNode);
  const layout = useDocumentStore((s) => s.doc.lineLayout) ?? EMPTY_LAYOUT;
  return useStore((state) => compute(state, version, byNode, layout));
}

function setLayout(change: (layout: LineLayout) => LineLayout) {
  useDocumentStore.getState().updateLineLayout(change);
}

function InterfaceEdgeImpl(props: EdgeProps) {
  const data = props.data as InterfaceEdgeData;
  const routing = useRouting();
  const routed = routing.links.get(props.id);
  const junction = data.dot && data.to.kind === "junction" ? routing.junctions.get(data.to.id) : undefined;
  const selected = useUiStore((s) => s.selectedLine === props.id);
  const { screenToFlowPosition, getInternalNode } = useReactFlow();
  const [drag, setDrag] = useState<{ index: number; axis: "x" | "y"; value: number } | null>(null);

  const base = routed?.points ?? [
    { x: props.sourceX, y: props.sourceY },
    { x: props.targetX, y: props.targetY },
  ];
  const anchor = routed?.anchor ?? null;
  const lastSegment = base.length - 2;
  const fromRow = data.from.kind === "row";
  const toRow = data.to.kind === "row";
  const stub = (a: Vec2, b: Vec2) => Math.sign(b.x - a.x || 1) * Math.min(STUB, Math.abs(b.x - a.x) / 2 || STUB);
  const moved = (from: Vec2[], d: { index: number; axis: "x" | "y"; value: number }): Vec2[] => {
    const last = from.length - 2;
    const headEnd = d.index === 0 && fromRow;
    const tailEnd = d.index === last && toRow;
    if (!headEnd && !tailEnd) {
      return from.map((p, i) => (i === d.index || i === d.index + 1 ? { ...p, [d.axis]: d.value } : p));
    }
    const a = from[d.index]!;
    const b = from[d.index + 1]!;
    const head = headEnd ? [a, { x: a.x + stub(a, b), y: a.y }, { x: a.x + stub(a, b), y: d.value }] : [{ ...a, y: d.value }];
    const tail = tailEnd ? [{ x: b.x + stub(b, a), y: d.value }, { x: b.x + stub(b, a), y: b.y }, b] : [{ ...b, y: d.value }];
    return compress([...from.slice(0, d.index), ...head, ...tail, ...from.slice(d.index + 2)]);
  };
  const points = drag ? moved(base, drag) : base;
  const segments: { index: number; axis: "x" | "y"; mid: Vec2 }[] = [];
  if (!drag) {
    for (let k = 0; k <= lastSegment; k += 1) {
      const a = base[k]!;
      const b = base[k + 1]!;
      const atEnd = k === 0 || k === lastSegment;
      const horizontal = Math.abs(a.y - b.y) < 0.5;
      if ((k === 0 && !fromRow) || (k === lastSegment && !toRow)) continue;
      if (atEnd && !horizontal) continue;
      if (Math.abs(a.x - b.x) + Math.abs(a.y - b.y) < (atEnd ? MIN_END_HANDLE_LENGTH : MIN_MID_HANDLE_LENGTH)) continue;
      segments.push({ index: k, axis: horizontal ? "y" : "x", mid: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 } });
    }
  }
  const path = toPath(points);
  const label = data.label ? midpointOf(points) : null;

  const select = () => {
    const ui = useUiStore.getState();
    useDocumentStore.getState().setSelection([data.focus.nodeId]);
    ui.setSelectedLine(props.id);
    if (ui.highlightEnabled) ui.setFocus({ kind: "endpoint", id: data.focus.endpointId });
  };

  const reset = () =>
    setLayout((layout) => {
      const { [props.id]: _route, ...routes } = layout.routes;
      const { [props.id]: _end, ...routeEnds } = layout.routeEnds ?? {};
      const sides = { ...layout.sides };
      for (const end of [data.from, data.to]) if (end.kind === "row") delete sides[end.endpointId];
      return { sides, routes, routeEnds };
    });

  const startDrag = (event: React.PointerEvent, index: number, axis: "x" | "y") => {
    if (!anchor) return;
    event.stopPropagation();
    event.preventDefault();
    const valueAt = (e: PointerEvent) => {
      const at = screenToFlowPosition({ x: e.clientX, y: e.clientY });
      return Math.round(axis === "x" ? at.x : at.y);
    };
    const move = (e: PointerEvent) => setDrag({ index, axis, value: valueAt(e) });
    const up = (e: PointerEvent) => {
      const next = moved(base, { index, axis, value: valueAt(e) });
      setDrag(null);
      const route = next.slice(1, -1).map((p) => ({ x: p.x - anchor.x, y: p.y - anchor.y }));
      const otherEnd = data.from.kind === "row" ? data.to : data.from;
      const other = otherEnd.kind === "row" ? getInternalNode(otherEnd.nodeId)?.internals.positionAbsolute : undefined;
      setLayout((layout) => {
        const { [props.id]: _end, ...routeEnds } = layout.routeEnds ?? {};
        return {
          ...layout,
          routes: { ...layout.routes, [props.id]: route },
          routeEnds: other ? { ...routeEnds, [props.id]: { x: other.x - anchor.x, y: other.y - anchor.y } } : routeEnds,
        };
      });
    };
    trackPointer(move, up);
  };

  const flipSide = (end: PieceEnd, at: Vec2, next: Vec2) => {
    if (end.kind !== "row") return;
    const leavesRight = next.x > at.x;
    setLayout((layout) => {
      const { [props.id]: _route, ...routes } = layout.routes;
      const { [props.id]: _end, ...routeEnds } = layout.routeEnds ?? {};
      return { routes, routeEnds, sides: { ...layout.sides, [end.endpointId]: leavesRight ? "left" : "right" } };
    });
  };

  const ends: { end: PieceEnd; at: Vec2; next: Vec2 }[] = [];
  if (points.length >= 2) {
    ends.push({ end: data.from, at: points[0]!, next: points[1]! });
    ends.push({ end: data.to, at: points[points.length - 1]!, next: points[points.length - 2]! });
  }
  return (
    <>
      <g data-export-edge={props.id} data-source={props.source} data-target={props.target} />
      <BaseEdge
        id={props.id}
        path={path}
        interactionWidth={0}
        {...(props.markerEnd ? { markerEnd: props.markerEnd } : {})}
        {...(props.markerStart ? { markerStart: props.markerStart } : {})}
        style={{ stroke: data.color, strokeWidth: selected ? 2.5 : 1.5 }}
      />
      {junction && <circle data-export-dot cx={junction.x} cy={junction.y} r={4} fill={data.color} />}
      <path
        d={path}
        fill="none"
        stroke="transparent"
        strokeWidth={12}
        style={{ cursor: "pointer", pointerEvents: "stroke" }}
        onClick={(event) => {
          event.stopPropagation();
          if (event.detail >= 2) reset();
          else if (event.ctrlKey || event.metaKey || event.shiftKey) {
            const store = useDocumentStore.getState();
            if (!store.selection.includes(data.focus.nodeId))
              store.setSelection([...store.selection, data.focus.nodeId]);
          } else select();
        }}
        onDoubleClick={(event) => event.stopPropagation()}
      >
        <title>{data.title}</title>
      </path>
      <EdgeLabelRenderer>
        {selected &&
          segments.map((segment) => (
            <div
              key={segment.index}
              className="nodrag nopan line-grip"
              data-export-ignore
              title="Drag to move this part of the line · double-click the line to reset it"
              onPointerDown={(event) => startDrag(event, segment.index, segment.axis)}
              style={{
                transform: `translate(-50%, -50%) translate(${segment.mid.x}px, ${segment.mid.y}px)`,
                cursor: segment.axis === "x" ? "ew-resize" : "ns-resize",
                color: data.color,
              }}
            />
          ))}
        {selected &&
          ends.map(({ end, at, next }) =>
            end.kind === "row" ? (
              <button
                key={end.endpointId}
                className="nodrag nopan line-side"
                data-export-ignore
                title="Attach this row's lines on the other side"
                onPointerDown={(event) => event.stopPropagation()}
                onClick={(event) => {
                  event.stopPropagation();
                  flipSide(end, at, next);
                }}
                style={{
                  transform: `translate(-50%, -50%) translate(${at.x + (next.x > at.x ? -FLIP_BUTTON_OFFSET : FLIP_BUTTON_OFFSET)}px, ${at.y}px)`,
                  color: data.color,
                }}
              >
                ⇄
              </button>
            ) : null,
          )}
        {label && (
          <div
            className="mono nodrag nopan edge-label"
            data-edge-id={props.id}
            style={{
              pointerEvents: "none",
              transform: `translate(-50%, -50%) translate(${label.x}px, ${label.y}px)`,
              color: data.color,
            }}
          >
            {data.label}
          </div>
        )}
      </EdgeLabelRenderer>
    </>
  );
}

export const InterfaceEdge = memo(InterfaceEdgeImpl);
