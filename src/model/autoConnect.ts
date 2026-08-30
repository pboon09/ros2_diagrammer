import { resolveEndpointName } from "./resolve.js";
import type {
  CommunicationKind,
  DiagramDocument,
  EndpointRole,
} from "./types.js";
import { overrideKey } from "./types.js";

export interface DerivedEdge {
  key: string;
  sourceEndpointId: string;
  targetEndpointId: string;
  sourceNodeId: string;
  targetNodeId: string;
  resolvedName: string;
  communication: CommunicationKind;
  sourceInterface: string;
  targetInterface: string;
  typeMismatch: boolean;
}

const PAIRS: ReadonlyArray<
  readonly [EndpointRole, EndpointRole, CommunicationKind]
> = [
  ["publisher", "subscriber", "topic"],
  ["serviceClient", "serviceServer", "service"],
  ["actionClient", "actionServer", "action"],
];

/**
 * Naive on purpose: N sources x M targets on one resolved name yields N*M edges,
 * which is what a topic feeding three nodes should look like.
 */
export function computeDerivedEdges(
  doc: Pick<DiagramDocument, "endpoints" | "nodes" | "packages" | "settings">,
): DerivedEdge[] {
  const nodesById = new Map(doc.nodes.map((n) => [n.id, n]));
  const packagesById = new Map(doc.packages.map((p) => [p.id, p]));

  const byName = new Map<string, Map<EndpointRole, typeof doc.endpoints>>();
  for (const ep of doc.endpoints) {
    const node = nodesById.get(ep.nodeId);
    if (!node) continue;
    const pkg = node.packageId ? packagesById.get(node.packageId) : null;
    const resolved = resolveEndpointName(ep, node, pkg);
    let byRole = byName.get(resolved);
    if (!byRole) byName.set(resolved, (byRole = new Map()));
    const bucket = byRole.get(ep.role);
    if (bucket) bucket.push(ep);
    else byRole.set(ep.role, [ep]);
  }

  const requireTypeMatch = doc.settings.autoConnectRequiresTypeMatch;
  const edges: DerivedEdge[] = [];

  for (const [resolvedName, byRole] of byName) {
    for (const [sourceRole, targetRole, communication] of PAIRS) {
      const sources = byRole.get(sourceRole) ?? [];
      const targets = byRole.get(targetRole) ?? [];
      for (const source of sources) {
        for (const target of targets) {
          const typeMismatch = source.interface !== target.interface;
          if (typeMismatch && requireTypeMatch) continue;
          edges.push({
            key: overrideKey(source.id, target.id),
            sourceEndpointId: source.id,
            targetEndpointId: target.id,
            sourceNodeId: source.nodeId,
            targetNodeId: target.nodeId,
            resolvedName,
            communication,
            sourceInterface: source.interface,
            targetInterface: target.interface,
            typeMismatch,
          });
        }
      }
    }
  }

  edges.sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));
  return edges;
}
