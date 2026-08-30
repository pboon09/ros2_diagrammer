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
import { strings } from "../i18n/strings.js";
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
  // Read from the document rather than taking `selected` as a prop: putting it
  // on the edge objects would make their memo depend on the selection.
  const isSelected = useDocumentStore((s) => s.selection.includes(props.id));
  const [dragged, setDragged] = useState<{ index: number; x: number; y: number } | null>(null);
  const [pending, setPending] = useState<Vec2[] | null>(null);
  // A live anchor drag previews here; the store hears once, on release.
  const [anchorDrag, setAnchorDrag] = useState<{
    end: "source" | "target";
    side: Exclude<HandleSide, "auto">;
    offset: number;
  } | null>(null);
  const data = props.data as DiagramEdgeData | undefined;
  const visual = data?.visual ?? {};
  const shape: EdgeShape = visual.shape ?? "smoothstep";
  // Zero means no line at all, the same way it means no border on a shape.
  const width = visual.strokeWidth ?? 1.5;
  // While a new point is being dragged in, it is not in the store yet.
  const stored = pending ?? visual.waypoints ?? [];
  // The dragged point follows the pointer; the rest come from the store.
  const waypoints = dragged
    ? stored.map((w, i) => (i === dragged.index ? { x: dragged.x, y: dragged.y } : w))
    : stored;

  // Anchors come from the element rects and the stored offsets, not from the
  // handle's own position, so a line can attach anywhere along a side.
  const liveSource = anchorDrag?.end === "source" ? anchorDrag : null;
  const liveTarget = anchorDrag?.end === "target" ? anchorDrag : null;
  const source = useAnchor(props.source, liveSource?.side ?? visual.sourceHandle, liveSource?.offset ?? visual.sourceOffset, {
    x: props.sourceX,
    y: props.sourceY,
    position: props.sourcePosition,
  });
  const target = useAnchor(props.target, liveTarget?.side ?? visual.targetHandle, liveTarget?.offset ?? visual.targetOffset, {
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
  const orthogonal = shape !== "straight";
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

  /**
   * Grab the line — anywhere on it, or by one of its segment grips — and pull:
   * that segment follows the pointer and the route recalculates around it. The
   * store hears once, on release, so the gesture is one undo step.
   */
  const dragSegment = (event: React.PointerEvent, index: number) => {
    if (!data) return;
    event.stopPropagation();
    event.preventDefault();
    const at = screenToFlowPosition({ x: event.clientX, y: event.clientY });
    // Segment i ends at waypoint i when there is one: dragging then moves that
    // bend rather than adding another, so a route can be pushed around freely
    // without the chain growing on every grab.
    const reuse = index < waypoints.length;
    const point = { x: Math.round(at.x), y: Math.round(at.y) };
    const inserted = reuse
      ? waypoints.map((w, i) => (i === index ? point : w))
      : [...waypoints.slice(0, index), point, ...waypoints.slice(index)];
    setPending(inserted);
    setDragged({ index, x: Math.round(at.x), y: Math.round(at.y) });

    const move = (e: PointerEvent) => {
      const to = screenToFlowPosition({ x: e.clientX, y: e.clientY });
      setDragged({ index, x: Math.round(to.x), y: Math.round(to.y) });
    };
    const up = (e: PointerEvent) => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      const to = screenToFlowPosition({ x: e.clientX, y: e.clientY });
      setPending(null);
      setDragged(null);
      const moved = inserted.map((w, i) =>
        i === index ? { x: Math.round(to.x), y: Math.round(to.y) } : w,
      );
      // Back where it started is not a bend: drop it rather than storing a
      // redundant point on the straight line between its neighbours.
      const before = index === 0 ? points[0]! : moved[index - 1]!;
      const after = index + 1 < moved.length ? moved[index + 1]! : points[points.length - 1]!;
      const onLine = distanceToSegment(moved[index]!, before, after) < 4;
      data.onWaypointsChange(
        data.overrideKey,
        onLine ? moved.filter((_, i) => i !== index) : moved,
      );
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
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
        style={{ cursor: "pointer" }}
      />
      <EdgeLabelRenderer>
        {isSelected && (
          <>
            <AnchorGrip
              connectionId={props.id}
              elementId={props.source}
              at={source.point}
              color={color}
              end="source"
              onPreview={setAnchorDrag}
            />
            <AnchorGrip
              connectionId={props.id}
              elementId={props.target}
              at={target.point}
              color={color}
              end="target"
              onPreview={setAnchorDrag}
            />
          </>
        )}
        {/* Grips along the line: grab one and pull, and the route bends with
            it. Waypoints are how that is stored, never something placed by hand. */}
        {isSelected &&
          points.slice(0, -1).map((from, index) => {
            const to = points[index + 1]!;
            const mid = { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 };
            return (
              <div
                key={`seg-${index}`}
                className="nodrag nopan edge-segment-grip"
                data-export-ignore
                data-edge-segment={index}
                title={strings.editor.dragSegment}
                onPointerDown={(event) => dragSegment(event, index)}
                style={{
                  transform: `translate(-50%, -50%) translate(${mid.x}px, ${mid.y}px)`,
                  color,
                }}
              />
            );
          })}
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
  onPreview,
}: {
  connectionId: string;
  elementId: string;
  at: Vec2;
  color: string;
  end: "source" | "target";
  onPreview: (
    live: { end: "source" | "target"; side: Exclude<HandleSide, "auto">; offset: number } | null,
  ) => void;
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
    const resolve = (e: PointerEvent) => {
      const to = screenToFlowPosition({ x: e.clientX, y: e.clientY });
      const nearest = nearestAnchor(rect, to);
      const vertical = nearest.side === "left" || nearest.side === "right";
      return {
        side: nearest.side,
        offset:
          Math.round(
            (vertical ? snapOffset(nearest.offset, snaps, rect.height) : nearest.offset) * 1000,
          ) / 1000,
      };
    };
    const move = (e: PointerEvent) => onPreview({ end, ...resolve(e) });
    const up = (e: PointerEvent) => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      onPreview(null);
      const final = resolve(e);
      const live = useDocumentStore
        .getState()
        .doc.connections.find((c) => c.id === connectionId);
      if (!live) return;
      // One write per gesture, so the whole drag is a single Ctrl+Z.
      useDocumentStore.getState().updateConnection(connectionId, {
        visual: {
          ...live.visual,
          [`${end}Handle`]: final.side,
          [`${end}Offset`]: final.offset,
        },
      });
    };
    window.addEventListener("pointermove", move);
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

/** Perpendicular distance from a point to the segment a-b. */
function distanceToSegment(point: Vec2, a: Vec2, b: Vec2): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const length = dx * dx + dy * dy;
  const t = length === 0 ? 0 : Math.max(0, Math.min(1, ((point.x - a.x) * dx + (point.y - a.y) * dy) / length));
  return Math.hypot(point.x - (a.x + dx * t), point.y - (a.y + dy * t));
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
