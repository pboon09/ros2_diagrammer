import { ENDPOINT_ROLES } from "./types.js";
import type { DiagramDocument, EdgeVisual, Endpoint, Vec2 } from "./types.js";

const EDGE_VISUAL_KEYS = [
  "shape",
  "color",
  "strokeWidth",
  "lineStyle",
  "dashed",
  "arrowStartStyle",
  "arrowEndStyle",
  "arrowStart",
  "arrowEnd",
  "segmentOffsets",
  "waypoints",
  "sourceHandle",
  "targetHandle",
  "sourceOffset",
  "targetOffset",
  "sourcePinned",
  "targetPinned",
  "label",
  "labelPosition",
  "hidden",
] as const satisfies readonly (keyof EdgeVisual)[];

type MissingEdgeKeys = Exclude<keyof EdgeVisual, (typeof EDGE_VISUAL_KEYS)[number]>;
const _everyEdgeKeyListed: [MissingEdgeKeys] extends [never] ? true : MissingEdgeKeys = true;
void _everyEdgeKeyListed;

const orderedEdgeVisual = (visual: EdgeVisual): EdgeVisual => {
  const out: Record<string, unknown> = {};
  for (const key of EDGE_VISUAL_KEYS) {
    if (visual[key] !== undefined) out[key] = visual[key];
  }
  return out as EdgeVisual;
};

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

export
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
      ...(doc.settings.lineArrows ? (["lineArrows"] as const) : []),
    ]),
    ...(doc.lineLayout &&
    (Object.keys(doc.lineLayout.sides).length || Object.keys(doc.lineLayout.routes).length)
      ? {
          lineLayout: {
            sides: sortedRecord(doc.lineLayout.sides),
            routes: sortedRecord(doc.lineLayout.routes),
            ...(doc.lineLayout.routeEnds && Object.keys(doc.lineLayout.routeEnds).length
              ? { routeEnds: sortedRecord(doc.lineLayout.routeEnds) }
              : {}),
          },
        }
      : {}),
    ...(doc.arrangement && (doc.arrangement.groups.length || doc.arrangement.locked.length)
      ? {
          arrangement: {
            groups: doc.arrangement.groups.map((g) => [...g].sort()),
            locked: [...doc.arrangement.locked].sort(),
          },
        }
      : {}),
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
      ...(n.kind !== undefined ? { kind: n.kind } : {}),
      ...(n.remappings !== undefined
        ? { remappings: n.remappings.map((r) => pick(r, ["id", "from", "to"])) }
        : {}),
      visual: {
        position: roundVec(n.visual.position),
        width: n.visual.width,
        accentColor: n.visual.accentColor,
        sectionVisibility: sortedRecord(n.visual.sectionVisibility),
        collapsed: n.visual.collapsed,
      },
    })),
    endpoints: orderEndpoints(doc).map((e) => ({
      ...pick(e, ["id", "nodeId", "role", "name", "nameScope", "interface", "note"]),
      ...(e.qos !== undefined
        ? { qos: pick(e.qos, ["preset", "reliability", "durability", "history", "depth"]) }
        : {}),
    })),
    devices: doc.devices.map((d) => ({
      ...pick(d, ["id", "name", "category", "description", "imageAssetId"]),
      visual: { ...d.visual, position: roundVec(d.visual.position) },
    })),
    files: doc.files.map((f) => ({
      ...pick(f, ["id", "name", "fileType", "description"]),
      ...(f.packageId ? { packageId: f.packageId } : {}),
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
      ...(c.auto ? { auto: true } : {}),
      visual: orderedEdgeVisual(c.visual),
    })),
    customInterfaces: doc.customInterfaces.map((ci) =>
      pick(ci, ["id", "packageId", "kind", "name", "blocks"]),
    ),
    assets: sortedRecord(doc.assets),
  };
}

export function writeCanonical(doc: DiagramDocument): string {
  return JSON.stringify(canonicalShape(doc), null, 2) + "\n";
}
