import type { Endpoint, RosNode } from "../types.js";
import { BUILT_IN_PARAMETERS, needsPythonParameterImport } from "../parameters.js";
import { PRE_LIFECYCLE_RCLPY, description, nodeClassName, nodeKind, paramDefault } from "./names.js";
import type { InterfaceRef, ResolvedEndpoint } from "./interfaceRef.js";
import { PY_QOS_PRESET, pyQos } from "./codegenQos.js";

export interface PythonOptions {
  distro: string;
}

export const PY_DESTROY: Record<Endpoint["role"], (ref: string) => string> = {
  publisher: (ref) => `self.destroy_lifecycle_publisher(${ref})`,
  subscriber: (ref) => `self.destroy_subscription(${ref})`,
  serviceServer: (ref) => `self.destroy_service(${ref})`,
  serviceClient: (ref) => `self.destroy_client(${ref})`,
  actionServer: (ref) => `${ref}.destroy()`,
  actionClient: (ref) => `${ref}.destroy()`,
};

export function pythonNode(node: RosNode, endpoints: ResolvedEndpoint[], options: PythonOptions): string {
  const imports = new Map<string, Set<string>>();
  const want = (ref: InterfaceRef) => {
    const key = `${ref.pkg}.${ref.kind}`;
    if (!imports.has(key)) imports.set(key, new Set());
    imports.get(key)!.add(ref.name);
  };
  for (const r of endpoints) want(r.type);
  const hasActionServer = endpoints.some((r) => r.endpoint.role === "actionServer");
  const hasActionClient = endpoints.some((r) => r.endpoint.role === "actionClient");
  const kind = nodeKind(node);
  const lifecycle = kind === "lifecycle";
  const qosImports = new Set<string>();
  const qosOf = (r: ResolvedEndpoint) => {
    const q = pyQos(r.endpoint.qos);
    for (const name of q.imports) qosImports.add(name);
    return q.expr;
  };

  const className = nodeClassName(node);
  const lines: string[] = ["#!/usr/bin/python3", ""];
  lines.push(...description(node.description, "#"));
  if (node.description.trim()) lines.push("");
  if (kind === "component") {
    lines.push(
      "# Marked as a component in the diagram, but rclpy has no composition:",
      "# generated as a regular node. Make it C++ to load it into a container.",
      "",
    );
  }
  if (lifecycle && PRE_LIFECYCLE_RCLPY.test(options.distro)) {
    lines.push(`# rclpy.lifecycle needs ROS 2 Humble or newer; ${options.distro} does not have it.`, "");
  }
  lines.push("import rclpy");
  const modernRclpy = !PRE_LIFECYCLE_RCLPY.test(options.distro);
  if (modernRclpy) lines.push("from rclpy.executors import ExternalShutdownException");
  if (lifecycle) lines.push("from rclpy.lifecycle import Node, State, TransitionCallbackReturn");
  else lines.push("from rclpy.node import Node");
  if (hasActionServer || hasActionClient) {
    const names = [hasActionServer && "ActionServer", hasActionClient && "ActionClient"].filter(Boolean);
    lines.push(`from rclpy.action import ${names.join(", ")}`);
  }
  if (needsPythonParameterImport(node.parameters)) lines.push("from rclpy.parameter import Parameter");
  const create: string[] = [];
  const callbacks: string[] = [];
  const release: string[] = [];
  for (const r of endpoints) {
    const t = r.type.name;
    const todo = r.placeholder ? "  # TODO: set the real interface type" : "";
    const note = r.endpoint.note.trim() ? `# ${r.endpoint.note.trim()}` : null;
    if (note) create.push(note);
    release.push(PY_DESTROY[r.endpoint.role](`self.${r.ident}`), `self.${r.ident} = None`);
    switch (r.endpoint.role) {
      case "publisher": {
        const factory = lifecycle ? "create_lifecycle_publisher" : "create_publisher";
        create.push(`self.${r.ident} = self.${factory}(${t}, '${r.topic}', ${qosOf(r)})${todo}`);
        break;
      }
      case "subscriber":
        create.push(
          `self.${r.ident} = self.create_subscription(${t}, '${r.topic}', self.${r.ident}_callback, ${qosOf(r)})${todo}`,
        );
        callbacks.push(`    def ${r.ident}_callback(self, msg: ${t}):`, "        pass", "");
        break;
      case "serviceServer":
        create.push(`self.${r.ident} = self.create_service(${t}, '${r.topic}', self.${r.ident}_callback)${todo}`);
        callbacks.push(
          `    def ${r.ident}_callback(self, request: ${t}.Request, response: ${t}.Response):`,
          "        return response",
          "",
        );
        break;
      case "serviceClient":
        create.push(`self.${r.ident} = self.create_client(${t}, '${r.topic}')${todo}`);
        break;
      case "actionServer":
        create.push(`self.${r.ident} = ActionServer(self, ${t}, '${r.topic}', self.${r.ident}_execute)${todo}`);
        callbacks.push(
          `    def ${r.ident}_execute(self, goal_handle):`,
          "        goal_handle.succeed()",
          `        return ${t}.Result()`,
          "",
        );
        break;
      case "actionClient":
        create.push(`self.${r.ident} = ActionClient(self, ${t}, '${r.topic}')${todo}`);
        break;
    }
  }
  if (qosImports.size) {
    const order = [
      "QoSProfile",
      "ReliabilityPolicy",
      "DurabilityPolicy",
      "HistoryPolicy",
      ...Object.values(PY_QOS_PRESET),
    ];
    lines.push(`from rclpy.qos import ${order.filter((n) => qosImports.has(n!)).join(", ")}`);
  }
  for (const [module, names] of [...imports].sort()) {
    lines.push(`from ${module} import ${[...names].sort().join(", ")}`);
  }
  lines.push("", "", `class ${className}(Node):`, "    def __init__(self):");
  lines.push(`        super().__init__('${node.nodeName || "node"}')`);

  const declared = node.parameters.filter((p) => !BUILT_IN_PARAMETERS.has(p.name));
  if (declared.length) lines.push("", "        # Parameters");
  for (const p of declared) {
    const comment = p.description.trim() ? `  # ${p.description.trim()}` : "";
    lines.push(`        self.declare_parameter('${p.name}', ${paramDefault(p, "py")})${comment}`);
  }

  const indent = (body: string[], pad: string) => body.map((l) => (l ? `${pad}${l}` : l));
  if (!lifecycle) {
    if (create.length) lines.push("", ...indent(create, "        "));
  } else {
    if (endpoints.length) {
      lines.push("", "        # Created in on_configure, released in on_cleanup.");
      for (const r of endpoints) lines.push(`        self.${r.ident} = None`);
    }
    const transition = (name: string, body: string[]) => [
      "",
      `    def ${name}(self, state: State) -> TransitionCallbackReturn:`,
      ...indent(body, "        "),
    ];
    lines.push(
      ...transition("on_configure", [...create, ...(create.length ? [""] : []), "return TransitionCallbackReturn.SUCCESS"]),
      ...transition("on_activate", ["return super().on_activate(state)"]),
      ...transition("on_deactivate", ["return super().on_deactivate(state)"]),
      ...transition("on_cleanup", [...release, ...(release.length ? [""] : []), "return TransitionCallbackReturn.SUCCESS"]),
      ...transition("on_shutdown", ["return TransitionCallbackReturn.SUCCESS"]),
    );
  }
  if (callbacks.length) lines.push("", ...callbacks.slice(0, -1));

  lines.push(
    "",
    "",
    "def main(args=None):",
    "    rclpy.init(args=args)",
    `    node = ${className}()`,
    "    try:",
    "        rclpy.spin(node)",
    `    except ${modernRclpy ? "(KeyboardInterrupt, ExternalShutdownException)" : "KeyboardInterrupt"}:`,
    "        pass",
    "    finally:",
    "        node.destroy_node()",
    "        if rclpy.ok():",
    "            rclpy.shutdown()",
    "",
    "",
    "if __name__ == '__main__':",
    "    main()",
    "",
  );
  return lines.join("\n");
}
