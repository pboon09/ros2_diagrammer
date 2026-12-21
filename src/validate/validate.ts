import type { DiagramDocument } from "../model/types.js";
import type { InterfaceDatabase } from "../model/interfaceRegistry.js";
import { createContext } from "./rules/context.js";
import { checkNames } from "./rules/nameRules.js";
import { checkInterfaces } from "./rules/interfaceRules.js";
import { checkDuplicateEndpoints, checkSharedNames } from "./rules/endpointRules.js";
import { checkUnassignedNodes } from "./rules/packageRules.js";
import { checkQosCompatibility, checkQosDepth } from "./rules/qosRules.js";
import { checkComponentLanguage, checkParameters } from "./rules/nodeRules.js";
import { checkRemappings } from "./rules/remapRules.js";
import type { Problem } from "./types.js";

export { isValidNamespace, isValidRemapName, isValidRosName, nameError } from "./names.js";
export type { NameKind } from "./names.js";
export { RULE_CODES } from "./types.js";
export type { Problem, RuleCode, Severity } from "./types.js";

export function validate(
  doc: DiagramDocument,
  database: InterfaceDatabase | null,
): Problem[] {
  const problems: Problem[] = [];
  const ctx = createContext(doc, database, problems);

  checkNames(ctx);
  checkInterfaces(ctx);
  checkDuplicateEndpoints(ctx);
  checkSharedNames(ctx);
  checkUnassignedNodes(ctx);
  checkQosCompatibility(ctx);
  checkQosDepth(ctx);

  for (const node of doc.nodes) {
    checkParameters(ctx, node);
    checkRemappings(ctx, node);
    checkComponentLanguage(ctx, node);
  }

  return problems;
}

export const countBySeverity = (problems: Problem[]) => ({
  error: problems.filter((p) => p.severity === "error").length,
  warning: problems.filter((p) => p.severity === "warning").length,
  info: problems.filter((p) => p.severity === "info").length,
});
