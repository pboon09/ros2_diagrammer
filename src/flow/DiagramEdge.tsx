import { memo } from "react";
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
  const data = props.data as DiagramEdgeData | undefined;
  const visual = data?.visual ?? {};
  const shape: EdgeShape = visual.shape ?? "smoothstep";
  const waypoints = visual.waypoints ?? [];

  const points = [
    { x: props.sourceX, y: props.sourceY },
    ...waypoints,
    { x: props.targetX, y: props.targetY },
  ];

  const segments: string[] = [];
  let labelX = 0;
  let labelY = 0;
  for (let i = 0; i < points.length - 1; i += 1) {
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
        {...(visual.arrowEnd === false || !props.markerEnd
          ? {}
          : { markerEnd: props.markerEnd })}
        {...(visual.arrowStart && props.markerStart
          ? { markerStart: props.markerStart }
          : {})}
        style={{
          stroke: color,
          strokeWidth: visual.strokeWidth ?? 1.5,
          strokeDasharray: visual.dashed
            ? (visual.strokeWidth ?? 1.5) > 2
              ? "10 6"
              : "6 4"
            : undefined,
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
            title="Double-click to remove this waypoint"
            onDoubleClick={(event) => {
              event.stopPropagation();
              data?.onWaypointsChange(
                data.overrideKey,
                waypoints.filter((_, i) => i !== index),
              );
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
        {data?.label && visual.label !== null && (
          <div
            className="mono nodrag nopan"
            style={{
              position: "absolute",
              transform: `translate(-50%, -50%) translate(${labelX}px, ${labelY}px)`,
              background: "var(--surface)",
              color: "var(--text-muted)",
              border: "1px solid var(--border)",
              borderRadius: 4,
              padding: "0 4px",
              fontSize: 10,
              pointerEvents: "none",
            }}
          >
            {visual.label ?? data.label}
          </div>
        )}
      </EdgeLabelRenderer>
    </>
  );
}

export const DiagramEdge = memo(DiagramEdgeImpl);
