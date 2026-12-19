import type { EndpointRole } from "./types.js";

export type InterfaceKind = "msg" | "srv" | "action";

export const KIND_OF_ROLE: Record<EndpointRole, InterfaceKind> = {
  publisher: "msg",
  subscriber: "msg",
  serviceServer: "srv",
  serviceClient: "srv",
  actionServer: "action",
  actionClient: "action",
};

/**
 * What a new endpoint starts as. Actions have no type every install ships, so
 * they start empty and the Problems panel / converter ask for one.
 */
export const DEFAULT_INTERFACE: Record<InterfaceKind, string> = {
  msg: "std_msgs/msg/Empty",
  srv: "std_srvs/srv/Empty",
  action: "",
};

/** "pkg/srv/Name" → "srv"; null when the string does not say. */
export function kindOfInterface(type: string): InterfaceKind | null {
  const middle = type.split("/")[1];
  return middle === "msg" || middle === "srv" || middle === "action" ? middle : null;
}

/** Each role has a partner on the same side: the one that offers, and the one that uses. */
const PROVIDER: Record<InterfaceKind, EndpointRole> = {
  msg: "publisher",
  srv: "serviceServer",
  action: "actionServer",
};
const CONSUMER: Record<InterfaceKind, EndpointRole> = {
  msg: "subscriber",
  srv: "serviceClient",
  action: "actionClient",
};
const isProvider = (role: EndpointRole) =>
  role === "publisher" || role === "serviceServer" || role === "actionServer";

/**
 * The role a type can actually be used with: dropping a service type where a
 * publisher was asked for gives a service server, never a publisher of a srv.
 */
export function roleForInterface(role: EndpointRole, type: string): EndpointRole {
  const kind = kindOfInterface(type);
  if (!kind || kind === KIND_OF_ROLE[role]) return role;
  return isProvider(role) ? PROVIDER[kind] : CONSUMER[kind];
}
