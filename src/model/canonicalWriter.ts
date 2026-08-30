import { ENDPOINT_ROLES } from "./types.js";
import type { DiagramDocument, EdgeVisual, Endpoint, Vec2 } from "./types.js";

const EDGE_VISUAL_KEYS = [
  "shape",
  "color",
  "strokeWidth",
  "dashed",
  "arrowStart",
  "arrowEnd",
  "waypoints",
  "sourceHandle",
  "targetHandle",
  "label",
  "labelPosition",
  "hidden",
] as const satisfies readonly (keyof EdgeVisual)[];

/** Every field is optional, so only present keys are written — in a fixed order. */
const orderedEdgeVisual = (visual: EdgeVisual): EdgeVisual => {
  const out: Record<string, unknown> = {};
  for (const key of EDGE_VISUAL_KEYS) {
    if (visual[key] !== undefined) out[key] = visual[key];
  }
  return out as EdgeVisual;
};

/** Positions are integers at the store boundary; this is the second line of defence. */
export const roundVec = (v: Vec2): Vec2 => ({
  x: Math.round(v.x),
  y: Math.round(v.y),
});

const pick = <T extends object>(source: T, keys: readonly (keyof T)[]) => {
  const out: Record<string, unknown> = {};
  for (const key of keys) out[key as string] = source[key];
  return out;
};

const sortedRecord = <T>(record: Record<string, T>): Record<string, T> => {
  const out: Record<string, T> = {};
  for (const key of Object.keys(record).sort()) out[key] = record[key] as T;
  return out;
};

/**
 * Endpoints keep the order the user gave them inside each (node, role) run;
 * only the runs themselves are ordered, so the file reads node-by-node.
 */
export function orderEndpoints(doc: DiagramDocument): Endpoint[] {
  const nodeRank = new Map(doc.nodes.map((n, i) => [n.id, i]));
  const roleRank = new Map(ENDPOINT_ROLES.map((r, i) => [r, i]));
  return doc.endpoints
    .map((endpoint, index) => ({ endpoint, index }))
    .sort((a, b) => {
      const nodeDelta =
        (nodeRank.get(a.endpoint.nodeId) ?? Number.MAX_SAFE_INTEGER) -
        (nodeRank.get(b.endpoint.nodeId) ?? Number.MAX_SAFE_INTEGER);
      if (nodeDelta !== 0) return nodeDelta;
      const roleDelta =
        (roleRank.get(a.endpoint.role) ?? 99) - (roleRank.get(b.endpoint.role) ?? 99);
      if (roleDelta !== 0) return roleDelta;
      return a.index - b.index;
    })
    .map((entry) => entry.endpoint);
}

/** Drops override entries whose endpoints no longer exist. Export path only. */
export function pruneOrphanOverrides(doc: DiagramDocument) {
  const live = new Set(doc.endpoints.map((e) => e.id));
  const kept: Record<string, unknown> = {};
  for (const [key, visual] of Object.entries(doc.edgeOverrides)) {
    const [source, target] = key.split("->");
    if (source && target && live.has(source) && live.has(target)) {
      kept[key] = orderedEdgeVisual(visual);
    }
  }
  return kept as DiagramDocument["edgeOverrides"];
}

function canonicalShape(doc: DiagramDocument) {
  return {
    $schema: "https://ros2diagrammer.app/schema/v1.json",
    formatVersion: doc.formatVersion,
    document: pick(doc.document, [
      "id",
      "name",
      "description",
      "rosDistro",
      "createdAt",
      "updatedAt",
      "appVersion",
    ]),
    settings: pick(doc.settings, [
      "theme",
      "topicNameDisplay",
      "showInterfacePackagePrefix",
      "autoConnectRequiresTypeMatch",
      "defaultEdgeShape",
      "snapToGrid",
      "gridSize",
      "enabledInterfacePackages",
      "validationsEnabled",
    ]),
    packages: doc.packages.map((p) => ({
      ...pick(p, [
        "id",
        "name",
        "kind",
        "description",
        "namespace",
        "buildType",
        "maintainer",
        "license",
        "version",
      ]),
      visual: {
        showFrame: p.visual.showFrame,
        position: roundVec(p.visual.position),
        size: p.visual.size,
        color: p.visual.color,
      },
    })),
    nodes: doc.nodes.map((n) => ({
      ...pick(n, [
        "id",
        "packageId",
        "executable",
        "nodeName",
        "namespaceOverride",
        "description",
        "language",
        "parameters",
      ]),
      visual: {
        position: roundVec(n.visual.position),
        width: n.visual.width,
        accentColor: n.visual.accentColor,
        sectionVisibility: sortedRecord(n.visual.sectionVisibility),
        collapsed: n.visual.collapsed,
      },
    })),
    endpoints: orderEndpoints(doc).map((e) =>
      pick(e, ["id", "nodeId", "role", "name", "nameScope", "interface", "note"]),
    ),
    devices: doc.devices.map((d) => ({
      ...pick(d, ["id", "name", "category", "description", "imageAssetId"]),
      visual: { ...d.visual, position: roundVec(d.visual.position) },
    })),
    files: doc.files.map((f) => ({
      ...pick(f, ["id", "name", "fileType", "description"]),
      visual: { ...f.visual, position: roundVec(f.visual.position) },
    })),
    annotations: doc.annotations.map((a) => ({
      ...pick(a, ["id", "kind", "text", "imageAssetId"]),
      visual: { ...a.visual, position: roundVec(a.visual.position) },
    })),
    connections: doc.connections.map((c) => ({
      ...pick(c, [
        "id",
        "sourceElementId",
        "targetElementId",
        "communication",
        "label",
      ]),
      visual: orderedEdgeVisual(c.visual),
    })),
    edgeOverrides: sortedRecord(pruneOrphanOverrides(doc)),
    customInterfaces: doc.customInterfaces.map((ci) =>
      pick(ci, ["id", "packageId", "kind", "name", "blocks"]),
    ),
    assets: sortedRecord(doc.assets),
  };
}

/** Stable, diffable, byte-identical for an unchanged document. */
export function writeCanonical(doc: DiagramDocument): string {
  return JSON.stringify(canonicalShape(doc), null, 2) + "\n";
}
