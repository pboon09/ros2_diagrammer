import { useCallback, type MutableRefObject } from "react";
import type { Connection, Edge, Node, OnConnect } from "@xyflow/react";
import type { DiagramDocument } from "../model/types.js";
import { transaction, useDocumentStore } from "../store/documentStore.js";
import { useUiStore } from "../store/uiStore.js";
import { sideFromHandleId } from "./anchors.js";

export function useCanvasConnections(
  docRef: MutableRefObject<DiagramDocument>,
  setSelection: (ids: string[]) => void,
  addConnection: ReturnType<typeof useDocumentStore.getState>["addConnection"],
  updateConnection: ReturnType<typeof useDocumentStore.getState>["updateConnection"],
) {
  const onSelectionChange = useCallback(
    ({ nodes: selected, edges: selectedEdges }: { nodes: Node[]; edges: Edge[] }) => {
      const lockedIds = useUiStore.getState().locked;
      const picked = (
        selected.length > 1 ? selected.filter((n) => n.type !== "packageFrame") : selected
      ).map((n) => n.id);
      const kept = picked.length > 1 ? picked.filter((id) => !lockedIds.includes(id)) : picked;
      const ids = [...kept, ...selectedEdges.map((e) => e.id)];
      const current = useDocumentStore.getState().selection;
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
      if (!connection.source || !connection.target) return;
      const sourceSide = sideFromHandleId(connection.sourceHandle);
      const targetSide = sideFromHandleId(connection.targetHandle);
      transaction(() =>
        addConnection(connection.source!, connection.target!, {
          visual: {
            arrowEnd: true,
            ...(sourceSide ? { sourceHandle: sourceSide, sourceOffset: 0.5 } : {}),
            ...(targetSide ? { targetHandle: targetSide, targetOffset: 0.5 } : {}),
          },
        }),
      );
    },
    [addConnection],
  );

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

  return { onSelectionChange, onConnect, onReconnect };
}
