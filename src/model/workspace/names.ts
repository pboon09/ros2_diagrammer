import type { RosNode } from "../types.js";
import { parameterDefaultLiteral } from "../parameters.js";

export const DEFAULT_PACKAGE_NAME = "my_package";

export const WS_NAME = /^[A-Za-z0-9_][A-Za-z0-9_.-]*$/;
export const isValidWorkspaceName = (name: string) => WS_NAME.test(name);

export function toPackageName(raw: string, fallback: string): string {
  let name = raw.trim().toLowerCase().replace(/[^a-z0-9_]+/g, "_").replace(/_+/g, "_");
  name = name.replace(/^_+|_+$/g, "");
  if (!/^[a-z]/.test(name)) name = name ? `pkg_${name}` : fallback;
  return name;
}

export const toIdentifier = (raw: string, fallback: string) => {
  const id = raw.replace(/^[~/]+/, "").replace(/[^A-Za-z0-9_]+/g, "_").replace(/^_+|_+$/g, "");
  if (!id) return fallback;
  return /^[0-9]/.test(id) ? `_${id}` : id;
};

export const toClassName = (raw: string) =>
  raw
    .split(/[^A-Za-z0-9]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join("") || "Generated";

export const toSnakeHeader = (name: string) =>
  name
    .replace(/(.)([A-Z][a-z]+)/g, "$1_$2")
    .replace(/([a-z0-9])([A-Z])/g, "$1_$2")
    .toLowerCase();

export const paramDefault = parameterDefaultLiteral;
export const pyStr = (s: string) => `'${s.replace(/\\/g, "\\\\").replace(/'/g, "\\'")}'`;

export const PRE_LIFECYCLE_RCLPY = /^(ardent|bouncy|crystal|dashing|eloquent|foxy|galactic)$/i;
export const nodeKind = (node: RosNode) => node.kind ?? "regular";
export const safeDepth = (depth: number) => (Number.isFinite(depth) && depth >= 1 ? Math.round(depth) : 10);
export const DEFAULT_DISTRO = "jazzy";
export const executableStem = (node: RosNode) => node.executable.trim().replace(/\.py$/i, "") || node.nodeName;

export function uniqueName(base: string, taken: ReadonlySet<string>): string {
  let name = base;
  for (let n = 2; taken.has(name); n++) name = `${base}_${n}`;
  return name;
}

export const description = (text: string, prefix: string) =>
  text.trim() ? text.trim().split("\n").map((l) => `${prefix} ${l}`.trimEnd()) : [];

export const nodeClassName = (node: RosNode) => {
  const base = toClassName(node.nodeName);
  return base + (/Node$/.test(base) ? "" : "Node");
};
