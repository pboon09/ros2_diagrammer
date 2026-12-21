import { expandRosName, resolveEndpointName } from "../../model/resolve.js";
import type { RosNode } from "../../model/types.js";
import { isValidRemapName, SPECIAL_REMAP } from "../names.js";
import type { RuleContext } from "./context.js";

export function checkRemappings({ doc, push, packagesById }: RuleContext, node: RosNode): void {
  const pkg = node.packageId ? (packagesById.get(node.packageId) ?? null) : null;
  const usedNames = new Set(
    doc.endpoints
      .filter((e) => e.nodeId === node.id)
      .map((e) => resolveEndpointName(e, node, pkg)),
  );
  const claimed = new Set<string>();
  for (const rule of node.remappings ?? []) {
    const from = rule.from.trim();
    const to = rule.to.trim();
    const shown = `${from || "?"} → ${to || "?"}`;
    const bad = [
      ...(!isValidRemapName(from) && !SPECIAL_REMAP.test(from) ? [`"${from}"`] : []),
      ...(!isValidRemapName(to) ? [`"${to}"`] : []),
    ];
    if (from === "" || to === "" || bad.length) {
      push({
        id: `V20:${node.id}:${rule.id}`,
        rule: "V20",
        severity: "warning",
        message:
          from === "" || to === ""
            ? `${node.nodeName} has a remapping with an empty side (${shown}).`
            : `${node.nodeName} has a remapping ${shown} where ${bad.join(" and ")} is not a valid ROS name.`,
        hint: 'Write names such as "scan", "/robot/scan" or "~/scan".',
        elementId: node.id,
      });
      continue;
    }
    if (SPECIAL_REMAP.test(from)) continue;
    const expanded = expandRosName(from, node, pkg);
    if (!usedNames.has(expanded)) {
      push({
        id: `V20:unused:${node.id}:${rule.id}`,
        rule: "V20",
        severity: "warning",
        message: `${node.nodeName}'s remapping ${shown} matches nothing: no endpoint on it resolves to ${expanded}.`,
        hint: "A relative name is resolved against the node's namespace. Check the spelling, or make it absolute.",
        elementId: node.id,
      });
    } else if (claimed.has(expanded)) {
      push({
        id: `V20:shadowed:${node.id}:${rule.id}`,
        rule: "V20",
        severity: "warning",
        message: `${node.nodeName}'s remapping ${shown} never applies: an earlier rule already remaps ${expanded}.`,
        hint: "ROS uses only the first matching rule. Delete one of them.",
        elementId: node.id,
      });
    }
    claimed.add(expanded);
  }
}
