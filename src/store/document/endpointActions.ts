import { DEFAULT_INTERFACE, KIND_OF_ROLE, kindOfInterface, roleForInterface } from "../../model/endpointKind.js";
import type { Endpoint } from "../../model/types.js";
import { makeId } from "../emptyDocument.js";
import { touch } from "./helpers.js";
import type { DocumentActions, SetState } from "./types.js";

export const endpointActions = (
  set: SetState,
): Pick<DocumentActions, "addEndpoint" | "updateEndpoint" | "reorderEndpoint" | "setEndpointRole"> => ({
  addEndpoint: (nodeId, role, partial) => {
    const id = makeId("ep");
    const fitted = roleForInterface(partial?.role ?? role, partial?.interface ?? "");
    const endpoint: Endpoint = {
      id,
      nodeId,
      name: "new_topic",
      nameScope: "relative",
      note: "",
      ...partial,
      role: fitted,
      interface: partial?.interface ?? DEFAULT_INTERFACE[KIND_OF_ROLE[fitted]],
    };
    set((s) => {
      const endpoints = [...s.doc.endpoints];
      let insertAt = endpoints.length;
      for (let i = endpoints.length - 1; i >= 0; i -= 1) {
        if (endpoints[i]!.nodeId === nodeId) {
          insertAt = i + 1;
          break;
        }
      }
      endpoints.splice(insertAt, 0, endpoint);
      return { doc: touch({ ...s.doc, endpoints }) };
    });
    return id;
  },

  updateEndpoint: (id, patch) =>
    set((s) => ({
      doc: touch({
        ...s.doc,
        endpoints: s.doc.endpoints.map((e) => (e.id === id ? { ...e, ...patch } : e)),
      }),
    })),

  reorderEndpoint: (endpointId, targetIndexInRun) =>
    set((s) => {
      const endpoints = [...s.doc.endpoints];
      const from = endpoints.findIndex((e) => e.id === endpointId);
      if (from < 0) return s;
      const moving = endpoints[from]!;
      const run = endpoints
        .map((e, i) => ({ e, i }))
        .filter((x) => x.e.nodeId === moving.nodeId && x.e.role === moving.role);
      const target = run[Math.max(0, Math.min(run.length - 1, targetIndexInRun))];
      if (!target || target.i === from) return s;
      endpoints.splice(from, 1);
      const insertAt = target.i > from ? target.i : target.i;
      endpoints.splice(insertAt, 0, moving);
      return { doc: touch({ ...s.doc, endpoints }) };
    }),

  setEndpointRole: (endpointId, role) =>
    set((s) => ({
      doc: touch({
        ...s.doc,
        endpoints: s.doc.endpoints.map((e) => {
          if (e.id !== endpointId) return e;
          const fits = kindOfInterface(e.interface) === KIND_OF_ROLE[role];
          return fits
            ? { ...e, role }
            : { ...e, role, interface: DEFAULT_INTERFACE[KIND_OF_ROLE[role]] };
        }),
      }),
    })),
});
