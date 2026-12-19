/**
 * Turns a diagram into a colcon workspace laid out like the ROS2_pkg_cpp_py
 * template (tchoopojcharoen/ROS2_pkg_cpp_py): every package is ament_cmake
 * that builds C++ and Python side by side — `src/` and `include/<pkg>/` for
 * C++, `scripts/` for Python executables, `<pkg>/` for the Python module.
 * Interface packages become plain rosidl packages.
 *
 * Pure: returns the file list; zipping and downloading happen in the UI.
 */
import type {
  CustomInterface,
  DiagramDocument,
  Endpoint,
  InterfaceBlock,
  InterfaceField,
  Package,
  Parameter,
  RosNode,
} from "./types.js";
import { effectiveNamespace } from "./resolve.js";

export interface WorkspaceFile {
  path: string;
  content: string;
  executable?: boolean;
}

export interface WorkspacePlan {
  packages: { name: string; kind: "pkg" | "interface"; nodes: number; interfaces: number }[];
  files: WorkspaceFile[];
}

const WS_NAME = /^[A-Za-z0-9_][A-Za-z0-9_.-]*$/;
export const isValidWorkspaceName = (name: string) => WS_NAME.test(name);

/** ROS package names: lower case, digits, underscores, starting with a letter. */
export function toPackageName(raw: string, fallback: string): string {
  let name = raw.trim().toLowerCase().replace(/[^a-z0-9_]+/g, "_").replace(/_+/g, "_");
  name = name.replace(/^_+|_+$/g, "");
  if (!/^[a-z]/.test(name)) name = name ? `pkg_${name}` : fallback;
  return name;
}

const toIdentifier = (raw: string, fallback: string) => {
  const id = raw.replace(/^[~/]+/, "").replace(/[^A-Za-z0-9_]+/g, "_").replace(/^_+|_+$/g, "");
  if (!id) return fallback;
  return /^[0-9]/.test(id) ? `_${id}` : id;
};

