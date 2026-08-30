import type { DiagramDocument, Settings } from "../model/types.js";

export const APP_VERSION = "0.1.0";

export const defaultSettings = (): Settings => ({
  theme: "system",
  topicNameDisplay: "resolved",
  showInterfacePackagePrefix: true,
  autoConnectRequiresTypeMatch: false,
  defaultEdgeShape: "smoothstep",
  snapToGrid: true,
  gridSize: 16,
  enabledInterfacePackages: [],
  validationsEnabled: {
    V01: true,
    V07: true,
    V08: true,
    V09: true,
    V12: true,
    V16: true,
    V17: true,
  },
});

let sequence = 0;
export const makeId = (prefix: string) =>
  `${prefix}_${Date.now().toString(36)}${(sequence++).toString(36)}`;

export function emptyDocument(name = "Untitled diagram"): DiagramDocument {
  const now = new Date().toISOString();
  return {
    formatVersion: 1,
    document: {
      id: makeId("doc"),
      name,
      description: "",
      rosDistro: "jazzy",
      createdAt: now,
      updatedAt: now,
      appVersion: APP_VERSION,
    },
    settings: defaultSettings(),
    packages: [],
    nodes: [],
    endpoints: [],
    devices: [],
    files: [],
    annotations: [],
    connections: [],
    customInterfaces: [],
    assets: {},
  };
}

/** New elements cascade instead of stacking on one point. */
export const cascade = (count: number, base: { x: number; y: number }) => ({
  x: base.x + (count % 4) * 340,
  y: base.y + Math.floor(count / 4) * 260,
});

export const isEmptyDocument = (doc: DiagramDocument) => visibleElementCount(doc) === 0;

/**
 * What an export would actually contain. Hiding everything leaves nothing to
 * write, so the check is on visible elements rather than on element count.
 */
export const visibleElementCount = (
  doc: DiagramDocument,
  hiddenIds: ReadonlySet<string> = new Set(),
  only: readonly string[] | null = null,
) => {
  const counts = (items: { id: string }[]) =>
    items.filter(
      (item) => !hiddenIds.has(item.id) && (!only || only.includes(item.id)),
    ).length;
  return (
    counts(doc.packages) +
    counts(doc.nodes) +
    counts(doc.devices) +
    counts(doc.files) +
    counts(doc.annotations)
  );
};
