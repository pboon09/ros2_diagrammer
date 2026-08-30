import { useCallback } from "react";
import { NodeResizer, type OnResize, type OnResizeEnd } from "@xyflow/react";
import { RotateCw } from "lucide-react";

/**
 * One selection overlay for every shape that has a stored size: eight resize
 * handles from NodeResizer plus a rotate handle above the top edge. Node cards
 * are excluded on purpose — their height follows their endpoint list.
 * Rotation is offered only where the model stores it, which today is annotations.
 */
export function TransformOverlay({
  selected,
  minWidth,
  minHeight,
  keepAspectRatio,
  color,
  onResizeEnd,
  rotation,
  onRotate,
  onPreview,
}: {
  selected: boolean;
  minWidth: number;
  minHeight: number;
  keepAspectRatio?: boolean;
  color?: string;
  onResizeEnd: (size: { width: number; height: number }) => void;
  rotation?: number;
  onRotate?: (degrees: number) => void;
  /** Live gesture state, so the shape follows the pointer before the commit. */
  onPreview?: (preview: { size?: { width: number; height: number }; rotation?: number } | null) => void;
}) {
  // The store hears once, on release, so the whole gesture is one undo step.
  const handleResize: OnResize = useCallback(
    (_event, params) =>
      onPreview?.({
        size: { width: Math.round(params.width), height: Math.round(params.height) },
      }),
    [onPreview],
  );

  const handleResizeEnd: OnResizeEnd = useCallback(
    (_event, params) => {
      onPreview?.(null);
      onResizeEnd({ width: Math.round(params.width), height: Math.round(params.height) });
    },
    [onResizeEnd, onPreview],
  );

  const startRotate = useCallback(
    (event: React.PointerEvent) => {
      if (!onRotate) return;
      event.preventDefault();
      event.stopPropagation();
      const shape = (event.currentTarget as HTMLElement).parentElement;
      const box = shape?.getBoundingClientRect();
      if (!box) return;
      const cx = box.left + box.width / 2;
      const cy = box.top + box.height / 2;
      let latest = rotation ?? 0;
      const move = (e: PointerEvent) => {
        const degrees = (Math.atan2(e.clientY - cy, e.clientX - cx) * 180) / Math.PI + 90;
        // Shift snaps to 15°, the same increment draw.io uses.
        latest = Math.round(e.shiftKey ? Math.round(degrees / 15) * 15 : degrees);
        onPreview?.({ rotation: latest });
      };
      const up = () => {
        window.removeEventListener("pointermove", move);
        window.removeEventListener("pointerup", up);
        onPreview?.(null);
        onRotate(latest);
      };
      window.addEventListener("pointermove", move);
      window.addEventListener("pointerup", up);
    },
    [onRotate, onPreview, rotation],
  );

  return (
    <>
      <NodeResizer
        isVisible={selected}
        minWidth={minWidth}
        minHeight={minHeight}
        {...(keepAspectRatio ? { keepAspectRatio: true } : {})}
        {...(color ? { color } : {})}
        onResize={handleResize}
        onResizeEnd={handleResizeEnd}
      />
      {selected && onRotate && (
        <div
          className="nodrag rotate-handle"
          role="slider"
          aria-label="Rotate"
          aria-valuenow={rotation ?? 0}
          tabIndex={0}
          onPointerDown={startRotate}
          data-export-ignore
        >
          <RotateCw size={11} />
        </div>
      )}
    </>
  );
}
