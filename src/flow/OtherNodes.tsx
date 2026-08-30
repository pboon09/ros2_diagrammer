import { memo, useEffect, useState } from "react";
import type { Size } from "../model/types.js";
import { Handle, Position, type NodeProps } from "@xyflow/react";
import { db } from "../store/db.js";
import type { Annotation, DiagramFile, Device } from "../model/types.js";
import { useDocumentStore } from "../store/documentStore.js";
import { InlineEdit } from "./InlineEdit.tsx";
import { TransformOverlay } from "./TransformOverlay.tsx";
import { cssColor } from "../ui/ColorPicker.tsx";
import { useUiStore } from "../ui/uiStore.js";

/**
 * Four sides, each both source and target, so a physical wire can leave or
 * arrive anywhere. Hidden until the shape is hovered or a connection is live.
 */
const SIDES = [
  { position: Position.Top, id: "t" },
  { position: Position.Right, id: "r" },
  { position: Position.Bottom, id: "b" },
  { position: Position.Left, id: "l" },
] as const;

export function Handles() {
  return (
    <>
      {SIDES.map(({ position, id }) => (
        <span key={id}>
          <Handle
            type="target"
            position={position}
            id={`${id}-in`}
            className="shape-handle"
            data-export-ignore
          />
          <Handle
            type="source"
            position={position}
            id={`${id}-out`}
            className="shape-handle"
            data-export-ignore
          />
        </span>
      ))}
    </>
  );
}

/** Session-only stroke width and dotted variant; the model has nowhere to put them. */
function useShapeStyle(id: string, fallbackStyle: "none" | "solid" | "dashed") {
  const entry = useUiStore((s) => s.shapeStyle[id]);
  const lineStyle = entry?.lineStyle ?? (fallbackStyle === "dashed" ? "dashed" : "solid");
  return {
    width: entry?.strokeWidth ?? 1,
    lineStyle,
    css:
      fallbackStyle === "none"
        ? "none"
        : `${entry?.strokeWidth ?? 1}px ${lineStyle === "dotted" ? "dotted" : lineStyle}`,
  };
}

/** Live gesture state: the shape follows the pointer, the store hears on release. */
function useTransformPreview(size: Size, rotation = 0, fontSize?: number) {
  const [preview, setPreview] = useState<
    { size?: Size; rotation?: number; corner?: boolean } | null
  >(null);
  // A corner drag scales the type with the box, the way Canva and Figma do.
  const scale =
    preview?.corner && preview.size && size.height > 0
      ? preview.size.height / size.height
      : 1;
  return {
    size: preview?.size ?? size,
    rotation: preview?.rotation ?? rotation,
    fontSize: fontSize === undefined ? undefined : Math.max(8, Math.round(fontSize * scale)),
    onPreview: setPreview,
  };
}

/** Blob URLs are created per mount and revoked on unmount. */
function useAssetUrl(assetId: string | null) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!assetId) {
      setUrl(null);
      return;
    }
    let revoked: string | null = null;
    void db.assets.get(assetId).then((asset) => {
      if (!asset) return;
      revoked = URL.createObjectURL(asset.blob);
      setUrl(revoked);
    });
    return () => {
      if (revoked) URL.revokeObjectURL(revoked);
    };
  }, [assetId]);
  return url;
}

export const DeviceNode = memo(({ data, selected }: NodeProps) => {
  const device = (data as { device: Device }).device;
  const url = useAssetUrl(device.imageAssetId);
  const { frameStyle, showLabel, labelPosition } = device.visual;
  const live = useTransformPreview(device.visual.size);
  const deviceStyle = useShapeStyle(device.id, device.visual.frameStyle);
  const size = live.size;
  const label = showLabel ? (
    <InlineEdit
      className="text-[13px] text-center"
      style={{ color: "var(--text-muted)" }}
      elementId={device.id}
      value={device.name}
      onCommit={(name) => useDocumentStore.getState().updateDevice(device.id, { name })}
    />
  ) : null;

  return (
    <div style={{ width: size.width }}>
      <TransformOverlay
        elementId={device.id}
        selected={!!selected}
        minWidth={48}
        minHeight={48}
        keepAspectRatio
        onPreview={live.onPreview}
        onResizeEnd={(size) =>
          useDocumentStore
            .getState()
            .updateDevice(device.id, { visual: { ...device.visual, size } })
        }
      />
      {labelPosition === "above" && label}
      <div
        className="flex items-center justify-center"
        style={{
          width: size.width,
          height: size.height,
          border:
            frameStyle === "none"
              ? "none"
              : `${deviceStyle.css} var(--border-strong)`,
          borderRadius: 6,
          outline: selected ? "2px solid var(--accent)" : "none",
          background: url ? "transparent" : "var(--surface-2)",
        }}
      >
        {url ? (
          <img
            src={url}
            alt={device.name}
            style={{ maxWidth: "100%", maxHeight: "100%", objectFit: "contain" }}
          />
        ) : (
          <span className="text-[13px]" style={{ color: "var(--text-muted)" }}>
            {device.category}
          </span>
        )}
        {labelPosition === "inside" && label}
      </div>
      {labelPosition === "below" && label}
      <Handles />
    </div>
  );
});

