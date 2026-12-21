import type { DiagramDocument } from "../model/types.js";
import { isDefaultQos, qosDescription } from "../model/qos.js";
import { finalEndpointName, resolveEndpointName } from "../model/resolve.js";
import { computeDerivedEdges } from "../model/autoConnect.js";
import { downloadText } from "./download.js";

const ROLE_LABEL: Record<string, string> = {
  publisher: "Publishes",
  subscriber: "Subscribes",
  serviceServer: "Service server",
  serviceClient: "Service client",
  actionServer: "Action server",
  actionClient: "Action client",
};

const ROLE_ORDER = [
  "publisher",
  "subscriber",
  "serviceServer",
  "serviceClient",
  "actionServer",
  "actionClient",
];

const code = (text: string) => `\`${text.replace(/`/g, "'")}\``;

export function documentToMarkdown(doc: DiagramDocument): string {
  const lines: string[] = [];
  const nodeName = (id: string) => doc.nodes.find((n) => n.id === id)?.nodeName ?? "?";
  const partners = new Map<string, { arrow: string; names: string[] }>();
  for (const edge of computeDerivedEdges(doc)) {
    const add = (endpointId: string, arrow: string, name: string) => {
      const entry = partners.get(endpointId) ?? { arrow, names: [] };
      if (!entry.names.includes(name)) entry.names.push(name);
      partners.set(endpointId, entry);
    };
    add(edge.sourceEndpointId, "→", nodeName(edge.targetNodeId));
    add(edge.targetEndpointId, "←", nodeName(edge.sourceNodeId));
  }

  lines.push(`# ${doc.document.name || "Diagram"}`, "");
  if (doc.document.description?.trim()) lines.push(doc.document.description.trim(), "");

  const describe = (id: string) => {
    const device = doc.devices.find((d) => d.id === id);
    if (device) return { name: device.name, type: device.category };
    const file = doc.files.find((f) => f.id === id);
    if (file) return { name: file.name, type: file.fileType };
    const node = doc.nodes.find((n) => n.id === id);
    return node ? { name: node.nodeName, type: "node" } : null;
  };

  const wiring = (nodeId: string) => {
    const byPartner = new Map<string, { toNode: boolean; fromNode: boolean }>();
    for (const connection of doc.connections) {
      const { sourceElementId: from, targetElementId: to, visual } = connection;
      const partner = from === nodeId ? to : to === nodeId ? from : null;
      if (!partner) continue;
      const bothHeads =
        (visual.arrowStartStyle ?? (visual.arrowStart ? "filled" : "none")) !==
          "none" &&
        (visual.arrowEndStyle ?? (visual.arrowEnd ? "filled" : "none")) !==
          "none";
      const entry = byPartner.get(partner) ?? {
        toNode: false,
        fromNode: false,
      };
      if (from === nodeId) entry.fromNode = true;
      else entry.toNode = true;
      if (bothHeads) {
        entry.toNode = true;
        entry.fromNode = true;
      }
      byPartner.set(partner, entry);
    }

    const rows: string[] = [];
    for (const [partner, direction] of byPartner) {
      const described = describe(partner);
      if (!described) continue;
      const glyph =
        direction.toNode && direction.fromNode
          ? "↔"
          : direction.fromNode
            ? "→"
            : "←";
      rows.push(`- ${glyph} ${described.name} (${described.type})`);
    }
    return rows;
  };

  const writeNode = (
    node: DiagramDocument["nodes"][number],
    pkg: DiagramDocument["packages"][number] | null,
  ) => {
    lines.push(`### ${code(node.nodeName)}`, "");
    if (node.description.trim()) lines.push(node.description.trim(), "");
    if (node.kind === "lifecycle") lines.push("- Kind: lifecycle node");
    if (node.kind === "component") lines.push("- Kind: component");

    const rows = doc.endpoints.filter((e) => e.nodeId === node.id);
    for (const role of ROLE_ORDER) {
      const inRole = rows.filter((e) => e.role === role);
      if (inRole.length === 0) continue;
      for (const endpoint of inRole) {
        const resolved = resolveEndpointName(endpoint, node, pkg);
        const final = finalEndpointName(endpoint, node, pkg);
        const remapped =
          final !== resolved ? ` [remapped from ${resolved}]` : "";
        const qos =
          (role === "publisher" || role === "subscriber") &&
          !isDefaultQos(endpoint.qos)
            ? ` [QoS: ${qosDescription(endpoint.qos)}]`
            : "";
        const linked = partners.get(endpoint.id);
        const to = linked ? ` ${linked.arrow} ${linked.names.join(", ")}` : "";
        lines.push(
          `- **${ROLE_LABEL[role]}** ${code(final)} ${code(endpoint.interface)}${to}${remapped}${qos}`,
        );
      }
    }
    for (const parameter of node.parameters) {
      const value = parameter.defaultValue?.trim()
        ? ` = ${parameter.defaultValue.trim()}`
        : "";
      const note = parameter.description.trim()
        ? ` — ${parameter.description.trim()}`
        : "";
      lines.push(
        `- **Parameter** ${code(parameter.name)} (${parameter.type || "string"})${value}${note}`,
      );
    }
    for (const rule of node.remappings ?? []) {
      if (rule.from.trim() && rule.to.trim())
        lines.push(`- **Remaps** ${code(rule.from.trim())} → ${code(rule.to.trim())}`);
    }

    for (const row of wiring(node.id)) lines.push(row);
    lines.push("");
  };

  for (const pkg of doc.packages) {
    const members = doc.nodes.filter((n) => n.packageId === pkg.id);
    if (members.length === 0) continue;
    lines.push(`## Package ${code(pkg.name)}`, "");
    if (pkg.description.trim()) lines.push(pkg.description.trim(), "");
    for (const node of members) writeNode(node, pkg);
  }

  const loose = doc.nodes.filter((n) => n.packageId === null);
  if (loose.length) {
    lines.push(doc.packages.length ? "## Nodes without a package" : "## Nodes", "");
    for (const node of loose) writeNode(node, null);
  }

  if (doc.devices.length) {
    lines.push("## Hardware", "");
    for (const device of doc.devices) lines.push(`- ${device.name} (${device.category.replace(/_/g, " ")})`);
    lines.push("");
  }
  if (doc.files.length) {
    lines.push("## Files", "");
    for (const file of doc.files) lines.push(`- ${code(file.name)}`);
    lines.push("");
  }

  return (
    lines
      .join("\n")
      .replace(/\n{3,}/g, "\n\n")
      .trimEnd() + "\n"
  );
}

export function exportDocumentMarkdown(doc: DiagramDocument) {
  const safeName = doc.document.name.replace(/[^\w.-]+/g, "_") || "diagram";
  downloadText(`${safeName}.md`, documentToMarkdown(doc), "text/markdown");
}
