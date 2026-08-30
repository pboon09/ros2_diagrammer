import type { LucideIcon } from "lucide-react";
import type { Size } from "../model/types.js";
import { InlineEdit } from "./InlineEdit.tsx";
import { TransformOverlay } from "./TransformOverlay.tsx";
import { cssColor } from "../ui/ColorPicker.tsx";
import { useUiStore } from "../ui/uiStore.js";

/**
 * Everything a device and a file have in common on canvas: type icon, type
 * label, then the user's own text. Only the icon set and the type list differ,
 * so the two cannot drift apart again.
 */
export interface TypedShapeSpec {
  id: string;
  icon: LucideIcon;
  typeLabel: string;
  color: string;
  text: string;
  size: Size;
  borderStyle: "none" | "solid" | "dashed";
  imageUrl?: string | null;
  minWidth: number;
  minHeight: number;
  keepAspectRatio?: boolean;
  onRename: (next: string) => void;
  onResizeEnd: (size: Size) => void;
}

const JUSTIFY = { top: "flex-start", middle: "center", bottom: "flex-end" } as const;

export function TypedShape({
  spec,
  selected,
  live,
}: {
  spec: TypedShapeSpec;
  selected: boolean;
  live: { size: Size; onPreview: (next: { size?: Size; rotation?: number; corner?: boolean } | null) => void };
}) {
  const style = useUiStore((s) => s.shapeStyle[spec.id]);
  const vertical = useUiStore((s) => s.verticalAlign[spec.id]) ?? "middle";
  const lineStyle = style?.lineStyle ?? (spec.borderStyle === "dashed" ? "dashed" : "solid");
  // Width is the authority: 0 means no border, and any width above 0 draws even
  // if the stored style still says "none". Otherwise the control does nothing.
  const width = style?.strokeWidth ?? (spec.borderStyle === "none" ? 0 : 1);
  const border = width === 0 ? "none" : `${width}px ${lineStyle} ${cssColor(spec.color)}`;
  const Icon = spec.icon;
  const fontSize = style?.fontSize ?? 13;
  const textAlign = style?.textAlign ?? "center";
  const size = live.size;

  return (
    <div
      className="typed-shape"
      style={{
        width: size.width,
        height: size.height,
        border,
        borderRadius: 6,
        background: spec.imageUrl ? "transparent" : "var(--surface)",
        justifyContent: JUSTIFY[vertical],
        alignItems:
          textAlign === "left" ? "flex-start" : textAlign === "right" ? "flex-end" : "center",
      }}
    >
      <TransformOverlay
        elementId={spec.id}
        selected={selected}
        minWidth={spec.minWidth}
        minHeight={spec.minHeight}
        {...(spec.keepAspectRatio ? { keepAspectRatio: true } : {})}
        onPreview={live.onPreview}
        onResizeEnd={spec.onResizeEnd}
      />
      {spec.imageUrl ? (
        <img
          src={spec.imageUrl}
          alt={spec.text}
          style={{ maxWidth: "100%", maxHeight: "60%", objectFit: "contain" }}
        />
      ) : (
        <Icon
          size={Math.max(16, Math.min(size.width, size.height) * 0.32)}
          style={{ color: cssColor(spec.color), flexShrink: 0 }}
        />
      )}
      <span className="typed-shape-type" style={{ color: cssColor(spec.color) }}>
        {spec.typeLabel}
      </span>
      <InlineEdit
        className="typed-shape-text"
        style={{ fontSize, textAlign, color: style?.textColor ? cssColor(style.textColor) : undefined }}
        elementId={spec.id}
        value={spec.text}
        onCommit={spec.onRename}
      />
    </div>
  );
}
