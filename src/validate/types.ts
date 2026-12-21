export type Severity = "error" | "warning" | "info";

export const RULE_CODES = ["V07", "V08", "V09", "V12", "V17", "V18", "V19", "V20", "V21", "V22"] as const;
export type RuleCode = (typeof RULE_CODES)[number];

export interface Problem {
  id: string;
  rule: RuleCode;
  severity: Severity;
  message: string;
  hint?: string;
  elementId: string;
  endpointIds?: string[];
}
