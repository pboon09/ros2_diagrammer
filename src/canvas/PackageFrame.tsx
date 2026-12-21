import { memo } from "react";
import type { NodeProps } from "@xyflow/react";
import { PackageIcon } from "../components/icons.tsx";
import type { Package } from "../model/types.js";
import { useDocumentStore } from "../store/documentStore.js";
import { nameError } from "../validate/validate.js";
import { InlineEdit } from "./InlineEdit.tsx";

export interface PackageFrameData extends Record<string, unknown> {
  pkg: Package;
  width: number;
  height: number;
}

export const FRAME_HEADER = 30;
export const FRAME_PADDING = 20;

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
