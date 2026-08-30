import { computeDerivedEdges } from "./model/autoConnect.js";
import { resolveEndpointName, resolveNodeName } from "./model/resolve.js";
import type { DiagramDocument } from "./model/types.js";
import type { InterfaceDatabase } from "./ui/interfaceRegistry.js";
import { entryKey } from "./ui/interfaceRegistry.js";

export type Severity = "error" | "warning" | "info";

export interface Problem {
  id: string;
  rule: "V01" | "V07" | "V08" | "V09" | "V12" | "V16" | "V17";
  severity: Severity;
  message: string;
  elementId: string;
}

const TOKEN = /^[a-zA-Z_][a-zA-Z0-9_]*$/;

export const isValidRosName = (name: string): boolean => {
  if (name === "") return false;
  const body = name.startsWith("/") ? name.slice(1) : name;
  if (body === "") return false;
  return body.split("/").every((token) => TOKEN.test(token));
};

export const isValidNamespace = (ns: string): boolean =>
  ns === "" || (ns.startsWith("/") && isValidRosName(ns));

const insideFrame = (
  point: { x: number; y: number },
  frame: { position: { x: number; y: number }; size: { width: number; height: number } },
) =>
  point.x >= frame.position.x &&
  point.y >= frame.position.y &&
  point.x <= frame.position.x + frame.size.width &&
  point.y <= frame.position.y + frame.size.height;

export function validate(
  doc: DiagramDocument,
  database: InterfaceDatabase | null,
): Problem[] {
  const enabled = doc.settings.validationsEnabled;
  const problems: Problem[] = [];
  const push = (p: Problem) => {
    if (enabled[p.rule] !== false) problems.push(p);
  };

  const packagesById = new Map(doc.packages.map((p) => [p.id, p]));
  const nodesById = new Map(doc.nodes.map((n) => [n.id, n]));

  // V01 — type mismatch on a connected pair
  for (const edge of computeDerivedEdges(doc)) {
    if (!edge.typeMismatch) continue;
    push({
      id: `V01:${edge.key}`,
      rule: "V01",
      severity: "error",
      message: `${edge.resolvedName}: ${edge.sourceInterface} does not match ${edge.targetInterface}`,
      elementId: edge.sourceNodeId,
    });
  }

  // V07 — invalid ROS names
  for (const pkg of doc.packages) {
    if (!isValidNamespace(pkg.namespace)) {
      push({
        id: `V07:${pkg.id}`,
        rule: "V07",
        severity: "error",
        message: `Package "${pkg.name}" has an invalid namespace "${pkg.namespace}"`,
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
        message: `Node name "${node.nodeName}" is not a valid ROS name`,
        elementId: node.id,
      });
    }
    if (node.namespaceOverride != null && !isValidNamespace(node.namespaceOverride)) {
      push({
        id: `V07:ns:${node.id}`,
        rule: "V07",
        severity: "error",
        message: `Node "${node.nodeName}" has an invalid namespace override`,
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
        message: `"${endpoint.name}" is not a valid ROS name`,
        elementId: endpoint.nodeId,
      });
    }
  }

  // V08 — interface not in the registry
  if (database) {
    for (const endpoint of doc.endpoints) {
      const parts = endpoint.interface.split("/");
      const known =
        parts.length === 3 &&
        database.byKey.has(entryKey({ package: parts[0]!, kind: parts[1] as "msg", name: parts[2]! }));
      const custom = doc.customInterfaces.some((ci) => {
        const pkg = packagesById.get(ci.packageId);
        return pkg ? `${pkg.name}/${ci.kind}/${ci.name}` === endpoint.interface : false;
      });
      if (!known && !custom) {
        push({
          id: `V08:${endpoint.id}`,
          rule: "V08",
          severity: "warning",
          message: `${endpoint.interface} is not in the interface registry`,
          elementId: endpoint.nodeId,
        });
      }
    }

    // V17 — a local entry whose text differs from the bundled one
    for (const entry of database.entries) {
      if (!entry.divergesFromBundled) continue;
      push({
        id: `V17:${entryKey(entry)}`,
        rule: "V17",
        severity: "info",
        message: `Local ${entryKey(entry)} differs from the bundled ${database.distro} copy`,
        elementId: "",
      });
    }
  }

  // V09 — duplicate endpoint in one section of one node
  const seen = new Map<string, string>();
  for (const endpoint of doc.endpoints) {
    const node = nodesById.get(endpoint.nodeId);
    if (!node) continue;
    const pkg = node.packageId ? packagesById.get(node.packageId) : null;
    const key = `${endpoint.nodeId}|${endpoint.role}|${resolveEndpointName(endpoint, node, pkg)}`;
    if (seen.has(key)) {
      push({
        id: `V09:${endpoint.id}`,
        rule: "V09",
        severity: "warning",
        message: `${node.nodeName} declares "${endpoint.name}" twice in the same section`,
        elementId: node.id,
      });
    }
    seen.set(key, endpoint.id);
  }

  // V12 — node with no package (blocks workspace export)
  for (const node of doc.nodes) {
    if (node.packageId != null) continue;
    push({
      id: `V12:${node.id}`,
      rule: "V12",
      severity: "warning",
      message: `${resolveNodeName(node, null)} is not assigned to a package`,
      elementId: node.id,
    });
  }

  // V16 — node sitting outside the frame of the package it belongs to
  for (const node of doc.nodes) {
    if (!node.packageId) continue;
    const pkg = packagesById.get(node.packageId);
    if (!pkg || !pkg.visual.showFrame) continue;
    if (!insideFrame(node.visual.position, pkg.visual)) {
      push({
        id: `V16:${node.id}`,
        rule: "V16",
        severity: "info",
        message: `${node.nodeName} sits outside the ${pkg.name} frame`,
        elementId: node.id,
      });
    }
  }

  return problems;
}

export const countBySeverity = (problems: Problem[]) => ({
  error: problems.filter((p) => p.severity === "error").length,
  warning: problems.filter((p) => p.severity === "warning").length,
  info: problems.filter((p) => p.severity === "info").length,
});
