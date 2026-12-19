import { resolveEndpointName, resolveNodeName } from "./model/resolve.js";
import type { DiagramDocument, Endpoint, EndpointRole } from "./model/types.js";
import type { InterfaceDatabase } from "./ui/interfaceRegistry.js";
import { entryKey } from "./ui/interfaceRegistry.js";

export type Severity = "error" | "warning" | "info";

export interface Problem {
  id: string;
  rule: "V07" | "V08" | "V09" | "V12" | "V17";
  severity: Severity;
  message: string;
  /** Shown under the sentence when the fix is not obvious from it. */
  hint?: string;
  elementId: string;
  /** The endpoints at fault, so their rows can be marked on the card. */
  endpointIds?: string[];
}

const TOKEN = /^[a-zA-Z_][a-zA-Z0-9_]*$/;
/** A token, optionally with the ".py" a Python script is installed under. */
const EXECUTABLE = /^[a-zA-Z_][a-zA-Z0-9_]*(\.py)?$/;

export const isValidRosName = (name: string): boolean => {
  if (name === "") return false;
  const body = name.startsWith("/") ? name.slice(1) : name;
  if (body === "") return false;
  return body.split("/").every((token) => TOKEN.test(token));
};

export const isValidNamespace = (ns: string): boolean =>
  ns === "" || (ns.startsWith("/") && isValidRosName(ns));

export type NameKind = "token" | "executable" | "rosName" | "namespace";

/**
 * The reason a name is refused, in the words shown under the field. Returns
 * null when the name is fine, so a caller can gate the commit on it.
 */
export function nameError(kind: NameKind, value: string): string | null {
  const trimmed = value.trim();
  if (trimmed === "") return kind === "namespace" ? null : "A name cannot be empty.";
  if (kind === "namespace") {
    if (!trimmed.startsWith("/")) return 'A namespace has to start with "/".';
    return isValidNamespace(trimmed)
      ? null
      : "Use letters, digits and underscores, with / between levels.";
  }
  if (kind === "executable") {
    return EXECUTABLE.test(trimmed)
      ? null
      : 'Use letters, digits and underscores, starting with a letter or underscore; ".py" at the end is allowed.';
  }
  if (kind === "token") {
    return TOKEN.test(trimmed)
      ? null
      : "Use letters, digits and underscores, starting with a letter or underscore.";
  }
  return isValidRosName(trimmed)
    ? null
    : "Use letters, digits and underscores; separate levels with /.";
}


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

  // V07 — invalid ROS names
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
          message: `${endpoint.interface} is not in the ${
            database.distro
          } interface database, so ${
            nodesById.get(endpoint.nodeId)?.nodeName ?? "this node"
          } may not build.`,
          hint: "Pick a bundled type, or import your workspace types from the Interfaces panel.",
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
        message: `Your workspace copy of ${entryKey(entry)} differs from the bundled ${
          database.distro
        } one.`,
        hint: "The diagram uses your copy. Check the field list if a teammate sees different types.",
        elementId: "",
      });
    }
  }

  // V09 — the same name claimed twice where only one claim makes sense
  const resolved = new Map<string, string>();
  const nameOf = (endpoint: Endpoint) => {
    const cached = resolved.get(endpoint.id);
    if (cached !== undefined) return cached;
    const node = nodesById.get(endpoint.nodeId);
    const pkg = node?.packageId ? packagesById.get(node.packageId) : null;
    const value = node ? resolveEndpointName(endpoint, node, pkg) : endpoint.name;
    resolved.set(endpoint.id, value);
    return value;
  };

  // The same endpoint written twice on one node.
  const seen = new Map<string, string>();
  for (const endpoint of doc.endpoints) {
    const node = nodesById.get(endpoint.nodeId);
    if (!node) continue;
    const key = `${endpoint.nodeId}|${endpoint.role}|${nameOf(endpoint)}`;
    const first = seen.get(key);
    if (first) {
      push({
        id: `V09:${endpoint.id}`,
        rule: "V09",
        severity: "warning",
        message: `${node.nodeName} declares "${endpoint.name}" twice in the same section.`,
        hint: "Rename one of them, or delete the duplicate.",
        elementId: node.id,
        endpointIds: [first, endpoint.id],
      });
    } else {
      seen.set(key, endpoint.id);
    }
  }

  /**
   * Roles only one endpoint may hold on a given name: two publishers of a topic
   * is a race, and two servers of one service or action is a name clash ROS 2
   * will not resolve.
   */
  const EXCLUSIVE: Partial<Record<EndpointRole, string>> = {
    publisher: "publish",
    serviceServer: "serve",
    actionServer: "serve",
  };
  const claims = new Map<string, Endpoint[]>();
  for (const endpoint of doc.endpoints) {
    if (!EXCLUSIVE[endpoint.role]) continue;
    const key = `${endpoint.role}|${nameOf(endpoint)}`;
    const bucket = claims.get(key);
    if (bucket) bucket.push(endpoint);
    else claims.set(key, [endpoint]);
  }
  for (const [key, group] of claims) {
    if (group.length < 2) continue;
    // One node repeating itself is the rule above's business, not this one.
    if (new Set(group.map((e) => e.nodeId)).size < 2) continue;
    const owners = group
      .map((e) => nodesById.get(e.nodeId)?.nodeName ?? "a node")
      .filter((name, index, all) => all.indexOf(name) === index);
    const [role] = key.split("|") as [EndpointRole];
    const kind = role === "publisher" ? "topic" : role === "serviceServer" ? "service" : "action";
    push({
      id: `V09:shared:${key}`,
      rule: "V09",
      severity: "error",
      message: `${owners.join(" and ")} both ${EXCLUSIVE[role]} ${nameOf(group[0]!)}. Only one ${kind} ${
        role === "publisher" ? "publisher" : "server"
      } may own that name.`,
      hint: "Rename one of them, or remove the duplicate.",
      elementId: group[0]!.nodeId,
      endpointIds: group.map((e) => e.id),
    });
  }

  // V12 — node with no package (blocks workspace export)
  for (const node of doc.nodes) {
    if (node.packageId != null) continue;
    push({
      id: `V12:${node.id}`,
      rule: "V12",
      severity: "warning",
      message: `${resolveNodeName(
        node,
        null,
      )} is not assigned to a package.`,
      hint: "Set a package in the inspector so its namespace applies to the topics.",
      elementId: node.id,
    });
  }

  return problems;
}

export const countBySeverity = (problems: Problem[]) => ({
  error: problems.filter((p) => p.severity === "error").length,
  warning: problems.filter((p) => p.severity === "warning").length,
  info: problems.filter((p) => p.severity === "info").length,
});
