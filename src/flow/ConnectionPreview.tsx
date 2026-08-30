import { getSmoothStepPath, type ConnectionLineComponentProps } from "@xyflow/react";
import { useDocumentStore } from "../store/documentStore.js";

/** Matches the default edge, so the drag looks like the result. */
export function ConnectionPreview({
  fromX,
  fromY,
  toX,
  toY,
  fromPosition,
  toPosition,
}: ConnectionLineComponentProps) {
  const shape = useDocumentStore((s) => s.doc.settings.defaultEdgeShape);
  const [path] = getSmoothStepPath({
    sourceX: fromX,
    sourceY: fromY,
    targetX: toX,
    targetY: toY,
    sourcePosition: fromPosition,
    targetPosition: toPosition,
    borderRadius: shape === "step" ? 0 : 8,
  });
  return (
    <g>
      <path d={path} fill="none" stroke="var(--accent)" strokeWidth={1.5} />
      <circle cx={toX} cy={toY} r={3} fill="var(--accent)" />
    </g>
  );
}
