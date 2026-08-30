import { memo, useState } from "react";
import {
  BaseEdge,
  EdgeLabelRenderer,
  getBezierPath,
  getSmoothStepPath,
  getStraightPath,
  useReactFlow,
  type EdgeProps,
} from "@xyflow/react";
import { cssColor } from "../ui/ColorPicker.tsx";
import { useDocumentStore } from "../store/documentStore.js";
import type { EdgeShape, EdgeVisual, Vec2 } from "../model/types.js";

export interface DiagramEdgeData extends Record<string, unknown> {
  visual: EdgeVisual;
  label: string | null;
  overrideKey: string;
  onWaypointsChange: (key: string, waypoints: Vec2[]) => void;
}

const buildPath = (
  shape: EdgeShape,
  from: { x: number; y: number },
  to: { x: number; y: number },
  props: EdgeProps,
): [string, number, number] => {
  const geometry = {
    sourceX: from.x,
    sourceY: from.y,
    targetX: to.x,
    targetY: to.y,
    sourcePosition: props.sourcePosition,
    targetPosition: props.targetPosition,
  };
  if (shape === "straight") {
    const [path, labelX, labelY] = getStraightPath({
      sourceX: from.x,
      sourceY: from.y,
      targetX: to.x,
      targetY: to.y,
    });
    return [path, labelX, labelY];
  }
  if (shape === "bezier") {
    const [path, labelX, labelY] = getBezierPath(geometry);
    return [path, labelX, labelY];
  }
  const [path, labelX, labelY] = getSmoothStepPath({
    ...geometry,
    borderRadius: shape === "step" ? 0 : 8,
  });
  return [path, labelX, labelY];
};

/**
 * Waypoints are honoured by every shape: the edge is drawn as a chain of
 * segments through them, each segment using the chosen shape.
 */
function DiagramEdgeImpl(props: EdgeProps) {
  const { screenToFlowPosition } = useReactFlow();
  const [dragged, setDragged] = useState<{ index: number; x: number; y: number } | null>(null);
  const data = props.data as DiagramEdgeData | undefined;
  const visual = data?.visual ?? {};
  const shape: EdgeShape = visual.shape ?? "smoothstep";
  // Zero means no line at all, the same way it means no border on a shape.
  const width = visual.strokeWidth ?? 1.5;
  const stored = visual.waypoints ?? [];
  // The dragged point follows the pointer; the rest come from the store.
  const waypoints = dragged
    ? stored.map((w, i) => (i === dragged.index ? { x: dragged.x, y: dragged.y } : w))
    : stored;

  const points = [
    { x: props.sourceX, y: props.sourceY },
    ...waypoints,
    { x: props.targetX, y: props.targetY },
  ];

  // An element wired to itself would otherwise be a zero-length line, so it
  // arcs out to one side and back.
  const isLoop = props.source === props.target && waypoints.length === 0;
  const segments: string[] = [];
  let labelX = 0;
  let labelY = 0;
  if (isLoop) {
    const r = 42;
    const { x, y } = points[0]!;
    segments.push(
      `M ${x} ${y} C ${x + r} ${y - r}, ${x + r} ${y + r}, ${props.targetX} ${props.targetY}`,
    );
    labelX = x + r * 0.75;
    labelY = y;
  }
  for (let i = 0; !isLoop && i < points.length - 1; i += 1) {
    const [path, lx, ly] = buildPath(shape, points[i]!, points[i + 1]!, props);
    segments.push(path);
    if (i === Math.floor((points.length - 1) / 2)) {
      labelX = lx;
      labelY = ly;
    }
  }

  const color = cssColor(visual.color ?? "token:text-muted");
  const insertWaypoint = (event: React.MouseEvent) => {
    if (!data) return;
    event.stopPropagation();
    const point = screenToFlowPosition({ x: event.clientX, y: event.clientY });
    data.onWaypointsChange(data.overrideKey, [
      ...waypoints,
      { x: Math.round(point.x), y: Math.round(point.y) },
    ]);
  };

  return (
    <>
      <BaseEdge
        id={props.id}
        path={segments.join(" ")}
        {...(props.markerEnd ? { markerEnd: props.markerEnd } : {})}
        {...(props.markerStart ? { markerStart: props.markerStart } : {})}
        style={{
          stroke: color,
          strokeWidth: width,
          strokeDasharray: dashArray(visual, width),
        }}
      />
      {/* This transparent path sits over React Flow's own hit area, so it has to
          carry selection itself or an edge can never be inspected. */}
      <path
        d={segments.join(" ")}
        fill="none"
        stroke="transparent"
        strokeWidth={14}
        onClick={(event) => {
          event.stopPropagation();
          useDocumentStore.getState().setSelection([props.id]);
        }}
        onDoubleClick={insertWaypoint}
        style={{ cursor: "crosshair" }}
      />
      <EdgeLabelRenderer>
        {waypoints.map((waypoint, index) => (
          <div
            key={index}
            className="nodrag nopan"
            title="Drag to route, double-click to remove"
            onDoubleClick={(event) => {
              event.stopPropagation();
              data?.onWaypointsChange(
                data.overrideKey,
                waypoints.filter((_, i) => i !== index),
              );
            }}
            onPointerDown={(event) => {
              event.stopPropagation();
              event.preventDefault();
              // Live drag in local state; the store hears once, on release.
              const flow = screenToFlowPosition;
              const move = (e: PointerEvent) => {
                const at = flow({ x: e.clientX, y: e.clientY });
                setDragged({ index, x: Math.round(at.x), y: Math.round(at.y) });
              };
              const up = (e: PointerEvent) => {
                window.removeEventListener("pointermove", move);
                window.removeEventListener("pointerup", up);
                const at = flow({ x: e.clientX, y: e.clientY });
                setDragged(null);
                data?.onWaypointsChange(
                  data.overrideKey,
                  waypoints.map((w, i) =>
                    i === index ? { x: Math.round(at.x), y: Math.round(at.y) } : w,
                  ),
                );
              };
              window.addEventListener("pointermove", move);
              window.addEventListener("pointerup", up);
            }}
            style={{
              position: "absolute",
              transform: `translate(-50%, -50%) translate(${waypoint.x}px, ${waypoint.y}px)`,
              width: 8,
              height: 8,
              borderRadius: 999,
              background: color,
              pointerEvents: "all",
              cursor: "pointer",
            }}
          />
        ))}
        {visual.label && (
          <div
            className="mono nodrag nopan"
            style={{
              position: "absolute",
              transform: `translate(-50%, -50%) translate(${labelX}px, ${labelY}px)`,
              background: "var(--surface)",
              color,
              border: `1px solid ${color}`,
              borderRadius: 4,
              padding: "0 4px",
              fontSize: 12,
              pointerEvents: "none",
            }}
          >
            {visual.label}
          </div>
        )}
      </EdgeLabelRenderer>
    </>
  );
}

/** solid, dashed or dotted, scaled so a thick line still reads as dashed. */
function dashArray(visual: EdgeVisual, width: number): string | undefined {
  const style = visual.lineStyle ?? (visual.dashed ? "dashed" : "solid");
  if (style === "solid") return undefined;
  if (style === "dotted") return `0.1 ${Math.max(3, width * 2.5)}`;
  return width > 2 ? "10 6" : "6 4";
}

export const DiagramEdge = memo(DiagramEdgeImpl);
