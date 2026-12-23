import type { CommunicationKind } from "../model/types.js";
import { DiagramEdge } from "./DiagramEdge.tsx";
import { InterfaceEdge } from "./InterfaceEdge.tsx";
import { NodeCardNode } from "./NodeCardNode.tsx";
import { AnnotationNode, DeviceNode, FileNode } from "./OtherNodes.tsx";
import { PackageFrame } from "./PackageFrame.tsx";

export const nodeTypes = {
  packageFrame: PackageFrame,
  rosNode: NodeCardNode,
  device: DeviceNode,
  file: FileNode,
  annotation: AnnotationNode,
};
export const edgeTypes = { diagram: DiagramEdge, iface: InterfaceEdge };

export const AUTO_COLOR: Record<CommunicationKind, string> = {
  topic: "var(--publisher)",
  service: "var(--serviceServer)",
  action: "var(--actionServer)",
  physical: "var(--text-muted)",
};

export const ZOOMED_OUT = 0.5;
export const NODE_CARD_FALLBACK_HEIGHT = 120;
