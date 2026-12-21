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

export const DEFAULT_INTERFACE: Record<InterfaceKind, string> = {
  msg: "std_msgs/msg/Empty",
  srv: "std_srvs/srv/Empty",
  action: "",
};

export function kindOfInterface(type: string): InterfaceKind | null {
  const middle = type.split("/")[1];
  return middle === "msg" || middle === "srv" || middle === "action" ? middle : null;
}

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

export function roleForInterface(role: EndpointRole, type: string): EndpointRole {
  const kind = kindOfInterface(type);
  if (!kind || kind === KIND_OF_ROLE[role]) return role;
  return isProvider(role) ? PROVIDER[kind] : CONSUMER[kind];
}
