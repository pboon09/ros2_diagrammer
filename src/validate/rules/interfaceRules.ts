import { entryKey } from "../../model/interfaceRegistry.js";
import type { RuleContext } from "./context.js";

export function checkInterfaces({ doc, database, push, packagesById, nodesById }: RuleContext): void {
  if (database) {
    for (const endpoint of doc.endpoints) {
      const parts = endpoint.interface.split("/");
      const known =
        parts.length === 3 &&
        database.byKey.has(entryKey({ package: parts[0]!, kind: parts[1] as "msg", name: parts[2]! }));
      const custom = doc.customInterfaces.some((ci) => {
        const pkg = packagesById.get(ci.packageId);
        return pkg ? `${pkg.name}/${ci.kind}/${ci.name}` === endpoint.interface : false;
      });
      if (!known && !custom) {
        push({
          id: `V08:${endpoint.id}`,
          rule: "V08",
          severity: "warning",
          message: `${endpoint.interface} is not in the ${
            database.distro
          } interface database, so ${
            nodesById.get(endpoint.nodeId)?.nodeName ?? "this node"
          } may not build.`,
          hint: "Pick a bundled type, or import your workspace types from the Interfaces panel.",
          elementId: endpoint.nodeId,
        });
      }
    }

    for (const entry of database.entries) {
      if (!entry.divergesFromBundled) continue;
      push({
        id: `V17:${entryKey(entry)}`,
        rule: "V17",
        severity: "info",
        message: `Your workspace copy of ${entryKey(entry)} differs from the bundled ${
          database.distro
        } one.`,
        hint: "The diagram uses your copy. Check the field list if a teammate sees different types.",
        elementId: "",
      });
    }
  }
}
