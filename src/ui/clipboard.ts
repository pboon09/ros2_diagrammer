import type { DiagramDocument, Vec2 } from "../model/types.js";
import { transaction, useDocumentStore } from "../store/documentStore.js";

const OFFSET = 24;

/**
 * "lidar" becomes "lidar (1)", then "lidar (2)". One rule everywhere, replacing
 * the model's _2/_3 convention for anything created inside the editor.
 */
/**
 * ROS names allow no spaces or parentheses, so a node or package counts up with
 * an underscore: lidar, lidar_1, lidar_2. Devices and files are free-text
 * labels, not ROS names, so they keep the readable " (1)" form.
 */
export function nextName(
  name: string,
  taken: ReadonlySet<string>,
  style: "ros" | "label" = "ros",
): string {
  if (!taken.has(name)) return name;
  const suffix = (index: number) => (style === "ros" ? `_${index}` : ` (${index})`);
  const base =
    style === "ros" ? name.replace(/_\d+$/, "") : name.replace(/ \(\d+\)$/, "");
  let index = 1;
  while (taken.has(`${base}${suffix(index)}`)) index += 1;
  return `${base}${suffix(index)}`;
}

interface Clip {
  packages: DiagramDocument["packages"];
  nodes: DiagramDocument["nodes"];
  endpoints: DiagramDocument["endpoints"];
  devices: DiagramDocument["devices"];
  files: DiagramDocument["files"];
  annotations: DiagramDocument["annotations"];
}

/** In-memory only: the system clipboard carries text and images, not diagram parts. */
let clip: Clip | null = null;

export const hasClipboard = () => clip !== null;

function collect(ids: string[]): Clip {
  const doc = useDocumentStore.getState().doc;
  const set = new Set(ids);
  const nodes = doc.nodes.filter((n) => set.has(n.id));
  const nodeIds = new Set(nodes.map((n) => n.id));
  return {
    packages: doc.packages.filter((p) => set.has(p.id)),
    nodes,
    endpoints: doc.endpoints.filter((e) => nodeIds.has(e.nodeId)),
    devices: doc.devices.filter((d) => set.has(d.id)),
    files: doc.files.filter((f) => set.has(f.id)),
    annotations: doc.annotations.filter((a) => set.has(a.id)),
  };
}

export function copyElements(ids: string[]) {
  if (ids.length) clip = collect(ids);
}

export function cutElements(ids: string[]) {
  if (!ids.length) return;
  clip = collect(ids);
  transaction(() => useDocumentStore.getState().deleteElements(ids));
}

/** Shared by paste, duplicate and alt-drag: fresh ids, offset, deduplicated names. */
function insert(source: Clip, offset: Vec2): string[] {
  const store = useDocumentStore.getState();
  const doc = store.doc;
  const packageNames = new Set(doc.packages.map((p) => p.name));
  const nodeNames = new Set(doc.nodes.map((n) => n.nodeName));
  const created: string[] = [];

  return transaction(() => {
    const packageIdMap = new Map<string, string>();
    for (const pkg of source.packages) {
      const { id: _id, ...rest } = pkg;
      const name = nextName(pkg.name, packageNames);
      packageNames.add(name);
      const newId = store.addPackage({ ...rest, name }, {
        x: pkg.visual.position.x + offset.x,
        y: pkg.visual.position.y + offset.y,
      });
      packageIdMap.set(pkg.id, newId);
      created.push(newId);
    }

    for (const node of source.nodes) {
      const { id: _id, ...rest } = node;
      const nodeName = nextName(node.nodeName, nodeNames);
      nodeNames.add(nodeName);
      const newId = store.addNode(
        {
          ...rest,
          nodeName,
          // A copied node keeps its package unless the package came along too.
          packageId: node.packageId
            ? (packageIdMap.get(node.packageId) ?? node.packageId)
            : null,
        },
        {
          x: node.visual.position.x + offset.x,
          y: node.visual.position.y + offset.y,
        },
      );
      created.push(newId);
      for (const endpoint of source.endpoints.filter((e) => e.nodeId === node.id)) {
        const { id: _e, nodeId: _n, role, ...rest2 } = endpoint;
        store.addEndpoint(newId, role, rest2);
      }
    }

    const deviceNames = new Set(doc.devices.map((d) => d.name));
    for (const device of source.devices) {
      const { id: _id, ...rest } = device;
      const name = nextName(device.name, deviceNames, "label");
      deviceNames.add(name);
      created.push(
        store.addDevice({ ...rest, name }, {
          x: device.visual.position.x + offset.x,
          y: device.visual.position.y + offset.y,
        }),
      );
    }
    const fileNames = new Set(doc.files.map((f) => f.name));
    for (const file of source.files) {
      const { id: _id, ...rest } = file;
      const name = nextName(file.name, fileNames, "label");
      fileNames.add(name);
      created.push(
        store.addFile({ ...rest, name }, {
          x: file.visual.position.x + offset.x,
          y: file.visual.position.y + offset.y,
        }),
      );
    }
    for (const annotation of source.annotations) {
      const { id: _id, ...rest } = annotation;
      created.push(
        store.addAnnotation(rest, {
          x: annotation.visual.position.x + offset.x,
          y: annotation.visual.position.y + offset.y,
        }),
      );
    }
    return created;
  });
}

export function pasteClipboard(at?: Vec2): string[] {
  if (!clip) return [];
  if (!at) return insert(clip, { x: OFFSET, y: OFFSET });
  // Paste at the cursor: shift the whole group so its top-left lands there.
  const all = [
    ...clip.packages,
    ...clip.nodes,
    ...clip.devices,
    ...clip.files,
    ...clip.annotations,
  ].map((e) => e.visual.position);
  if (all.length === 0) return [];
  const minX = Math.min(...all.map((p) => p.x));
  const minY = Math.min(...all.map((p) => p.y));
  return insert(clip, { x: at.x - minX, y: at.y - minY });
}

export function duplicateElements(ids: string[]): string[] {
  if (!ids.length) return [];
  return insert(collect(ids), { x: OFFSET, y: OFFSET });
}
