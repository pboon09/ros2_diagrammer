import type { NodeLanguage, RosNode } from "../../model/types.js";
import { cascade, makeId } from "../emptyDocument.js";
import { choosePackage, newPackage, uniquePackageName } from "./packageMembership.js";
import { touch } from "./helpers.js";
import type { DocumentActions, GetState, SetState } from "./types.js";

function executableFor(executable: string, language: NodeLanguage): string {
  const stem = executable.replace(/\.py$/i, "");
  return language === "python" ? `${stem}.py` : stem;
}

export const nodeActions = (
  set: SetState,
  get: GetState,
): Pick<DocumentActions, "addNode" | "updateNode"> => ({
  addNode: (partial, position) => {
    const id = makeId("node");
    const node: RosNode = {
      id,
      packageId: null,
      executable: "new_node.py",
      nodeName: "new_node",
      namespaceOverride: null,
      description: "",
      language: "python",
      parameters: [],
      visual: {
        position: cascade(get().doc.nodes.length, { x: 120, y: 120 }),
        width: 300,
        accentColor: null,
        sectionVisibility: {},
        collapsed: false,
      },
      ...partial,
    };
    if (position) node.visual = { ...node.visual, position };
    if (partial?.executable === undefined) node.executable = executableFor(node.executable, node.language);
    const current = get();
    const known = node.packageId && current.doc.packages.some((p) => p.id === node.packageId && p.kind === "pkg");
    const created = known
      ? null
      : choosePackage(current.doc, current.selection, node.visual.position) === null
        ? newPackage({ name: uniquePackageName(current.doc) }, { x: node.visual.position.x, y: node.visual.position.y })
        : null;
    if (!known) node.packageId = created ? created.id : choosePackage(current.doc, current.selection, node.visual.position);
    set((s) => ({
      doc: touch({
        ...s.doc,
        packages: created ? [...s.doc.packages, created] : s.doc.packages,
        nodes: [...s.doc.nodes, node],
      }),
    }));
    return id;
  },

  updateNode: (id, patch) =>
    set((s) => ({
      doc: touch({
        ...s.doc,
        nodes: s.doc.nodes.map((n) => {
          if (n.id !== id) return n;
          const next = { ...n, ...patch };
          if (patch.packageId === null) next.packageId = n.packageId;
          if (patch.language && patch.language !== n.language && patch.executable === undefined) {
            next.executable = executableFor(n.executable, patch.language);
          }
          return next;
        }),
      }),
    })),
});
