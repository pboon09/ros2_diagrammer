import { isValidParameterName } from "../../model/parameters.js";
import type { RosNode } from "../../model/types.js";
import type { RuleContext } from "./context.js";

export function checkParameters({ push }: RuleContext, node: RosNode): void {
  const paramNames = new Set<string>();
  for (const parameter of node.parameters) {
    if (!isValidParameterName(parameter.name)) {
      push({
        id: `V19:${node.id}:${parameter.id}`,
        rule: "V19",
        severity: "error",
        message: `${node.nodeName} has a parameter named "${parameter.name}", which is not a valid parameter name.`,
        hint: "Use letters, digits and underscores, starting with a letter; separate levels with dots, e.g. camera.frame_rate.",
        elementId: node.id,
      });
    } else if (paramNames.has(parameter.name)) {
      push({
        id: `V19:dup:${node.id}:${parameter.id}`,
        rule: "V19",
        severity: "error",
        message: `${node.nodeName} declares the parameter "${parameter.name}" twice.`,
        hint: "ROS throws when a parameter is declared a second time. Rename or delete one.",
        elementId: node.id,
      });
    }
    paramNames.add(parameter.name);
  }
}

export function checkComponentLanguage({ push }: RuleContext, node: RosNode): void {
  if (node.kind === "component" && node.language === "python") {
    push({
      id: `V21:${node.id}`,
      rule: "V21",
      severity: "warning",
      message: `${node.nodeName} is a component, but rclpy has no composition; it will run as a regular node.`,
      hint: "Set the language to C++, or make it a regular node.",
      elementId: node.id,
    });
  }
}
