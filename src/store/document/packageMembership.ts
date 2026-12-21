import type { DiagramDocument, Package, Vec2 } from "../../model/types.js";
import { makeId } from "../emptyDocument.js";

export const DEFAULT_PACKAGE_NAME = "my_package";

export function newPackage(partial: Partial<Package>, position: Vec2): Package {
  return {
    id: makeId("pkg"),
    name: "new_package",
    kind: "pkg",
    description: "",
    namespace: "",
    buildType: "ament_cmake",
    maintainer: { name: "", email: "" },
    license: "Apache-2.0",
    version: "0.0.0",
    visual: {
      showFrame: true,
      position,
      size: { width: 520, height: 340 },
      color: "#FD5E02",
    },
    ...partial,
  };
}

export function uniquePackageName(doc: DiagramDocument, base = DEFAULT_PACKAGE_NAME): string {
  const taken = new Set(doc.packages.map((p) => p.name));
  if (!taken.has(base)) return base;
  for (let n = 2; ; n += 1) if (!taken.has(`${base}_${n}`)) return `${base}_${n}`;
}

function distanceToBox(p: Vec2, box: { x: number; y: number; w: number; h: number }) {
  const dx = Math.max(box.x - p.x, 0, p.x - (box.x + box.w));
  const dy = Math.max(box.y - p.y, 0, p.y - (box.y + box.h));
  return Math.hypot(dx, dy);
}

export function choosePackage(doc: DiagramDocument, selection: string[], position?: Vec2): string | null {
  const packages = doc.packages.filter((p) => p.kind === "pkg");
  if (packages.length === 0) return null;
  const ids = new Set(packages.map((p) => p.id));
  for (const id of selection) if (ids.has(id)) return id;
  for (const id of selection) {
    const node = doc.nodes.find((n) => n.id === id);
    if (node?.packageId && ids.has(node.packageId)) return node.packageId;
  }
  if (position) {
    let best: string | null = null;
    let bestDistance = Infinity;
    for (const pkg of packages) {
      for (const node of doc.nodes) {
        if (node.packageId !== pkg.id) continue;
        const rows = doc.endpoints.filter((e) => e.nodeId === node.id).length;
        const d = distanceToBox(position, {
          x: node.visual.position.x,
          y: node.visual.position.y,
          w: node.visual.width,
          h: 64 + rows * 26,
        });
        if (d < bestDistance) {
          bestDistance = d;
          best = pkg.id;
        }
      }
    }
    if (best) return best;
  }
  return packages[packages.length - 1]!.id;
}

export function withNodesInPackages(doc: DiagramDocument): DiagramDocument {
  const ids = new Set(doc.packages.filter((p) => p.kind === "pkg").map((p) => p.id));
  const loose = doc.nodes.filter((n) => !n.packageId || !ids.has(n.packageId));
  if (loose.length === 0) return doc;
  const only = ids.size === 1 ? [...ids][0]! : null;
  const target =
    only ??
    newPackage(
      { name: uniquePackageName(doc) },
      { x: Math.min(...loose.map((n) => n.visual.position.x)), y: Math.min(...loose.map((n) => n.visual.position.y)) },
    );
  const targetId = typeof target === "string" ? target : target.id;
  const looseIds = new Set(loose.map((n) => n.id));
  return {
    ...doc,
    packages: typeof target === "string" ? doc.packages : [...doc.packages, target],
    nodes: doc.nodes.map((n) => (looseIds.has(n.id) ? { ...n, packageId: targetId } : n)),
  };
}
