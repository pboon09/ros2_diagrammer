import { effectiveQos, qosDepthError, qosIncompatibility } from "../../model/qos.js";
import type { Endpoint } from "../../model/types.js";
import type { RuleContext } from "./context.js";

export function checkQosCompatibility({ doc, push, nodesById, nameOf }: RuleContext): void {
  const pubsByName = new Map<string, Endpoint[]>();
  const subsByName = new Map<string, Endpoint[]>();
  for (const endpoint of doc.endpoints) {
    if (!nodesById.has(endpoint.nodeId)) continue;
    const bucket =
      endpoint.role === "publisher" ? pubsByName : endpoint.role === "subscriber" ? subsByName : null;
    if (!bucket) continue;
    const name = nameOf(endpoint);
    const list = bucket.get(name);
    if (list) list.push(endpoint);
    else bucket.set(name, [endpoint]);
  }
  for (const [name, publishers] of pubsByName) {
    for (const sub of subsByName.get(name) ?? []) {
      for (const pub of publishers) {
        const reason = qosIncompatibility(effectiveQos(pub), effectiveQos(sub));
        if (!reason) continue;
        const pubNode = nodesById.get(pub.nodeId)?.nodeName ?? "a node";
        const subNode = nodesById.get(sub.nodeId)?.nodeName ?? "a node";
        push({
          id: `V18:${pub.id}:${sub.id}`,
          rule: "V18",
          severity: "warning",
          message: `${subNode} will not receive ${name} from ${pubNode}: ${reason.charAt(0).toLowerCase()}${reason.slice(1)}`,
          hint: "Make the subscriber ask for no more than the publisher offers (best effort, volatile), or raise the publisher's QoS.",
          elementId: sub.nodeId,
          endpointIds: [pub.id, sub.id],
        });
      }
    }
  }
}

export function checkQosDepth({ doc, push, nodesById }: RuleContext): void {
  for (const endpoint of doc.endpoints) {
    if (!endpoint.qos) continue;
    if (endpoint.role !== "publisher" && endpoint.role !== "subscriber") continue;
    const error = qosDepthError(endpoint.qos);
    if (!error) continue;
    push({
      id: `V22:${endpoint.id}`,
      rule: "V22",
      severity: "error",
      message: `${nodesById.get(endpoint.nodeId)?.nodeName ?? "A node"} › ${endpoint.name}: ${error}`,
      hint: "Use a depth of 1 or more, or switch the history to keep all.",
      elementId: endpoint.nodeId,
      endpointIds: [endpoint.id],
    });
  }
}
