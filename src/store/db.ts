import Dexie, { type EntityTable } from "dexie";
import type { DiagramDocument } from "../model/types.js";
import type { InterfaceKind } from "../model/endpointKind.js";

export interface StoredDocument {
  id: string;
  document: DiagramDocument;
  savedAt: number;
}

export interface StoredAsset {
  assetId: string;
  blob: Blob;
  mimeType: string;
  fileName: string;
  byteSize: number;
}

export interface StoredLocalInterface {
  key: string;
  package: string;
  kind: InterfaceKind;
  name: string;
  definition: string;
  sourceLabel: string;
}

export interface HistoryEntry {
  id?: number;
  savedAt: number;
  json: string;
}

class DiagrammerDatabase extends Dexie {
  documents!: EntityTable<StoredDocument, "id">;
  assets!: EntityTable<StoredAsset, "assetId">;
  localInterfaces!: EntityTable<StoredLocalInterface, "key">;
  history!: EntityTable<HistoryEntry, "id">;

  constructor() {
    super("ros2-diagrammer");
    this.version(1).stores({
      documents: "id",
      assets: "assetId",
      localInterfaces: "key, package",
      history: "++id, savedAt",
    });
  }
}

export const db = new DiagrammerDatabase();
export const CURRENT_DOCUMENT_ID = "current";
const VERSION_LIMIT = 30;

export async function sha256Hex(bytes: ArrayBuffer): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export async function putAsset(file: File | Blob, fileName: string): Promise<string> {
  const bytes = await file.arrayBuffer();
  const assetId = await sha256Hex(bytes);
  await db.assets.put({
    assetId,
    blob: file,
    mimeType: file.type || "image/png",
    fileName,
    byteSize: bytes.byteLength,
  });
  return assetId;
}

export async function pushHistory(json: string) {
  const latest = await db.history.orderBy("savedAt").last();
  if (latest?.json === json) return;
  await db.history.add({ savedAt: Date.now(), json });
  const all = await db.history.orderBy("savedAt").toArray();
  const excess = all.slice(0, Math.max(0, all.length - VERSION_LIMIT));
  if (excess.length) {
    await db.history.bulkDelete(excess.map((entry) => entry.id!).filter(Boolean));
  }
}
