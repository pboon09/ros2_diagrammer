export const TOKEN = /^[a-zA-Z_][a-zA-Z0-9_]*$/;
const EXECUTABLE = /^[a-zA-Z_][a-zA-Z0-9_]*(\.py)?$/;

export const isValidRosName = (name: string): boolean => {
  if (name === "") return false;
  const body = name.startsWith("/") ? name.slice(1) : name;
  if (body === "") return false;
  return body.split("/").every((token) => TOKEN.test(token));
};

export const isValidNamespace = (ns: string): boolean =>
  ns === "" || (ns.startsWith("/") && isValidRosName(ns));

export const isValidRemapName = (name: string): boolean => {
  const trimmed = name.trim();
  if (trimmed === "~") return true;
  return isValidRosName(trimmed.startsWith("~/") ? trimmed.slice(2) : trimmed);
};

export const SPECIAL_REMAP = /^__(node|name|ns)$/;

export type NameKind = "token" | "executable" | "rosName" | "namespace";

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
