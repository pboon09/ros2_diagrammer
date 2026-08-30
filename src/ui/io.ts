import { toPng } from "html-to-image";
import { writeCanonical } from "../model/canonicalWriter.js";
import { readDocument } from "../model/schema.js";
import type { DiagramDocument } from "../model/types.js";
import { db } from "../store/db.js";
import { contentBounds } from "./svgExport.js";
import { resolveEndpointName } from "../model/resolve.js";
import type { Problem } from "../validate.js";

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

/**
 * A compact Markdown view for pasting into a chat: structure and types only,
 * no coordinates, colours or base64.
 */
export function documentToMarkdown(doc: DiagramDocument, problems: Problem[] = []): string {
  const lines: string[] = [`# ${doc.document.name}`, ""];
  const endpointsOf = (nodeId: string) => doc.endpoints.filter((e) => e.nodeId === nodeId);

  const writeNode = (node: DiagramDocument["nodes"][number], pkg: DiagramDocument["packages"][number] | null) => {
    lines.push(`### ${node.nodeName} (${node.executable})`);
    if (node.description.trim()) lines.push(node.description.trim());
    const rows = endpointsOf(node.id);
    if (rows.length === 0) {
      lines.push("_no endpoints_");
    } else {
      for (const endpoint of rows) {
        lines.push(
          `- ${endpoint.role} | ${resolveEndpointName(endpoint, node, pkg)} | ${endpoint.interface}`,
        );
      }
    }
    lines.push("");
  };

  for (const pkg of doc.packages) {
    lines.push(`## ${pkg.name}${pkg.namespace ? ` (${pkg.namespace})` : ""}`);
    if (pkg.description.trim()) lines.push(pkg.description.trim());
    lines.push("");
    for (const node of doc.nodes.filter((n) => n.packageId === pkg.id)) writeNode(node, pkg);
  }

  const loose = doc.nodes.filter((n) => n.packageId === null);
  if (loose.length) {
    lines.push("## (no package)", "");
    for (const node of loose) writeNode(node, null);
  }

  if (problems.length) {
    lines.push("## Problems", "");
    for (const problem of problems) lines.push(`- ${problem.message}`);
    lines.push("");
  }

  lines.push(
    "---",
    "Format: `##` package, `###` node, then one endpoint per line as `direction | topic | type`.",
  );
  return lines.join("\n");
}

export interface PngOptions {
  scale: number;
  transparent: boolean;
  backgroundColor: string;
  selectionOnly: boolean;
  includeGrid: boolean;
  padding: number;
}

/** What a JSON export will cost, so the size is known before the download. */
export async function summariseJsonExport(doc: DiagramDocument) {
  const elements =
    doc.packages.length +
    doc.nodes.length +
    doc.devices.length +
    doc.files.length +
    doc.annotations.length;
  const assetIds = new Set<string>();
  for (const device of doc.devices) if (device.imageAssetId) assetIds.add(device.imageAssetId);
  for (const a of doc.annotations) if (a.imageAssetId) assetIds.add(a.imageAssetId);
  let imageBytes = 0;
  for (const id of assetIds) {
    const stored = await db.assets.get(id);
    if (stored) imageBytes += stored.byteSize;
  }
  const withoutImages = writeCanonical({ ...doc, assets: {} }).length;
  return {
    elements,
    images: assetIds.size,
    // base64 costs about a third more than the raw bytes.
    bytesWithImages: withoutImages + Math.round(imageBytes * 1.37),
    bytesWithoutImages: withoutImages,
  };
}

export async function exportDocumentJsonWithoutImages(doc: DiagramDocument) {
  const safeName = doc.document.name.replace(/[^\w.-]+/g, "_") || "diagram";
  // imageAssetId references stay, so a teammate holding the images resolves them.
  downloadText(`${safeName}.rosdiag.json`, writeCanonical({ ...doc, assets: {} }));
}

const cssVar = (name: string) =>
  getComputedStyle(document.documentElement).getPropertyValue(name).trim();

/**
 * Exports the flow viewport. UI chrome (minimap, controls, handles, selection
 * rings, waypoint dots) is filtered out rather than hidden by CSS.
 */
export async function exportPng(
  options: PngOptions,
  doc?: DiagramDocument,
  selection: string[] = [],
): Promise<string> {
  const viewport = document.querySelector<HTMLElement>(".react-flow__viewport");
  if (!viewport) throw new Error("Canvas is not mounted.");

  const bounds = options.selectionOnly
    ? boundsOfSelection()
    : viewport.getBoundingClientRect();
  if (!bounds) throw new Error("Nothing is selected.");

  // Frame the same content rectangle the SVG uses, so both report one size.
  const content = doc
    ? contentBounds(doc, {
        padding: options.padding,
        selectionOnly: options.selectionOnly,
        selection,
      })
    : null;
  const framing = content
    ? {
        width: Math.round(content.width * options.scale),
        height: Math.round(content.height * options.scale),
        style: {
          transform: `scale(${options.scale}) translate(${-content.x}px, ${-content.y}px)`,
          transformOrigin: "top left",
        },
        pixelRatio: 1,
      }
    : { pixelRatio: options.scale };

  return toPng(viewport, {
    ...framing,
    ...(options.transparent
      ? {}
      : { backgroundColor: options.backgroundColor || cssVar("--bg-canvas") }),
    filter: (element) => {
      if (!(element instanceof HTMLElement)) return true;
      // Blanket opt-out for in-viewport affordances that are chrome, not content.
      if (element.dataset.exportIgnore !== undefined) return false;
      const className = element.className?.toString?.() ?? "";
      if (!options.includeGrid && className.includes("react-flow__background")) {
        return false;
      }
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
