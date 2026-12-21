import type { Endpoint, QosPreset, QosProfile } from "./types.js";

export type QosValues = Omit<QosProfile, "preset">;

export const QOS_PRESETS: Record<Exclude<QosPreset, "custom">, QosValues> = {
  default: { reliability: "reliable", durability: "volatile", history: "keep_last", depth: 10 },
  sensor_data: { reliability: "best_effort", durability: "volatile", history: "keep_last", depth: 5 },
  services_default: { reliability: "reliable", durability: "volatile", history: "keep_last", depth: 10 },
  parameters: { reliability: "reliable", durability: "volatile", history: "keep_last", depth: 1000 },
  system_default: { reliability: "reliable", durability: "volatile", history: "keep_last", depth: 10 },
};

export const QOS_PRESET_NAMES: readonly QosPreset[] = [
  "default",
  "sensor_data",
  "services_default",
  "parameters",
  "system_default",
  "custom",
];

export const DEFAULT_QOS: QosProfile = { preset: "default", ...QOS_PRESETS.default };

export function qosFromPreset(preset: QosPreset): QosProfile {
  const values = preset === "custom" ? QOS_PRESETS.default : QOS_PRESETS[preset];
  return { preset, ...values };
}

export function effectiveQos(endpoint: Pick<Endpoint, "qos">): QosProfile {
  return endpoint.qos ? { ...endpoint.qos } : { ...DEFAULT_QOS };
}

export const sameQosValues = (a: QosValues, b: QosValues): boolean =>
  a.reliability === b.reliability &&
  a.durability === b.durability &&
  a.history === b.history &&
  (a.history === "keep_all" || a.depth === b.depth);

export function isDefaultQos(q: QosProfile | undefined): boolean {
  if (!q) return true;
  if (q.preset === "system_default") return false;
  return sameQosValues(q, QOS_PRESETS.default);
}

export function matchedPreset(q: QosProfile): Exclude<QosPreset, "custom"> | null {
  if (q.preset === "custom") return null;
  return sameQosValues(q, QOS_PRESETS[q.preset]) ? q.preset : null;
}

export function qosSummary(q: QosProfile | undefined): string {
  if (!q || isDefaultQos(q)) return "";
  if (q.preset === "system_default" && matchedPreset(q)) return "SYS";
  const parts: string[] = [];
  parts.push(q.reliability === "best_effort" ? "BE" : "R");
  if (q.durability === "transient_local") parts.push("TL");
  parts.push(q.history === "keep_all" ? "all" : String(q.depth));
  return parts.join(" · ");
}

export function qosDescription(q: QosProfile | undefined): string {
  const p = q ?? DEFAULT_QOS;
  const history = p.history === "keep_all" ? "keep all" : `keep last ${p.depth}`;
  const values = `${p.reliability.replace("_", " ")}, ${p.durability.replace("_", " ")}, ${history}`;
  const preset = matchedPreset(p);
  return preset && preset !== "default" ? `${preset} (${values})` : values;
}

export function qosIncompatibility(pub: QosProfile, sub: QosProfile): string | null {
  const reasons: string[] = [];
  if (pub.reliability === "best_effort" && sub.reliability === "reliable") {
    reasons.push("the publisher is best effort but the subscriber requests reliable delivery");
  }
  if (pub.durability === "volatile" && sub.durability === "transient_local") {
    reasons.push("the publisher is volatile but the subscriber requests transient local durability");
  }
  if (reasons.length === 0) return null;
  const joined = reasons.join(", and ");
  return `${joined.charAt(0).toUpperCase()}${joined.slice(1)}, so they will not connect.`;
}

export function qosDepthError(q: QosProfile): string | null {
  if (q.history !== "keep_last") return null;
  return Number.isInteger(q.depth) && q.depth > 0
    ? null
    : `Depth ${q.depth} is not valid; keep last needs a whole number of at least 1.`;
}
