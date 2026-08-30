import { resolveEndpointName } from "../model/resolve.js";
import type { DiagramDocument, Endpoint } from "../model/types.js";
import { COMPATIBLE_ROLES } from "./roles.js";

export interface Highlight {
  /** Elements at full opacity. Everything else drops back. */
  nodeIds: Set<string>;
  /** Endpoint rows to mark on both sides of the relationship. */
  endpointIds: Set<string>;
}

const EMPTY: Highlight = { nodeIds: new Set(), endpointIds: new Set() };

/** The resolved name of every endpoint, computed once per call. */
function resolveAll(doc: DiagramDocument): Map<string, string> {
  const nodesById = new Map(doc.nodes.map((n) => [n.id, n]));
  const packagesById = new Map(doc.packages.map((p) => [p.id, p]));
  const names = new Map<string, string>();
  for (const endpoint of doc.endpoints) {
    const node = nodesById.get(endpoint.nodeId);
    if (!node) continue;
    const pkg = node.packageId ? (packagesById.get(node.packageId) ?? null) : null;
    names.set(endpoint.id, resolveEndpointName(endpoint, node, pkg));
  }
  return names;
}

/**
 * Data flow is read by highlighting rather than by drawing lines. Selecting a
 * card lights every node it shares a name with; selecting one row narrows that
 * to the counterpart role on that name alone.
 */
export function computeHighlight(
  doc: DiagramDocument,
  focus: { kind: "node"; id: string } | { kind: "endpoint"; id: string } | null,
): Highlight {
  if (!focus) return EMPTY;
  const names = resolveAll(doc);

  const partnersOf = (endpoint: Endpoint): Endpoint[] => {
    const wanted = COMPATIBLE_ROLES[endpoint.role];
    const name = names.get(endpoint.id);
    if (!name) return [];
    return doc.endpoints.filter(
      (other) =>
        other.id !== endpoint.id &&
        other.role === wanted &&
        names.get(other.id) === name,
    );
  };

  if (focus.kind === "endpoint") {
    const endpoint = doc.endpoints.find((e) => e.id === focus.id);
    if (!endpoint) return EMPTY;
    const partners = partnersOf(endpoint);
    return {
      nodeIds: new Set([endpoint.nodeId, ...partners.map((p) => p.nodeId)]),
      endpointIds: new Set([endpoint.id, ...partners.map((p) => p.id)]),
    };
  }

  const own = doc.endpoints.filter((e) => e.nodeId === focus.id);
  const nodeIds = new Set<string>([focus.id]);
  const endpointIds = new Set<string>();
  for (const endpoint of own) {
    const partners = partnersOf(endpoint);
    if (partners.length === 0) continue;
    endpointIds.add(endpoint.id);
    for (const partner of partners) {
      nodeIds.add(partner.nodeId);
      endpointIds.add(partner.id);
    }
  }
  return { nodeIds, endpointIds };
}

export const isHighlighting = (highlight: Highlight) => highlight.nodeIds.size > 0;
