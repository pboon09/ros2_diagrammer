import { useCallback, useRef } from "react";
import { NodeResizer, type OnResize, type OnResizeEnd } from "@xyflow/react";
import { Lock, Rotate as RotateCw } from "../components/icons.tsx";
import { useUiStore } from "../store/uiStore.js";
import { strings } from "../i18n/strings.js";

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
  horizontalOnly?: boolean;
  color?: string;
  onResizeEnd: (size: { width: number; height: number }, corner?: boolean) => void;
  rotation?: number;
  onRotate?: (degrees: number) => void;
  onPreview?: (
    preview: {
      size?: { width: number; height: number };
      rotation?: number;
      corner?: boolean;
    } | null,
  ) => void;
  elementId?: string;
}) {
  const locked = useUiStore((s) => (elementId ? s.locked.includes(elementId) : false));
  const corner = useRef(false);

  const handleResizeStart = useCallback((event: unknown) => {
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
