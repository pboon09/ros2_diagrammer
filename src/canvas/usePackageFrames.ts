import { useEffect, useMemo, useRef, type Dispatch, type MutableRefObject, type SetStateAction } from "react";
import type { Node } from "@xyflow/react";
import type { DiagramDocument, DiagramFile } from "../model/types.js";
import type { useUiStore } from "../store/uiStore.js";
import type { NodeCardData } from "./NodeCardNode.tsx";
import { FRAME_HEADER, FRAME_PADDING, type PackageFrameData } from "./PackageFrame.tsx";
import { NODE_CARD_FALLBACK_HEIGHT } from "./canvasConfig.js";

type UiState = ReturnType<typeof useUiStore.getState>;

export function usePackageFrames(
  nodes: Node[],
  setNodes: Dispatch<SetStateAction<Node[]>>,
  packages: DiagramDocument["packages"],
  hiddenIds: UiState["hiddenIds"],
): MutableRefObject<Node[]> {
  useEffect(() => {
    setNodes((current) => {
      const byPkg = new Map<string, Node[]>();
      for (const n of current) {
        const pkgId =
          n.type === "rosNode"
            ? (n.data as unknown as NodeCardData).node.packageId
            : n.type === "file"
              ? (n.data as { file: DiagramFile }).file.packageId
              : null;
        if (pkgId) byPkg.set(pkgId, [...(byPkg.get(pkgId) ?? []), n]);
      }
      const wanted = new Map<string, Node>();
      for (const pkg of packages) {
        const members = byPkg.get(pkg.id);
        if (!members?.length || !pkg.visual.showFrame || hiddenIds.has(pkg.id)) continue;
        let left = Infinity, top = Infinity, right = -Infinity, bottom = -Infinity;
        for (const m of members) {
          const fallback =
            m.type === "rosNode"
              ? { w: (m.data as unknown as NodeCardData).node.visual.width, h: NODE_CARD_FALLBACK_HEIGHT }
              : { w: (m.data as { file: DiagramFile }).file.visual.size.width, h: 56 };
          left = Math.min(left, m.position.x);
          top = Math.min(top, m.position.y);
          right = Math.max(right, m.position.x + (m.measured?.width ?? fallback.w));
          bottom = Math.max(bottom, m.position.y + (m.measured?.height ?? fallback.h));
        }
        const width = Math.round(right - left + FRAME_PADDING * 2);
        const height = Math.round(bottom - top + FRAME_PADDING * 2 + FRAME_HEADER);
        const data: PackageFrameData = { pkg, width, height };
        wanted.set(pkg.id, {
          id: pkg.id,
          type: "packageFrame",
          position: { x: left - FRAME_PADDING, y: top - FRAME_PADDING - FRAME_HEADER },
          width,
          height,
          measured: { width, height },
          zIndex: -1,
          dragHandle: ".package-frame-label",
          data,
        });
      }
      let changed = false;
      const next: Node[] = [];
      for (const n of current) {
        if (n.type !== "packageFrame") {
          next.push(n);
          continue;
        }
        const want = wanted.get(n.id);
        wanted.delete(n.id);
        if (!want) {
          changed = true;
          continue;
        }
        const d = n.data as PackageFrameData;
        const same =
          d.pkg === (want.data as PackageFrameData).pkg &&
          d.width === want.width && d.height === want.height &&
          n.position.x === want.position.x && n.position.y === want.position.y;
        if (same) next.push(n);
        else {
          changed = true;
          next.push({ ...want, selected: n.selected ?? false });
        }
      }
      if (wanted.size) {
        changed = true;
        next.unshift(...wanted.values());
      }
      return changed ? next : current;
    });
  }, [nodes, packages, hiddenIds]);
  const frames = useMemo(() => nodes.filter((n) => n.type === "packageFrame"), [nodes]);
  const framesRef = useRef(frames);
  framesRef.current = frames;
  return framesRef;
}
