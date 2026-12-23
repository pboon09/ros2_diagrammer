import { writeCanonical } from "../../model/canonicalWriter.js";
import { readDocument } from "../../model/schema.js";
import type { DiagramDocument } from "../../model/types.js";
import { CURRENT_DOCUMENT_ID, db, pushHistory, type HistoryEntry } from "../db.js";
import { emptyDocument, isEmptyDocument } from "../emptyDocument.js";
import { withNodesInPackages } from "./packageMembership.js";
import type { StoreApi } from "zustand";
import type { TemporalState } from "zundo";
import type { Store } from "./types.js";

type DocumentStore = StoreApi<Store> & { temporal: StoreApi<TemporalState<Partial<Store>>> };

export interface SavedVersion {
  id: number;
  savedAt: number;
  name: string;
  nodes: number;
  packages: number;
  readable: boolean;
  json: string;
}

const SNAPSHOT_EVERY_MS = 3 * 60_000;
const AUTOSAVE_DELAY_MS = 800;
const SALVAGE_ROUNDS = 50;
export const UNDO_LIMIT = 120;
const CONFLICT_MESSAGE =
  "This diagram was changed in another tab or window. Choose which version to keep.";

function parseStored(value: unknown): DiagramDocument | null {
  try {
    const checked = readDocument(typeof value === "string" ? value : JSON.stringify(value));
    return checked.ok ? withNodesInPackages(checked.document) : null;
  } catch {
    return null;
  }
}

function salvage(value: unknown): { doc: DiagramDocument; dropped: number } | null {
  let raw: Record<string, unknown>;
  try {
    raw = JSON.parse(typeof value === "string" ? value : JSON.stringify(value)) as Record<string, unknown>;
  } catch {
    return null;
  }
  let dropped = 0;
  for (let round = 0; round < SALVAGE_ROUNDS; round += 1) {
    const checked = readDocument(JSON.stringify(raw));
    if (checked.ok) {
      const doc = checked.document;
      const nodeIds = new Set(doc.nodes.map((n) => n.id));
      const endpoints = doc.endpoints.filter((e) => nodeIds.has(e.nodeId));
      dropped += doc.endpoints.length - endpoints.length;
      return { doc: withNodesInPackages({ ...doc, endpoints }), dropped };
    }
    const bad = new Map<string, Set<number>>();
    for (const error of checked.errors) {
      const [list, index] = error.path.split(".");
      const at = Number(index);
      if (!list || !Number.isInteger(at) || !Array.isArray(raw[list])) continue;
      bad.set(list, (bad.get(list) ?? new Set()).add(at));
    }
    if (bad.size === 0) return null;
    for (const [list, indexes] of bad) {
      raw[list] = (raw[list] as unknown[]).filter((_, i) => !indexes.has(i));
      dropped += indexes.size;
    }
  }
  return null;
}

