import { useCallback, useMemo, useRef } from "react";
import {
  Background,
  BackgroundVariant,
  Controls,
  MarkerType,
  MiniMap,
  ReactFlow,
  type Edge,
  type Node,
  type NodeChange,
  type OnConnect,
  type Connection,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { computeDerivedEdges } from "../model/autoConnect.js";
import type { EndpointRole, Vec2 } from "../model/types.js";
import { overrideKey } from "../model/types.js";
import { useDocumentStore } from "../store/documentStore.js";
import { DiagramEdge } from "./DiagramEdge.tsx";
import { NodeCardNode, type NodeCardData } from "./NodeCardNode.tsx";
import {
  AnnotationNode,
  DeviceNode,
  FileNode,
  PackageFrameNode,
} from "./OtherNodes.tsx";
import { roleColor } from "./roles.js";

const nodeTypes = {
  rosNode: NodeCardNode,
  packageFrame: PackageFrameNode,
  device: DeviceNode,
  file: FileNode,
  annotation: AnnotationNode,
};
const edgeTypes = { diagram: DiagramEdge };

export interface CanvasProps {
  hiddenIds: Set<string>;
  isolatedName: string | null;
  onAddEndpoint: (nodeId: string, role: EndpointRole) => void;
  onSelectEndpoint: (endpointId: string) => void;
}

export function Canvas({
  hiddenIds,
  isolatedName,
  onAddEndpoint,
  onSelectEndpoint,
}: CanvasProps) {
  const doc = useDocumentStore((s) => s.doc);
  const selection = useDocumentStore((s) => s.selection);
  const setSelection = useDocumentStore((s) => s.setSelection);
  const moveElements = useDocumentStore((s) => s.moveElements);
  const setEdgeOverride = useDocumentStore((s) => s.setEdgeOverride);
  const addManualConnection = useDocumentStore((s) => s.addManualConnection);

  const dragOrigin = useRef<{ id: string; start: Vec2; members: string[] } | null>(null);

  const derived = useMemo(() => computeDerivedEdges(doc), [doc]);

  const mismatched = useMemo(() => {
    const ids = new Set<string>();
    for (const edge of derived) {
      if (!edge.typeMismatch) continue;
      ids.add(edge.sourceEndpointId);
      ids.add(edge.targetEndpointId);
    }
    return ids;
  }, [derived]);

  const connectedEndpointIds = useMemo(() => {
    const ids = new Set<string>();
    for (const edge of derived) {
      ids.add(edge.sourceEndpointId);
      ids.add(edge.targetEndpointId);
    }
    return ids;
  }, [derived]);

  const unconnected = useMemo(() => {
    const ids = new Set<string>();
    for (const endpoint of doc.endpoints) {
      if (!connectedEndpointIds.has(endpoint.id)) ids.add(endpoint.id);
    }
    return ids;
  }, [doc.endpoints, connectedEndpointIds]);

  const isolatedNodeIds = useMemo(() => {
    if (!isolatedName) return null;
    const ids = new Set<string>();
    for (const edge of derived) {
      if (edge.resolvedName !== isolatedName) continue;
      ids.add(edge.sourceNodeId);
      ids.add(edge.targetNodeId);
    }
    return ids;
  }, [derived, isolatedName]);

  const packagesById = useMemo(
    () => new Map(doc.packages.map((p) => [p.id, p])),
    [doc.packages],
  );

  const nodes: Node[] = useMemo(() => {
    const dimmed = (id: string) =>
      isolatedNodeIds && !isolatedNodeIds.has(id)
        ? { style: { opacity: 0.18 } }
        : {};

    const frames: Node[] = doc.packages
      .filter((p) => p.visual.showFrame && !hiddenIds.has(p.id))
      .map((pkg) => ({
        id: pkg.id,
        type: "packageFrame",
        position: pkg.visual.position,
        data: { pkg },
        selected: selection.includes(pkg.id),
        // A frame is an ordinary node behind the cards, never a React Flow parent.
        zIndex: -1,
        ...dimmed(pkg.id),
      }));

    const cards: Node[] = doc.nodes
      .filter((n) => !hiddenIds.has(n.id))
      .map((node) => {
        const data: NodeCardData = {
          node,
          pkg: node.packageId ? (packagesById.get(node.packageId) ?? null) : null,
          endpoints: doc.endpoints.filter((e) => e.nodeId === node.id),
          showPrefix: doc.settings.showInterfacePackagePrefix,
          resolvedNames: doc.settings.topicNameDisplay === "resolved",
          mismatchedEndpointIds: mismatched,
          unconnectedEndpointIds: unconnected,
          onAddEndpoint,
          onSelectEndpoint,
        };
        return {
          id: node.id,
          type: "rosNode",
          position: node.visual.position,
          data: data as unknown as Record<string, unknown>,
          selected: selection.includes(node.id),
          ...dimmed(node.id),
        };
      });

    const devices: Node[] = doc.devices
      .filter((d) => !hiddenIds.has(d.id))
      .map((device) => ({
        id: device.id,
        type: "device",
        position: device.visual.position,
        data: { device },
        selected: selection.includes(device.id),
      }));

    const files: Node[] = doc.files
      .filter((f) => !hiddenIds.has(f.id))
      .map((file) => ({
        id: file.id,
        type: "file",
        position: file.visual.position,
        data: { file },
        selected: selection.includes(file.id),
      }));

    const annotations: Node[] = doc.annotations
      .filter((a) => !hiddenIds.has(a.id))
      .map((annotation) => ({
        id: annotation.id,
        type: "annotation",
        position: annotation.visual.position,
        data: { annotation },
        selected: selection.includes(annotation.id),
        zIndex: annotation.visual.zIndex,
      }));

    return [...frames, ...annotations, ...devices, ...files, ...cards];
  }, [
    doc,
    hiddenIds,
    selection,
    packagesById,
    mismatched,
    unconnected,
    isolatedNodeIds,
    onAddEndpoint,
    onSelectEndpoint,
  ]);

  const onWaypointsChange = useCallback(
    (key: string, waypoints: Vec2[]) => setEdgeOverride(key, { waypoints }),
    [setEdgeOverride],
  );

  const edges: Edge[] = useMemo(() => {
    const visibleNode = (id: string) => !hiddenIds.has(id);

    const derivedEdges: Edge[] = derived
      .filter((edge) => visibleNode(edge.sourceNodeId) && visibleNode(edge.targetNodeId))
      .map((edge) => {
        const visual = doc.edgeOverrides[edge.key] ?? {};
        const role = edge.communication === "topic" ? "publisher" : "serviceClient";
        return {
          id: edge.key,
          source: edge.sourceNodeId,
          target: edge.targetNodeId,
          sourceHandle: edge.sourceEndpointId,
          targetHandle: edge.targetEndpointId,
          type: "diagram",
          hidden: visual.hidden === true,
          markerEnd: { type: MarkerType.ArrowClosed, width: 14, height: 14 },
          data: {
            visual: {
              color: edge.typeMismatch ? "var(--error)" : roleColor(role),
              shape: doc.settings.defaultEdgeShape,
              ...visual,
            },
            label: edge.resolvedName,
            overrideKey: edge.key,
            onWaypointsChange,
          },
        } satisfies Edge;
      });

    const manualEdges: Edge[] = doc.connections
      .filter((c) => visibleNode(c.sourceElementId) && visibleNode(c.targetElementId))
      .map((connection) => ({
        id: connection.id,
        source: connection.sourceElementId,
        target: connection.targetElementId,
        type: "diagram",
        hidden: connection.visual.hidden === true,
        markerEnd: { type: MarkerType.ArrowClosed, width: 14, height: 14 },
        data: {
          visual: connection.visual,
          label: connection.label,
          overrideKey: connection.id,
          onWaypointsChange,
        },
      }));

    return [...derivedEdges, ...manualEdges];
  }, [derived, doc.edgeOverrides, doc.connections, doc.settings.defaultEdgeShape, hiddenIds, onWaypointsChange]);

  const onNodesChange = useCallback(
    (changes: NodeChange[]) => {
      const moves: { id: string; position: Vec2 }[] = [];
      for (const change of changes) {
        if (change.type === "position" && change.position && change.dragging === false) {
          moves.push({ id: change.id, position: change.position });
        }
      }
      if (moves.length) moveElements(moves);
    },
    [moveElements],
  );

  const onNodeDragStart = useCallback(
    (_: unknown, node: Node) => {
      const pkg = doc.packages.find((p) => p.id === node.id);
      if (!pkg) {
        dragOrigin.current = null;
        return;
      }
      // Group drag over the packageId member set — the only thing React Flow
      // parenting would have given us, and it costs about twenty lines.
      dragOrigin.current = {
        id: pkg.id,
        start: { ...pkg.visual.position },
        members: doc.nodes.filter((n) => n.packageId === pkg.id).map((n) => n.id),
      };
    },
    [doc.packages, doc.nodes],
  );

  const onNodeDrag = useCallback(
    (_: unknown, node: Node) => {
      const origin = dragOrigin.current;
      if (!origin || origin.id !== node.id || origin.members.length === 0) return;
      const dx = node.position.x - origin.start.x;
      const dy = node.position.y - origin.start.y;
      if (dx === 0 && dy === 0) return;
      const moves = origin.members
        .map((id) => doc.nodes.find((n) => n.id === id))
        .filter(Boolean)
        .map((member) => ({
          id: member!.id,
          position: {
            x: member!.visual.position.x + dx,
            y: member!.visual.position.y + dy,
          },
        }));
      moveElements([{ id: node.id, position: node.position }, ...moves]);
      origin.start = { ...node.position };
    },
    [doc.nodes, moveElements],
  );

  const onNodeDragStop = useCallback(() => {
    dragOrigin.current = null;
  }, []);

  /** React Flow fires this on every render, so only a real change may reach the store. */
  const onSelectionChange = useCallback(
    ({ nodes: selected }: { nodes: Node[] }) => {
      const ids = selected.map((n) => n.id);
      const current = useDocumentStore.getState().selection;
      if (ids.length === current.length && ids.every((id, i) => id === current[i])) {
        return;
      }
      setSelection(ids);
    },
    [setSelection],
  );

  const onConnect: OnConnect = useCallback(
    (connection: Connection) => {
      if (!connection.source || !connection.target) return;
      const isEndpointHandle = (handle: string | null | undefined) =>
        !!handle && doc.endpoints.some((e) => e.id === handle);
      // Endpoint-to-endpoint wiring is auto-connect's job; a hand-drawn edge
      // between boxes is always a physical wire.
      if (isEndpointHandle(connection.sourceHandle) && isEndpointHandle(connection.targetHandle)) {
        return;
      }
      addManualConnection(connection.source, connection.target, "");
    },
    [doc.endpoints, addManualConnection],
  );

  return (
    <ReactFlow
      nodes={nodes}
      edges={edges}
      nodeTypes={nodeTypes}
      edgeTypes={edgeTypes}
      onNodesChange={onNodesChange}
      onNodeDragStart={onNodeDragStart}
      onNodeDrag={onNodeDrag}
      onNodeDragStop={onNodeDragStop}
      onConnect={onConnect}
      onSelectionChange={onSelectionChange}
      snapToGrid={doc.settings.snapToGrid}
      snapGrid={[doc.settings.gridSize, doc.settings.gridSize]}
      minZoom={0.1}
      maxZoom={4}
      fitView
      proOptions={{ hideAttribution: true }}
      style={{ background: "var(--bg-canvas)" }}
    >
      <Background variant={BackgroundVariant.Dots} gap={16} size={1} color="var(--dot)" />
      <MiniMap pannable zoomable style={{ background: "var(--surface-2)" }} />
      <Controls />
    </ReactFlow>
  );
}
