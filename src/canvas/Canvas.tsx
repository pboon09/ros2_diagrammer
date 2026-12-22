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
  ViewportPortal,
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
import { useSnapGuides } from "./useSnapGuides.js";

export interface CanvasProps {
  onAddEndpoint: (nodeId: string, role: EndpointRole) => void;
  onSelectEndpoint: (endpointId: string) => void;
  inspectorOpen: boolean;
}

const MULTI_SELECT_KEYS = ["Control", "Meta", "Shift"];
const PAN_BUTTONS = [1];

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
      const byId = new Map(current.map((n) => [n.id, n]));
      const keptFrames = current.filter((n) => n.type === "packageFrame");
      return [
        ...keptFrames,
        ...derivedNodes.map((node) => {
          const prev = byId.get(node.id);
          if (!prev?.selected && !prev?.measured) return node;
          return { ...node, ...(prev.selected ? { selected: true } : {}), ...(prev.measured ? { measured: prev.measured } : {}) };
        }),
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
  const edgesRef = useRef(allEdges);
  edgesRef.current = allEdges;
  const zoomRef = useRef(zoom);
  zoomRef.current = zoom;
  const { guides, startSnap, snapChanges, stopSnap } = useSnapGuides(nodesRef, edgesRef, zoomRef);

  const framesRef = usePackageFrames(nodes, setNodes, doc.packages, hiddenIds);

  const onNodesChange = useCallback(
    (changes: NodeChange[]) => {
      const snapped = snapChanges(changes);
      setNodes((current) => applyNodeChanges(snapped, current));
    },
    [snapChanges],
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
      onNodeDragStart={(event, node, dragged) => {
        startSnap(node, dragged);
        onNodeDragStart(event, node);
      }}
      onNodeDrag={onNodeDrag}
      onNodeDragStop={(event, node, dragged) => {
        stopSnap();
        onNodeDragStop(event, node, dragged);
      }}
      onConnect={onConnect}
      onReconnect={onReconnect}
      connectionMode={ConnectionMode.Loose}
      connectionLineComponent={ConnectionPreview}
      edgesReconnectable
      onSelectionChange={onSelectionChange}
      multiSelectionKeyCode={MULTI_SELECT_KEYS}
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
      panOnDrag={armedTool ? false : PAN_BUTTONS}
      selectionOnDrag={!armedTool}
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
      {guides.length > 0 && (
        <ViewportPortal>
          {guides.map((g) => (
            <div
              key={g.axis}
              className={`snap-guide is-${g.axis}`}
              data-export-ignore
              style={
                g.axis === "x"
                  ? { left: g.at, top: g.from, height: g.to - g.from }
                  : { top: g.at, left: g.from, width: g.to - g.from }
              }
            />
          ))}
        </ViewportPortal>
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
