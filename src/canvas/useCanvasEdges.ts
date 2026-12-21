import { useMemo } from "react";
import { MarkerType, type Edge } from "@xyflow/react";
import type {
  DiagramDocument,
  EdgeVisual,
  HandleSide,
} from "../model/types.js";
import { computeDerivedEdges } from "../model/autoConnect.js";
import type { InterfaceEdgeData } from "./InterfaceEdge.tsx";
import { useUiStore } from "../store/uiStore.js";
import { SIDE_LETTER } from "./anchors.js";
import type { computeHighlight } from "./highlight.js";
import { AUTO_COLOR } from "./canvasConfig.js";

type UiState = ReturnType<typeof useUiStore.getState>;

interface UseCanvasEdgesParams {
  doc: DiagramDocument;
  hiddenIds: UiState["hiddenIds"];
  highlight: ReturnType<typeof computeHighlight>;
  highlighting: boolean;
}

export function useCanvasEdges({
  doc,
  hiddenIds,
  highlight,
  highlighting,
}: UseCanvasEdgesParams): Edge[] {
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
  const derived = useMemo(
    () =>
      autoEdgesEnabled
        ? computeDerivedEdges({
            endpoints: doc.endpoints,
            nodes: doc.nodes,
            packages: doc.packages,
            settings: doc.settings,
          })
        : [],
    [autoEdgesEnabled, doc.endpoints, doc.nodes, doc.packages, doc.settings],
  );

  const arrows = doc.settings.lineArrows ?? "flow";
  const allEdges: Edge[] = useMemo(() => {
    const visible = derived.filter(
      (e) => e.sourceNodeId !== e.targetNodeId && !hiddenIds.has(e.sourceNodeId) && !hiddenIds.has(e.targetNodeId),
    );
    const groups = new Map<string, typeof visible>();
    for (const e of visible) {
      const key = `${e.communication}:${e.resolvedName}`;
      groups.set(key, [...(groups.get(key) ?? []), e]);
    }

    const out: Edge[] = [];
    for (const [group, members] of groups) {
      const first = members[0]!;
      const mismatch = members.some((e) => e.typeMismatch);
      const color = mismatch ? "var(--error)" : AUTO_COLOR[first.communication];
      const head = { type: MarkerType.ArrowClosed, width: 14, height: 14, color };
      const twoWay = arrows === "both" && first.communication !== "topic";
      const lit =
        highlighting &&
        members.some((e) => highlight.endpointIds.has(e.sourceEndpointId) || highlight.endpointIds.has(e.targetEndpointId));
      const common = {
        type: "iface",
        selectable: false,
        deletable: false,
        focusable: false,
        reconnectable: false,
        ...(highlighting ? { className: lit ? "is-lit" : "is-dim" } : {}),
      } as const;
      const label = mismatch ? `${first.resolvedName} ⚠ type mismatch` : null;
      const title = mismatch
        ? `${first.resolvedName}: ${[...new Set(members.flatMap((e) => [e.sourceInterface, e.targetInterface]))].join(" vs ")}`
        : `${first.resolvedName} (${first.sourceInterface})`;
      const sources = [...new Map(members.map((e) => [e.sourceEndpointId, e])).values()];
      const targets = [...new Map(members.map((e) => [e.targetEndpointId, e])).values()];

      if (sources.length >= 2 && targets.length >= 2) {
        sources.forEach((e, index) => {
          const data: InterfaceEdgeData = {
            from: { kind: "row", endpointId: e.sourceEndpointId, nodeId: e.sourceNodeId },
            to: { kind: "junction", id: group },
            net: group,
            color,
            label: null,
            title,
            dot: index === 0,
            focus: { endpointId: e.sourceEndpointId, nodeId: e.sourceNodeId },
          };
          out.push({
            ...common,
            id: `line:feed:${e.sourceEndpointId}:${group}`,
            source: e.sourceNodeId,
            target: targets[0]!.targetNodeId,
            ...(twoWay ? { markerStart: head } : {}),
            data,
          });
        });
        targets.forEach((e, index) => {
          const data: InterfaceEdgeData = {
            from: { kind: "junction", id: group },
            to: { kind: "row", endpointId: e.targetEndpointId, nodeId: e.targetNodeId },
            net: group,
            color,
            label: index === 0 ? label : null,
            title,
            dot: false,
            focus: { endpointId: e.targetEndpointId, nodeId: e.targetNodeId },
          };
          out.push({
            ...common,
            id: `line:branch:${e.targetEndpointId}:${group}`,
            source: sources[0]!.sourceNodeId,
            target: e.targetNodeId,
            ...(arrows !== "none" ? { markerEnd: head } : {}),
            data,
          });
        });
        continue;
      }

      for (const e of members) {
        const data: InterfaceEdgeData = {
          from: { kind: "row", endpointId: e.sourceEndpointId, nodeId: e.sourceNodeId },
          to: { kind: "row", endpointId: e.targetEndpointId, nodeId: e.targetNodeId },
          net: group,
          color: e.typeMismatch ? "var(--error)" : color,
          label: e.typeMismatch ? `${e.resolvedName} ⚠ type mismatch` : null,
          title: e.typeMismatch
            ? `${e.resolvedName}: ${e.sourceInterface} vs ${e.targetInterface}`
            : `${e.resolvedName} (${e.sourceInterface})`,
          dot: false,
          focus: { endpointId: e.sourceEndpointId, nodeId: e.sourceNodeId },
        };
        out.push({
          ...common,
          id: `line:${e.key}`,
          source: e.sourceNodeId,
          target: e.targetNodeId,
          ...(arrows !== "none" ? { markerEnd: head } : {}),
          ...(twoWay ? { markerStart: head } : {}),
          data,
        });
      }
    }
    return [...out, ...edges];
  }, [derived, edges, hiddenIds, highlighting, highlight, arrows]);

  return allEdges;
}
