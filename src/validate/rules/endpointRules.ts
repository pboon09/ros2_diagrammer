import type { Endpoint, EndpointRole } from "../../model/types.js";
import type { RuleContext } from "./context.js";

export function checkDuplicateEndpoints({ doc, push, nodesById, nameOf }: RuleContext): void {
  const seen = new Map<string, string>();
  for (const endpoint of doc.endpoints) {
    const node = nodesById.get(endpoint.nodeId);
    if (!node) continue;
    const key = `${endpoint.nodeId}|${endpoint.role}|${nameOf(endpoint)}`;
    const first = seen.get(key);
    if (first) {
      push({
        id: `V09:${endpoint.id}`,
        rule: "V09",
        severity: "warning",
        message: `${node.nodeName} declares "${endpoint.name}" twice in the same section.`,
        hint: "Rename one of them, or delete the duplicate.",
        elementId: node.id,
        endpointIds: [first, endpoint.id],
      });
    } else {
      seen.set(key, endpoint.id);
    }
  }
}

export function checkSharedNames({ doc, push, nodesById, nameOf }: RuleContext): void {
  const EXCLUSIVE: Partial<Record<EndpointRole, string>> = {
    serviceServer: "serve",
    actionServer: "serve",
  };
  const claims = new Map<string, Endpoint[]>();
  for (const endpoint of doc.endpoints) {
    if (!EXCLUSIVE[endpoint.role]) continue;
    const key = `${endpoint.role}|${nameOf(endpoint)}`;
    const bucket = claims.get(key);
    if (bucket) bucket.push(endpoint);
    else claims.set(key, [endpoint]);
  }
  for (const [key, group] of claims) {
    if (group.length < 2) continue;
    if (new Set(group.map((e) => e.nodeId)).size < 2) continue;
    const owners = group
      .map((e) => nodesById.get(e.nodeId)?.nodeName ?? "a node")
      .filter((name, index, all) => all.indexOf(name) === index);
    const [role] = key.split("|") as [EndpointRole];
    const kind = role === "serviceServer" ? "service" : "action";
    push({
      id: `V09:shared:${key}`,
      rule: "V09",
      severity: "warning",
      message: `${owners.join(" and ")} both ${EXCLUSIVE[role]} ${nameOf(group[0]!)}. Clients will reach only one of them, and which one is not defined.`,
      hint: `Give each ${kind} server its own name, or remove the duplicate.`,
      elementId: group[0]!.nodeId,
      endpointIds: group.map((e) => e.id),
    });
  }
}
