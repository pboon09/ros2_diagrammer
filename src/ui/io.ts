import { toPng } from "html-to-image";
import { writeCanonical } from "../model/canonicalWriter.js";
import { readDocument } from "../model/schema.js";
import type { DiagramDocument } from "../model/types.js";
import { db } from "../store/db.js";

const blobToDataUrl = (blob: Blob) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });

/** Assets live as Blobs in Dexie; base64 inlining happens only here. */
export async function inlineAssets(doc: DiagramDocument): Promise<DiagramDocument> {
  const used = new Set<string>();
  for (const device of doc.devices) if (device.imageAssetId) used.add(device.imageAssetId);
  for (const annotation of doc.annotations) {
    if (annotation.imageAssetId) used.add(annotation.imageAssetId);
  }
  const assets: DiagramDocument["assets"] = {};
  for (const assetId of used) {
    const stored = await db.assets.get(assetId);
    if (!stored) continue;
    assets[assetId] = {
      mimeType: stored.mimeType,
      dataUrl: await blobToDataUrl(stored.blob),
      fileName: stored.fileName,
      byteSize: stored.byteSize,
    };
  }
  return { ...doc, assets };
}

/** Reverses inlineAssets: base64 goes back to Blobs so the store stays small. */
export async function extractAssets(doc: DiagramDocument): Promise<DiagramDocument> {
  for (const [assetId, asset] of Object.entries(doc.assets)) {
    const response = await fetch(asset.dataUrl);
    const blob = await response.blob();
    await db.assets.put({
      assetId,
      blob,
      mimeType: asset.mimeType,
      fileName: asset.fileName,
      byteSize: asset.byteSize,
    });
  }
  return { ...doc, assets: {} };
}

export function downloadText(filename: string, text: string, mime = "application/json") {
  const url = URL.createObjectURL(new Blob([text], { type: mime }));
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}

export async function exportDocumentJson(doc: DiagramDocument) {
  const inlined = await inlineAssets(doc);
  const safeName = doc.document.name.replace(/[^\w.-]+/g, "_") || "diagram";
  downloadText(`${safeName}.rosdiag.json`, writeCanonical(inlined));
}

export async function importDocumentJson(text: string) {
  const result = readDocument(text);
  if (!result.ok) return result;
  const document = await extractAssets(result.document);
  return { ok: true as const, document };
}

export interface PngOptions {
  scale: 1 | 2 | 3 | 4;
  transparent: boolean;
  backgroundColor: string;
  selectionOnly: boolean;
}

const cssVar = (name: string) =>
  getComputedStyle(document.documentElement).getPropertyValue(name).trim();

/**
 * Exports the flow viewport. UI chrome (minimap, controls, handles, selection
 * rings, waypoint dots) is filtered out rather than hidden by CSS.
 */
export async function exportPng(options: PngOptions): Promise<string> {
  const viewport = document.querySelector<HTMLElement>(".react-flow__viewport");
  if (!viewport) throw new Error("Canvas is not mounted.");

  const bounds = options.selectionOnly
    ? boundsOfSelection()
    : viewport.getBoundingClientRect();
  if (!bounds) throw new Error("Nothing is selected.");

  return toPng(viewport, {
    pixelRatio: options.scale,
    ...(options.transparent
      ? {}
      : { backgroundColor: options.backgroundColor || cssVar("--bg-canvas") }),
    filter: (element) => {
      if (!(element instanceof HTMLElement)) return true;
      const className = element.className?.toString?.() ?? "";
      return !(
        className.includes("react-flow__minimap") ||
        className.includes("react-flow__controls") ||
        className.includes("react-flow__handle") ||
        className.includes("react-flow__resize-control")
      );
    },
  });
}

function boundsOfSelection(): DOMRect | null {
  const selected = document.querySelectorAll<HTMLElement>(".react-flow__node.selected");
  if (selected.length === 0) return null;
  let left = Infinity;
  let top = Infinity;
  let right = -Infinity;
  let bottom = -Infinity;
  for (const element of Array.from(selected)) {
    const rect = element.getBoundingClientRect();
    left = Math.min(left, rect.left);
    top = Math.min(top, rect.top);
    right = Math.max(right, rect.right);
    bottom = Math.max(bottom, rect.bottom);
  }
  return new DOMRect(left, top, right - left, bottom - top);
}

export function downloadDataUrl(filename: string, dataUrl: string) {
  const anchor = document.createElement("a");
  anchor.href = dataUrl;
  anchor.download = filename;
  anchor.click();
}
