import type { Package } from "../../model/types.js";
import { cascade } from "../emptyDocument.js";
import { newPackage } from "./packageMembership.js";
import { touch } from "./helpers.js";
import type { DocumentActions, GetState, SetState } from "./types.js";

export const packageActions = (
  set: SetState,
  get: GetState,
): Pick<DocumentActions, "addPackage" | "updatePackage"> => ({
  addPackage: (partial, position) => {
    const pkg: Package = newPackage(partial ?? {}, cascade(get().doc.packages.length, { x: 60, y: 60 }));
    const id = pkg.id;
    if (position) pkg.visual = { ...pkg.visual, position };
    set((s) => ({ doc: touch({ ...s.doc, packages: [...s.doc.packages, pkg] }) }));
    return id;
  },

  updatePackage: (id, patch) =>
    set((s) => ({
      doc: touch({
        ...s.doc,
        packages: s.doc.packages.map((p) => (p.id === id ? { ...p, ...patch } : p)),
      }),
    })),
});