export function createPersistence(store: DocumentStore) {
  function transaction<T>(run: () => T): T {
    const temporalStore = store.temporal;
    const before = store.getState().doc;
    temporalStore.getState().pause();
    try {
      return run();
    } finally {
      temporalStore.getState().resume();
      const after = store.getState().doc;
      if (after !== before) {
        const { pastStates } = temporalStore.getState();
        temporalStore.setState({
          pastStates: [...pastStates, { doc: before }].slice(-UNDO_LIMIT),
          futureStates: [],
        });
      }
    }
  }

  let restored = false;
  let halted = false;
  let dirty = false;
  let applying = false;
  let base = 0;
  let lastSnapshot = 0;
  let saveTimer: ReturnType<typeof setTimeout> | undefined;
  let queue: Promise<void> = Promise.resolve();
  const tabId = Math.random().toString(36).slice(2);
  const channel = typeof BroadcastChannel === "undefined" ? null : new BroadcastChannel("ros2-diagrammer-save");

  const setSaveState = (...args: Parameters<Store["setSaveState"]>) => store.getState().setSaveState(...args);

  function apply(doc: DiagramDocument, restoredFlag: boolean) {
    const history = store.temporal.getState();
    applying = true;
    history.pause();
    store.setState({ doc, selection: [], restoredFromBrowser: restoredFlag });
    history.resume();
    history.clear();
    applying = false;
    dirty = false;
  }

  async function snapshot(doc: DiagramDocument) {
    if (isEmptyDocument(doc)) return;
    try {
      await pushHistory(writeCanonical(doc));
      lastSnapshot = Date.now();
    } catch {
      return;
    }
  }

  async function write(force: boolean) {
    if (!restored || halted) return;
    if (!dirty && !force) return;
    const doc = store.getState().doc;
    setSaveState("saving");
    try {
      const outcome = await db.transaction("rw", db.documents, async () => {
        const stored = await db.documents.get(CURRENT_DOCUMENT_ID);
        if (!force && stored && stored.savedAt > base) return null;
        const savedAt = Math.max(Date.now(), (stored?.savedAt ?? 0) + 1);
        await db.documents.put({ id: CURRENT_DOCUMENT_ID, document: doc, savedAt });
        return savedAt;
      });
      if (outcome === null) {
        setSaveState("conflict", CONFLICT_MESSAGE);
        return;
      }
      base = outcome;
      if (store.getState().doc === doc) dirty = false;
      channel?.postMessage({ from: tabId, savedAt: outcome });
      if (Date.now() - lastSnapshot > SNAPSHOT_EVERY_MS) await snapshot(doc);
      setSaveState("saved");
    } catch (error) {
      const message = (error as Error).message ?? String(error);
      setSaveState(
        "failed",
        message.toLowerCase().includes("quota")
          ? "Browser storage is full. Remove large images, then download a .json copy."
          : `Could not save in this browser (${message}). Download a .json copy to keep your work.`,
      );
    }
  }

  function saveNow(force = false) {
    if (saveTimer) clearTimeout(saveTimer);
    queue = queue.then(() => write(force));
    return queue;
  }

  async function checkForNewer() {
    if (!restored) return;
    let stored;
    try {
      stored = await db.documents.get(CURRENT_DOCUMENT_ID);
    } catch {
      return;
    }
    if (!stored || stored.savedAt <= base) return;
    if (dirty) {
      setSaveState("conflict", CONFLICT_MESSAGE);
      return;
    }
    const doc = parseStored(stored.document);
    if (!doc || dirty) return;
    apply(doc, store.getState().restoredFromBrowser);
    base = stored.savedAt;
    setSaveState("saved");
  }

  async function loadStoredVersion() {
    const stored = await db.documents.get(CURRENT_DOCUMENT_ID);
    await snapshot(store.getState().doc);
    const doc = stored ? parseStored(stored.document) : null;
    if (stored && doc) {
      apply(doc, true);
      base = stored.savedAt;
    }
    setSaveState("saved");
  }

  async function keepThisVersion() {
    const stored = await db.documents.get(CURRENT_DOCUMENT_ID).catch(() => undefined);
    const other = stored ? parseStored(stored.document) : null;
    if (other) await snapshot(other);
    await saveNow(true);
  }

  function startAutosave() {
    const unsubscribe = store.subscribe((state, previous) => {
      if (state.doc === previous.doc || applying) return;
      if (restored && previous.doc.document.id !== state.doc.document.id) void snapshot(previous.doc);
      dirty = true;
      if (!restored) return;
      if (saveTimer) clearTimeout(saveTimer);
      saveTimer = setTimeout(() => void saveNow(), AUTOSAVE_DELAY_MS);
    });

    const onVisibility = () => {
      if (document.visibilityState === "hidden") void saveNow();
      else void checkForNewer();
    };
    const onPageHide = () => void saveNow();
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      if (!restored || !dirty) return;
      void saveNow();
      event.preventDefault();
    };
    const onMessage = (event: MessageEvent<{ from: string; wiped?: boolean }>) => {
      if (event.data?.from === tabId) return;
      if (event.data?.wiped) {
        halted = true;
        window.location.reload();
        return;
      }
      void checkForNewer();
    };
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pagehide", onPageHide);
    window.addEventListener("beforeunload", onBeforeUnload);
    channel?.addEventListener("message", onMessage);

    return () => {
      unsubscribe();
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pagehide", onPageHide);
      window.removeEventListener("beforeunload", onBeforeUnload);
      channel?.removeEventListener("message", onMessage);
    };
  }

  async function restoreDocument() {
    if (restored && dirty) await saveNow();
    let stored;
    try {
      stored = await db.documents.get(CURRENT_DOCUMENT_ID);
    } catch (error) {
      restored = true;
      setSaveState(
        "failed",
        `This browser is blocking storage (${(error as Error).message}), so nothing will be saved. Download a .json copy to keep your work.`,
      );
      return false;
    }
    if (!stored) {
      restored = true;
      base = 0;
      if (dirty) void saveNow();
      return false;
    }
    const doc = parseStored(stored.document);
    const rescued = doc ? null : salvage(stored.document);
    if (rescued) {
      await pushHistory(JSON.stringify(stored.document)).catch(() => undefined);
      apply(rescued.doc, true);
      base = stored.savedAt;
      restored = true;
      setSaveState(
        "recovered",
        `Your last save was partly damaged, possibly from an older version of the app. ${rescued.dropped} damaged item${rescued.dropped === 1 ? " was" : "s were"} left out. The original is kept under Earlier versions.`,
      );
      return true;
    }
    if (!doc) {
      await pushHistory(JSON.stringify(stored.document)).catch(() => undefined);
      apply(emptyDocument(), false);
      base = stored.savedAt;
      restored = true;
      setSaveState(
        "recovered",
        "The last save could not be opened. It may come from an older version of the app. A copy is kept under Earlier versions, where you can download it.",
      );
      return false;
    }
    apply(doc, true);
    base = stored.savedAt;
    restored = true;
    lastSnapshot = 0;
    setSaveState("saved");
    return true;
  }

  async function listVersions(): Promise<SavedVersion[]> {
    const entries: HistoryEntry[] = await db.history.orderBy("savedAt").reverse().toArray();
    return entries.map((entry) => {
      const doc = parseStored(entry.json);
      return {
        id: entry.id ?? 0,
        savedAt: entry.savedAt,
        json: entry.json,
        readable: doc !== null,
        name: doc?.document.name ?? "Unreadable save",
        nodes: doc?.nodes.length ?? 0,
        packages: doc?.packages.length ?? 0,
      };
    });
  }

  async function restoreVersion(version: SavedVersion) {
    const doc = parseStored(version.json);
    if (!doc) return false;
    await snapshot(store.getState().doc);
    transaction(() => store.getState().replaceDocument(doc));
    await saveNow(true);
    return true;
  }

  async function readStoredRaw() {
    const stored = await db.documents.get(CURRENT_DOCUMENT_ID);
    return stored ? JSON.stringify(stored.document, null, 2) : null;
  }

  async function deleteAllData() {
    halted = true;
    if (saveTimer) clearTimeout(saveTimer);
    channel?.postMessage({ from: tabId, wiped: true });
    db.close();
    await db.delete();
    for (const key of Object.keys(localStorage)) {
      if (key.startsWith("ros2diagrammer.") && key !== "ros2diagrammer.tour") localStorage.removeItem(key);
    }
  }

  async function setAsideStoredDocument() {
    const stored = await db.documents.get(CURRENT_DOCUMENT_ID);
    if (!stored) return;
    await pushHistory(JSON.stringify(stored.document));
    await db.documents.delete(CURRENT_DOCUMENT_ID);
  }

  return {
    transaction,
    saveNow: () => saveNow(),
    startAutosave,
    restoreDocument,
    loadStoredVersion,
    keepThisVersion,
    listVersions,
    restoreVersion,
    readStoredRaw,
    setAsideStoredDocument,
    deleteAllData,
    haltSaving: () => {
      halted = true;
      if (saveTimer) clearTimeout(saveTimer);
    },
  };
}
