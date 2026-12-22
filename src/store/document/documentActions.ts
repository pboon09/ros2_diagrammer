import { mergeDocuments } from "../../model/mergeImport.js";
import { emptyDocument, makeId } from "../emptyDocument.js";
import { touch } from "./helpers.js";
import { withNodesInPackages } from "./packageMembership.js";
import type { DocumentActions, GetState, SetState } from "./types.js";

export const documentActions = (
  set: SetState,
  get: GetState,
): Pick<
  DocumentActions,
  "replaceDocument" | "mergeDocument" | "updateSettings" | "setDocumentMeta" | "newDocument" | "updateLineLayout" | "updateArrangement"
> => ({
  replaceDocument: (doc) => set({ doc: withNodesInPackages(doc), selection: [], restoredFromBrowser: false }),

  mergeDocument: (incoming, namespacePrefix) => {
    const prepared = namespacePrefix
      ? {
          ...incoming,
          packages: incoming.packages.map((p) => ({
            ...p,
            namespace: `${namespacePrefix}${p.namespace}`,
          })),
          nodes: incoming.nodes.map((n) => ({
            ...n,
            namespaceOverride:
              n.namespaceOverride == null
                ? null
                : `${namespacePrefix}${n.namespaceOverride}`,
          })),
        }
      : incoming;
    set({ doc: touch(withNodesInPackages(mergeDocuments(get().doc, prepared, { newId: makeId }))) });
  },

  updateSettings: (patch) =>
    set((s) => ({ doc: touch({ ...s.doc, settings: { ...s.doc.settings, ...patch } }) })),

  setDocumentMeta: (patch) =>
    set((s) => ({ doc: touch({ ...s.doc, document: { ...s.doc.document, ...patch } }) })),
  newDocument: () => set({ doc: emptyDocument(), selection: [], restoredFromBrowser: false }),

  updateLineLayout: (change) =>
    set((s) => {
      const current = s.doc.lineLayout ?? { sides: {}, routes: {} };
      const next = change({
        sides: { ...current.sides },
        routes: { ...current.routes },
        ...(current.routeEnds ? { routeEnds: { ...current.routeEnds } } : {}),
      });
      return { doc: touch({ ...s.doc, lineLayout: next }) };
    }),
  updateArrangement: (change) =>
    set((s) => {
      const current = s.doc.arrangement ?? { groups: [], locked: [] };
      return { doc: touch({ ...s.doc, arrangement: change(current) }) };
    }),
});
