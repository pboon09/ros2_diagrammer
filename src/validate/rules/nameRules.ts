import { isValidNamespace, isValidRosName, TOKEN } from "../names.js";
import type { RuleContext } from "./context.js";

export function checkNames({ doc, push, nodesById }: RuleContext): void {
  for (const pkg of doc.packages) {
    if (!isValidNamespace(pkg.namespace)) {
      push({
        id: `V07:${pkg.id}`,
        rule: "V07",
        severity: "error",
        message: `The package ${pkg.name} has an invalid namespace, "${pkg.namespace}".`,
        hint: 'A namespace starts with "/" and uses letters, digits and underscores.',
        elementId: pkg.id,
      });
    }
  }
  for (const node of doc.nodes) {
    if (!TOKEN.test(node.nodeName)) {
      push({
        id: `V07:${node.id}`,
        rule: "V07",
        severity: "error",
        message: `The node name "${node.nodeName}" is not a valid ROS name.`,
        hint: "Use letters, digits and underscores, starting with a letter or underscore.",
        elementId: node.id,
      });
    }
    if (node.namespaceOverride != null && !isValidNamespace(node.namespaceOverride)) {
      push({
        id: `V07:ns:${node.id}`,
        rule: "V07",
        severity: "error",
        message: `${node.nodeName} has an invalid namespace override.`,
        hint: 'Clear it to inherit from the package, or write a path such as "/robot".',
        elementId: node.id,
      });
    }
  }
  for (const endpoint of doc.endpoints) {
    if (!isValidRosName(endpoint.name)) {
      push({
        id: `V07:${endpoint.id}`,
        rule: "V07",
        severity: "error",
        message: `The topic name "${endpoint.name}" on ${
          nodesById.get(endpoint.nodeId)?.nodeName ?? "a node"
        } is not a valid ROS name.`,
        hint: "Use letters, digits and underscores; separate levels with /.",
        elementId: endpoint.nodeId,
      });
    }
  }
}
