import type { Endpoint, Package, RosNode } from "./types.js";

/** "" stays "", anything else becomes a leading-slash, no-trailing-slash, no-double-slash path. */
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

/** Total: always returns an absolute name with exactly one leading slash. */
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
