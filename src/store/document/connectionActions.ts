import { makeId } from "../emptyDocument.js";
import { ACCENT_COLOR, touch } from "./helpers.js";
import type { DocumentActions, SetState } from "./types.js";

export const connectionActions = (
  set: SetState,
): Pick<
  DocumentActions,
  "addConnection" | "deleteConnections" | "addManualConnection" | "updateConnection"
> => ({
  addConnection: (sourceId, targetId, patch) => {
    const id = makeId("conn");
    set((s) => ({
      doc: touch({
        ...s.doc,
        connections: [
          ...s.doc.connections,
          {
            id,
            sourceElementId: sourceId,
            targetElementId: targetId,
            communication: "topic",
            label: null,
            visual: { arrowEnd: true },
            ...patch,
          },
        ],
      }),
    }));
    return id;
  },

  deleteConnections: (ids) =>
    set((s) => ({
      doc: touch({
        ...s.doc,
        connections: s.doc.connections.filter((c) => !ids.includes(c.id)),
      }),
    })),

  addManualConnection: (sourceId, targetId, label) =>
    set((s) => ({
      doc: touch({
        ...s.doc,
        connections: [
          ...s.doc.connections,
          {
            id: makeId("conn"),
            sourceElementId: sourceId,
            targetElementId: targetId,
            communication: "physical",
            label,
            visual: { dashed: true, color: ACCENT_COLOR, arrowEnd: true },
          },
        ],
      }),
    })),

  updateConnection: (id, patch) =>
    set((s) => ({
      doc: touch({
        ...s.doc,
        connections: s.doc.connections.map((c) =>
          c.id === id ? { ...c, ...patch } : c,
        ),
      }),
    })),
});
