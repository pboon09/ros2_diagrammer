import { useCallback, useRef, type Dispatch, type MutableRefObject, type SetStateAction } from "react";
import type { Node } from "@xyflow/react";
import type { DiagramDocument, DiagramFile, Vec2 } from "../model/types.js";
import { useDocumentStore } from "../store/documentStore.js";
import { duplicateElements } from "../editor/clipboard.js";
import { useUiStore } from "../store/uiStore.js";
import type { NodeCardData } from "./NodeCardNode.tsx";

export function useNodeDrag(
  doc: DiagramDocument,
  setNodes: Dispatch<SetStateAction<Node[]>>,
  nodesRef: MutableRefObject<Node[]>,
  framesRef: MutableRefObject<Node[]>,
  derivedNodes: Node[],
  moveElements: (moves: { id: string; position: Vec2 }[]) => void,
) {
  const dragOrigin = useRef<{
    id: string;
    start: Vec2;
    members: string[];
    moved: boolean;
  } | null>(null);

  const altDrag = useRef(false);

  const onNodeDragStart = useCallback(
    (event: MouseEvent | TouchEvent, node: Node) => {
      altDrag.current = "altKey" in event && event.altKey;
      const pkg = node.type === "packageFrame" ? doc.packages.find((p) => p.id === node.id) : null;
      if (!pkg) {
        dragOrigin.current = null;
        return;
      }
      dragOrigin.current = {
        id: pkg.id,
        start: { ...node.position },
        members: [
          ...doc.nodes.filter((n) => n.packageId === pkg.id).map((n) => n.id),
          ...doc.files.filter((f) => f.packageId === pkg.id).map((f) => f.id),
        ],
        moved: false,
      };
    },
    [doc.packages, doc.nodes, doc.files],
  );

  const onNodeDrag = useCallback(
    (_: unknown, node: Node, dragged: Node[]) => {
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
      if (origin?.moved) for (const id of origin.members) ids.add(id);
      const moves = nodesRef.current
        .filter((node) => ids.has(node.id))
        .map((node) => ({
          id: node.id,
          position: { x: Math.round(node.position.x), y: Math.round(node.position.y) },
        }));
      if (!moves.length) return;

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
        for (const n of nodesRef.current) {
          if (!ids.has(n.id) || n.type !== "file") continue;
          const file = (n.data as { file: DiagramFile }).file;
          const cx = n.position.x + (n.measured?.width ?? file.visual.size.width) / 2;
          const cy = n.position.y + (n.measured?.height ?? file.visual.size.height) / 2;
          const into = framesRef.current.find(
            (f) =>
              f.id !== file.packageId &&
              cx >= f.position.x && cx <= f.position.x + (f.width ?? 0) &&
              cy >= f.position.y && cy <= f.position.y + (f.height ?? 0),
          );
          if (into) store.updateFile(n.id, { packageId: into.id });
        }
      }

      if (altDrag.current) {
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

  return { onNodeDragStart, onNodeDrag, onNodeDragStop };
}
