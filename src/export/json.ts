import { writeCanonical } from "../model/canonicalWriter.js";
import { readDocument } from "../model/schema.js";
import type { DiagramDocument } from "../model/types.js";
import { db } from "../store/db.js";
import { downloadText } from "./download.js";

const blobToDataUrl = (blob: Blob) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });

export async function inlineAssets(
  doc: DiagramDocument,
): Promise<DiagramDocument> {
  const used = new Set<string>();
  for (const device of doc.devices)
    if (device.imageAssetId) used.add(device.imageAssetId);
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

export async function extractAssets(
  doc: DiagramDocument,
): Promise<DiagramDocument> {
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

export async function summariseJsonExport(doc: DiagramDocument) {
  const elements =
    doc.packages.length +
    doc.nodes.length +
    doc.devices.length +
    doc.files.length +
    doc.annotations.length;
  const assetIds = new Set<string>();
  for (const device of doc.devices)
    if (device.imageAssetId) assetIds.add(device.imageAssetId);
  for (const a of doc.annotations)
    if (a.imageAssetId) assetIds.add(a.imageAssetId);
  let imageBytes = 0;
  for (const id of assetIds) {
    const stored = await db.assets.get(id);
    if (stored) imageBytes += stored.byteSize;
  }
  const withoutImages = writeCanonical({ ...doc, assets: {} }).length;
  return {
    elements,
    images: assetIds.size,
    bytesWithImages: withoutImages + Math.round(imageBytes * 1.37),
  };
}
