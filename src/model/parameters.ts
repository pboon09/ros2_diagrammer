import type { Parameter } from "./types.js";

export const PARAMETER_TYPES = [
  "bool",
  "int",
  "double",
  "string",
  "bool[]",
  "int[]",
  "double[]",
  "string[]",
] as const;

export type ParamScalar = "int" | "double" | "bool" | "string";
export interface ParamKind {
  scalar: ParamScalar;
  array: boolean;
}

function scalarKind(type: string): ParamScalar {
  const t = type.trim().toLowerCase();
  if (/^(u?int(8|16|32|64)?|integer|long)$/.test(t)) return "int";
  if (/^(double|float(32|64)?|real|number)$/.test(t)) return "double";
  if (/^(bool|boolean)$/.test(t)) return "bool";
  return "string";
}

export const BUILT_IN_PARAMETERS: ReadonlySet<string> = new Set(["use_sim_time"]);

export function parameterKind(type: string): ParamKind {
  const t = type.trim().toLowerCase();
  const array =
    /^(.+?)\s*\[\s*\]$/.exec(t) ??
    /^(.+?)_array$/.exec(t) ??
    /^(?:sequence|list|vector)\s*[<[]\s*(.+?)\s*[>\]]$/.exec(t);
  if (array) {
    const inner = array[1] === "byte" ? "int" : array[1]!;
    return { scalar: scalarKind(inner), array: true };
  }
  return { scalar: scalarKind(t), array: false };
}

export const parameterKindLabel = (kind: ParamKind) => `${kind.scalar}${kind.array ? "[]" : ""}`;

const PARAMETER_TOKEN = /^[A-Za-z][A-Za-z0-9_]*$/;

export const isValidParameterName = (name: string): boolean =>
  name.split(".").every((token) => PARAMETER_TOKEN.test(token));

const INT = /^[-+]?\d+$/;
const FLOAT = /^[-+]?(\d+\.?\d*|\.\d+)([eE][-+]?\d+)?$/;
const TRUE = /^(true|1|yes|on)$/i;
const BOOL = /^(true|false|1|0|yes|no|on|off)$/i;

const scalarValid = (scalar: ParamScalar, raw: string) =>
  scalar === "int" ? INT.test(raw) : scalar === "double" ? FLOAT.test(raw) : scalar === "bool" ? BOOL.test(raw) : true;

function splitArray(raw: string): string[] {
  const body = raw.trim().replace(/^\[/, "").replace(/\]$/, "").trim();
  if (body === "") return [];
  const items: string[] = [];
  let current = "";
  let quote: string | null = null;
  for (let i = 0; i < body.length; i++) {
    const ch = body[i]!;
    if (quote) {
      current += ch;
      if (ch === "\\" && i + 1 < body.length) current += body[++i];
      else if (ch === quote) quote = null;
    } else if (ch === '"' || ch === "'") {
      quote = ch;
      current += ch;
    } else if (ch === ",") {
      items.push(current.trim());
      current = "";
    } else {
      current += ch;
    }
  }
  items.push(current.trim());
  return items;
}

function parsedDefault(parameter: Pick<Parameter, "type" | "defaultValue">): string[] | null {
  const kind = parameterKind(parameter.type);
  const raw = (parameter.defaultValue ?? "").trim();
  if (!kind.array) return raw === "" || scalarValid(kind.scalar, raw) ? [raw] : null;
  const items = splitArray(raw);
  return items.every((item) => scalarValid(kind.scalar, item)) ? items : null;
}

export function parameterDefaultError(parameter: Pick<Parameter, "type" | "defaultValue">): string | null {
  if (parsedDefault(parameter)) return null;
  const kind = parameterKind(parameter.type);
  return kind.array
    ? `"${parameter.defaultValue}" is not a list of ${kind.scalar} values.`
    : `"${parameter.defaultValue}" is not a valid ${kind.scalar}.`;
}

export type ParamLang = "py" | "cpp";

function scalarLiteral(scalar: ParamScalar, raw: string, lang: ParamLang): string {
  switch (scalar) {
    case "int":
      return INT.test(raw) ? String(BigInt(raw.replace(/^\+/, ""))) : "0";
    case "double": {
      if (!FLOAT.test(raw)) return "0.0";
      const body = raw.replace(/^\+/, "");
      const [mantissa = "0", exponent] = body.split(/[eE]/);
      let m = mantissa.startsWith(".") ? `0${mantissa}` : mantissa.startsWith("-.") ? `-0${mantissa.slice(1)}` : mantissa;
      if (!m.includes(".")) m = `${m}.0`;
      else if (m.endsWith(".")) m = `${m}0`;
      return exponent !== undefined ? `${m}e${exponent}` : m;
    }
    case "bool": {
      const truthy = TRUE.test(raw);
      return lang === "py" ? (truthy ? "True" : "False") : truthy ? "true" : "false";
    }
    default: {
      const unquoted = raw.replace(/^(["'])([\s\S]*)\1$/, "$2");
      const escaped = unquoted.replace(/\\/g, "\\\\").replace(/"/g, '\\"');
      return lang === "py" ? `"${escaped}"` : `std::string("${escaped}")`;
    }
  }
}

const CPP_SCALAR: Record<ParamScalar, string> = {
  int: "int64_t",
  double: "double",
  bool: "bool",
  string: "std::string",
};

export function parameterCppType(type: string): string {
  const kind = parameterKind(type);
  return kind.array ? `std::vector<${CPP_SCALAR[kind.scalar]}>` : CPP_SCALAR[kind.scalar];
}

const PY_ARRAY_TYPE: Record<ParamScalar, string> = {
  int: "INTEGER_ARRAY",
  double: "DOUBLE_ARRAY",
  bool: "BOOL_ARRAY",
  string: "STRING_ARRAY",
};

export function parameterDefaultLiteral(parameter: Pick<Parameter, "type" | "defaultValue">, lang: ParamLang): string {
  const kind = parameterKind(parameter.type);
  const items = parsedDefault(parameter) ?? (kind.array ? [] : [""]);
  if (!kind.array) return scalarLiteral(kind.scalar, items[0] ?? "", lang);
  const literals = items.map((item) => scalarLiteral(kind.scalar, item, lang));
  if (lang === "cpp") {
    const elem = CPP_SCALAR[kind.scalar];
    const shown = kind.scalar === "string" ? literals.map((l) => l.replace(/^std::string\((.*)\)$/, "$1")) : literals;
    return `std::vector<${elem}>{${shown.join(", ")}}`;
  }
  if (literals.length === 0) return `Parameter.Type.${PY_ARRAY_TYPE[kind.scalar]}`;
  return `[${literals.join(", ")}]`;
}

export function parameterLaunchLiteral(parameter: Pick<Parameter, "type" | "defaultValue">): string | null {
  const literal = parameterDefaultLiteral(parameter, "py");
  return literal.startsWith("Parameter.Type.") ? null : literal;
}

export const needsPythonParameterImport = (parameters: readonly Pick<Parameter, "type" | "defaultValue">[]) =>
  parameters.some((p) => parameterDefaultLiteral(p, "py").startsWith("Parameter.Type."));
