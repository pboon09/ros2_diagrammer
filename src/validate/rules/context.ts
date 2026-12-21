import { finalEndpointName } from "../../model/resolve.js";
import type { DiagramDocument, Endpoint, Package, RosNode } from "../../model/types.js";
import type { InterfaceDatabase } from "../../model/interfaceRegistry.js";
import type { Problem } from "../types.js";

export interface RuleContext {
  doc: DiagramDocument;
  database: InterfaceDatabase | null;
  push: (p: Problem) => void;
  packagesById: Map<string, Package>;
  nodesById: Map<string, RosNode>;
  nameOf: (endpoint: Endpoint) => string;
}

export function createContext(
  doc: DiagramDocument,
  database: InterfaceDatabase | null,
  problems: Problem[],
): RuleContext {
  const enabled = doc.settings.validationsEnabled;
  const push = (p: Problem) => {
    if (enabled[p.rule] !== false) problems.push(p);
  };

  const packagesById = new Map(doc.packages.map((p) => [p.id, p]));
  const nodesById = new Map(doc.nodes.map((n) => [n.id, n]));

  const resolved = new Map<string, string>();
  const nameOf = (endpoint: Endpoint) => {
    const cached = resolved.get(endpoint.id);
    if (cached !== undefined) return cached;
    const node = nodesById.get(endpoint.nodeId);
    const pkg = node?.packageId ? packagesById.get(node.packageId) : null;
    const value = node ? finalEndpointName(endpoint, node, pkg) : endpoint.name;
    resolved.set(endpoint.id, value);
    return value;
  };

  return { doc, database, push, packagesById, nodesById, nameOf };
}