const toClassName = (raw: string) =>
  raw
    .split(/[^A-Za-z0-9]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join("") || "Generated";

/** rosidl's own rule for header names: AddTwoInts → add_two_ints. */
const toSnakeHeader = (name: string) =>
  name
    .replace(/(.)([A-Z][a-z]+)/g, "$1_$2")
    .replace(/([a-z0-9])([A-Z])/g, "$1_$2")
    .toLowerCase();

interface InterfaceRef {
  pkg: string;
  kind: "msg" | "srv" | "action";
  name: string;
}

const defaultKind = (role: Endpoint["role"]): InterfaceRef["kind"] =>
  role.startsWith("service") ? "srv" : role.startsWith("action") ? "action" : "msg";

/** Accepts `pkg/msg/Name` and the short `pkg/Name`; null when nothing usable is there. */
function parseInterface(raw: string, role: Endpoint["role"]): InterfaceRef | null {
  const [a, b, c, ...extra] = raw.trim().split("/").filter(Boolean);
  if (a && b && c && !extra.length && ["msg", "srv", "action"].includes(b)) {
    return { pkg: a, kind: b as InterfaceRef["kind"], name: c };
  }
  if (a && b && !c) return { pkg: a, kind: defaultKind(role), name: b };
  return null;
}

const PLACEHOLDER: Record<InterfaceRef["kind"], InterfaceRef> = {
  msg: { pkg: "std_msgs", kind: "msg", name: "Empty" },
  srv: { pkg: "std_srvs", kind: "srv", name: "Empty" },
  action: { pkg: "example_interfaces", kind: "action", name: "Fibonacci" },
};

/** The name as written in code: relative stays relative, private becomes `~/`. */
function codeName(endpoint: Endpoint, index: number): string {
  const leaf = endpoint.name.replace(/^\/+/, "") || `${endpoint.role}_${index}`;
  if (endpoint.nameScope === "absolute") return `/${leaf}`;
  if (endpoint.nameScope === "private") return `~/${leaf}`;
  return leaf;
}

type ParamKind = "int" | "double" | "bool" | "string";
function paramKind(type: string): ParamKind {
  const t = type.trim().toLowerCase();
  if (/^(u?int(8|16|32|64)?|integer|long)$/.test(t)) return "int";
  if (/^(double|float(32|64)?|real|number)$/.test(t)) return "double";
  if (/^(bool|boolean)$/.test(t)) return "bool";
  return "string";
}

function paramDefault(parameter: Parameter, lang: "py" | "cpp"): string {
  const kind = paramKind(parameter.type);
  const raw = (parameter.defaultValue ?? "").trim();
  switch (kind) {
    case "int":
      return /^-?\d+$/.test(raw) ? raw : "0";
    case "double": {
      const n = Number(raw);
      if (raw === "" || Number.isNaN(n)) return "0.0";
      return raw.includes(".") || raw.includes("e") ? raw : `${raw}.0`;
    }
    case "bool": {
      const truthy = /^(true|1|yes|on)$/i.test(raw);
      return lang === "py" ? (truthy ? "True" : "False") : truthy ? "true" : "false";
    }
    default: {
      const unquoted = raw.replace(/^["']|["']$/g, "");
      const escaped = unquoted.replace(/\\/g, "\\\\").replace(/"/g, '\\"');
      return lang === "py" ? `"${escaped}"` : `std::string("${escaped}")`;
    }
  }
}

const CPP_PARAM_TYPE: Record<ParamKind, string> = {
  int: "int64_t",
  double: "double",
  bool: "bool",
  string: "std::string",
};

interface ResolvedEndpoint {
  endpoint: Endpoint;
  type: InterfaceRef;
  placeholder: boolean;
  topic: string;
  ident: string;
}

function resolveEndpoints(doc: DiagramDocument, node: RosNode): ResolvedEndpoint[] {
  const used = new Set<string>();
  return doc.endpoints
    .filter((e) => e.nodeId === node.id && e.role in ROLE_SUFFIX)
    .map((endpoint, index) => {
      // A message on a service (the new-endpoint default is std_msgs/msg/Empty)
      // would crash at startup, so a kind that does not fit the role is refused.
      const kind = defaultKind(endpoint.role);
      const candidate = parseInterface(endpoint.interface, endpoint.role);
      const parsed = candidate?.kind === kind ? candidate : null;
      const type = parsed ?? PLACEHOLDER[kind];
      let ident = toIdentifier(endpoint.name, `${endpoint.role}_${index}`).toLowerCase();
      ident = `${ident}_${ROLE_SUFFIX[endpoint.role]}`;
      const stem = ident;
      for (let n = 2; used.has(ident); n++) ident = `${stem}_${n}`;
      used.add(ident);
      return { endpoint, type, placeholder: !parsed, topic: codeName(endpoint, index), ident };
    });
}

const ROLE_SUFFIX: Record<Endpoint["role"], string> = {
  publisher: "pub",
  subscriber: "sub",
  serviceServer: "srv",
  serviceClient: "cli",
  actionServer: "action_server",
  actionClient: "action_client",
};

const description = (text: string, prefix: string) =>
  text.trim() ? text.trim().split("\n").map((l) => `${prefix} ${l}`.trimEnd()) : [];

// ─── Python node ────────────────────────────────────────────────────────────

function pythonNode(node: RosNode, endpoints: ResolvedEndpoint[]): string {
  const imports = new Map<string, Set<string>>();
  const want = (ref: InterfaceRef) => {
    const key = `${ref.pkg}.${ref.kind}`;
    if (!imports.has(key)) imports.set(key, new Set());
    imports.get(key)!.add(ref.name);
  };
  for (const r of endpoints) want(r.type);
  const hasActionServer = endpoints.some((r) => r.endpoint.role === "actionServer");
  const hasActionClient = endpoints.some((r) => r.endpoint.role === "actionClient");

  const className = toClassName(node.nodeName) + (/Node$/.test(toClassName(node.nodeName)) ? "" : "Node");
  const lines: string[] = ["#!/usr/bin/python3", ""];
  lines.push(...description(node.description, "#"));
  if (node.description.trim()) lines.push("");
  lines.push("import rclpy", "from rclpy.node import Node");
  if (hasActionServer || hasActionClient) {
    const names = [hasActionServer && "ActionServer", hasActionClient && "ActionClient"].filter(Boolean);
    lines.push(`from rclpy.action import ${names.join(", ")}`);
  }
  for (const [module, names] of [...imports].sort()) {
    lines.push(`from ${module} import ${[...names].sort().join(", ")}`);
  }
  lines.push("", "", `class ${className}(Node):`, "    def __init__(self):");
  lines.push(`        super().__init__('${node.nodeName || "node"}')`);

  if (node.parameters.length) lines.push("", "        # Parameters");
  for (const p of node.parameters) {
    const comment = p.description.trim() ? `  # ${p.description.trim()}` : "";
    lines.push(`        self.declare_parameter('${p.name}', ${paramDefault(p, "py")})${comment}`);
  }

  const callbacks: string[] = [];
  if (endpoints.length) lines.push("");
  for (const r of endpoints) {
    const t = r.type.name;
    const todo = r.placeholder ? "  # TODO: set the real interface type" : "";
    const note = r.endpoint.note.trim() ? `        # ${r.endpoint.note.trim()}` : null;
    if (note) lines.push(note);
    switch (r.endpoint.role) {
      case "publisher":
        lines.push(`        self.${r.ident} = self.create_publisher(${t}, '${r.topic}', 10)${todo}`);
        break;
      case "subscriber":
        lines.push(
          `        self.${r.ident} = self.create_subscription(${t}, '${r.topic}', self.${r.ident}_callback, 10)${todo}`,
        );
        callbacks.push(`    def ${r.ident}_callback(self, msg: ${t}):`, "        pass", "");
        break;
      case "serviceServer":
        lines.push(
          `        self.${r.ident} = self.create_service(${t}, '${r.topic}', self.${r.ident}_callback)${todo}`,
        );
        callbacks.push(
          `    def ${r.ident}_callback(self, request: ${t}.Request, response: ${t}.Response):`,
          "        return response",
          "",
        );
        break;
      case "serviceClient":
        lines.push(`        self.${r.ident} = self.create_client(${t}, '${r.topic}')${todo}`);
        break;
      case "actionServer":
        lines.push(
          `        self.${r.ident} = ActionServer(self, ${t}, '${r.topic}', self.${r.ident}_execute)${todo}`,
        );
        callbacks.push(
          `    def ${r.ident}_execute(self, goal_handle):`,
          "        goal_handle.succeed()",
          `        return ${t}.Result()`,
          "",
        );
        break;
      case "actionClient":
        lines.push(`        self.${r.ident} = ActionClient(self, ${t}, '${r.topic}')${todo}`);
        break;
    }
  }
  if (callbacks.length) lines.push("", ...callbacks.slice(0, -1));

  lines.push(
    "",
    "",
    "def main(args=None):",
    "    rclpy.init(args=args)",
    `    node = ${className}()`,
    "    rclpy.spin(node)",
    "    node.destroy_node()",
    "    rclpy.shutdown()",
    "",
    "",
    "if __name__ == '__main__':",
    "    main()",
    "",
  );
  return lines.join("\n");
}

// ─── C++ node ───────────────────────────────────────────────────────────────

const cppType = (ref: InterfaceRef) => `${ref.pkg}::${ref.kind}::${ref.name}`;

const CPP_MEMBER: Record<Endpoint["role"], (t: string) => string> = {
  publisher: (t) => `rclcpp::Publisher<${t}>::SharedPtr`,
  subscriber: (t) => `rclcpp::Subscription<${t}>::SharedPtr`,
  serviceServer: (t) => `rclcpp::Service<${t}>::SharedPtr`,
  serviceClient: (t) => `rclcpp::Client<${t}>::SharedPtr`,
  actionServer: (t) => `rclcpp_action::Server<${t}>::SharedPtr`,
  actionClient: (t) => `rclcpp_action::Client<${t}>::SharedPtr`,
};

function cppNode(node: RosNode, endpoints: ResolvedEndpoint[]): string {
  const includes = new Set<string>();
  for (const r of endpoints) {
    includes.add(`${r.type.pkg}/${r.type.kind}/${toSnakeHeader(r.type.name)}.hpp`);
  }
  const usesAction = endpoints.some((r) => r.endpoint.role.startsWith("action"));
  const className = toClassName(node.nodeName) + (/Node$/.test(toClassName(node.nodeName)) ? "" : "Node");

  const lines: string[] = [];
  lines.push(...description(node.description, "//"));
  if (node.description.trim()) lines.push("");
  lines.push("#include <memory>", "#include <string>", "", '#include "rclcpp/rclcpp.hpp"');
  if (usesAction) lines.push('#include "rclcpp_action/rclcpp_action.hpp"');
  for (const inc of [...includes].sort()) lines.push(`#include "${inc}"`);
  lines.push("", "using std::placeholders::_1;", "using std::placeholders::_2;", "");
  lines.push(`class ${className} : public rclcpp::Node`, "{", "public:");
  lines.push(`  ${className}()`, `  : Node("${node.nodeName || "node"}")`, "  {");

  for (const p of node.parameters) {
    const comment = p.description.trim() ? `  // ${p.description.trim()}` : "";
    lines.push(
      `    this->declare_parameter<${CPP_PARAM_TYPE[paramKind(p.type)]}>("${p.name}", ${paramDefault(p, "cpp")});${comment}`,
    );
  }
  if (node.parameters.length && endpoints.length) lines.push("");

  const methods: string[] = [];
  const members: string[] = [];
  for (const r of endpoints) {
    const t = cppType(r.type);
    const todo = r.placeholder ? "  // TODO: set the real interface type" : "";
    if (r.endpoint.note.trim()) lines.push(`    // ${r.endpoint.note.trim()}`);
    members.push(`  ${CPP_MEMBER[r.endpoint.role](t)} ${r.ident}_;`);
    switch (r.endpoint.role) {
      case "publisher":
        lines.push(`    ${r.ident}_ = this->create_publisher<${t}>("${r.topic}", 10);${todo}`);
        break;
      case "subscriber":
        lines.push(
          `    ${r.ident}_ = this->create_subscription<${t}>(`,
          `      "${r.topic}", 10, std::bind(&${className}::${r.ident}_callback, this, _1));${todo}`,
        );
        methods.push(`  void ${r.ident}_callback(const ${t}::SharedPtr msg)`, "  {", "    (void)msg;", "  }", "");
        break;
      case "serviceServer":
        lines.push(
          `    ${r.ident}_ = this->create_service<${t}>(`,
          `      "${r.topic}", std::bind(&${className}::${r.ident}_callback, this, _1, _2));${todo}`,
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
        lines.push(`    ${r.ident}_ = this->create_client<${t}>("${r.topic}");${todo}`);
        break;
      case "actionServer":
        lines.push(
          `    ${r.ident}_ = rclcpp_action::create_server<${t}>(`,
          `      this, "${r.topic}",${todo}`,
          `      [](const rclcpp_action::GoalUUID &, std::shared_ptr<const ${t}::Goal>) {`,
          "        return rclcpp_action::GoalResponse::ACCEPT_AND_EXECUTE;",
          "      },",
          `      [](const std::shared_ptr<rclcpp_action::ServerGoalHandle<${t}>>) {`,
          "        return rclcpp_action::CancelResponse::ACCEPT;",
          "      },",
          `      [](const std::shared_ptr<rclcpp_action::ServerGoalHandle<${t}>> goal_handle) {`,
          `        goal_handle->succeed(std::make_shared<${t}::Result>());`,
          "      });",
        );
        break;
      case "actionClient":
        lines.push(`    ${r.ident}_ = rclcpp_action::create_client<${t}>(this, "${r.topic}");${todo}`);
        break;
    }
  }
  lines.push("  }", "");
  if (methods.length || members.length) lines.push("private:");
  lines.push(...methods, ...members);
  lines.push(
    "};",
    "",
    "int main(int argc, char ** argv)",
    "{",
    "  rclcpp::init(argc, argv);",
    `  rclcpp::spin(std::make_shared<${className}>());`,
    "  rclcpp::shutdown();",
    "  return 0;",
    "}",
    "",
  );
  return lines.join("\n");
}

// ─── Interface files ────────────────────────────────────────────────────────

function fieldLine(field: InterfaceField): string {
  const { mode, size } = field.array;
  const suffix =
    mode === "unbounded" ? "[]" : mode === "fixed" ? `[${size ?? 1}]` : mode === "bounded" ? `[<=${size ?? 1}]` : "";
  const def = field.defaultValue != null && field.defaultValue !== "" ? ` ${field.defaultValue}` : "";
  const comment = field.comment.trim() ? `  # ${field.comment.trim()}` : "";
  return `${field.type}${suffix} ${field.name}${def}${comment}`;
}

function blockText(block: InterfaceBlock | undefined): string[] {
  if (!block) return [];
  return [
    ...block.constants.map((c) => `${c.type} ${c.name}=${c.value}`),
    ...block.fields.map(fieldLine),
  ];
}

function interfaceFile(ci: CustomInterface): string {
  const keys =
    ci.kind === "msg" ? (["message"] as const) : ci.kind === "srv" ? (["request", "response"] as const) : (["goal", "result", "feedback"] as const);
  return keys.map((k) => blockText(ci.blocks[k]).join("\n")).join("\n---\n") + "\n";
}

/** Packages referenced by field types, such as geometry_msgs/Point. */
function fieldDependencies(interfaces: CustomInterface[], self: string): Set<string> {
  const deps = new Set<string>();
  for (const ci of interfaces) {
    for (const block of Object.values(ci.blocks)) {
      for (const field of block?.fields ?? []) {
        const pkg = field.type.split("/")[0] ?? "";
        if (field.type.includes("/") && pkg !== self) deps.add(pkg);
      }
    }
  }
  return deps;
}

// ─── Package files ──────────────────────────────────────────────────────────

function packageXml(pkg: Package | null, name: string, deps: string[], opts: { rosidl: boolean; cmakePython: boolean }) {
  const maintainerName = pkg?.maintainer.name.trim() || "todo";
  // catkin_pkg rejects anything its own pattern does not match, which fails the build.
  const typed = pkg?.maintainer.email.trim() ?? "";
  const maintainerEmail = CATKIN_EMAIL.test(typed) ? typed : "todo@todo.todo";
  const lines = [
    '<?xml version="1.0"?>',
    '<?xml-model href="http://download.ros.org/schema/package_format3.xsd" schematypens="http://www.w3.org/2001/XMLSchema"?>',
    '<package format="3">',
    `  <name>${name}</name>`,
    `  <version>${pkg?.version.trim() || "0.0.0"}</version>`,
    `  <description>${escapeXml(pkg?.description.trim() || "TODO: Package description")}</description>`,
    `  <maintainer email="${escapeXml(maintainerEmail)}">${escapeXml(maintainerName)}</maintainer>`,
    `  <license>${escapeXml(pkg?.license.trim() || "TODO: License declaration")}</license>`,
    "",
    "  <buildtool_depend>ament_cmake</buildtool_depend>",
  ];
  if (opts.cmakePython) lines.push("  <buildtool_depend>ament_cmake_python</buildtool_depend>");
  if (opts.rosidl) lines.push("  <buildtool_depend>rosidl_default_generators</buildtool_depend>");
  lines.push("");
  for (const dep of deps) lines.push(`  <depend>${dep}</depend>`);
  if (opts.rosidl) {
    lines.push("", "  <exec_depend>rosidl_default_runtime</exec_depend>", "  <member_of_group>rosidl_interface_packages</member_of_group>");
  }
  lines.push(
    "",
    "  <test_depend>ament_lint_auto</test_depend>",
    "  <test_depend>ament_lint_common</test_depend>",
    "",
    "  <export>",
    "    <build_type>ament_cmake</build_type>",
    "  </export>",
    "</package>",
    "",
  );
  return lines.join("\n");
}

const CATKIN_EMAIL =
  /^[-a-zA-Z0-9_%+]+(\.[-a-zA-Z0-9_%+]+)*@[-a-zA-Z0-9%]+(\.[-a-zA-Z0-9%]+)*\.[a-zA-Z]{2,}$/;

const escapeXml = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

function interfacePaths(interfaces: CustomInterface[]) {
  return interfaces.map((ci) => `"${ci.kind}/${ci.name}.${ci.kind}"`);
}

function interfaceCmake(name: string, interfaces: CustomInterface[], deps: string[]) {
  return [
    "cmake_minimum_required(VERSION 3.8)",
    `project(${name})`,
    "",
    "find_package(ament_cmake REQUIRED)",
    "find_package(rosidl_default_generators REQUIRED)",
    ...deps.map((d) => `find_package(${d} REQUIRED)`),
    "",
    "rosidl_generate_interfaces(${PROJECT_NAME}",
    ...interfacePaths(interfaces).map((p) => `  ${p}`),
    ...(deps.length ? [`  DEPENDENCIES ${deps.join(" ")}`] : []),
    ")",
    "",
    "ament_export_dependencies(rosidl_default_runtime)",
    "ament_package()",
    "",
  ].join("\n");
}

interface Executables {
  python: string[];
  cpp: { exe: string; deps: string[] }[];
}

function mixedCmake(name: string, exes: Executables, deps: string[], interfaces: CustomInterface[], ifaceDeps: string[]) {
  const lines = [
    "cmake_minimum_required(VERSION 3.5)",
    `project(${name})`,
    "",
    "# Default to C99",
    "if(NOT CMAKE_C_STANDARD)",
    "  set(CMAKE_C_STANDARD 99)",
    "endif()",
    "",
    "# Default to C++17 (rclcpp needs it since Humble)",
    "if(NOT CMAKE_CXX_STANDARD)",
    "  set(CMAKE_CXX_STANDARD 17)",
    "endif()",
    "",
    'if(CMAKE_COMPILER_IS_GNUCXX OR CMAKE_CXX_COMPILER_ID MATCHES "Clang")',
    "  add_compile_options(-Wall -Wextra -Wpedantic)",
    "endif()",
    "",
    "################ FIND DEPENDENCIES  #################",
    "find_package(ament_cmake REQUIRED)\t\t# cpp (optional)",
    "find_package(ament_cmake_python REQUIRED)   \t# python (optional)",
    ...deps.map((d) => `find_package(${d} REQUIRED)`),
  ];
  if (interfaces.length) lines.push("find_package(rosidl_default_generators REQUIRED)");
  lines.push("######################################################", "");

  if (interfaces.length) {
    lines.push(
      "# Generate this package's own interfaces",
      "rosidl_generate_interfaces(${PROJECT_NAME}",
      ...interfacePaths(interfaces).map((p) => `  ${p}`),
      ...(ifaceDeps.length ? [`  DEPENDENCIES ${ifaceDeps.join(" ")}`] : []),
      ")",
      "rosidl_get_typesupport_target(cpp_typesupport_target ${PROJECT_NAME} rosidl_typesupport_cpp)",
      "",
    );
  }

  lines.push("# Install Python Module", "ament_python_install_package(${PROJECT_NAME})", "");
  if (exes.python.length) {
    lines.push(
      "# Install Python executables",
      "install(PROGRAMS",
      ...exes.python.map((p) => `  scripts/${p}.py`),
      "  DESTINATION lib/${PROJECT_NAME}",
      ")",
      "",
    );
  }

  lines.push("# Include Cpp \"include\" directory", "include_directories(include)", "");
  if (exes.cpp.length) {
    lines.push("# Create Cpp executables");
    for (const { exe, deps: exeDeps } of exes.cpp) {
      lines.push(`add_executable(${exe} src/${exe}.cpp)`);
      lines.push(`ament_target_dependencies(${exe} ${exeDeps.join(" ")})`);
      if (interfaces.length) lines.push(`target_link_libraries(${exe} "\${cpp_typesupport_target}")`);
    }
    lines.push(
      "",
      "# Install Cpp executables",
      "install(TARGETS",
      ...exes.cpp.map((c) => `  ${c.exe}`),
      "  DESTINATION lib/${PROJECT_NAME}",
      ")",
      "",
    );
  }

  lines.push(
    "################ INSTALL LAUNCH, ETC #################",
    "install(DIRECTORY",
    "  launch",
    "  DESTINATION share/${PROJECT_NAME})",
    "",
  );
  if (interfaces.length) lines.push("ament_export_dependencies(rosidl_default_runtime)");
  lines.push("ament_package()", "");
  return lines.join("\n");
}

function launchFile(pkgName: string, entries: { executable: string; node: RosNode; namespace: string }[]) {
  const lines = [
    "from launch import LaunchDescription",
    "from launch_ros.actions import Node",
    "",
    "",
    "def generate_launch_description():",
    "    return LaunchDescription([",
  ];
  for (const { executable, node, namespace } of entries) {
    lines.push("        Node(", `            package='${pkgName}',`, `            executable='${executable}',`);
    lines.push(`            name='${node.nodeName}',`);
    if (namespace) lines.push(`            namespace='${namespace.replace(/^\//, "")}',`);
    if (node.parameters.length) {
      lines.push("            parameters=[{");
      for (const p of node.parameters) lines.push(`                '${p.name}': ${paramDefault(p, "py")},`);
      lines.push("            }],");
    }
    lines.push("            output='screen',", "        ),");
  }
  lines.push("    ])", "");
  return lines.join("\n");
}

// ─── Entry point ────────────────────────────────────────────────────────────

export function planWorkspace(doc: DiagramDocument, workspaceName: string): WorkspacePlan {
  const root = `${workspaceName}/src`;
  const files: WorkspaceFile[] = [];
  const summary: WorkspacePlan["packages"] = [];

  // Give every package a unique ROS-legal name up front, so cross-package
  // interface references can be rewritten to it.
  const takenNames = new Set<string>();
  const unique = (base: string) => {
    let name = base;
    for (let i = 2; takenNames.has(name); i++) name = `${base}_${i}`;
    takenNames.add(name);
    return name;
  };
  const nameOf = new Map<string, string>();
  for (const pkg of doc.packages) nameOf.set(pkg.id, unique(toPackageName(pkg.name, "my_package")));

  const looseNodes = doc.nodes.filter((n) => n.packageId === null || !nameOf.has(n.packageId));
  const loosePackage = looseNodes.length
    ? unique(toPackageName(`${workspaceName}_pkg`, "my_package"))
    : null;

  const groups: { pkg: Package | null; name: string }[] = [
    ...doc.packages.map((pkg) => ({ pkg, name: nameOf.get(pkg.id)! })),
    ...(loosePackage ? [{ pkg: null, name: loosePackage }] : []),
  ];

  for (const { pkg, name } of groups) {
    const nodes = pkg ? doc.nodes.filter((n) => n.packageId === pkg.id) : looseNodes;
    const interfaces = pkg ? doc.customInterfaces.filter((ci) => ci.packageId === pkg.id) : [];
    // Nothing in it means nothing on the canvas either (no frame is drawn), so
    // it is left out: an empty package is usually a leftover, not a plan.
    if (nodes.length === 0 && interfaces.length === 0) continue;
    const dir = `${root}/${name}`;
    // Field types may name the diagram package by its display name.
    const fixedInterfaces = interfaces.map((ci) => rewriteFieldPackages(ci, doc, nameOf));
    const ifaceDeps = [...fieldDependencies(fixedInterfaces, name)].sort();

    if (pkg?.kind === "interface" && nodes.length === 0) {
      for (const ci of fixedInterfaces) files.push({ path: `${dir}/${ci.kind}/${ci.name}.${ci.kind}`, content: interfaceFile(ci) });
      files.push({ path: `${dir}/CMakeLists.txt`, content: interfaceCmake(name, fixedInterfaces, ifaceDeps) });
      files.push({
        path: `${dir}/package.xml`,
        content: packageXml(pkg, name, ifaceDeps, { rosidl: true, cmakePython: false }),
      });
      summary.push({ name, kind: "interface", nodes: 0, interfaces: interfaces.length });
      continue;
    }

    const deps = new Set<string>(["rclcpp", "rclpy", ...ifaceDeps]);
    const exes: Executables = { python: [], cpp: [] };
    const launchEntries: { executable: string; node: RosNode; namespace: string }[] = [];
    const usedExes = new Set<string>();

    for (const node of nodes) {
      const endpoints = resolveEndpoints(doc, node).map((r) => ({
        ...r,
        type: { ...r.type, pkg: rewritePackage(r.type.pkg, doc, nameOf) },
      }));
      const typeDeps = new Set(endpoints.map((r) => r.type.pkg).filter((p) => p !== name));
      const usesAction = endpoints.some((r) => r.endpoint.role.startsWith("action"));
      for (const d of typeDeps) deps.add(d);
      if (usesAction) deps.add("rclcpp_action");

      // "talker.py" names the script talker.py and the C++ target talker.
      const base = node.executable.trim().replace(/\.py$/i, "") || node.nodeName;
      let exe = toIdentifier(base, "node");
      const stem = exe;
      for (let n = 2; usedExes.has(exe); n++) exe = `${stem}_${n}`;
      usedExes.add(exe);
      const namespace = effectiveNamespace(node, pkg);

      if (node.language !== "cpp") {
        files.push({ path: `${dir}/scripts/${exe}.py`, content: pythonNode(node, endpoints), executable: true });
        exes.python.push(exe);
        launchEntries.push({ executable: `${exe}.py`, node, namespace });
      }
      if (node.language !== "python") {
        files.push({ path: `${dir}/src/${exe}.cpp`, content: cppNode(node, endpoints) });
        // A cpp node's own-package types come from the typesupport target, not ament.
        const exeDeps = ["rclcpp", ...(usesAction ? ["rclcpp_action"] : []), ...[...typeDeps].sort()];
        exes.cpp.push({ exe, deps: exeDeps });
        if (node.language === "cpp") launchEntries.push({ executable: exe, node, namespace });
      }
    }

    for (const ci of fixedInterfaces) files.push({ path: `${dir}/${ci.kind}/${ci.name}.${ci.kind}`, content: interfaceFile(ci) });
    const depList = [...deps].filter((d) => d !== name).sort();
    files.push({ path: `${dir}/CMakeLists.txt`, content: mixedCmake(name, exes, depList, fixedInterfaces, ifaceDeps) });
    files.push({
      path: `${dir}/package.xml`,
      content: packageXml(pkg, name, depList, { rosidl: interfaces.length > 0, cmakePython: true }),
    });
    files.push({ path: `${dir}/${name}/__init__.py`, content: "" });
    files.push({ path: `${dir}/include/${name}/${name}.hpp`, content: `#pragma once\n` });
    files.push({ path: `${dir}/launch/${name}.launch.py`, content: launchFile(name, launchEntries) });
    summary.push({ name, kind: "pkg", nodes: nodes.length, interfaces: interfaces.length });
  }

  files.push({ path: `${workspaceName}/README.md`, content: workspaceReadme(workspaceName, doc, summary) });
  return { packages: summary, files };
}

/** An endpoint may say `My Interfaces/msg/Foo`; the generated package is `my_interfaces`. */
function rewritePackage(pkgName: string, doc: DiagramDocument, nameOf: Map<string, string>) {
  const match = doc.packages.find((p) => p.name === pkgName);
  return match ? nameOf.get(match.id)! : pkgName;
}

function rewriteFieldPackages(ci: CustomInterface, doc: DiagramDocument, nameOf: Map<string, string>): CustomInterface {
  const blocks: CustomInterface["blocks"] = {};
  for (const [key, block] of Object.entries(ci.blocks) as [keyof CustomInterface["blocks"], InterfaceBlock][]) {
    blocks[key] = {
      ...block,
      fields: block.fields.map((f) => {
        if (!f.type.includes("/")) return f;
        const [head = "", ...rest] = f.type.split("/");
        return { ...f, type: [rewritePackage(head, doc, nameOf), ...rest].join("/") };
      }),
    };
  }
  return { ...ci, blocks };
}

function workspaceReadme(ws: string, doc: DiagramDocument, packages: WorkspacePlan["packages"]) {
  const distro = doc.document.rosDistro || "jazzy";
  return [
    `# ${ws}`,
    "",
    `Generated by ROS2 Diagrammer from "${doc.document.name}".`,
    "Packages follow the ROS2_pkg_cpp_py layout: C++ in `src/` + `include/<pkg>/`,",
    "Python executables in `scripts/`, the Python module in `<pkg>/`.",
    "",
    "## Packages",
    "",
    ...packages.map(
      (p) =>
        `- \`${p.name}\` — ${p.kind === "interface" ? "interfaces" : "nodes"}: ${p.kind === "interface" ? p.interfaces : p.nodes}`,
    ),
    "",
    "## Build",
    "",
    "```bash",
    `cd ~/${ws}`,
    `source /opt/ros/${distro}/setup.bash`,
    "rosdep install --from-paths src -y --ignore-src",
    "colcon build",
    "source install/setup.bash",
    "```",
    "",
    "Run a node with `ros2 run <pkg> <node>.py` (Python) or `ros2 run <pkg> <node>` (C++),",
    "or everything in a package with `ros2 launch <pkg> <pkg>.launch.py`.",
    "",
    "Lines marked `TODO` had no interface type in the diagram; a placeholder type was used.",
    "",
  ].join("\n");
}

// ─── Pre-flight check ───────────────────────────────────────────────────────

export interface WorkspaceIssue {
  /** "error": the generated code will not do what the diagram says. "warning": it will, but not as typed. */
  severity: "error" | "warning";
  /** What the issue is on, as the user sees it on the canvas, e.g. "talker › chatter". */
  where: string;
  message: string;
}

const ROLE_WORD: Record<Endpoint["role"], string> = {
  publisher: "publisher",
  subscriber: "subscriber",
  serviceServer: "service server",
  serviceClient: "service client",
  actionServer: "action server",
  actionClient: "action client",
};

const KIND_WORD: Record<InterfaceRef["kind"], string> = {
  msg: "message (pkg/msg/Name)",
  srv: "service (pkg/srv/Name)",
  action: "action (pkg/action/Name)",
};

/**
 * Everything the converter would have to guess or quietly change, so the user
 * sees it before downloading. Mirrors the rules planWorkspace applies.
 */
export function checkWorkspace(doc: DiagramDocument, workspaceName = "ros2_ws"): WorkspaceIssue[] {
  const issues: WorkspaceIssue[] = [];
  const pkgById = new Map(doc.packages.map((p) => [p.id, p]));

  const loose = doc.nodes.filter((n) => n.packageId === null || !pkgById.has(n.packageId));
  if (loose.length) {
    issues.push({
      severity: "warning",
      where: loose.map((n) => n.nodeName || "(unnamed)").join(", "),
      message: `Not in any package, so they go into "${toPackageName(`${workspaceName}_pkg`, "my_package")}". To name it yourself, select a node and pick or create a Package in the Inspector.`,
    });
  }

  for (const pkg of doc.packages) {
    const members = doc.nodes.filter((n) => n.packageId === pkg.id);
    const own = doc.customInterfaces.filter((ci) => ci.packageId === pkg.id);
    if (members.length === 0 && own.length === 0) {
      // Not exported, so nothing else about it matters.
      issues.push({
        severity: "warning",
        where: `package ${pkg.name}`,
        message:
          "Has no nodes or interfaces, so it is not exported. If it is a leftover, select any node and remove it with × under Package.",
      });
      continue;
    }
    const fixed = toPackageName(pkg.name, "my_package");
    if (fixed !== pkg.name) {
      issues.push({
        severity: "warning",
        where: `package ${pkg.name || "(unnamed)"}`,
        message: `Not a valid ROS package name; it will be generated as "${fixed}".`,
      });
    }
    const email = pkg.maintainer.email.trim();
    if (email && !CATKIN_EMAIL.test(email)) {
      issues.push({
        severity: "warning",
        where: `package ${pkg.name}`,
        message: `Maintainer email "${email}" would fail colcon build; "todo@todo.todo" is used instead.`,
      });
    }
    if (members.length > 0 && own.length > 0) {
      issues.push({
        severity: "warning",
        where: `package ${pkg.name}`,
        message:
          "Has both nodes and its own interfaces; Python imports of them can clash. Move the interfaces to a separate interface package.",
      });
    }
  }

  // Executables are installed per package; two with one name overwrite each other.
  const exesByPkg = new Map<string, Map<string, string[]>>();
  // Two nodes with one full name fight over the same graph name at runtime.
  const fullNames = new Map<string, string[]>();

  for (const node of doc.nodes) {
    const pkg = node.packageId ? pkgById.get(node.packageId) ?? null : null;
    const label = node.nodeName || "(unnamed node)";
    const exe = node.executable.trim().replace(/\.py$/i, "") || node.nodeName;

    if (/^new_node(_\d+)?(\.py)?$/.test(node.executable.trim())) {
      issues.push({ severity: "warning", where: label, message: `Executable is still the default "${node.executable}".` });
    }
    const pkgKey = pkg?.id ?? "";
    const exes = exesByPkg.get(pkgKey) ?? new Map<string, string[]>();
    exes.set(exe, [...(exes.get(exe) ?? []), label]);
    exesByPkg.set(pkgKey, exes);

    const full = `${effectiveNamespace(node, pkg)}/${node.nodeName}`;
    fullNames.set(full, [...(fullNames.get(full) ?? []), label]);

    for (const parameter of node.parameters) {
      const raw = (parameter.defaultValue ?? "").trim();
      const kind = paramKind(parameter.type);
      const bad =
        raw !== "" &&
        ((kind === "int" && !/^-?\d+$/.test(raw)) ||
          (kind === "double" && Number.isNaN(Number(raw))) ||
          (kind === "bool" && !/^(true|false|1|0|yes|no|on|off)$/i.test(raw)));
      if (bad) {
        issues.push({
          severity: "warning",
          where: `${label} › param ${parameter.name}`,
          message: `Default "${raw}" is not a valid ${kind}; ${paramDefault({ ...parameter, defaultValue: "" }, "py")} is used.`,
        });
      }
    }

    for (const endpoint of doc.endpoints.filter((e) => e.nodeId === node.id)) {
      const where = `${label} › ${endpoint.name || ROLE_WORD[endpoint.role]}`;
      const want = defaultKind(endpoint.role);
      if (!endpoint.name.trim()) {
        issues.push({ severity: "error", where, message: `The ${ROLE_WORD[endpoint.role]} has no name.` });
      }
      const parsed = parseInterface(endpoint.interface, endpoint.role);
      if (!endpoint.interface.trim()) {
        issues.push({
          severity: "error",
          where,
          message: `No type set; a placeholder (${PLACEHOLDER[want].pkg}/${want}/${PLACEHOLDER[want].name}) with a TODO is used.`,
        });
      } else if (!parsed) {
        issues.push({ severity: "error", where, message: `"${endpoint.interface}" is not a type name; a placeholder is used.` });
      } else if (parsed.kind !== want) {
        issues.push({
          severity: "error",
          where,
          message: `A ${ROLE_WORD[endpoint.role]} needs a ${KIND_WORD[want]}, but "${endpoint.interface}" is a ${parsed.kind}. A placeholder with a TODO is used.`,
        });
      }
    }
  }

  for (const exes of exesByPkg.values()) {
    for (const [exe, labels] of exes) {
      if (labels.length > 1) {
        issues.push({
          severity: "warning",
          where: labels.join(", "),
          message: `Share the executable "${exe}" in one package; they become ${exe}, ${exe}_2, … in the order drawn.`,
        });
      }
    }
  }
  for (const [full, labels] of fullNames) {
    if (labels.length > 1) {
      issues.push({
        severity: "error",
        where: labels.join(", "),
        message: `${labels.length} nodes are all named ${full}; ROS will run them under one name and they will clash.`,
      });
    }
  }

  return issues.sort((a, b) => (a.severity === b.severity ? 0 : a.severity === "error" ? -1 : 1));
}
