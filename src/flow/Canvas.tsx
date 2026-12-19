import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  applyNodeChanges,
  Background,
  BackgroundVariant,
  ConnectionMode,
  MarkerType,
  MiniMap,
  ReactFlow,
  useReactFlow,
  useViewport,
  type Edge,
  type Node,
  type NodeChange,
  type OnConnect,
  type Connection,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import type { EdgeVisual, Endpoint, EndpointRole, HandleSide, Vec2 } from "../model/types.js";
import { isEmptyDocument } from "../store/emptyDocument.js";
import { transaction, useDocumentStore } from "../store/documentStore.js";
import { duplicateElements } from "../ui/clipboard.js";
import { placeAt } from "../ui/placement.js";
import { useUiStore, type MenuTarget } from "../ui/uiStore.js";
import { SIDE_LETTER, sideFromHandleId } from "./anchors.js";
import { computeHighlight, isHighlighting } from "./highlight.js";
import { ConnectionPreview } from "./ConnectionPreview.tsx";
import { DiagramEdge } from "./DiagramEdge.tsx";
import { FRAME_HEADER, FRAME_PADDING, PackageFrame, type PackageFrameData } from "./PackageFrame.tsx";
import { computeAutoEdges } from "../model/autoConnect.js";
import type { CommunicationKind, DiagramDocument } from "../model/types.js";
import { NodeCardNode, type NodeCardData } from "./NodeCardNode.tsx";
import { AnnotationNode, DeviceNode, FileNode } from "./OtherNodes.tsx";
import { roleColor } from "./roles.js";

const nodeTypes = {
  packageFrame: PackageFrame,
  rosNode: NodeCardNode,
  device: DeviceNode,
  file: FileNode,
  annotation: AnnotationNode,
};
const edgeTypes = { diagram: DiagramEdge };

/** The same colours the card uses for the role that offers each kind. */
const AUTO_COLOR: Record<CommunicationKind, string> = {
  topic: "var(--publisher)",
  service: "var(--serviceServer)",
  action: "var(--actionServer)",
  physical: "var(--text-muted)",
};

