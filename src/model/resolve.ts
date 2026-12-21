import type { Endpoint, Package, Remapping, RosNode } from "./types.js";

export function normalizeNamespace(ns: string | null | undefined): string {
  if (!ns) return "";
  const collapsed = ("/" + ns.trim()).replace(/\/+/g, "/").replace(/\/$/, "");
  return collapsed === "/" ? "" : collapsed;
}

export function effectiveNamespace(
  node: Pick<RosNode, "namespaceOverride">,
  pkg: Pick<Package, "namespace"> | null | undefined,
): string {
  return node.namespaceOverride != null
    ? normalizeNamespace(node.namespaceOverride)
    : normalizeNamespace(pkg?.namespace ?? "");
}

export function resolveEndpointName(
  endpoint: Pick<Endpoint, "name" | "nameScope">,
  node: Pick<RosNode, "namespaceOverride" | "nodeName">,
  pkg: Pick<Package, "namespace"> | null | undefined,
): string {
  const ns = effectiveNamespace(node, pkg);
  const leaf = endpoint.name.replace(/^\/+/, "");
  switch (endpoint.nameScope) {
    case "absolute":
      return `/${leaf}`;
    case "private":
      return `${ns}/${node.nodeName}/${leaf}`;
    default:
      return `${ns}/${leaf}`;
  }
}

export function resolveNodeName(
  node: Pick<RosNode, "namespaceOverride" | "nodeName">,
  pkg: Pick<Package, "namespace"> | null | undefined,
): string {
  return `${effectiveNamespace(node, pkg)}/${node.nodeName}`;
}

type NameContext = Pick<RosNode, "namespaceOverride" | "nodeName">;
type RemapContext = NameContext & Pick<RosNode, "remappings">;

export function expandRosName(
  name: string,
  node: NameContext,
  pkg: Pick<Package, "namespace"> | null | undefined,
): string {
  const raw = name.trim();
  const ns = effectiveNamespace(node, pkg);
  let full: string;
  if (raw === "~" || raw.startsWith("~/")) full = `${ns}/${node.nodeName}/${raw.slice(1)}`;
  else if (raw.startsWith("/")) full = raw;
  else full = `${ns}/${raw}`;
  return full.replace(/\/+/g, "/").replace(/(.)\/$/, "$1") || "/";
}

export function matchingRemapping(
  resolvedName: string,
  node: RemapContext,
  pkg: Pick<Package, "namespace"> | null | undefined,
): Remapping | null {
  for (const rule of node.remappings ?? []) {
    if (!rule.from.trim() || !rule.to.trim()) continue;
    if (expandRosName(rule.from, node, pkg) === resolvedName) return rule;
  }
  return null;
}

export function applyRemappings(
  resolvedName: string,
  node: RemapContext,
  pkg: Pick<Package, "namespace"> | null | undefined,
): string {
  const rule = matchingRemapping(resolvedName, node, pkg);
  return rule ? expandRosName(rule.to, node, pkg) : resolvedName;
}

export function finalEndpointName(
  endpoint: Pick<Endpoint, "name" | "nameScope">,
  node: RemapContext,
  pkg: Pick<Package, "namespace"> | null | undefined,
): string {
  return applyRemappings(resolveEndpointName(endpoint, node, pkg), node, pkg);
}
