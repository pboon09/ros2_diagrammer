import { overrideKey } from "./types.js";
import type { DiagramDocument, EdgeOverrides, Vec2 } from "./types.js";

export interface MergeOptions {
  /** Vertical gap between the existing content and the incoming content. */
  gap?: number;
  newId: (prefix: string) => string;
}

const ROS_TOKEN = /^[a-zA-Z_][a-zA-Z0-9_]*$/;

/** carver_controller -> carver_controller_2 -> carver_controller_3 */
export function deduplicateName(name: string, taken: ReadonlySet<string>): string {
  if (!taken.has(name)) return name;
  const base = name.replace(/_(\d+)$/, "");
  let suffix = 2;
  while (taken.has(`${base}_${suffix}`)) suffix += 1;
  return `${base}_${suffix}`;
}

function contentBottom(doc: DiagramDocument): number {
  const boxes: { position: Vec2; height: number }[] = [
    ...doc.packages.map((p) => ({ position: p.visual.position, height: p.visual.size.height })),
    ...doc.nodes.map((n) => ({ position: n.visual.position, height: 200 })),
    ...doc.devices.map((d) => ({ position: d.visual.position, height: d.visual.size.height })),
    ...doc.files.map((f) => ({ position: f.visual.position, height: f.visual.size.height })),
    ...doc.annotations.map((a) => ({ position: a.visual.position, height: a.visual.size.height })),
  ];
  if (boxes.length === 0) return 0;
  return Math.max(...boxes.map((b) => b.position.y + b.height));
}

/**
 * Merges `incoming` into `base`. Every incoming id is remapped, so merging a
 * document into itself is a valid operation and duplicates nothing.
 */
export function mergeDocuments(
  base: DiagramDocument,
  incoming: DiagramDocument,
  options: MergeOptions,
): DiagramDocument {
  const { newId, gap = 80 } = options;
  const offsetY = Math.round(contentBottom(base) + gap);
  const shift = (p: Vec2): Vec2 => ({ x: Math.round(p.x), y: Math.round(p.y) + offsetY });

  const idMap = new Map<string, string>();
  const remap = (prefix: string) => (oldId: string) => {
    const fresh = newId(prefix);
    idMap.set(oldId, fresh);
    return fresh;
  };
  const mapped = (oldId: string | null): string | null =>
    oldId == null ? null : (idMap.get(oldId) ?? oldId);

  const packageNames = new Set(base.packages.map((p) => p.name));
  const packages = incoming.packages.map((p) => {
    const name = deduplicateName(p.name, packageNames);
    packageNames.add(name);
    return {
      ...p,
      id: remap("pkg")(p.id),
      name,
      visual: { ...p.visual, position: shift(p.visual.position) },
    };
  });

  const nodeNames = new Set(base.nodes.map((n) => n.nodeName));
  const nodes = incoming.nodes.map((n) => {
    const nodeName = deduplicateName(n.nodeName, nodeNames);
    nodeNames.add(nodeName);
    return {
      ...n,
      id: remap("node")(n.id),
      nodeName,
      visual: { ...n.visual, position: shift(n.visual.position) },
    };
  });
  for (const node of nodes) node.packageId = mapped(node.packageId);

  const endpoints = incoming.endpoints.map((e) => ({ ...e, id: remap("ep")(e.id) }));
  for (const endpoint of endpoints) endpoint.nodeId = mapped(endpoint.nodeId) as string;

  const devices = incoming.devices.map((d) => ({
    ...d,
    id: remap("dev")(d.id),
    visual: { ...d.visual, position: shift(d.visual.position) },
  }));
  const files = incoming.files.map((f) => ({
    ...f,
    id: remap("file")(f.id),
    visual: { ...f.visual, position: shift(f.visual.position) },
  }));
  const annotations = incoming.annotations.map((a) => ({
    ...a,
    id: remap("ann")(a.id),
    visual: { ...a.visual, position: shift(a.visual.position) },
  }));
  const customInterfaces = incoming.customInterfaces.map((ci) => ({
    ...ci,
    id: remap("ci")(ci.id),
  }));
  for (const ci of customInterfaces) ci.packageId = mapped(ci.packageId) as string;

  const connections = incoming.connections.map((c) => ({
    ...c,
    id: remap("conn")(c.id),
  }));
  for (const conn of connections) {
    conn.sourceElementId = mapped(conn.sourceElementId) as string;
    conn.targetElementId = mapped(conn.targetElementId) as string;
  }

  const edgeOverrides: EdgeOverrides = { ...base.edgeOverrides };
  for (const [key, visual] of Object.entries(incoming.edgeOverrides)) {
    const [source, target] = key.split("->");
    if (!source || !target) continue;
    const nextSource = idMap.get(source);
    const nextTarget = idMap.get(target);
    if (!nextSource || !nextTarget) continue;
    edgeOverrides[overrideKey(nextSource, nextTarget)] = visual;
  }

  return {
    ...base,
    packages: [...base.packages, ...packages],
    nodes: [...base.nodes, ...nodes],
    endpoints: [...base.endpoints, ...endpoints],
    devices: [...base.devices, ...devices],
    files: [...base.files, ...files],
    annotations: [...base.annotations, ...annotations],
    connections: [...base.connections, ...connections],
    customInterfaces: [...base.customInterfaces, ...customInterfaces],
    edgeOverrides,
    assets: { ...base.assets, ...incoming.assets },
  };
}

export const isValidRosToken = (token: string) => ROS_TOKEN.test(token);
