import type { Endpoint, RosNode } from "../types.js";
import { BUILT_IN_PARAMETERS, parameterCppType, parameterKind } from "../parameters.js";
import { description, nodeClassName, nodeKind, paramDefault, toSnakeHeader } from "./names.js";
import type { InterfaceRef, ResolvedEndpoint } from "./interfaceRef.js";
import { cppQos } from "./codegenQos.js";

export const cppType = (ref: InterfaceRef) => `${ref.pkg}::${ref.kind}::${ref.name}`;

export const CPP_MEMBER: Record<Endpoint["role"], (t: string) => string> = {
  publisher: (t) => `rclcpp::Publisher<${t}>::SharedPtr`,
  subscriber: (t) => `rclcpp::Subscription<${t}>::SharedPtr`,
  serviceServer: (t) => `rclcpp::Service<${t}>::SharedPtr`,
  serviceClient: (t) => `rclcpp::Client<${t}>::SharedPtr`,
  actionServer: (t) => `rclcpp_action::Server<${t}>::SharedPtr`,
  actionClient: (t) => `rclcpp_action::Client<${t}>::SharedPtr`,
};

export interface CppOptions {
  pkgName: string;
}

export function cppNode(node: RosNode, endpoints: ResolvedEndpoint[], options: CppOptions): string {
  const includes = new Set<string>();
  for (const r of endpoints) {
    includes.add(`${r.type.pkg}/${r.type.kind}/${toSnakeHeader(r.type.name)}.hpp`);
  }
  const usesAction = endpoints.some((r) => r.endpoint.role.startsWith("action"));
  const kind = nodeKind(node);
  const lifecycle = kind === "lifecycle";
  const component = kind === "component";
  const className = nodeClassName(node);

  const lines: string[] = [];
  lines.push(...description(node.description, "//"));
  if (node.description.trim()) lines.push("");
  lines.push("#include <memory>", "#include <string>");
  if (node.parameters.some((p) => parameterKind(p.type).array)) lines.push("#include <vector>");
  lines.push("", '#include "rclcpp/rclcpp.hpp"');
  if (usesAction) lines.push('#include "rclcpp_action/rclcpp_action.hpp"');
  if (component) lines.push('#include "rclcpp_components/register_node_macro.hpp"');
  if (lifecycle) lines.push('#include "rclcpp_lifecycle/lifecycle_node.hpp"');
  for (const inc of [...includes].sort()) lines.push(`#include "${inc}"`);
  lines.push("", "using std::placeholders::_1;", "using std::placeholders::_2;");
  if (lifecycle) {
    lines.push("using CallbackReturn = rclcpp_lifecycle::node_interfaces::LifecycleNodeInterface::CallbackReturn;");
  }
  lines.push("");
  if (component) lines.push(`namespace ${options.pkgName}`, "{", "");

  if (lifecycle) {
    lines.push(`class ${className} : public rclcpp_lifecycle::LifecycleNode`, "{", "public:");
    lines.push(`  ${className}()`, `  : LifecycleNode("${node.nodeName || "node"}")`, "  {");
  } else if (component) {
    lines.push(`class ${className} : public rclcpp::Node`, "{", "public:");
    lines.push(
      `  explicit ${className}(const rclcpp::NodeOptions & options)`,
      `  : Node("${node.nodeName || "node"}", options)`,
      "  {",
    );
  } else {
    lines.push(`class ${className} : public rclcpp::Node`, "{", "public:");
    lines.push(`  ${className}()`, `  : Node("${node.nodeName || "node"}")`, "  {");
  }

  for (const p of node.parameters.filter((q) => !BUILT_IN_PARAMETERS.has(q.name))) {
    const comment = p.description.trim() ? `  // ${p.description.trim()}` : "";
    lines.push(`    this->declare_parameter<${parameterCppType(p.type)}>("${p.name}", ${paramDefault(p, "cpp")});${comment}`);
  }

  const create: string[] = [];
  const methods: string[] = [];
  const members: string[] = [];
  for (const r of endpoints) {
    const t = cppType(r.type);
    const todo = r.placeholder ? "  // TODO: set the real interface type" : "";
    if (r.endpoint.note.trim()) create.push(`// ${r.endpoint.note.trim()}`);
    const member =
      lifecycle && r.endpoint.role === "publisher"
        ? `rclcpp_lifecycle::LifecyclePublisher<${t}>::SharedPtr`
        : CPP_MEMBER[r.endpoint.role](t);
    members.push(`  ${member} ${r.ident}_;`);
    switch (r.endpoint.role) {
      case "publisher":
        create.push(`${r.ident}_ = this->create_publisher<${t}>("${r.topic}", ${cppQos(r.endpoint.qos)});${todo}`);
        break;
      case "subscriber":
        create.push(
          `${r.ident}_ = this->create_subscription<${t}>(`,
          `  "${r.topic}", ${cppQos(r.endpoint.qos)}, std::bind(&${className}::${r.ident}_callback, this, _1));${todo}`,
        );
        methods.push(`  void ${r.ident}_callback(const ${t}::SharedPtr msg)`, "  {", "    (void)msg;", "  }", "");
        break;
      case "serviceServer":
        create.push(
          `${r.ident}_ = this->create_service<${t}>(`,
          `  "${r.topic}", std::bind(&${className}::${r.ident}_callback, this, _1, _2));${todo}`,
        );
        methods.push(
          `  void ${r.ident}_callback(`,
          `    const std::shared_ptr<${t}::Request> request,`,
          `    std::shared_ptr<${t}::Response> response)`,
          "  {",
          "    (void)request;",
          "    (void)response;",
          "  }",
          "",
        );
        break;
      case "serviceClient":
        create.push(`${r.ident}_ = this->create_client<${t}>("${r.topic}");${todo}`);
        break;
      case "actionServer":
        create.push(
          `${r.ident}_ = rclcpp_action::create_server<${t}>(`,
          `  this, "${r.topic}",${todo}`,
          `  [](const rclcpp_action::GoalUUID &, std::shared_ptr<const ${t}::Goal>) {`,
          "    return rclcpp_action::GoalResponse::ACCEPT_AND_EXECUTE;",
          "  },",
          `  [](const std::shared_ptr<rclcpp_action::ServerGoalHandle<${t}>>) {`,
          "    return rclcpp_action::CancelResponse::ACCEPT;",
          "  },",
          `  [](const std::shared_ptr<rclcpp_action::ServerGoalHandle<${t}>> goal_handle) {`,
          `    goal_handle->succeed(std::make_shared<${t}::Result>());`,
          "  });",
        );
        break;
      case "actionClient":
        create.push(`${r.ident}_ = rclcpp_action::create_client<${t}>(this, "${r.topic}");${todo}`);
        break;
    }
  }
  const body = (block: string[]) => block.map((l) => (l ? `    ${l}` : l));

  if (!lifecycle) {
    if (node.parameters.length && create.length) lines.push("");
    lines.push(...body(create), "  }", "");
  } else {
    const publishers = endpoints.filter((r) => r.endpoint.role === "publisher");
    const transition = (name: string, block: string[]) => [
      "",
      `  CallbackReturn ${name}(const rclcpp_lifecycle::State &) override`,
      "  {",
      ...body(block),
      ...(block.length ? [""] : []),
      "    return CallbackReturn::SUCCESS;",
      "  }",
    ];
    const reset = endpoints.map((r) => `${r.ident}_.reset();`);
    lines.push(
      "  }",
      ...transition("on_configure", create),
      ...transition("on_activate", publishers.map((r) => `${r.ident}_->on_activate();`)),
      ...transition("on_deactivate", publishers.map((r) => `${r.ident}_->on_deactivate();`)),
      ...transition("on_cleanup", reset),
      ...transition("on_shutdown", reset),
      "",
    );
  }

  if (methods.length || members.length) lines.push("private:");
  lines.push(...methods, ...members);
  lines.push("};", "");
  if (component) {
    lines.push(`}  // namespace ${options.pkgName}`, "", `RCLCPP_COMPONENTS_REGISTER_NODE(${options.pkgName}::${className})`, "");
  } else {
    lines.push(
      "int main(int argc, char ** argv)",
      "{",
      "  rclcpp::init(argc, argv);",
      ...(lifecycle
        ? [`  auto node = std::make_shared<${className}>();`, "  rclcpp::spin(node->get_node_base_interface());"]
        : [`  rclcpp::spin(std::make_shared<${className}>());`]),
      "  rclcpp::shutdown();",
      "  return 0;",
      "}",
      "",
    );
  }
  return lines.join("\n");
}
