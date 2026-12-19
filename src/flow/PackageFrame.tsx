import { memo } from "react";
import type { NodeProps } from "@xyflow/react";
import { Package as PackageIcon } from "lucide-react";
import type { Package } from "../model/types.js";
import { useDocumentStore } from "../store/documentStore.js";
import { nameError } from "../validate.js";
import { InlineEdit } from "./InlineEdit.tsx";

export interface PackageFrameData extends Record<string, unknown> {
  pkg: Package;
  width: number;
  height: number;
}

/** Height of the name bar; Canvas leaves this much room above the members. */
export const FRAME_HEADER = 30;
/** Space between the frame and the nodes inside it. */
export const FRAME_PADDING = 20;

/**
 * The box behind a package's nodes. It is sized from its members on every
 * render, never stored, so it always fits. Only the name bar takes the
 * pointer: the body lets clicks and marquees through to the canvas.
 */
function PackageFrameImpl({ data, selected }: NodeProps) {
  const { pkg, width, height } = data as PackageFrameData;
  const color = pkg.visual.color || "var(--accent)";
  return (
    <div
      className="package-frame"
      style={{
        width,
        height,
        borderColor: color,
        boxShadow: selected ? `0 0 0 2px ${color}` : undefined,
      }}
    >
      <div
        className="package-frame-label"
        style={{ color }}
        title="Drag to move the package, click to edit it"
      >
        <PackageIcon size={14} />
        <InlineEdit
          elementId={pkg.id}
          value={pkg.name}
          validate={(v) => nameError("token", v)}
          onCommit={(name) => useDocumentStore.getState().updatePackage(pkg.id, { name })}
        />
      </div>
    </div>
  );
}

export const PackageFrame = memo(PackageFrameImpl);
