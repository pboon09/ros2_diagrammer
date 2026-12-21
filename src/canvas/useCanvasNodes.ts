import { useCallback, useMemo } from "react";
import type { Node } from "@xyflow/react";
import type { DiagramDocument, Endpoint, EndpointRole } from "../model/types.js";
import { useUiStore } from "../store/uiStore.js";
import type { computeHighlight } from "./highlight.js";
import type { NodeCardData } from "./NodeCardNode.tsx";

type UiState = ReturnType<typeof useUiStore.getState>;

interface UseCanvasNodesParams {
  doc: DiagramDocument;
  hiddenIds: UiState["hiddenIds"];
  isolatedName: UiState["isolatedName"];
  locked: UiState["locked"];
  conflicted: UiState["conflictedEndpointIds"];
  highlight: ReturnType<typeof computeHighlight>;
  highlighting: boolean;
  onAddEndpoint: (nodeId: string, role: EndpointRole) => void;
  onSelectEndpoint: (endpointId: string) => void;
}

export function useCanvasNodes({
  doc,
  hiddenIds,
  isolatedName,
  locked,
  conflicted,
  highlight,
  highlighting,
  onAddEndpoint,
  onSelectEndpoint,
}: UseCanvasNodesParams): Node[] {
  const adding = useUiStore((s) => s.addingEndpoint);
  const isolatedNodeIds = useMemo(() => {
    if (!isolatedName) return null;
    const ids = new Set<string>();
    for (const connection of doc.connections) {
      if (connection.label !== isolatedName) continue;
      ids.add(connection.sourceElementId);
      ids.add(connection.targetElementId);
    }
    return ids;
  }, [doc.connections, isolatedName]);

  const packagesById = useMemo(
    () => new Map(doc.packages.map((p) => [p.id, p])),
    [doc.packages],
  );

  const endpointsByNode = useMemo(() => {
    const map = new Map<string, Endpoint[]>();
    for (const endpoint of doc.endpoints) {
      const list = map.get(endpoint.nodeId);
      if (list) list.push(endpoint);
      else map.set(endpoint.nodeId, [endpoint]);
    }
    return map;
  }, [doc.endpoints]);

  const dimStyles = useMemo(
    () => ({
      isolated: { style: { opacity: 0.18 } },
      unrelated: { style: { opacity: 0.15 } },
      none: {},
    }),
    [],
  );

  const dimmed = useCallback(
    (id: string) => {
      if (isolatedNodeIds && !isolatedNodeIds.has(id)) return dimStyles.isolated;
      if (highlighting && !highlight.nodeIds.has(id)) return dimStyles.unrelated;
      return dimStyles.none;
    },
    [isolatedNodeIds, highlighting, highlight, dimStyles],
  );

  const cards: Node[] = useMemo(
    () =>
      doc.nodes
        .filter((n) => !hiddenIds.has(n.id))
        .map((node) => {
          const data: NodeCardData = {
            node,
            pkg: node.packageId ? (packagesById.get(node.packageId) ?? null) : null,
            endpoints: endpointsByNode.get(node.id) ?? [],
            showPrefix: doc.settings.showInterfacePackagePrefix,
            resolvedNames: doc.settings.topicNameDisplay === "resolved",
            related: highlighting && highlight.nodeIds.has(node.id),
            conflictedEndpointIds: conflicted,
            highlightedEndpointIds: highlight.endpointIds,
            onAddEndpoint,
            onSelectEndpoint,
            adding: adding && adding.nodeId === node.id ? adding.role : null,
          };
          return {
            id: node.id,
            type: "rosNode",
            position: node.visual.position,
            data: data as unknown as Record<string, unknown>,
            ...dimmed(node.id),
          };
        }),
    [
      doc.nodes,
      doc.settings.showInterfacePackagePrefix,
      doc.settings.topicNameDisplay,
      hiddenIds,
      packagesById,
      endpointsByNode,
      highlighting,
      highlight,
      conflicted,
      dimmed,
      onAddEndpoint,
      onSelectEndpoint,
      adding,
    ],
  );

  const devices: Node[] = useMemo(
    () =>
      doc.devices
        .filter((d) => !hiddenIds.has(d.id))
        .map((device) => ({
          id: device.id,
          type: "device",
          position: device.visual.position,
          data: { device },
          ...dimmed(device.id),
        })),
    [doc.devices, hiddenIds, dimmed],
  );

  const files: Node[] = useMemo(
    () =>
      doc.files
        .filter((f) => !hiddenIds.has(f.id))
        .map((file) => ({
          id: file.id,
          type: "file",
          position: file.visual.position,
          data: { file },
          ...dimmed(file.id),
        })),
    [doc.files, hiddenIds, dimmed],
  );

  const annotations: Node[] = useMemo(
    () =>
      doc.annotations
        .filter((a) => !hiddenIds.has(a.id))
        .map((annotation) => ({
          id: annotation.id,
          type: "annotation",
          position: annotation.visual.position,
          data: { annotation },
          ...dimmed(annotation.id),
          zIndex: annotation.visual.zIndex,
        })),
    [doc.annotations, hiddenIds, dimmed],
  );

  const derivedNodesRaw: Node[] = useMemo(
    () => [...annotations, ...devices, ...files, ...cards],
    [annotations, devices, files, cards],
  );

  const derivedNodes: Node[] = useMemo(
    () =>
      locked.length === 0
        ? derivedNodesRaw
        : derivedNodesRaw.map((node) =>
            locked.includes(node.id)
              ? { ...node, draggable: false, selectable: false, className: "is-locked" }
              : node,
          ),
    [derivedNodesRaw, locked],
  );

  return derivedNodes;
}
