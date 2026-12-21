import type { RuleContext } from "./context.js";

export function checkUnassignedNodes({ doc, push }: RuleContext): void {
  if (doc.packages.every((p) => p.kind !== "pkg")) return;
  const loose = doc.nodes.filter((node) => node.packageId == null);
  if (loose.length === 0) return;
  push({
    id: "V12",
    rule: "V12",
    severity: "info",
    message:
      loose.length === 1
        ? `${loose[0]!.nodeName} is outside your packages.`
        : `${loose.length} nodes are outside your packages.`,
    hint: "Fine for a diagram. Put them in a package if its namespace should apply, or to choose where they go when you convert to a workspace.",
    elementId: loose[0]!.id,
  });
}
