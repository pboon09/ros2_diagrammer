import type { DiagramDocument, Endpoint, RosNode } from "../types.js";
import { KIND_OF_ROLE, type InterfaceKind } from "../endpointKind.js";
import { toIdentifier, uniqueName } from "./names.js";

export interface InterfaceRef {
  pkg: string;
  kind: InterfaceKind;
  name: string;
}

export function parseInterface(raw: string, role: Endpoint["role"]): InterfaceRef | null {
  const [a, b, c, ...extra] = raw.trim().split("/").filter(Boolean);
  if (a && b && c && !extra.length && ["msg", "srv", "action"].includes(b)) {
    return { pkg: a, kind: b as InterfaceRef["kind"], name: c };
  }
  if (a && b && !c) return { pkg: a, kind: KIND_OF_ROLE[role], name: b };
  return null;
}

export const PLACEHOLDER: Record<InterfaceRef["kind"], InterfaceRef> = {
  msg: { pkg: "std_msgs", kind: "msg", name: "Empty" },
  srv: { pkg: "std_srvs", kind: "srv", name: "Empty" },
  action: { pkg: "example_interfaces", kind: "action", name: "Fibonacci" },
};

export function codeName(endpoint: Endpoint, index: number): string {
  const leaf = endpoint.name.replace(/^\/+/, "") || `${endpoint.role}_${index}`;
  if (endpoint.nameScope === "absolute") return `/${leaf}`;
  if (endpoint.nameScope === "private") return `~/${leaf}`;
  return leaf;
}

export interface ResolvedEndpoint {
  endpoint: Endpoint;
  type: InterfaceRef;
  placeholder: boolean;
  topic: string;
  ident: string;
}

export function resolveEndpoints(doc: DiagramDocument, node: RosNode): ResolvedEndpoint[] {
  const used = new Set<string>();
  return doc.endpoints
    .filter((e) => e.nodeId === node.id && e.role in ROLE_SUFFIX)
    .map((endpoint, index) => {
      const kind = KIND_OF_ROLE[endpoint.role];
      const candidate = parseInterface(endpoint.interface, endpoint.role);
      const parsed = candidate?.kind === kind ? candidate : null;
      const type = parsed ?? PLACEHOLDER[kind];
      const leaf = toIdentifier(endpoint.name, `${endpoint.role}_${index}`).toLowerCase();
      const ident = uniqueName(`${leaf}_${ROLE_SUFFIX[endpoint.role]}`, used);
      used.add(ident);
      return { endpoint, type, placeholder: !parsed, topic: codeName(endpoint, index), ident };
    });
}

export const ROLE_SUFFIX: Record<Endpoint["role"], string> = {
  publisher: "pub",
  subscriber: "sub",
  serviceServer: "srv",
  serviceClient: "cli",
  actionServer: "action_server",
  actionClient: "action_client",
};
