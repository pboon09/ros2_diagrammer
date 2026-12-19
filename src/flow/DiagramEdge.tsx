import { memo, useState } from "react";
import {
  BaseEdge,
  EdgeLabelRenderer,
  Position,
  useInternalNode,
  useReactFlow,
  type EdgeProps,
} from "@xyflow/react";
import { anchorPoint, nearestAnchor, rowSnapOffsets, snapOffset } from "./anchors.js";
import { midpointOf, route, toPath, type Anchor, type Side } from "./orthogonal.js";
import { cssColor } from "../ui/ColorPicker.tsx";
import { strings } from "../i18n/strings.js";
import { useDocumentStore } from "../store/documentStore.js";
import type { EdgeVisual, HandleSide, Vec2 } from "../model/types.js";

export interface DiagramEdgeData extends Record<string, unknown> {
  visual: EdgeVisual;
  label: string | null;
  overrideKey: string;
  /** Derived from matching names: drawn only, never selected, dragged or stored. */
  auto?: boolean;
  /** Saves an automatic arrow's routing so it can be adjusted; called on its first click. */
  adopt?: () => void;
}

const SIDE_OF: Record<Position, Side> = {
  [Position.Left]: "left",
  [Position.Right]: "right",
  [Position.Top]: "top",
  [Position.Bottom]: "bottom",
};

function DiagramEdgeImpl(props: EdgeProps) {
  const { screenToFlowPosition } = useReactFlow();
  // Read from the document rather than taking `selected` as a prop: putting it
  // on the edge objects would make their memo depend on the selection.
  const isSelected = useDocumentStore((s) => s.selection.includes(props.id));
  const data = props.data as DiagramEdgeData | undefined;
  const visual = data?.visual ?? {};

  /** Live during a drag; the store hears once, on release. */
  const [dragged, setDragged] = useState<number[] | null>(null);
  const [anchorDrag, setAnchorDrag] = useState<{
    end: "source" | "target";
    side: Side;
    offset: number;
  } | null>(null);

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

  const offsets = dragged ?? visual.segmentOffsets ?? [];
  const { points, movable } = route(source, target, offsets);
  const width = visual.strokeWidth ?? 1.5;
  const color = cssColor(visual.color ?? "token:text-muted");
  const label = midpointOf(points);
  const path = toPath(points);

  const commit = (next: number[] | undefined) => {
    const live = useDocumentStore.getState().doc.connections.find((c) => c.id === props.id);
    if (!live) return;
    const { segmentOffsets: _drop, ...rest } = live.visual;
    useDocumentStore.getState().updateConnection(props.id, {
      visual: next ? { ...rest, segmentOffsets: next } : rest,
    });
  };

  /**
   * A vertical segment moves along x, a horizontal one along y, and the
   * segments either side stretch to keep up. The path follows the pointer and
   * reaches the store once, on release, so the gesture is one undo step.
   */
  const dragGrip = (event: React.PointerEvent, segment: (typeof movable)[number]) => {
    event.stopPropagation();
    event.preventDefault();
    const resolve = (e: PointerEvent) => {
      const at = screenToFlowPosition({ x: e.clientX, y: e.clientY });
      const next = [...offsets];
      next[segment.index] =
        Math.round(((segment.axis === "x" ? at.x : at.y) - segment.base) * 10) / 10;
      return next;
    };
    const move = (e: PointerEvent) => setDragged(resolve(e));
    const up = (e: PointerEvent) => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      const next = resolve(e);
      setDragged(null);
      commit(next.some((value) => Math.abs(value) > 1) ? next : undefined);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  };

  return (
    <>
      <BaseEdge
        id={props.id}
        path={path}
        {...(props.markerEnd ? { markerEnd: props.markerEnd } : {})}
        {...(props.markerStart ? { markerStart: props.markerStart } : {})}
        style={{ stroke: color, strokeWidth: width, strokeDasharray: dashArray(visual, width) }}
      />
      {/* React Flow's own hit area sits under this, so selection lives here. */}
      <path
        d={path}
        fill="none"
        stroke="transparent"
        strokeWidth={14}
        onClick={(event) => {
          event.stopPropagation();
          if (data?.adopt) data.adopt();
          else useDocumentStore.getState().setSelection([props.id]);
        }}
        onDoubleClick={(event) => {
          event.stopPropagation();
          // Back to the computed route.
          if (!data?.adopt) commit(undefined);
        }}
        // React Flow turns pointer events off on edges it cannot select; an
        // automatic arrow still has to hear the click that adopts it.
        style={{ cursor: "pointer", ...(data?.adopt ? { pointerEvents: "stroke" as const } : {}) }}
      >
        {data?.adopt && <title>{strings.editor.adjustAutoEdge}</title>}
      </path>
      <EdgeLabelRenderer>
        {isSelected && !data?.auto && (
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
            {movable.map((segment) => (
              <div
                key={segment.index}
                className="nodrag nopan edge-segment-grip"
                data-export-ignore
                data-edge-segment={segment.index}
                title={strings.editor.dragSegment}
                onPointerDown={(event) => dragGrip(event, segment)}
                style={{
                  transform: `translate(-50%, -50%) translate(${segment.midpoint.x}px, ${segment.midpoint.y}px)`,
                  color,
                  cursor: segment.axis === "x" ? "ew-resize" : "ns-resize",
                }}
              />
            ))}
          </>
        )}
        {visual.label && (
          <div
            className="mono nodrag nopan edge-label"
            title={data?.auto ? visual.label : undefined}
            style={{
              ...(data?.auto ? { pointerEvents: "none" as const, borderStyle: "dashed" } : {}),
              transform: `translate(-50%, -50%) translate(${label.x}px, ${label.y}px)`,
              color,
              borderColor: color,
            }}
          >
            {visual.label}
          </div>
        )}
      </EdgeLabelRenderer>
    </>
  );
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
  onPreview: (live: { end: "source" | "target"; side: Side; offset: number } | null) => void;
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
        visual: { ...live.visual, [`${end}Handle`]: final.side, [`${end}Offset`]: final.offset },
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
      title={strings.editor.dragAnchor}
      onPointerDown={onPointerDown}
      style={{
        transform: `translate(-50%, -50%) translate(${at.x}px, ${at.y}px)`,
        borderColor: color,
      }}
    />
  );
}

/** solid, dashed or dotted, scaled so a thick line still reads as dashed. */
function dashArray(visual: EdgeVisual, width: number): string | undefined {
  const style = visual.lineStyle ?? (visual.dashed ? "dashed" : "solid");
  if (style === "solid") return undefined;
  if (style === "dotted") return `0.1 ${Math.max(3, width * 2.5)}`;
  return width > 2 ? "10 6" : "6 4";
}

/** The stored anchor if there is one, otherwise whatever React Flow measured. */
function useAnchor(
  elementId: string,
  side: HandleSide | undefined,
  offset: number | undefined,
  fallback: { x: number; y: number; position: Position },
): Anchor {
  const node = useInternalNode(elementId);
  if (!side || side === "auto" || !node?.measured?.width || !node.measured.height) {
    return { point: { x: fallback.x, y: fallback.y }, side: SIDE_OF[fallback.position] };
  }
  const { point } = anchorPoint(
    {
      x: node.internals.positionAbsolute.x,
      y: node.internals.positionAbsolute.y,
      width: node.measured.width,
      height: node.measured.height,
    },
    side,
    offset ?? 0.5,
  );
  return { point, side };
}

export const DiagramEdge = memo(DiagramEdgeImpl);