export const FileNode = memo(({ data, selected }: NodeProps) => {
  const file = (data as { file: DiagramFile }).file;
  const live = useTransformPreview(file.visual.size);
  const fileStyle = useShapeStyle(file.id, file.visual.borderStyle);
  return (
    <div
      className="px-2 py-1.5 flex flex-col items-center justify-center"
      style={{
        width: live.size.width,
        height: live.size.height,
        border: `${fileStyle.css} ${cssColor(file.visual.color)}`,
        borderRadius: 6,
        background: "var(--surface)",
        outline: selected ? "2px solid var(--accent)" : "none",
      }}
    >
      <TransformOverlay
        elementId={file.id}
        selected={!!selected}
        minWidth={120}
        minHeight={48}
        onPreview={live.onPreview}
        onResizeEnd={(size) =>
          useDocumentStore.getState().updateFile(file.id, { visual: { ...file.visual, size } })
        }
      />
      <div className="flex items-center justify-center gap-1.5 w-full">
        <span
          className="badge"
          style={{ background: cssColor(file.visual.color) }}
        >
          {file.fileType}
        </span>
        <InlineEdit
          className="text-[13px] truncate"
          elementId={file.id}
          value={file.name}
          onCommit={(name) => useDocumentStore.getState().updateFile(file.id, { name })}
        />
      </div>
      <Handles />
    </div>
  );
});

export const AnnotationNode = memo(({ data, selected }: NodeProps) => {
  const annotation = (data as { annotation: Annotation }).annotation;
  const v = annotation.visual;
  const url = useAssetUrl(annotation.imageAssetId);
  const live = useTransformPreview(v.size, v.rotation, v.fontSize);
  const verticalAlign = useUiStore((s) => s.verticalAlign[annotation.id]);
  const annotationStyle = useShapeStyle(annotation.id, annotation.visual.borderStyle);
  const base = {
    width: live.size.width,
    minHeight: live.size.height,
    transform: `rotate(${live.rotation}deg)`,
    outline: selected ? "2px solid var(--accent)" : "none",
  } as const;

  const setVisual = (patch: Partial<Annotation["visual"]>) =>
    useDocumentStore.getState().updateAnnotation(annotation.id, {
      visual: { ...v, ...patch },
    });

  const overlay = (minWidth: number, minHeight: number, keepAspectRatio?: boolean) => (
    <TransformOverlay
      elementId={annotation.id}
      selected={!!selected}
      minWidth={minWidth}
      minHeight={minHeight}
      {...(keepAspectRatio ? { keepAspectRatio: true } : {})}
      onPreview={live.onPreview}
      onResizeEnd={(size) => setVisual({ size })}
      rotation={live.rotation}
      onRotate={(rotation) => setVisual({ rotation })}
    />
  );

  // A corner drag scales the type with the box; an edge drag only reflows it.
  const scaleText = (size: { width: number; height: number }, corner?: boolean) =>
    setVisual(
      corner
        ? {
            size,
            fontSize: Math.max(
              8,
              Math.round(v.fontSize * (size.height / Math.max(1, v.size.height))),
            ),
          }
        : { size },
    );

  if (annotation.kind === "text") {
    // Vertically centred by default, which is what a drawn text box looks like.
    const vertical = verticalAlign ?? "middle";
    return (
      <div
        style={{
          ...base,
          display: "flex",
          flexDirection: "column",
          justifyContent:
            vertical === "top" ? "flex-start" : vertical === "bottom" ? "flex-end" : "center",
          height: live.size.height,
          color: cssColor(v.color),
          fontSize: live.fontSize ?? v.fontSize,
          fontWeight: v.fontWeight,
          fontStyle: v.fontStyle ?? "normal",
          textDecoration: v.textDecoration ?? "none",
          textAlign: v.align,
        }}
      >
        <TransformOverlay
          elementId={annotation.id}
          selected={!!selected}
          minWidth={60}
          minHeight={20}
          onPreview={live.onPreview}
          onResizeEnd={scaleText}
          rotation={live.rotation}
          onRotate={(rotation) => setVisual({ rotation })}
        />
        <InlineEdit
          elementId={annotation.id}
          value={annotation.text}
          onCommit={(text) =>
            useDocumentStore.getState().updateAnnotation(annotation.id, { text })
          }
        />
      </div>
    );
  }
  if (annotation.kind === "image") {
    return (
      <div style={base}>
        {overlay(40, 40, true)}
        {url ? (
          <img src={url} alt={annotation.text} style={{ width: "100%", height: "auto" }} />
        ) : (
          <div className="inset text-[13px] p-2">no image</div>
        )}
      </div>
    );
  }
  return (
    <div
      style={{
        ...base,
        height: live.size.height,
        background: cssColor(v.fill),
        border:
          v.borderStyle === "none"
            ? "none"
            : `${annotationStyle.css} ${cssColor(v.borderColor)}`,
        borderRadius: v.borderRadius,
      }}
    >
      {overlay(60, 40)}
      {/* A frame carries an optional label, edited in place like every other name. */}
      <div
        style={{
          position: "absolute",
          inset: 0,
          display: "flex",
          padding: 6,
          justifyContent:
            v.align === "center" ? "center" : v.align === "right" ? "flex-end" : "flex-start",
          alignItems:
            (verticalAlign ?? "top") === "middle"
              ? "center"
              : (verticalAlign ?? "top") === "bottom"
                ? "flex-end"
                : "flex-start",
          pointerEvents: "none",
        }}
      >
        <div style={{ pointerEvents: "auto", maxWidth: "100%" }}>
          <InlineEdit
            elementId={annotation.id}
            className="truncate"
            style={{
              color: cssColor(v.color),
              fontSize: live.fontSize ?? v.fontSize,
              fontWeight: v.fontWeight,
              fontStyle: v.fontStyle ?? "normal",
              textDecoration: v.textDecoration ?? "none",
            }}
            value={annotation.text}
            onCommit={(text) =>
              useDocumentStore.getState().updateAnnotation(annotation.id, { text })
            }
          />
        </div>
      </div>
      <Handles />
    </div>
  );
});
