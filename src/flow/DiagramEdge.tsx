import { memo, useState } from "react";
import {
  BaseEdge,
  EdgeLabelRenderer,
  getBezierPath,
  getSmoothStepPath,
  getStraightPath,
  Position,
  useInternalNode,
  useReactFlow,
  type EdgeProps,
} from "@xyflow/react";
import { anchorPoint, nearestAnchor, rowSnapOffsets, snapOffset } from "./anchors.js";
import { cssColor } from "../ui/ColorPicker.tsx";
import { useDocumentStore } from "../store/documentStore.js";
import type { EdgeShape, EdgeVisual, HandleSide, Vec2 } from "../model/types.js";

export interface DiagramEdgeData extends Record<string, unknown> {
  visual: EdgeVisual;
  label: string | null;
  overrideKey: string;
  onWaypointsChange: (key: string, waypoints: Vec2[]) => void;
}

/**
 * How far a step or smoothstep line runs straight out of an anchor before it is
 * allowed to turn. Without it a line can leave sideways from a left-hand
 * anchor, which reads as a mistake.
 */
const STUB = 20;

const OUTWARD: Record<Position, Vec2> = {
  [Position.Left]: { x: -1, y: 0 },
  [Position.Right]: { x: 1, y: 0 },
  [Position.Top]: { x: 0, y: -1 },
  [Position.Bottom]: { x: 0, y: 1 },
};

const buildPath = (
  shape: EdgeShape,
  from: { x: number; y: number },
  to: { x: number; y: number },
  sourcePosition: Position,
  targetPosition: Position,
): [string, number, number] => {
  const geometry = {
    sourceX: from.x,
    sourceY: from.y,
    targetX: to.x,
    targetY: to.y,
    sourcePosition,
    targetPosition,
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

  // Anchors come from the element rects and the stored offsets, not from the
  // handle's own position, so a line can attach anywhere along a side.
  const source = useAnchor(props.source, visual.sourceHandle, visual.sourceOffset, {
    x: props.sourceX,
    y: props.sourceY,
    position: props.sourcePosition,
  });
  const target = useAnchor(props.target, visual.targetHandle, visual.targetOffset, {
    x: props.targetX,
    y: props.targetY,
    position: props.targetPosition,
  });

  const points = [source.point, ...waypoints, target.point];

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
      `M ${x} ${y} C ${x + r} ${y - r}, ${x + r} ${y + r}, ${target.point.x} ${target.point.y}`,
    );
    labelX = x + r * 0.75;
    labelY = y;
  }
  const orthogonal = shape === "step" || shape === "smoothstep";
  for (let i = 0; !isLoop && i < points.length - 1; i += 1) {
    const first = i === 0;
    const last = i === points.length - 2;
    // Only the two real ends face a side; a waypoint segment aims at the next
    // point, so the chain stays continuous.
    const from = first ? source.position : opposite(target.position);
    const to = last ? target.position : opposite(source.position);
    const [path, lx, ly] = buildPath(
      shape,
      first && orthogonal ? stubbed(points[i]!, source.position) : points[i]!,
      last && orthogonal ? stubbed(points[i + 1]!, target.position) : points[i + 1]!,
      from,
      to,
    );
    segments.push(
      first && orthogonal ? `M ${points[i]!.x} ${points[i]!.y} L ${path.slice(1)}` : path,
    );
    if (last && orthogonal) {
      const end = stubbed(points[i + 1]!, target.position);
      segments.push(`M ${end.x} ${end.y} L ${points[i + 1]!.x} ${points[i + 1]!.y}`);
    }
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
        {props.selected && (
          <>
            <AnchorGrip
              connectionId={props.id}
              elementId={props.source}
              at={source.point}
              color={color}
              end="source"
            />
            <AnchorGrip
              connectionId={props.id}
              elementId={props.target}
              at={target.point}
              color={color}
              end="target"
            />
          </>
        )}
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

/**
 * Drag either end around its element to move where the line attaches. On a node
 * card the offset clicks onto the vertical centre of each endpoint row.
 */
function AnchorGrip({
  connectionId,
  elementId,
  at,
  color,
  end,
}: {
  connectionId: string;
  elementId: string;
  at: Vec2;
  color: string;
  end: "source" | "target";
}) {
  const { screenToFlowPosition } = useReactFlow();
  const node = useInternalNode(elementId);

  const onPointerDown = (event: React.PointerEvent) => {
    event.stopPropagation();
    event.preventDefault();
    if (!node?.measured?.width || !node.measured.height) return;
    const rect = {
      x: node.internals.positionAbsolute.x,
      y: node.internals.positionAbsolute.y,
      width: node.measured.width,
      height: node.measured.height,
    };
    const snaps = rowSnapOffsets(elementId);
    const apply = (e: PointerEvent) => {
      const at = screenToFlowPosition({ x: e.clientX, y: e.clientY });
      const nearest = nearestAnchor(rect, at);
      const vertical = nearest.side === "left" || nearest.side === "right";
      const offset = vertical
        ? snapOffset(nearest.offset, snaps, rect.height)
        : nearest.offset;
      const live = useDocumentStore
        .getState()
        .doc.connections.find((c) => c.id === connectionId);
      if (!live) return;
      useDocumentStore.getState().updateConnection(connectionId, {
        visual: {
          ...live.visual,
          [`${end}Handle`]: nearest.side,
          [`${end}Offset`]: Math.round(offset * 1000) / 1000,
        },
      });
    };
    const up = () => {
      window.removeEventListener("pointermove", apply);
      window.removeEventListener("pointerup", up);
    };
    window.addEventListener("pointermove", apply);
    window.addEventListener("pointerup", up);
  };

  return (
    <div
      className="nodrag nopan edge-anchor-grip"
      data-export-ignore
      data-edge-anchor={end}
      title="Drag to move where this line attaches"
      onPointerDown={onPointerDown}
      style={{
        transform: `translate(-50%, -50%) translate(${at.x}px, ${at.y}px)`,
        borderColor: color,
      }}
    />
  );
}

/** One STUB out along the side's normal, so the line leaves perpendicular. */
function stubbed(point: Vec2, position: Position): Vec2 {
  const out = OUTWARD[position];
  return { x: point.x + out.x * STUB, y: point.y + out.y * STUB };
}

const opposite = (position: Position): Position =>
  position === Position.Left
    ? Position.Right
    : position === Position.Right
      ? Position.Left
      : position === Position.Top
        ? Position.Bottom
        : Position.Top;

/** The stored anchor if there is one, otherwise whatever React Flow measured. */
function useAnchor(
  elementId: string,
  side: HandleSide | undefined,
  offset: number | undefined,
  fallback: { x: number; y: number; position: Position },
): { point: Vec2; position: Position } {
  const node = useInternalNode(elementId);
  if (!side || side === "auto" || !node?.measured?.width || !node.measured.height) {
    return { point: { x: fallback.x, y: fallback.y }, position: fallback.position };
  }
  return anchorPoint(
    {
      x: node.internals.positionAbsolute.x,
      y: node.internals.positionAbsolute.y,
      width: node.measured.width,
      height: node.measured.height,
    },
    side,
    offset ?? 0.5,
  );
}

export const DiagramEdge = memo(DiagramEdgeImpl);
