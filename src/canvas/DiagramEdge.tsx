import { memo, useRef, useState } from "react";
import {
  BaseEdge,
  EdgeLabelRenderer,
  Position,
  useInternalNode,
  useReactFlow,
  type EdgeProps,
} from "@xyflow/react";
import { anchorPoint, facingSides, nearestAnchor, rowSnapOffsets, snapOffset, type Rect } from "./anchors.js";
import { midpointOf, route, toPath, type Anchor, type Side } from "./orthogonal.js";
import { cssColor } from "../components/ColorPicker.tsx";
import { strings } from "../i18n/strings.js";
import { useDocumentStore } from "../store/documentStore.js";
import type { EdgeVisual, HandleSide, Vec2 } from "../model/types.js";

export interface DiagramEdgeData extends Record<string, unknown> {
  visual: EdgeVisual;
  label: string | null;
  overrideKey: string;
  auto?: boolean;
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
  const isSelected = useDocumentStore((s) => s.selection.includes(props.id));
  const data = props.data as DiagramEdgeData | undefined;
  const visual = data?.visual ?? {};

  const [dragged, setDragged] = useState<number[] | null>(null);
  const [anchorDrag, setAnchorDrag] = useState<{
    end: "source" | "target";
    side: Side;
    offset: number;
  } | null>(null);

  const liveSource = anchorDrag?.end === "source" ? anchorDrag : null;
  const liveTarget = anchorDrag?.end === "target" ? anchorDrag : null;
  const sourceRect = useRect(props.source);
  const targetRect = useRect(props.target);
  const orientation = useRef<"h" | "v" | undefined>(undefined);
  const facing = sourceRect && targetRect ? facingSides(sourceRect, targetRect, orientation.current) : null;
  if (facing) orientation.current = facing[0] === "left" || facing[0] === "right" ? "h" : "v";
  const sourceSide = liveSource?.side ?? (visual.sourcePinned ? visual.sourceHandle : (facing?.[0] ?? visual.sourceHandle));
  const targetSide = liveTarget?.side ?? (visual.targetPinned ? visual.targetHandle : (facing?.[1] ?? visual.targetHandle));
  const source = useAnchor(sourceRect, sourceSide, liveSource?.offset ?? (visual.sourcePinned || !facing ? visual.sourceOffset : 0.5), {
    x: props.sourceX,
    y: props.sourceY,
    position: props.sourcePosition,
  });
  const target = useAnchor(targetRect, targetSide, liveTarget?.offset ?? (visual.targetPinned || !facing ? visual.targetOffset : 0.5), {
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
      <g data-export-edge={props.id} data-source={props.source} data-target={props.target} />
      <BaseEdge
        id={props.id}
        path={path}
        {...(props.markerEnd ? { markerEnd: props.markerEnd } : {})}
        {...(props.markerStart ? { markerStart: props.markerStart } : {})}
        style={{ stroke: color, strokeWidth: width, strokeDasharray: dashArray(visual, width) }}
      />
      <path
        d={path}
        fill="none"
        stroke="transparent"
        strokeWidth={14}
        onClick={(event) => {
          event.stopPropagation();
          const store = useDocumentStore.getState();
          if (data?.adopt) data.adopt();
          else if (event.ctrlKey || event.metaKey || event.shiftKey)
            store.setSelection(
              store.selection.includes(props.id)
                ? store.selection.filter((id) => id !== props.id)
                : [...store.selection, props.id],
            );
          else store.setSelection([props.id]);
        }}
        onDoubleClick={(event) => {
          event.stopPropagation();
          if (!data?.adopt) commit(undefined);
        }}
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
            data-edge-id={props.id}
            title={data?.auto ? visual.label : undefined}
            style={{
              ...(data?.auto ? { pointerEvents: "none" as const } : {}),
              transform: `translate(-50%, -50%) translate(${label.x}px, ${label.y}px)`,
              color,
            }}
          >
            {visual.label}
          </div>
        )}
      </EdgeLabelRenderer>
    </>
  );
}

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
      useDocumentStore.getState().updateConnection(connectionId, {
        visual: {
          ...live.visual,
          [`${end}Handle`]: final.side,
          [`${end}Offset`]: final.offset,
          [`${end}Pinned`]: true,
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
      title={strings.editor.dragAnchor}
      onPointerDown={onPointerDown}
      style={{
        transform: `translate(-50%, -50%) translate(${at.x}px, ${at.y}px)`,
        borderColor: color,
      }}
    />
  );
}

function dashArray(visual: EdgeVisual, width: number): string | undefined {
  const style = visual.lineStyle ?? (visual.dashed ? "dashed" : "solid");
  if (style === "solid") return undefined;
  if (style === "dotted") return `0.1 ${Math.max(3, width * 2.5)}`;
  return width > 2 ? "10 6" : "6 4";
}

function useRect(elementId: string): Rect | null {
  const node = useInternalNode(elementId);
  if (!node?.measured?.width || !node.measured.height) return null;
  return {
    x: node.internals.positionAbsolute.x,
    y: node.internals.positionAbsolute.y,
    width: node.measured.width,
    height: node.measured.height,
  };
}

function useAnchor(
  rect: Rect | null,
  side: HandleSide | undefined,
  offset: number | undefined,
  fallback: { x: number; y: number; position: Position },
): Anchor {
  if (!side || side === "auto" || !rect) {
    return { point: { x: fallback.x, y: fallback.y }, side: SIDE_OF[fallback.position] };
  }
  const { point } = anchorPoint(rect, side, offset ?? 0.5);
  return { point, side };
}

export const DiagramEdge = memo(DiagramEdgeImpl);