/** Rail and inspector float over the canvas, so a plain fitView hides content behind them. */
const RAIL_WIDTH = 48;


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
  const inspectorWidth = useUiStore((s) => s.inspectorWidth);
  const locked = useUiStore((s) => s.locked);
  const focus = useUiStore((s) => s.focus);
  const highlightEnabled = useUiStore((s) => s.highlightEnabled);

  const highlight = useMemo(
    () => computeHighlight(doc, highlightEnabled ? focus : null),
    [doc, focus, highlightEnabled],
  );
  const highlighting = isHighlighting(highlight);
  const conflicted = useUiStore((s) => s.conflictedEndpointIds);
  const groups = useUiStore((s) => s.groups);

  const { screenToFlowPosition, getViewport, setViewport, fitView } = useReactFlow();
  const { zoom } = useViewport();

  // Handles divide by this, so they keep a constant size on screen at any zoom.
  useEffect(() => {
    document.documentElement.style.setProperty("--rf-zoom", String(zoom));
  }, [zoom]);
  const dragOrigin = useRef<{
    id: string;
    start: Vec2;
    members: string[];
    moved: boolean;
  } | null>(null);
  const docRef = useRef(doc);
  docRef.current = doc;

  const isolatedNodeIds = useMemo(() => {
    if (!isolatedName) return null;
    // Isolation now follows drawn edges, the only edges there are.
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

  /** One pass instead of a filter per card, which was O(nodes × endpoints). */
  const endpointsByNode = useMemo(() => {
    const map = new Map<string, Endpoint[]>();
    for (const endpoint of doc.endpoints) {
      const list = map.get(endpoint.nodeId);
      if (list) list.push(endpoint);
      else map.set(endpoint.nodeId, [endpoint]);
    }
    return map;
  }, [doc.endpoints]);

  /**
   * Stable objects: returning a fresh `{style:{...}}` per call gave every card a
   * new identity on every render, so setNodes → onSelectionChange → setState
   * never settled and React bailed out with "maximum update depth exceeded".
   */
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
      // Unrelated elements drop back so the related ones read as a group.
      if (highlighting && !highlight.nodeIds.has(id)) return dimStyles.unrelated;
      return dimStyles.none;
    },
    [isolatedNodeIds, highlighting, highlight, dimStyles],
  );

  // Split per collection: editing an annotation must not rebuild every node card.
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

  // A locked element refuses the marquee, the drag and the resize.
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

  /**
   * React Flow is controlled, so a drag can only be seen if the array it renders
   * changes mid-gesture. Local state carries the in-flight positions; the store
   * is written once on drag stop, which keeps the whole drag one undo step.
   */
  const [nodes, setNodes] = useState<Node[]>(derivedNodes);

  /**
   * Rebuilding from the document must not drop the selection flags: React Flow
   * is controlled here, so a node arriving without `selected` makes it clear the
   * selection and report the change back, which we would write to the store,
   * which React Flow would then contradict. That round trip is what oscillated.
   * The flags live in this state alone and are carried across every rebuild.
   */
  useEffect(() => {
    setNodes((current) => {
      const selectedIds = new Set(current.filter((n) => n.selected).map((n) => n.id));
      // Frames are not derived from the document directly; keep them, and the
      // refit effect corrects their box.
      const keptFrames = current.filter((n) => n.type === "packageFrame");
      return [
        ...keptFrames,
        ...derivedNodes.map((node) =>
          selectedIds.has(node.id) ? { ...node, selected: true } : node,
        ),
      ];
    });
  }, [derivedNodes]);

  /**
   * Selection flows one way only. Writing `selected` into the node objects made
   * the memo depend on the selection, so selecting rebuilt every node, React
   * Flow re-reported the selection, and the two stores drove each other — the
   * click oscillated [node] / [] seventeen times before settling. Here the flag
   * is patched onto the existing objects instead, and `onSelectionChange` stays
   * the only writer back into the document.
   */
  /**
   * A highlight belongs to the row that raised it. Selecting anything else is a
   * different intent, so it goes — wherever the selection came from, canvas,
   * Explorer or context menu.
   */
  useEffect(() => {
    const ui = useUiStore.getState();
    if (!ui.focus) return;
    const endpoint = docRef.current.endpoints.find((e) => e.id === ui.focus?.id);
    if (!endpoint || !selection.includes(endpoint.nodeId)) ui.setFocus(null);
  }, [selection]);

  /** The Explorer and the context menu write the store; the canvas follows. */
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

  // StrictMode double-invokes state updaters, so the drag-stop commit reads the
  // in-flight positions from this mirror instead of from inside an updater.
  const nodesRef = useRef(nodes);
  nodesRef.current = nodes;



  const edges: Edge[] = useMemo(() => {
    const handleId = (end: "source" | "target", side: HandleSide | undefined) =>
      side && side !== "auto"
        ? { [`${end}Handle`]: `${SIDE_LETTER[side]}-${end === "source" ? "out" : "in"}` }
        : {};
    const marker = (which: "markerStart" | "markerEnd", visual: EdgeVisual) => {
      const legacy = which === "markerEnd" ? visual.arrowEnd : visual.arrowStart;
      const style =
        (which === "markerEnd" ? visual.arrowEndStyle : visual.arrowStartStyle) ??
        (legacy ? "filled" : "none");
      if (style === "none") return {};
      return {
        [which]: {
          type: style === "open" ? MarkerType.Arrow : MarkerType.ArrowClosed,
          width: 16,
          height: 16,
          color: visual.color ?? "var(--text-muted)",
        },
      };
    };

    const visible = (id: string) => !hiddenIds.has(id);
    return doc.connections
      .filter((c) => !c.auto && visible(c.sourceElementId) && visible(c.targetElementId))
      .map((connection) => ({
        id: connection.id,
        source: connection.sourceElementId,
        target: connection.targetElementId,
        ...handleId("source", connection.visual.sourceHandle),
        ...handleId("target", connection.visual.targetHandle),
        type: "diagram",
        reconnectable: true,
        // Markers carry the edge's own colour, so line, heads and label match.
        ...marker("markerStart", connection.visual),
        ...marker("markerEnd", connection.visual),
        hidden: connection.visual.hidden === true,
        data: {
          visual: {
            shape: doc.settings.defaultEdgeShape,
            ...connection.visual,
            label: connection.label,
          },
          label: connection.label,
          overrideKey: connection.id,
        },
      }));
  }, [doc.connections, doc.settings.defaultEdgeShape, hiddenIds]);

  const autoEdgesEnabled = useUiStore((s) => s.autoEdgesEnabled);
  // Only what the matching reads, so dragging a node does not recompute it.
  const autoEdges = useMemo(
    () =>
      autoEdgesEnabled
        ? computeAutoEdges({
            endpoints: doc.endpoints,
            nodes: doc.nodes,
            packages: doc.packages,
            settings: doc.settings,
          })
        : [],
    [autoEdgesEnabled, doc.endpoints, doc.nodes, doc.packages, doc.settings],
  );

  const allEdges: Edge[] = useMemo(() => {
    if (autoEdges.length === 0) return edges;
    const nodeById = new Map(doc.nodes.map((n) => [n.id, n]));
    /**
     * Cards read left to right, so an arrow leaves a right edge for a left edge
     * whenever there is a horizontal gap; only stacked cards connect top to
     * bottom. Facing-side routing sent diagonal arrows behind other cards.
     */
    const sidesFor = (from: string, to: string) => {
      const a = nodeById.get(from)?.visual;
      const b = nodeById.get(to)?.visual;
      if (!a || !b) return {};
      if (a.position.x + a.width <= b.position.x) return { sourceHandle: "right", targetHandle: "left" } as const;
      if (b.position.x + b.width <= a.position.x) return { sourceHandle: "left", targetHandle: "right" } as const;
      return b.position.y >= a.position.y
        ? ({ sourceHandle: "bottom", targetHandle: "top" } as const)
        : ({ sourceHandle: "top", targetHandle: "bottom" } as const);
    };
    const keyOf = (from: string, to: string, kind: CommunicationKind) => `auto:${from}>${to}:${kind}`;
    const saved = new Map<string, DiagramDocument["connections"][number]>();
    for (const c of doc.connections) {
      if (c.auto) saved.set(keyOf(c.sourceElementId, c.targetElementId, c.communication), c);
    }

    const visibleAuto = autoEdges.filter((e) => !hiddenIds.has(e.from) && !hiddenIds.has(e.to));
    // Arrows between the same two nodes, either way, share a gap: spread their
    // ends along the side so they run side by side instead of on one line.
    const lanes = new Map<string, string[]>();
    for (const e of visibleAuto) {
      const pair = e.from < e.to ? `${e.from}~${e.to}` : `${e.to}~${e.from}`;
      lanes.set(pair, [...(lanes.get(pair) ?? []), e.id]);
    }
    const laneOffset = (e: (typeof visibleAuto)[number]) => {
      const pair = e.from < e.to ? `${e.from}~${e.to}` : `${e.to}~${e.from}`;
      const ids = lanes.get(pair)!.sort();
      return (ids.indexOf(e.id) + 1) / (ids.length + 1);
    };

    const derived = visibleAuto.map((e): Edge => {
      const color = e.typeMismatch ? "var(--error)" : AUTO_COLOR[e.communication];
      const head = { type: MarkerType.ArrowClosed, width: 16, height: 16, color };
      const shown = e.names.length > 3 ? [...e.names.slice(0, 3), `+${e.names.length - 3}`] : e.names;
      const label = shown.join(", ") + (e.typeMismatch ? " ⚠ type mismatch" : "");
      const live = { color, lineStyle: "dashed" as const, strokeWidth: 1.5, label };
      const stored = saved.get(e.id);

      if (stored) {
        // Adjusted once: its own routing, everything else still derived.
        return {
          id: stored.id,
          source: e.from,
          target: e.to,
          type: "diagram",
          reconnectable: false,
          markerEnd: head,
          data: {
            visual: { shape: doc.settings.defaultEdgeShape, ...stored.visual, ...live },
            label,
            overrideKey: stored.id,
          },
        };
      }

      const offset = laneOffset(e);
      const placement = { ...sidesFor(e.from, e.to), sourceOffset: offset, targetOffset: offset };
      return {
        id: e.id,
        source: e.from,
        target: e.to,
        type: "diagram",
        selectable: false,
        deletable: false,
        focusable: false,
        reconnectable: false,
        markerEnd: head,
        data: {
          visual: { shape: doc.settings.defaultEdgeShape, ...live, ...placement },
          label,
          overrideKey: e.id,
          auto: true,
          // First click saves the routing so the grips have something to move.
          adopt: () => {
            const store = useDocumentStore.getState();
            const id = store.addConnection(e.from, e.to, {
              communication: e.communication,
              auto: true,
              visual: { ...placement },
            });
            store.setSelection([id]);
          },
        },
      };
    });
    // Under the hand-drawn edges, which stay the ones you can click.
    return [...derived, ...edges];
  }, [autoEdges, edges, hiddenIds, doc.nodes, doc.connections, doc.settings.defaultEdgeShape]);

  /**
   * Package frames live in `nodes` like every other node, so React Flow owns
   * their selection and drag. Their box is refitted here whenever a member
   * moves or resizes, and only written when it actually differs, so this
   * settles instead of feeding itself.
   */
  useEffect(() => {
    setNodes((current) => {
      const byPkg = new Map<string, Node[]>();
      for (const n of current) {
        if (n.type !== "rosNode") continue;
        const pkgId = (n.data as unknown as NodeCardData).node.packageId;
        if (pkgId) byPkg.set(pkgId, [...(byPkg.get(pkgId) ?? []), n]);
      }
      const wanted = new Map<string, Node>();
      for (const pkg of doc.packages) {
        const members = byPkg.get(pkg.id);
        if (!members?.length || !pkg.visual.showFrame || hiddenIds.has(pkg.id)) continue;
        let left = Infinity, top = Infinity, right = -Infinity, bottom = -Infinity;
        for (const m of members) {
          const card = (m.data as unknown as NodeCardData).node;
          left = Math.min(left, m.position.x);
          top = Math.min(top, m.position.y);
          right = Math.max(right, m.position.x + (m.measured?.width ?? card.visual.width));
          bottom = Math.max(bottom, m.position.y + (m.measured?.height ?? 120));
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
          // Known up front; React Flow's own measuring never needs to run.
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
      // New frames go first, so they sit under the cards.
      if (wanted.size) {
        changed = true;
        next.unshift(...wanted.values());
      }
      return changed ? next : current;
    });
  }, [nodes, doc.packages, hiddenIds]);
  const frames = useMemo(() => nodes.filter((n) => n.type === "packageFrame"), [nodes]);
  const framesRef = useRef(frames);
  framesRef.current = frames;

  const onNodesChange = useCallback(
    (changes: NodeChange[]) => setNodes((current) => applyNodeChanges(changes, current)),
    [],
  );

  const altDrag = useRef(false);

  const onNodeDragStart = useCallback(
    (event: MouseEvent | TouchEvent, node: Node) => {
      altDrag.current = "altKey" in event && event.altKey;
      const pkg = node.type === "packageFrame" ? doc.packages.find((p) => p.id === node.id) : null;
      if (!pkg) {
        dragOrigin.current = null;
        return;
      }
      // Group drag over the packageId member set — the only thing React Flow
      // parenting would have given us, and it costs about twenty lines.
      dragOrigin.current = {
        id: pkg.id,
        // The frame's own on-screen position: the stored one is never drawn.
        start: { ...node.position },
        members: doc.nodes.filter((n) => n.packageId === pkg.id).map((n) => n.id),
        moved: false,
      };
    },
    [doc.packages, doc.nodes],
  );

  const onNodeDrag = useCallback(
    (_: unknown, node: Node, dragged: Node[]) => {
      // Group members that React Flow does not know about follow the delta.
      const ui = useUiStore.getState();
      const groupMembers = ui.membersOf(node.id).filter((id) => id !== node.id);
      if (groupMembers.length && !dragged.some((d) => groupMembers.includes(d.id))) {
        const previous = nodesRef.current.find((n) => n.id === node.id);
        if (previous) {
          const dx = node.position.x - previous.position.x;
          const dy = node.position.y - previous.position.y;
          if (dx || dy) {
            const set = new Set(groupMembers);
            setNodes((current) =>
              current.map((c) =>
                set.has(c.id)
                  ? { ...c, position: { x: c.position.x + dx, y: c.position.y + dy } }
                  : c,
              ),
            );
          }
        }
      }
      const origin = dragOrigin.current;
      if (!origin || origin.id !== node.id || origin.members.length === 0) return;
      const dx = node.position.x - origin.start.x;
      const dy = node.position.y - origin.start.y;
      if (dx === 0 && dy === 0) return;
      const members = new Set(origin.members);
      // Members follow the frame in local state; the store hears about it once,
      // on drag stop, so the group move stays a single undo step.
      setNodes((current) =>
        current.map((candidate) =>
          members.has(candidate.id)
            ? {
                ...candidate,
                position: {
                  x: candidate.position.x + dx,
                  y: candidate.position.y + dy,
                },
              }
            : candidate,
        ),
      );
      origin.start = { ...node.position };
      origin.moved = true;
    },
    [],
  );

  const onNodeDragStop = useCallback(
    (_: unknown, __: Node, dragged: Node[]) => {
      const origin = dragOrigin.current;
      dragOrigin.current = null;
      const ids = new Set(dragged.map((n) => n.id));
      for (const id of [...ids]) {
        for (const member of useUiStore.getState().membersOf(id)) ids.add(member);
      }
      // A frame drag carries its package members, which React Flow does not
      // list in `dragged` because it never knew they were a group.
      if (origin?.moved) for (const id of origin.members) ids.add(id);
      const moves = nodesRef.current
        .filter((node) => ids.has(node.id))
        .map((node) => ({
          id: node.id,
          position: { x: Math.round(node.position.x), y: Math.round(node.position.y) },
        }));
      if (!moves.length) return;

      // Dropping a node inside another package's frame moves it into that
      // package. Its own frame always contains it, so only others count, and a
      // frame drag (origin set) carries its members rather than re-homing them.
      if (!origin) {
        const store = useDocumentStore.getState();
        for (const n of nodesRef.current) {
          if (!ids.has(n.id) || n.type !== "rosNode") continue;
          const card = (n.data as unknown as NodeCardData).node;
          const cx = n.position.x + (n.measured?.width ?? card.visual.width) / 2;
          const cy = n.position.y + (n.measured?.height ?? 120) / 2;
          const into = framesRef.current.find(
            (f) =>
              f.id !== card.packageId &&
              cx >= f.position.x && cx <= f.position.x + (f.width ?? 0) &&
              cy >= f.position.y && cy <= f.position.y + (f.height ?? 0),
          );
          if (into) store.updateNode(n.id, { packageId: into.id });
        }
      }

      if (altDrag.current) {
        // Alt-drag leaves the original where it was and drops a copy here.
        altDrag.current = false;
        const created = duplicateElements(moves.map((m) => m.id));
        moveElements(
          created.map((id, index) => ({ id, position: moves[index]!.position })),
        );
        setNodes(derivedNodes);
        return;
      }
      moveElements(moves);
    },
    [moveElements],
  );

  /** React Flow fires this on every render, so only a real change may reach the store. */
  /** Selecting a card lights every node it shares a name with. */
  const onSelectionChange = useCallback(
    ({ nodes: selected, edges: selectedEdges }: { nodes: Node[]; edges: Edge[] }) => {
      // Edge ids share the selection array; the inspector falls through to the
      // edge form for any id that is not an element.
      const lockedIds = useUiStore.getState().locked;
      // A package is picked by clicking its frame's name bar, never as part of
      // a multi-selection: a marquee covers the frame along with its nodes, and
      // duplicating that would copy the package too, leaving an empty copy behind.
      const picked = (
        selected.length > 1 ? selected.filter((n) => n.type !== "packageFrame") : selected
      ).map((n) => n.id);
      // One node is a direct click and may be locked; several is a marquee,
      // which locked elements sit out of.
      const kept = picked.length > 1 ? picked.filter((id) => !lockedIds.includes(id)) : picked;
      const ids = [...kept, ...selectedEdges.map((e) => e.id)];
      const current = useDocumentStore.getState().selection;
      // An edge selects itself from its own hit path; React Flow reports no
      // nodes and no edges straight after, which would wipe it.
      if (ids.length === 0 && current.length === 1) {
        const doc = docRef.current;
        const isElement =
          doc.nodes.some((n) => n.id === current[0]) ||
          doc.devices.some((d) => d.id === current[0]) ||
          doc.files.some((f) => f.id === current[0]) ||
          doc.annotations.some((a) => a.id === current[0]);
        if (!isElement) return;
      }
      if (ids.length === current.length && ids.every((id, i) => id === current[i])) {
        return;
      }
      setSelection(ids);
    },
    [setSelection],
  );


  const onConnect: OnConnect = useCallback(
    (connection: Connection) => {
      // React Flow only fires this on a valid drop, so a release over empty
      // canvas never reaches here and nothing dangling is created.
      if (!connection.source || !connection.target) return;
      const sourceSide = sideFromHandleId(connection.sourceHandle);
      const targetSide = sideFromHandleId(connection.targetHandle);
      transaction(() =>
        addConnection(connection.source!, connection.target!, {
          visual: {
            arrowEnd: true,
            // Middle of the side to begin with; the user drags it from there.
            ...(sourceSide ? { sourceHandle: sourceSide, sourceOffset: 0.5 } : {}),
            ...(targetSide ? { targetHandle: targetSide, targetOffset: 0.5 } : {}),
          },
        }),
      );
    },
    [addConnection],
  );

  /** Dragging either end onto another element or side rewrites the record. */
  const onReconnect = useCallback(
    (oldEdge: Edge, connection: Connection) => {
      if (!connection.source || !connection.target) return;
      const existing = docRef.current.connections.find((c) => c.id === oldEdge.id);
      if (!existing) return;
      const sourceSide = sideFromHandleId(connection.sourceHandle);
      const targetSide = sideFromHandleId(connection.targetHandle);
      transaction(() =>
        updateConnection(oldEdge.id, {
          sourceElementId: connection.source!,
          targetElementId: connection.target!,
          visual: {
            ...existing.visual,
            ...(sourceSide ? { sourceHandle: sourceSide, sourceOffset: 0.5 } : {}),
            ...(targetSide ? { targetHandle: targetSide, targetOffset: 0.5 } : {}),
          },
        }),
      );
    },
    [updateConnection],
  );

  const armedTool = useUiStore((s) => s.armedTool);
  const [connecting, setConnecting] = useState(false);

  const onPaneClick = useCallback(() => {
    const ui = useUiStore.getState();
    if (ui.contextMenu) ui.closeMenu();
    // Empty canvas restores everything to full opacity.
    ui.setFocus(null);
  }, []);

  /** Press-drag-release on the pane while a tool is armed draws the new shape. */
  const [draft, setDraft] = useState<{ x: number; y: number; w: number; h: number } | null>(
    null,
  );

  const onPaneMouseDown = useCallback(
    (event: React.PointerEvent) => {
      const ui = useUiStore.getState();
      if (!ui.armedTool || event.button !== 0) return;
      if (!(event.target as HTMLElement).classList.contains("react-flow__pane")) return;
      event.preventDefault();

      // A card's height comes from its endpoints, so there is nothing to drag
      // out: the node tool places on the press and never draws a rectangle.
      if (ui.armedTool === "node") {
        placeAt("node", screenToFlowPosition({ x: event.clientX, y: event.clientY }));
        if (!ui.stickyTool) ui.disarm();
        return;
      }
      const origin = { x: event.clientX, y: event.clientY };
      let last = origin;

      const move = (e: PointerEvent) => {
        last = { x: e.clientX, y: e.clientY };
        setDraft({
          x: Math.min(origin.x, last.x),
          y: Math.min(origin.y, last.y),
          w: Math.abs(last.x - origin.x),
          h: Math.abs(last.y - origin.y),
        });
      };
      const up = () => {
        window.removeEventListener("pointermove", move);
        window.removeEventListener("pointerup", up);
        setDraft(null);
        const topLeft = screenToFlowPosition({
          x: Math.min(origin.x, last.x),
          y: Math.min(origin.y, last.y),
        });
        const bottomRight = screenToFlowPosition({
          x: Math.max(origin.x, last.x),
          y: Math.max(origin.y, last.y),
        });
        // No auto-select: a second set() inside the 500 ms undo window would
        // replace the pushed past state and make the first Ctrl+Z a no-op.
        placeAt(ui.armedTool!, topLeft, {
          width: Math.round(bottomRight.x - topLeft.x),
          height: Math.round(bottomRight.y - topLeft.y),
        });
        if (!useUiStore.getState().stickyTool) useUiStore.getState().disarm();
      };
      window.addEventListener("pointermove", move);
      window.addEventListener("pointerup", up);
    },
    [screenToFlowPosition],
  );

  const onPaneMouseMove = useCallback(
    (event: React.MouseEvent) => {
      useUiStore
        .getState()
        .setCursor(screenToFlowPosition({ x: event.clientX, y: event.clientY }));
    },
    [screenToFlowPosition],
  );

  const openMenu = useCallback(
    (event: React.MouseEvent, target: MenuTarget) => {
      event.preventDefault();
      useUiStore.getState().openMenu({
        x: event.clientX,
        y: event.clientY,
        target,
        flowPosition: screenToFlowPosition({ x: event.clientX, y: event.clientY }),
      });
    },
    [screenToFlowPosition],
  );

  /** Fit once, then push the viewport clear of the floating rail and inspector. */
  useEffect(() => {
    // An empty document has no bounds to fit, and fitView would jump to maxZoom.
    if (isEmptyDocument(docRef.current)) {
      setViewport({ x: RAIL_WIDTH + 24, y: 24, zoom: 1 });
      return;
    }
    fitView({ padding: 0.2, maxZoom: 1.5 });
    const viewport = getViewport();
    setViewport({
      ...viewport,
      x:
        viewport.x +
        RAIL_WIDTH / viewport.zoom -
        (inspectorOpen ? inspectorWidth / viewport.zoom : 0),
    });
    // Deliberately first mount only: refitting on selection would fight the user.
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
      elevateEdgesOnSelect
      onSelectionChange={onSelectionChange}
      onPaneClick={onPaneClick}
      onPointerDown={onPaneMouseDown}
      onPaneMouseMove={onPaneMouseMove}
      onPaneContextMenu={(event) => openMenu(event as React.MouseEvent, { kind: "pane" })}
      onNodeContextMenu={(event, node) => openMenu(event, { kind: "node", id: node.id })}
      onEdgeContextMenu={(event, edge) => {
        if ((edge.data as { auto?: boolean } | undefined)?.auto) return;
        openMenu(event, { kind: "edge", id: edge.id });
      }}
      onMove={() => useUiStore.getState().closeMenu()}
      onConnectStart={() => setConnecting(true)}
      onConnectEnd={() => setConnecting(false)}
      className={`${armedTool ? "cursor-crosshair" : ""}${connecting ? " connecting" : ""}`.trim() || undefined}
      // An armed tool owns the drag: React Flow must not pan underneath it.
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
          style={{
            background: "var(--surface-2)",
            right: inspectorOpen ? inspectorWidth + 16 : 16,
            bottom: 40,
            transition: "right 200ms cubic-bezier(0.2, 0, 0, 1)",
          }}
        />
      )}
    </ReactFlow>
  );
}
