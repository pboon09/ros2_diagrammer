import { toPng } from "html-to-image";
import { writeCanonical } from "../model/canonicalWriter.js";
import { readDocument } from "../model/schema.js";
import type { DiagramDocument } from "../model/types.js";
import { db } from "../store/db.js";
import { contentBounds } from "./svgExport.js";
import { resolveEndpointName } from "../model/resolve.js";
import { planWorkspace } from "../model/workspace.js";
import { buildZip } from "./zip.js";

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
  downloadUrl(filename, URL.createObjectURL(new Blob([text], { type: mime })), true);
}

/**
 * The anchor has to be in the document for Firefox to honour the click, and the
 * object URL has to outlive it, or the download aborts before it starts.
 */
function downloadUrl(filename: string, url: string, revoke = false) {
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.rel = "noopener";
  anchor.style.display = "none";
  document.body.appendChild(anchor);
  anchor.click();
  setTimeout(() => {
    anchor.remove();
    if (revoke) URL.revokeObjectURL(url);
  }, 1000);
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

const ROLE_LABEL: Record<string, string> = {
  publisher: "Publishes",
  subscriber: "Subscribes",
  serviceServer: "Services",
  serviceClient: "Services",
  actionServer: "Actions",
  actionClient: "Actions",
};

const ROLE_ORDER = [
  "publisher",
  "subscriber",
  "serviceServer",
  "serviceClient",
  "actionServer",
  "actionClient",
];

/**
 * Structure only, for pasting into a chat: package heading, node, its note, one
 * line per non-empty role, then the devices and files wired to that node. A
 * line with nothing to say is left out entirely.
 */
export function documentToMarkdown(doc: DiagramDocument): string {
  const lines: string[] = [];

  const describe = (id: string) => {
    const device = doc.devices.find((d) => d.id === id);
    if (device) return { name: device.name, type: device.category };
    const file = doc.files.find((f) => f.id === id);
    if (file) return { name: file.name, type: file.fileType };
    const node = doc.nodes.find((n) => n.id === id);
    return node ? { name: node.nodeName, type: "node" } : null;
  };

  /**
   * The wiring drawn on canvas, from this node's point of view: an arrow coming
   * in is ←, one going out is →, and heads at both ends — or a second arrow
   * pointing back — collapse into a single ↔ line. Each link is listed once
   * under this node; a device wired to two nodes appears under both, because
   * those are two different links.
   */
  const wiring = (nodeId: string) => {
    const byPartner = new Map<string, { toNode: boolean; fromNode: boolean }>();
    for (const connection of doc.connections) {
      const { sourceElementId: from, targetElementId: to, visual } = connection;
      const partner = from === nodeId ? to : to === nodeId ? from : null;
      if (!partner) continue;
      const bothHeads =
        (visual.arrowStartStyle ?? (visual.arrowStart ? "filled" : "none")) !== "none" &&
        (visual.arrowEndStyle ?? (visual.arrowEnd ? "filled" : "none")) !== "none";
      const entry = byPartner.get(partner) ?? { toNode: false, fromNode: false };
      if (from === nodeId) entry.fromNode = true;
      else entry.toNode = true;
      if (bothHeads) {
        entry.toNode = true;
        entry.fromNode = true;
      }
      byPartner.set(partner, entry);
    }

    const rows: string[] = [];
    for (const [partner, direction] of byPartner) {
      const described = describe(partner);
      if (!described) continue;
      const glyph =
        direction.toNode && direction.fromNode ? "↔" : direction.fromNode ? "→" : "←";
      rows.push(`${glyph} ${described.name} (${described.type})`);
    }
    return rows;
  };

  const writeNode = (
    node: DiagramDocument["nodes"][number],
    pkg: DiagramDocument["packages"][number] | null,
  ) => {
    lines.push(node.nodeName);
    if (node.description.trim()) lines.push(node.description.trim());

    const rows = doc.endpoints.filter((e) => e.nodeId === node.id);
    for (const role of ROLE_ORDER) {
      const inRole = rows.filter((e) => e.role === role);
      if (inRole.length === 0) continue;
      for (const endpoint of inRole) {
        lines.push(
          `${ROLE_LABEL[role]}: ${resolveEndpointName(endpoint, node, pkg)} (${endpoint.interface})`,
        );
      }
    }

    for (const row of wiring(node.id)) lines.push(row);
    lines.push("");
  };

  for (const pkg of doc.packages) {
    const members = doc.nodes.filter((n) => n.packageId === pkg.id);
    if (members.length === 0) continue;
    lines.push(pkg.name, "");
    for (const node of members) writeNode(node, pkg);
  }

  const loose = doc.nodes.filter((n) => n.packageId === null);
  if (loose.length) {
    lines.push("No package", "");
    for (const node of loose) writeNode(node, null);
  }

  return lines.join("\n").replace(/\n{3,}/g, "\n\n").trimEnd() + "\n";
}

export function exportDocumentMarkdown(doc: DiagramDocument) {
  const safeName = doc.document.name.replace(/[^\w.-]+/g, "_") || "diagram";
  downloadText(`${safeName}.md`, documentToMarkdown(doc), "text/markdown");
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
  };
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
  downloadUrl(filename, dataUrl);
}

export function exportWorkspaceZip(doc: DiagramDocument, workspaceName: string) {
  const plan = planWorkspace(doc, workspaceName);
  const blob = buildZip(plan.files);
  downloadUrl(`${workspaceName}.zip`, URL.createObjectURL(blob), true);
}
