import type { EndpointRole } from "../model/types.js";

export const ROLE_ORDER: readonly EndpointRole[] = [
  "publisher",
  "subscriber",
  "serviceServer",
  "serviceClient",
  "actionServer",
  "actionClient",
];

export const roleColor = (role: EndpointRole) => `var(--${role})`;

/** Roles an endpoint may be dragged to without changing what it means. */
export const COMPATIBLE_ROLES: Record<EndpointRole, EndpointRole> = {
  publisher: "subscriber",
  subscriber: "publisher",
  serviceServer: "serviceClient",
  serviceClient: "serviceServer",
  actionServer: "actionClient",
  actionClient: "actionServer",
};

export const shortType = (fullType: string, withPrefix: boolean) =>
  withPrefix ? fullType : (fullType.split("/").pop() ?? fullType);
