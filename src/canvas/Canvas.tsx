import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  applyNodeChanges,
  Background,
  BackgroundVariant,
  ConnectionMode,
  MiniMap,
  ReactFlow,
  useReactFlow,
  useViewport,
  type Node,
  type NodeChange,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import type { EndpointRole } from "../model/types.js";
import { isEmptyDocument } from "../store/emptyDocument.js";
import { useDocumentStore } from "../store/documentStore.js";
import { useUiStore } from "../store/uiStore.js";
import { computeHighlight, isHighlighting } from "./highlight.js";
import { ConnectionPreview } from "./ConnectionPreview.tsx";
import { edgeTypes, nodeTypes, ZOOMED_OUT } from "./canvasConfig.js";
import { useCanvasNodes } from "./useCanvasNodes.js";
import { useCanvasEdges } from "./useCanvasEdges.js";
import { usePackageFrames } from "./usePackageFrames.js";
import { useNodeDrag } from "./useNodeDrag.js";
import { useCanvasConnections } from "./useCanvasConnections.js";
import { usePaneInteractions } from "./usePaneInteractions.js";

export interface CanvasProps {
  onAddEndpoint: (nodeId: string, role: EndpointRole) => void;
  onSelectEndpoint: (endpointId: string) => void;
  inspectorOpen: boolean;
}

