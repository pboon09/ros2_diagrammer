import { memo, useEffect, useState } from "react";
import type { Size } from "../model/types.js";
import { Handle, Position, type NodeProps } from "@xyflow/react";
import { db } from "../store/db.js";
import type { Annotation, DiagramFile, Device } from "../model/types.js";
import { useDocumentStore } from "../store/documentStore.js";
import { InlineEdit } from "./InlineEdit.tsx";
import { TransformOverlay } from "./TransformOverlay.tsx";
import { cssColor } from "../components/ColorPicker.tsx";
import { deviceCategoryOf, fileIconFor, fileTypeOf } from "../editor/elementKinds.js";
import type { AppIcon } from "../components/icons.tsx";
import { useUiStore } from "../store/uiStore.js";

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

function useShapeStyle(id: string, fallbackStyle: "none" | "solid" | "dashed") {
  const entry = useUiStore((s) => s.shapeStyle[id]);
  const lineStyle = entry?.lineStyle ?? (fallbackStyle === "dashed" ? "dashed" : "solid");
  const width = entry?.strokeWidth ?? (fallbackStyle === "none" ? 0 : 1);
  return {
    width,
    lineStyle,
    css: width === 0 ? "none" : `${width}px ${lineStyle === "dotted" ? "dotted" : lineStyle}`,
  };
}

function useTransformPreview(size: Size, rotation = 0, fontSize?: number) {
  const [preview, setPreview] = useState<
    { size?: Size; rotation?: number; corner?: boolean } | null
  >(null);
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

function ElementCard({
  id,
  icon: Icon,
  imageUrl,
  color,
  kind,
  name,
  detail,
  mono,
  dashed,
  selected,
  live,
  onRename,
  onResizeEnd,
}: {
  id: string;
  icon: AppIcon;
  imageUrl?: string | null;
  color: string;
  kind: string;
  name: string;
  detail: string;
  mono: boolean;
  dashed: boolean;
  selected: boolean;
  live: ReturnType<typeof useTransformPreview>;
  onRename: (name: string) => void;
  onResizeEnd: (size: Size) => void;
}) {
  return (
    <div
      className={`element-card${dashed ? " is-dashed" : ""}`}
      style={{
        width: Math.max(CARD_MIN_WIDTH, live.size.width),
        minHeight: Math.max(CARD_MIN_HEIGHT, Math.min(live.size.height, 160)),
        ["--card-accent" as string]: cssColor(color),
      }}
    >
      <TransformOverlay
        elementId={id}
        selected={selected}
        minWidth={CARD_MIN_WIDTH}
        minHeight={CARD_MIN_HEIGHT}
        onPreview={live.onPreview}
        onResizeEnd={onResizeEnd}
      />
      <span className={`element-card-icon${imageUrl ? " has-image" : ""}`}>
        {imageUrl ? <img src={imageUrl} alt="" /> : <Icon size={22} />}
      </span>
      <span className="element-card-body">
        <span className="element-card-kind">{kind}</span>
        <InlineEdit
          className={`element-card-name${mono ? " mono" : ""}`}
          elementId={id}
          value={name}
          onCommit={onRename}
        />
        {detail && <span className="element-card-detail">{detail}</span>}
      </span>
    </div>
  );
}

const CARD_MIN_WIDTH = 180;
const CARD_MIN_HEIGHT = 56;
const DEFAULT_FILE_COLORS = new Set(["token:text-muted", "#C0392B"]);

export const DeviceNode = memo(({ data, selected }: NodeProps) => {
  const device = (data as { device: Device }).device;
  const url = useAssetUrl(device.imageAssetId);
  const live = useTransformPreview(device.visual.size);
  const category = deviceCategoryOf(device.category);
  return (
    <div>
      <ElementCard
        id={device.id}
        icon={category.icon}
        imageUrl={url}
        color={category.color}
        kind={category.label}
        name={device.name}
        detail={device.description.split("\n")[0] ?? ""}
        mono={false}
        dashed={device.visual.frameStyle === "dashed"}
        selected={!!selected}
        live={live}
        onRename={(name) => useDocumentStore.getState().updateDevice(device.id, { name })}
        onResizeEnd={(size) =>
          useDocumentStore.getState().updateDevice(device.id, { visual: { ...device.visual, size } })
        }
      />
      <Handles />
    </div>
  );
});

export const FileNode = memo(({ data, selected }: NodeProps) => {
  const file = (data as { file: DiagramFile }).file;
  const live = useTransformPreview(file.visual.size);
  const type = fileTypeOf(file.fileType);
  const color = DEFAULT_FILE_COLORS.has(file.visual.color) ? type.color : file.visual.color;
  return (
    <div>
      <ElementCard
        id={file.id}
        icon={fileIconFor(file.name, file.fileType)}
        color={color}
        kind={`${type.label} file`}
        name={file.name}
        detail={file.description.split("\n")[0] ?? ""}
        mono
        dashed={file.visual.borderStyle === "dashed"}
        selected={!!selected}
        live={live}
        onRename={(name) => useDocumentStore.getState().updateFile(file.id, { name })}
        onResizeEnd={(size) => useDocumentStore.getState().updateFile(file.id, { visual: { ...file.visual, size } })}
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
