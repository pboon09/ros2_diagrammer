import type { Vec2 } from "../../model/types.js";
import { patchVisual, touch } from "./helpers.js";
import type { DocumentActions, GetState, SetState } from "./types.js";

export const elementActions = (
  set: SetState,
  get: GetState,
): Pick<DocumentActions, "moveElement" | "moveElements" | "deleteElements"> => ({
  moveElement: (id, position) => get().moveElements([{ id, position }]),

  moveElements: (moves) =>
    set((s) => {
      const byId = new Map(moves.map((m) => [m.id, m.position]));
      const apply = <T extends { id: string; visual: { position: Vec2 } }>(items: T[]) =>
        items.map((item) => {
          const next = byId.get(item.id);
          return next ? patchVisual(item, next) : item;
        });
      return {
        doc: touch({
          ...s.doc,
          packages: apply(s.doc.packages),
          nodes: apply(s.doc.nodes),
          devices: apply(s.doc.devices),
          files: apply(s.doc.files),
          annotations: apply(s.doc.annotations),
        }),
      };
    }),

  deleteElements: (ids) =>
    set((s) => {
      const dead = new Set(ids);
      for (const n of s.doc.nodes) if (n.packageId && dead.has(n.packageId)) dead.add(n.id);
      const orphanedNodes = s.doc.nodes;
      return {
        doc: touch({
          ...s.doc,
          packages: s.doc.packages.filter((p) => !dead.has(p.id)),
          nodes: orphanedNodes.filter((n) => !dead.has(n.id)),
          endpoints: s.doc.endpoints.filter(
            (e) => !dead.has(e.id) && !dead.has(e.nodeId),
          ),
          devices: s.doc.devices.filter((d) => !dead.has(d.id)),
          files: s.doc.files
            .filter((f) => !dead.has(f.id))
            .map((f) => (f.packageId && dead.has(f.packageId) ? { ...f, packageId: null } : f)),
          annotations: s.doc.annotations.filter((a) => !dead.has(a.id)),
          connections: s.doc.connections.filter(
            (c) =>
              !dead.has(c.id) &&
              !dead.has(c.sourceElementId) &&
              !dead.has(c.targetElementId),
          ),
          ...(s.doc.arrangement
            ? {
                arrangement: {
                  groups: s.doc.arrangement.groups
                    .map((g) => g.filter((id) => !dead.has(id)))
                    .filter((g) => g.length > 1),
                  locked: s.doc.arrangement.locked.filter((id) => !dead.has(id)),
                },
              }
            : {}),
        }),
      };
    }),
});
