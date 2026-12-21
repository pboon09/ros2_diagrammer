import type { CustomInterface, DiagramDocument, InterfaceBlock, InterfaceField } from "../types.js";

export function fieldLine(field: InterfaceField): string {
  const { mode, size } = field.array;
  const suffix =
    mode === "unbounded" ? "[]" : mode === "fixed" ? `[${size ?? 1}]` : mode === "bounded" ? `[<=${size ?? 1}]` : "";
  const def = field.defaultValue != null && field.defaultValue !== "" ? ` ${field.defaultValue}` : "";
  const comment = field.comment.trim() ? `  # ${field.comment.trim()}` : "";
  return `${field.type}${suffix} ${field.name}${def}${comment}`;
}

export function blockText(block: InterfaceBlock | undefined): string[] {
  if (!block) return [];
  return [
    ...block.constants.map((c) => `${c.type} ${c.name}=${c.value}`),
    ...block.fields.map(fieldLine),
  ];
}

export function interfaceFile(ci: CustomInterface): string {
  const keys =
    ci.kind === "msg" ? (["message"] as const) : ci.kind === "srv" ? (["request", "response"] as const) : (["goal", "result", "feedback"] as const);
  return keys.map((k) => blockText(ci.blocks[k]).join("\n")).join("\n---\n") + "\n";
}

export function fieldDependencies(interfaces: CustomInterface[], self: string): Set<string> {
  const deps = new Set<string>();
  for (const ci of interfaces) {
    for (const block of Object.values(ci.blocks)) {
      for (const field of block?.fields ?? []) {
        const pkg = field.type.split("/")[0] ?? "";
        if (field.type.includes("/") && pkg !== self) deps.add(pkg);
      }
    }
  }
  return deps;
}

export function rewritePackage(pkgName: string, doc: DiagramDocument, nameOf: Map<string, string>) {
  const match = doc.packages.find((p) => p.name === pkgName);
  return match ? nameOf.get(match.id)! : pkgName;
}

export function rewriteFieldPackages(ci: CustomInterface, doc: DiagramDocument, nameOf: Map<string, string>): CustomInterface {
  const blocks: CustomInterface["blocks"] = {};
  for (const [key, block] of Object.entries(ci.blocks) as [keyof CustomInterface["blocks"], InterfaceBlock][]) {
    blocks[key] = {
      ...block,
      fields: block.fields.map((f) => {
        if (!f.type.includes("/")) return f;
        const [head = "", ...rest] = f.type.split("/");
        return { ...f, type: [rewritePackage(head, doc, nameOf), ...rest].join("/") };
      }),
    };
  }
  return { ...ci, blocks };
}
