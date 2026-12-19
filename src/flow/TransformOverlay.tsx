import { useCallback, useRef } from "react";
import { NodeResizer, type OnResize, type OnResizeEnd } from "@xyflow/react";
import { Lock, RotateCw } from "lucide-react";
import { useUiStore } from "../ui/uiStore.js";
import { strings } from "../i18n/strings.js";

/**
 * One selection overlay for every shape that has a stored size: eight resize
 * handles from NodeResizer plus a rotate handle above the top edge. Node cards
 * are excluded on purpose — their height follows their endpoint list.
 * Rotation is offered only where the model stores it, which today is annotations.
 */
export function TransformOverlay({
  selected,
  minWidth,
  maxWidth,
  minHeight,
  keepAspectRatio,
  horizontalOnly,
  color,
  onResizeEnd,
  rotation,
  onRotate,
  onPreview,
  elementId,
}: {
  selected: boolean;
  minWidth: number;
  maxWidth?: number;
  minHeight: number;
  keepAspectRatio?: boolean;
  /** Cards only: left and right edges, no corners and no vertical handles. */
  horizontalOnly?: boolean;
  color?: string;
  onResizeEnd: (size: { width: number; height: number }, corner?: boolean) => void;
  rotation?: number;
  onRotate?: (degrees: number) => void;
  /** Live gesture state, so the shape follows the pointer before the commit. */
  onPreview?: (
    preview: {
      size?: { width: number; height: number };
      rotation?: number;
      corner?: boolean;
    } | null,
  ) => void;
  /** Given so a locked element can offer its own way out. */
  elementId?: string;
}) {
  const locked = useUiStore((s) => (elementId ? s.locked.includes(elementId) : false));
  // The store hears once, on release, so the whole gesture is one undo step.
  const corner = useRef(false);

  const handleResizeStart = useCallback((event: unknown) => {
    // React Flow tags the control it started from; a corner carries both axes.
    const target = (event as { sourceEvent?: { target?: HTMLElement } } | null)?.sourceEvent
      ?.target;
    const cls = target?.className?.toString() ?? "";
    corner.current = cls.includes("handle");
  }, []);

  const handleResize: OnResize = useCallback(
    (_event, params) =>
      onPreview?.({
        size: { width: Math.round(params.width), height: Math.round(params.height) },
        corner: corner.current,
      }),
    [onPreview],
  );

  const handleResizeEnd: OnResizeEnd = useCallback(
    (_event, params) => {
      onPreview?.(null);
      onResizeEnd(
        { width: Math.round(params.width), height: Math.round(params.height) },
        corner.current,
      );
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

  if (locked && elementId) {
    return (
      <button
        type="button"
        className="lock-badge nodrag"
        data-export-ignore
        aria-label={strings.editor.unlock}
        title={strings.editor.unlock}
        onClick={(event) => {
          event.stopPropagation();
          useUiStore.getState().toggleLocked([elementId]);
        }}
      >
        <Lock size={12} />
      </button>
    );
  }

  return (
    <>
      {horizontalOnly && <span className="width-only" data-export-ignore />}
      <NodeResizer
        isVisible={selected}
        // index.css already divides handle sizes by --rf-zoom; letting React Flow
        // also scale them by 1/zoom grew a 10px handle to 100px at 0.1× (issue #2).
        autoScale={false}
        minWidth={minWidth}
        {...(maxWidth ? { maxWidth } : {})}
        minHeight={minHeight}
        {...(horizontalOnly ? { shouldResize: (_e, p) => p.direction[0] !== 0 } : {})}
        {...(keepAspectRatio ? { keepAspectRatio: true } : {})}
        {...(color ? { color } : {})}
        onResizeStart={handleResizeStart as never}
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