export function Canvas({ onAddEndpoint, onSelectEndpoint, inspectorOpen }: CanvasProps) {
  const doc = useDocumentStore((s) => s.doc);
  const selection = useDocumentStore((s) => s.selection);
  const setSelection = useDocumentStore((s) => s.setSelection);
  const moveElements = useDocumentStore((s) => s.moveElements);
  const addConnection = useDocumentStore((s) => s.addConnection);
  const updateConnection = useDocumentStore((s) => s.updateConnection);

  const hiddenIds = useUiStore((s) => s.hiddenIds);
  const isolatedName = useUiStore((s) => s.isolatedName);
  const showMinimap = useUiStore((s) => s.showMinimap);
  const locked = useUiStore((s) => s.locked);
  const focus = useUiStore((s) => s.focus);
  const highlightEnabled = useUiStore((s) => s.highlightEnabled);

  const highlight = useMemo(
    () => computeHighlight(doc, highlightEnabled ? focus : null),
    [doc, focus, highlightEnabled],
  );
  const highlighting = isHighlighting(highlight);
  const conflicted = useUiStore((s) => s.conflictedEndpointIds);

  const { setViewport, fitView } = useReactFlow();
  const { zoom } = useViewport();

  useEffect(() => {
    document.documentElement.style.setProperty("--rf-zoom", String(zoom));
    document.documentElement.classList.toggle("is-zoomed-out", zoom < ZOOMED_OUT);
  }, [zoom]);
  useEffect(
    () => () => {
      document.documentElement.classList.remove("is-zoomed-out");
    },
    [],
  );
  const docRef = useRef(doc);
  docRef.current = doc;

  const derivedNodes = useCanvasNodes({
    doc,
    hiddenIds,
    isolatedName,
    locked,
    conflicted,
    highlight,
    highlighting,
    onAddEndpoint,
    onSelectEndpoint,
  });

  const [nodes, setNodes] = useState<Node[]>(derivedNodes);

  useEffect(() => {
    setNodes((current) => {
      const selectedIds = new Set(current.filter((n) => n.selected).map((n) => n.id));
      const keptFrames = current.filter((n) => n.type === "packageFrame");
      return [
        ...keptFrames,
        ...derivedNodes.map((node) =>
          selectedIds.has(node.id) ? { ...node, selected: true } : node,
        ),
      ];
    });
  }, [derivedNodes]);

  useEffect(() => {
    const ui = useUiStore.getState();
    if (!ui.focus) return;
    const endpoint = docRef.current.endpoints.find((e) => e.id === ui.focus?.id);
    if (!endpoint || !selection.includes(endpoint.nodeId)) ui.setFocus(null);
  }, [selection]);

  useEffect(() => {
    setNodes((current) => {
      let changed = false;
      const next = current.map((node) => {
        const selected = selection.includes(node.id);
        if (!!node.selected === selected) return node;
        changed = true;
        return { ...node, selected };
      });
      return changed ? next : current;
    });
  }, [selection]);

  const nodesRef = useRef(nodes);
  nodesRef.current = nodes;

  const allEdges = useCanvasEdges({ doc, hiddenIds, highlight, highlighting });

  const framesRef = usePackageFrames(nodes, setNodes, doc.packages, hiddenIds);

  const onNodesChange = useCallback(
    (changes: NodeChange[]) => setNodes((current) => applyNodeChanges(changes, current)),
    [],
  );

  const { onNodeDragStart, onNodeDrag, onNodeDragStop } = useNodeDrag(
    doc,
    setNodes,
    nodesRef,
    framesRef,
    derivedNodes,
    moveElements,
  );

  const { onSelectionChange, onConnect, onReconnect } = useCanvasConnections(
    docRef,
    setSelection,
    addConnection,
    updateConnection,
  );

  const armedTool = useUiStore((s) => s.armedTool);
  const { connecting, setConnecting, draft, onPaneClick, onPaneMouseDown, onPaneMouseMove, openMenu } =
    usePaneInteractions();

  useEffect(() => {
    if (isEmptyDocument(docRef.current)) {
      setViewport({ x: 40, y: 40, zoom: 1 });
      return;
    }
    fitView({ padding: 0.15, maxZoom: 1.2 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <ReactFlow
      nodes={nodes}
      edges={allEdges}
      nodeTypes={nodeTypes}
      edgeTypes={edgeTypes}
      onNodesChange={onNodesChange}
      onNodeDragStart={onNodeDragStart}
      onNodeDrag={onNodeDrag}
      onNodeDragStop={onNodeDragStop}
      onConnect={onConnect}
      onReconnect={onReconnect}
      connectionMode={ConnectionMode.Loose}
      connectionLineComponent={ConnectionPreview}
      edgesReconnectable
      onSelectionChange={onSelectionChange}
      onPaneClick={onPaneClick}
      onPointerDown={onPaneMouseDown}
      onPaneMouseMove={onPaneMouseMove}
      onPaneContextMenu={(event) => openMenu(event as React.MouseEvent, { kind: "pane" })}
      onNodeContextMenu={(event, node) => openMenu(event, { kind: "node", id: node.id })}
      onEdgeContextMenu={(event, edge) => {
        if ((edge.data as { auto?: boolean } | undefined)?.auto) openMenu(event, { kind: "pane" });
        else openMenu(event, { kind: "edge", id: edge.id });
      }}
      onMove={() => useUiStore.getState().closeMenu()}
      onConnectStart={() => setConnecting(true)}
      onConnectEnd={() => setConnecting(false)}
      className={`${armedTool ? "cursor-crosshair" : ""}${connecting ? " connecting" : ""}`.trim() || undefined}
      panOnDrag={!armedTool}
      nodesDraggable={!armedTool}
      snapToGrid={doc.settings.snapToGrid}
      snapGrid={[doc.settings.gridSize, doc.settings.gridSize]}
      minZoom={0.1}
      maxZoom={4}
      style={{ background: "var(--bg-canvas)" }}
    >
      <Background variant={BackgroundVariant.Dots} gap={16} size={1} color="var(--dot)" />
      {draft && (
        <div
          className="placement-ghost"
          data-export-ignore
          style={{ left: draft.x, top: draft.y, width: draft.w, height: draft.h }}
        />
      )}
      {showMinimap && (
        <MiniMap
          pannable
          zoomable
          position="bottom-right"
          bgColor="var(--surface)"
          maskColor="color-mix(in srgb, var(--bg-canvas) 70%, transparent)"
          nodeColor="var(--border-strong)"
          nodeStrokeColor="transparent"
          nodeBorderRadius={4}
          style={{
            margin: 0,
            right: 12,
            bottom: 12,
          }}
        />
      )}
    </ReactFlow>
  );
}
