import type { Parameter, RosNode } from "../types.js";
import { parameterLaunchLiteral } from "../parameters.js";
import { pyStr } from "./names.js";

export interface LaunchEntry {
  executable: string;
  node: RosNode;
  namespace: string;
  mode: "node" | "lifecycle" | "component";
  plugin?: string;
}

export function launchNodeArgs(entry: LaunchEntry, pad: string, namespaceRequired: boolean): string[] {
  const { node, namespace } = entry;
  const lines = [`${pad}name='${node.nodeName}',`];
  if (namespace) lines.push(`${pad}namespace='${namespace.replace(/^\//, "")}',`);
  else if (namespaceRequired) lines.push(`${pad}namespace='',`);
  const parameters = node.parameters
    .map((p) => [p, parameterLaunchLiteral(p)] as const)
    .filter((pair): pair is readonly [Parameter, string] => pair[1] !== null);
  if (parameters.length) {
    lines.push(`${pad}parameters=[{`);
    for (const [p, literal] of parameters) lines.push(`${pad}    '${p.name}': ${literal},`);
    lines.push(`${pad}}],`);
  }
  const remappings = (node.remappings ?? []).filter((r) => r.from.trim() && r.to.trim());
  if (remappings.length) {
    lines.push(`${pad}remappings=[`);
    for (const r of remappings) lines.push(`${pad}    (${pyStr(r.from.trim())}, ${pyStr(r.to.trim())}),`);
    lines.push(`${pad}],`);
  }
  return lines;
}

export function launchFile(pkgName: string, entries: LaunchEntry[]) {
  const regular = entries.filter((e) => e.mode === "node");
  const lifecycle = entries.filter((e) => e.mode === "lifecycle");
  const components = entries.filter((e) => e.mode === "component");
  const actions = [
    ...(components.length ? ["ComposableNodeContainer"] : []),
    ...(lifecycle.length ? ["LifecycleNode"] : []),
    ...(regular.length || (!lifecycle.length && !components.length) ? ["Node"] : []),
  ];
  const lines = ["from launch import LaunchDescription", `from launch_ros.actions import ${actions.join(", ")}`];
  if (components.length) lines.push("from launch_ros.descriptions import ComposableNode");
  lines.push("", "", "def generate_launch_description():", "    return LaunchDescription([");
  for (const entry of entries) {
    if (entry.mode === "component") continue;
    lines.push(
      `        ${entry.mode === "lifecycle" ? "LifecycleNode" : "Node"}(`,
      `            package='${pkgName}',`,
      `            executable='${entry.executable}',`,
    );
    lines.push(...launchNodeArgs(entry, "            ", entry.mode === "lifecycle"));
    lines.push("            output='screen',", "        ),");
  }
  if (components.length) {
    lines.push(
      "        ComposableNodeContainer(",
      `            name='${pkgName}_container',`,
      "            namespace='',",
      "            package='rclcpp_components',",
      "            executable='component_container',",
      "            composable_node_descriptions=[",
    );
    for (const entry of components) {
      lines.push(
        "                ComposableNode(",
        `                    package='${pkgName}',`,
        `                    plugin='${entry.plugin}',`,
        ...launchNodeArgs(entry, "                    ", false),
        "                ),",
      );
    }
    lines.push("            ],", "            output='screen',", "        ),");
  }
  lines.push("    ])", "");
  return lines.join("\n");
}
