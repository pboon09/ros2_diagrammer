import { memo, useEffect, useState } from "react";
import type { Size, Vec2 } from "../model/types.js";
import { Handle, Position, useReactFlow, type NodeProps } from "@xyflow/react";
import { db } from "../store/db.js";
import type { Annotation, DiagramFile, Device } from "../model/types.js";
import { useDocumentStore } from "../store/documentStore.js";
import { InlineEdit } from "./InlineEdit.tsx";
import { TransformOverlay } from "./TransformOverlay.tsx";
import { cssColor } from "../ui/ColorPicker.tsx";
import { deviceCategoryOf, fileTypeOf } from "../ui/elementKinds.js";
import { TypedShape } from "./TypedShape.tsx";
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

/**
 * Four sides on every element. In loose connection mode either handle of a
 * side can start or finish a drag, so a line goes any direction from any side.
 */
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
  // Width 0 means no border everywhere: shapes, frames and edges alike.
  const width = entry?.strokeWidth ?? (fallbackStyle === "none" ? 0 : 1);
  return {
    width,
    lineStyle,
    css: width === 0 ? "none" : `${width}px ${lineStyle === "dotted" ? "dotted" : lineStyle}`,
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
  const live = useTransformPreview(device.visual.size);
  const category = deviceCategoryOf(device.category);
  return (
    <div style={{ width: live.size.width }}>
      <TypedShape
        selected={!!selected}
        live={live}
        spec={{
          id: device.id,
          icon: category.icon,
          typeLabel: category.label,
          color: category.color,
          text: device.name,
          size: live.size,
          borderStyle: device.visual.frameStyle,
          imageUrl: url,
          minWidth: 96,
          minHeight: 72,
          onRename: (name) =>
            useDocumentStore.getState().updateDevice(device.id, { name }),
          onResizeEnd: (size) =>
            useDocumentStore
              .getState()
              .updateDevice(device.id, { visual: { ...device.visual, size } }),
        }}
      />
      <Handles />
    </div>
  );
});

export const FileNode = memo(({ data, selected }: NodeProps) => {
  const file = (data as { file: DiagramFile }).file;
  const live = useTransformPreview(file.visual.size);
  const type = fileTypeOf(file.fileType);
  return (
    <div style={{ width: live.size.width }}>
      <TypedShape
        selected={!!selected}
        live={live}
        spec={{
          id: file.id,
          icon: type.icon,
          typeLabel: type.label,
          color: file.visual.color,
          text: file.name,
          size: live.size,
          borderStyle: file.visual.borderStyle,
          minWidth: 120,
          minHeight: 72,
          onRename: (name) => useDocumentStore.getState().updateFile(file.id, { name }),
          onResizeEnd: (size) =>
            useDocumentStore.getState().updateFile(file.id, { visual: { ...file.visual, size } }),
        }}
      />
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
        className="annotation-box"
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
        <Handles />
      </div>
    );
  }
  if (annotation.kind === "image") {
    return (
      <div className="annotation-box" style={base}>
        {overlay(40, 40, true)}
        {url ? (
          <img src={url} alt={annotation.text} style={{ width: "100%", height: "auto" }} />
        ) : (
          <div className="inset text-[13px] p-2">no image</div>
        )}
        <Handles />
      </div>
    );
  }
  return (
    <div
      className="annotation-box"
      style={{
        ...base,
        height: live.size.height,
        background: cssColor(v.fill),
        // Same rule as every other shape: width 0, or no style, means no border.
        border:
          annotationStyle.css === "none"
            ? "none"
            : `${annotationStyle.css} ${cssColor(v.borderColor)}`,
        borderRadius: v.borderRadius,
      }}
    >
      {overlay(60, 40)}
      <Handles />
    </div>
  );
});
