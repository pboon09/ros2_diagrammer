import { memo, useEffect, useState } from "react";
import { Handle, Position, NodeResizer, type NodeProps } from "@xyflow/react";
import { db } from "../store/db.js";
import type { Annotation, DiagramFile, Device, Package } from "../model/types.js";

const handleStyle = { opacity: 0, width: 8, height: 8 } as const;

function Handles() {
  return (
    <>
      <Handle type="target" position={Position.Left} id="in" style={handleStyle} />
      <Handle type="source" position={Position.Right} id="out" style={handleStyle} />
    </>
  );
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

export const PackageFrameNode = memo(({ data, selected }: NodeProps) => {
  const pkg = (data as { pkg: Package }).pkg;
  const isInterface = pkg.kind === "interface";
  return (
    <div
      style={{
        width: pkg.visual.size.width,
        height: pkg.visual.size.height,
        border: `1.5px ${isInterface ? "dashed" : "solid"} ${pkg.visual.color}`,
        borderRadius: 10,
        background: `color-mix(in srgb, ${pkg.visual.color} 5%, transparent)`,
        boxShadow: selected ? `0 0 0 2px ${pkg.visual.color}` : "none",
      }}
    >
      <NodeResizer isVisible={!!selected} minWidth={200} minHeight={140} color={pkg.visual.color} />
      <div className="flex items-center gap-2 px-3 py-1.5">
        <span className="mono text-[12px] font-bold" style={{ color: pkg.visual.color }}>
          {pkg.name}
        </span>
        {isInterface && (
          <span className="text-[10px] uppercase tracking-wide" style={{ color: pkg.visual.color }}>
            interface
          </span>
        )}
        {pkg.namespace && (
          <span
            className="mono text-[10px] px-1.5 rounded"
            style={{ background: "var(--surface-2)", color: "var(--text-muted)" }}
          >
            {pkg.namespace}
          </span>
        )}
      </div>
    </div>
  );
});

export const DeviceNode = memo(({ data, selected }: NodeProps) => {
  const device = (data as { device: Device }).device;
  const url = useAssetUrl(device.imageAssetId);
  const { size, frameStyle, showLabel, labelPosition } = device.visual;
  const label = showLabel ? (
    <div className="mono text-[11px] text-center" style={{ color: "var(--text-muted)" }}>
      {device.name}
    </div>
  ) : null;

  return (
    <div style={{ width: size.width }}>
      <NodeResizer isVisible={!!selected} minWidth={48} minHeight={48} keepAspectRatio />
      {labelPosition === "above" && label}
      <div
        className="flex items-center justify-center"
        style={{
          width: size.width,
          height: size.height,
          border:
            frameStyle === "none" ? "none" : `1px ${frameStyle} var(--border-strong)`,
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
          <span className="text-[11px]" style={{ color: "var(--text-muted)" }}>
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
  return (
    <div
      className="px-2 py-1.5"
      style={{
        width: file.visual.size.width,
        minHeight: file.visual.size.height,
        border: `1px ${file.visual.borderStyle} ${file.visual.color}`,
        borderRadius: 6,
        background: "var(--surface)",
        outline: selected ? "2px solid var(--accent)" : "none",
      }}
    >
      <div className="flex items-center gap-1.5">
        <span
          className="text-[9px] uppercase px-1 rounded"
          style={{ background: file.visual.color, color: "#fff" }}
        >
          {file.fileType}
        </span>
        <span className="mono text-[11px]">{file.name}</span>
      </div>
      <Handles />
    </div>
  );
});

export const AnnotationNode = memo(({ data, selected }: NodeProps) => {
  const annotation = (data as { annotation: Annotation }).annotation;
  const v = annotation.visual;
  const url = useAssetUrl(annotation.imageAssetId);
  const base = {
    width: v.size.width,
    minHeight: v.size.height,
    transform: `rotate(${v.rotation}deg)`,
    outline: selected ? "2px solid var(--accent)" : "none",
  } as const;

  if (annotation.kind === "text") {
    return (
      <div
        style={{
          ...base,
          color: v.color,
          fontSize: v.fontSize,
          fontWeight: v.fontWeight,
          textAlign: v.align,
        }}
      >
        {annotation.text}
      </div>
    );
  }
  if (annotation.kind === "image") {
    return (
      <div style={base}>
        <NodeResizer isVisible={!!selected} minWidth={40} minHeight={40} keepAspectRatio />
        {url ? (
          <img src={url} alt={annotation.text} style={{ width: "100%", height: "auto" }} />
        ) : (
          <div className="inset text-[11px] p-2">no image</div>
        )}
      </div>
    );
  }
  return (
    <div
      style={{
        ...base,
        height: v.size.height,
        background: v.fill,
        border: v.borderStyle === "none" ? "none" : `1px ${v.borderStyle} ${v.borderColor}`,
        borderRadius: v.borderRadius,
      }}
    >
      <NodeResizer isVisible={!!selected} minWidth={60} minHeight={40} />
    </div>
  );
});
