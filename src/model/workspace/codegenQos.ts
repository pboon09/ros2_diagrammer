import type { QosPreset, QosProfile } from "../types.js";
import { isDefaultQos, matchedPreset } from "../qos.js";
import { safeDepth } from "./names.js";

export const PY_QOS_PRESET: Partial<Record<QosPreset, string>> = {
  sensor_data: "qos_profile_sensor_data",
  services_default: "qos_profile_services_default",
  parameters: "qos_profile_parameters",
  system_default: "qos_profile_system_default",
};

export function pyQos(q: QosProfile | undefined): { expr: string; imports: string[] } {
  if (!q || isDefaultQos(q)) return { expr: "10", imports: [] };
  const preset = matchedPreset(q);
  const named = preset ? PY_QOS_PRESET[preset] : undefined;
  if (named) return { expr: named, imports: [named] };
  const args = [
    `reliability=ReliabilityPolicy.${q.reliability.toUpperCase()}`,
    `durability=DurabilityPolicy.${q.durability.toUpperCase()}`,
    `history=HistoryPolicy.${q.history.toUpperCase()}`,
    ...(q.history === "keep_last" ? [`depth=${safeDepth(q.depth)}`] : []),
  ];
  return {
    expr: `QoSProfile(${args.join(", ")})`,
    imports: ["QoSProfile", "ReliabilityPolicy", "DurabilityPolicy", "HistoryPolicy"],
  };
}

export const CPP_QOS_PRESET: Partial<Record<QosPreset, string>> = {
  sensor_data: "rclcpp::SensorDataQoS()",
  services_default: "rclcpp::ServicesQoS()",
  parameters: "rclcpp::ParametersQoS()",
  system_default: "rclcpp::SystemDefaultsQoS()",
};

export function cppQos(q: QosProfile | undefined): string {
  if (!q || isDefaultQos(q)) return "10";
  const preset = matchedPreset(q);
  const named = preset ? CPP_QOS_PRESET[preset] : undefined;
  if (named) return named;
  let expr = `rclcpp::QoS(${q.history === "keep_all" ? "rclcpp::KeepAll()" : `rclcpp::KeepLast(${safeDepth(q.depth)})`})`;
  if (q.reliability === "best_effort") expr += ".best_effort()";
  if (q.durability === "transient_local") expr += ".transient_local()";
  return expr;
}
