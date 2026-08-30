import type { Size, Vec2 } from "../model/types.js";
import { putAsset } from "../store/db.js";
import { useDocumentStore } from "../store/documentStore.js";
import { nextName } from "./clipboard.js";
import type { Tool } from "./uiStore.js";

/** Below this a drag reads as a click, so the default size wins. */
const MIN_DRAW = 12;

/**
 * A partial `visual` replaces the store's default wholesale, so a drawn size
 * has to carry every other field with it. These mirror documentStore's literals.
 */
const deviceDefaults = {
  position: { x: 0, y: 0 },
  size: { width: 140, height: 140 },
  showLabel: true,
  labelPosition: "below" as const,
  frameStyle: "solid" as const,
};
const fileDefaults = {
  position: { x: 0, y: 0 },
  size: { width: 180, height: 72 },
  color: "#C0392B",
  borderStyle: "dashed" as const,
};
const textDefaults = {
  position: { x: 0, y: 0 },
  size: { width: 220, height: 32 },
  fontSize: 14,
  fontWeight: 600,
  color: "#58606C",
  align: "left" as const,
  fill: "transparent",
  borderColor: "#AAB2BE",
  borderStyle: "none" as const,
  borderRadius: 6,
  rotation: 0,
  zIndex: 0,
};

/** The frame preset enumerates every visual field, so it may pass a whole visual. */
const framePreset = {
  kind: "frame" as const,
  text: "",
  visual: {
    position: { x: 0, y: 0 },
    size: { width: 320, height: 200 },
    fontSize: 14,
    fontWeight: 600,
    color: "#58606C",
    align: "left" as const,
    fill: "transparent",
    borderColor: "#AAB2BE",
    borderStyle: "dashed" as const,
    borderRadius: 6,
    rotation: 0,
    zIndex: -1,
  },
};

const snap = (position: Vec2): Vec2 => {
  const { snapToGrid, gridSize } = useDocumentStore.getState().doc.settings;
  if (!snapToGrid || gridSize <= 0) {
    return { x: Math.round(position.x), y: Math.round(position.y) };
  }
  return {
    x: Math.round(position.x / gridSize) * gridSize,
    y: Math.round(position.y / gridSize) * gridSize,
  };
};

/**
 * Drag-out placement: the release size wins, a plain click keeps the default.
 * Node and package have no drawn size, so they ignore it.
 */
export function placeAt(tool: Tool, position: Vec2, size?: Size): string {
  const store = useDocumentStore.getState();
  const at = snap(position);
  const drawn = size && size.width >= MIN_DRAW && size.height >= MIN_DRAW ? size : null;
  switch (tool) {
    case "node":
      return store.addNode(
        { nodeName: nextName("new_node", new Set(store.doc.nodes.map((n) => n.nodeName))) },
        at,
      );
    case "device":
      return store.addDevice(
        drawn
          ? {
              name: nextName("New device", new Set(store.doc.devices.map((d) => d.name)), "label"),
              visual: { ...deviceDefaults, size: drawn },
            }
          : { name: nextName("New device", new Set(store.doc.devices.map((d) => d.name)), "label") },
        at,
      );
    case "file":
      return store.addFile(
        drawn
          ? {
              name: nextName("config.yaml", new Set(store.doc.files.map((f) => f.name)), "label"),
              visual: { ...fileDefaults, size: drawn },
            }
          : { name: nextName("config.yaml", new Set(store.doc.files.map((f) => f.name)), "label") },
        at,
      );
    case "text":
      return store.addAnnotation(
        drawn ? { visual: { ...textDefaults, size: drawn } } : undefined,
        at,
      );
    case "image":
      return store.addAnnotation(
        drawn
          ? { kind: "image", text: "image", visual: { ...textDefaults, size: drawn } }
          : { kind: "image", text: "image" },
        at,
      );
    case "frame":
      return store.addAnnotation(
        drawn
          ? { ...framePreset, visual: { ...framePreset.visual, size: drawn } }
          : framePreset,
        at,
      );
  }
}

/** The only path from an image file to the document — used by paste and by drop. */
export async function ingestImage(file: File | Blob, position: Vec2): Promise<string> {
  const name = file instanceof File ? file.name : "pasted image";
  const assetId = await putAsset(file, name);
  return useDocumentStore
    .getState()
    .addAnnotation({ kind: "image", imageAssetId: assetId, text: name }, snap(position));
}
