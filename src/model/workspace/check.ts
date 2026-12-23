import type { DiagramDocument, Endpoint } from "../types.js";
import {
  isValidParameterName,
  parameterDefaultError,
  parameterKind,
  parameterKindLabel,
} from "../parameters.js";
import { qosDepthError } from "../qos.js";
import { resolveNodeName } from "../resolve.js";
import type { WorkspaceIssue } from "./types.js";
import { KIND_OF_ROLE } from "../endpointKind.js";
import { DEFAULT_PACKAGE_NAME, PRE_LIFECYCLE_RCLPY, executableStem, nodeKind, paramDefault, safeDepth, toPackageName } from "./names.js";
import { PLACEHOLDER, parseInterface } from "./interfaceRef.js";
import type { InterfaceRef } from "./interfaceRef.js";
import { CATKIN_EMAIL } from "./packageXml.js";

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

export function checkWorkspace(doc: DiagramDocument, workspaceName = "ros2_ws"): WorkspaceIssue[] {
  const issues: WorkspaceIssue[] = [];
  const pkgById = new Map(doc.packages.map((p) => [p.id, p]));

  const loose = doc.nodes.filter((n) => n.packageId === null || !pkgById.has(n.packageId));
  if (loose.length) {
    issues.push({
      severity: "warning",
      where: loose.map((n) => n.nodeName || "(unnamed)").join(", "),
      message: `Not in any package, so they go into "${toPackageName(`${workspaceName}_pkg`, DEFAULT_PACKAGE_NAME)}". To name it yourself, select a node and pick or create a Package in the Inspector.`,
    });
  }

  for (const pkg of doc.packages) {
    const members = doc.nodes.filter((n) => n.packageId === pkg.id);
    const own = doc.customInterfaces.filter((ci) => ci.packageId === pkg.id);
    if (members.length === 0 && own.length === 0) {
      if (!doc.files.some((f) => f.packageId === pkg.id)) {
        issues.push({
          severity: "warning",
          where: `package ${pkg.name}`,
          message: "Is empty, so it is not exported. Add a node or a file to it, or delete the package.",
        });
        continue;
      }
    }
    const fixed = toPackageName(pkg.name, DEFAULT_PACKAGE_NAME);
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

  const exesByPkg = new Map<string, Map<string, string[]>>();
  const fullNames = new Map<string, string[]>();

  for (const node of doc.nodes) {
    const pkg = node.packageId ? pkgById.get(node.packageId) ?? null : null;
    const label = node.nodeName || "(unnamed node)";
    const exe = executableStem(node);

    if (/^new_node(_\d+)?(\.py)?$/.test(node.executable.trim())) {
      issues.push({ severity: "warning", where: label, message: `Executable is still the default "${node.executable}".` });
    }
    const pkgKey = pkg?.id ?? "";
    const exes = exesByPkg.get(pkgKey) ?? new Map<string, string[]>();
    exes.set(exe, [...(exes.get(exe) ?? []), label]);
    exesByPkg.set(pkgKey, exes);

    const full = resolveNodeName(node, pkg);
    fullNames.set(full, [...(fullNames.get(full) ?? []), label]);

    const paramNames = new Set<string>();
    for (const parameter of node.parameters) {
      const where = `${label} › param ${parameter.name || "(unnamed)"}`;
      if (!isValidParameterName(parameter.name)) {
        issues.push({
          severity: "error",
          where,
          message: `"${parameter.name}" is not a valid parameter name; declare_parameter throws at startup. Use letters, digits and underscores, with dots between levels.`,
        });
      } else if (paramNames.has(parameter.name)) {
        issues.push({
          severity: "error",
          where,
          message: "Declared twice; the second declare_parameter throws ParameterAlreadyDeclaredException at startup.",
        });
      }
      paramNames.add(parameter.name);
      if (parameterDefaultError(parameter)) {
        const kindLabel = parameterKindLabel(parameterKind(parameter.type));
        issues.push({
          severity: "warning",
          where,
          message: `Default "${(parameter.defaultValue ?? "").trim()}" is not a valid ${kindLabel}; ${paramDefault({ ...parameter, defaultValue: "" }, "py")} is used.`,
        });
      }
    }

    const kind = nodeKind(node);
    if (kind === "component" && node.language === "python") {
      issues.push({
        severity: "warning",
        where: label,
        message: "Marked as a component, but rclpy has no composition; it is generated and launched as a regular node. Make it C++ to load it into a container.",
      });
    }
    if (kind === "lifecycle" && node.language !== "cpp" && PRE_LIFECYCLE_RCLPY.test(doc.document.rosDistro)) {
      issues.push({
        severity: "error",
        where: label,
        message: `A Python lifecycle node needs rclpy.lifecycle, which ROS 2 ${doc.document.rosDistro} does not have (it arrived in Humble). Make it C++ or target a newer distro.`,
      });
    }
    for (const rule of node.remappings ?? []) {
      if (!rule.from.trim() || !rule.to.trim()) {
        issues.push({
          severity: "warning",
          where: `${label} › remap ${rule.from || "?"} → ${rule.to || "?"}`,
          message: "Has an empty side, so it is left out of the launch file.",
        });
      }
    }

    for (const endpoint of doc.endpoints.filter((e) => e.nodeId === node.id)) {
      const where = `${label} › ${endpoint.name || ROLE_WORD[endpoint.role]}`;
      const want = KIND_OF_ROLE[endpoint.role];
      if (!endpoint.name.trim()) {
        issues.push({ severity: "error", where, message: `The ${ROLE_WORD[endpoint.role]} has no name.` });
      }
      if (endpoint.qos && (endpoint.role === "publisher" || endpoint.role === "subscriber")) {
        const depthError = qosDepthError(endpoint.qos);
        if (depthError) {
          issues.push({ severity: "error", where, message: `${depthError} ${safeDepth(endpoint.qos.depth)} is used instead.` });
        }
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
