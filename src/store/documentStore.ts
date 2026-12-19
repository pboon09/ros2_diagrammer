import { create } from "zustand";
import { temporal } from "zundo";
import { writeCanonical } from "../model/canonicalWriter.js";
import { mergeDocuments } from "../model/mergeImport.js";
import type {
  Annotation,
  DiagramDocument,
  DiagramFile,
  Device,
  EdgeVisual,
  Endpoint,
  EndpointRole,
  Package,
  RosNode,
  Vec2,
} from "../model/types.js";
import { overrideKey } from "../model/types.js";
import {
  DEFAULT_INTERFACE,
  KIND_OF_ROLE,
  kindOfInterface,
  roleForInterface,
} from "../model/endpointKind.js";
import { CURRENT_DOCUMENT_ID, db, pushHistory } from "./db.js";
import {
  APP_VERSION,
  cascade,
  emptyDocument,
  isEmptyDocument,
  makeId,
} from "./emptyDocument.js";

export type SaveState = "idle" | "saving" | "saved" | "failed";

export interface UiState {
  selection: string[];
  saveState: SaveState;
  saveError: string | null;
  restoredFromBrowser: boolean;
}

interface DocumentActions {
  replaceDocument: (doc: DiagramDocument) => void;
  mergeDocument: (doc: DiagramDocument, namespacePrefix: string | null) => void;
  addPackage: (partial?: Partial<Package>, position?: Vec2) => string;
  addNode: (partial?: Partial<RosNode>, position?: Vec2) => string;
  addEndpoint: (nodeId: string, role: EndpointRole, partial?: Partial<Endpoint>) => string;
  addDevice: (partial?: Partial<Device>, position?: Vec2) => string;
  addFile: (partial?: Partial<DiagramFile>, position?: Vec2) => string;
  addAnnotation: (partial?: Partial<Annotation>, position?: Vec2) => string;
  updatePackage: (id: string, patch: Partial<Package>) => void;
  updateNode: (id: string, patch: Partial<RosNode>) => void;
  updateEndpoint: (id: string, patch: Partial<Endpoint>) => void;
  updateDevice: (id: string, patch: Partial<Device>) => void;
  updateFile: (id: string, patch: Partial<DiagramFile>) => void;
  updateAnnotation: (id: string, patch: Partial<Annotation>) => void;
  moveElement: (id: string, position: Vec2) => void;
  moveElements: (moves: { id: string; position: Vec2 }[]) => void;
  reorderEndpoint: (endpointId: string, targetIndexInRun: number) => void;
  setEndpointRole: (endpointId: string, role: EndpointRole) => void;
  deleteElements: (ids: string[]) => void;
  /** Returns the new connection id, so a caller can select or edit it at once. */
  addConnection: (
    sourceId: string,
    targetId: string,
    patch?: Partial<DiagramDocument["connections"][number]>,
  ) => string;
  deleteConnections: (ids: string[]) => void;
  addManualConnection: (sourceId: string, targetId: string, label: string) => void;
  updateConnection: (id: string, patch: Partial<DiagramDocument["connections"][number]>) => void;
  updateSettings: (patch: Partial<DiagramDocument["settings"]>) => void;
  setDocumentMeta: (patch: Partial<DiagramDocument["document"]>) => void;
  setSelection: (ids: string[]) => void;
  setSaveState: (state: SaveState, error?: string | null) => void;
  newDocument: () => void;
}

export type Store = { doc: DiagramDocument } & UiState & DocumentActions;

/** The tracked slice. Viewport and selection stay out, so Ctrl+Z never looks broken. */
const trackedKeys = ["doc"] as const;

const touch = (doc: DiagramDocument): DiagramDocument => ({
  ...doc,
  document: { ...doc.document, updatedAt: new Date().toISOString(), appVersion: APP_VERSION },
});

const round = (p: Vec2): Vec2 => ({ x: Math.round(p.x), y: Math.round(p.y) });

const patchVisual = <T extends { visual: { position: Vec2; end?: Vec2 } }>(
  item: T,
  position: Vec2,
): T => {
  const next = round(position);
  // A free arrow's loose end is absolute, so dragging the body carries it along
  // instead of stretching the arrow.
  const end = item.visual.end
    ? {
        x: item.visual.end.x + (next.x - item.visual.position.x),
        y: item.visual.end.y + (next.y - item.visual.position.y),
      }
    : undefined;
  return {
    ...item,
    visual: { ...item.visual, position: next, ...(end ? { end } : {}) },
  };
};

export const useDocumentStore = create<Store>()(
  temporal(
    (set, get) => ({
      doc: emptyDocument(),
      selection: [],
      saveState: "idle",
      saveError: null,
      restoredFromBrowser: false,

      replaceDocument: (doc) => set({ doc, selection: [] }),

      mergeDocument: (incoming, namespacePrefix) => {
        const prepared = namespacePrefix
          ? {
              ...incoming,
              packages: incoming.packages.map((p) => ({
                ...p,
                namespace: `${namespacePrefix}${p.namespace}`,
              })),
              nodes: incoming.nodes.map((n) => ({
                ...n,
                namespaceOverride:
                  n.namespaceOverride == null
                    ? null
                    : `${namespacePrefix}${n.namespaceOverride}`,
              })),
            }
          : incoming;
        set({ doc: touch(mergeDocuments(get().doc, prepared, { newId: makeId })) });
      },

      addPackage: (partial, position) => {
        const id = makeId("pkg");
        const pkg: Package = {
          id,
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
            position: cascade(get().doc.packages.length, { x: 60, y: 60 }),
            size: { width: 520, height: 340 },
            color: "#FD5E02",
          },
          ...partial,
        };
        if (position) pkg.visual = { ...pkg.visual, position };
        set((s) => ({ doc: touch({ ...s.doc, packages: [...s.doc.packages, pkg] }) }));
        return id;
      },

      addNode: (partial, position) => {
        const id = makeId("node");
        const node: RosNode = {
          id,
          packageId: null,
          executable: "new_node.py",
          nodeName: "new_node",
          namespaceOverride: null,
          description: "",
          language: "python",
          parameters: [],
          visual: {
            position: cascade(get().doc.nodes.length, { x: 120, y: 120 }),
            width: 300,
            accentColor: null,
            sectionVisibility: {},
            collapsed: false,
          },
          ...partial,
        };
        if (position) node.visual = { ...node.visual, position };
        set((s) => ({ doc: touch({ ...s.doc, nodes: [...s.doc.nodes, node] }) }));
        return id;
      },

      addEndpoint: (nodeId, role, partial) => {
        const id = makeId("ep");
        // The type decides the role it can serve: a srv dropped on a node becomes
        // a service, never a publisher of a srv.
        const fitted = roleForInterface(partial?.role ?? role, partial?.interface ?? "");
        const endpoint: Endpoint = {
          id,
          nodeId,
          name: "new_topic",
          nameScope: "relative",
          note: "",
          ...partial,
          role: fitted,
          interface: partial?.interface ?? DEFAULT_INTERFACE[KIND_OF_ROLE[fitted]],
        };
        set((s) => {
          // Keep the node's endpoints contiguous: insert after the last one it owns.
          const endpoints = [...s.doc.endpoints];
          let insertAt = endpoints.length;
          for (let i = endpoints.length - 1; i >= 0; i -= 1) {
            if (endpoints[i]!.nodeId === nodeId) {
              insertAt = i + 1;
              break;
            }
          }
          endpoints.splice(insertAt, 0, endpoint);
          return { doc: touch({ ...s.doc, endpoints }) };
        });
        return id;
      },

      addDevice: (partial, position) => {
        const id = makeId("dev");
        const device: Device = {
          id,
          name: "New device",
          category: "other",
          description: "",
          imageAssetId: null,
          visual: {
            position: cascade(get().doc.devices.length, { x: 100, y: 700 }),
            size: { width: 140, height: 140 },
            showLabel: true,
            labelPosition: "below",
            frameStyle: "solid",
          },
          ...partial,
        };
        if (position) device.visual = { ...device.visual, position };
        set((s) => ({ doc: touch({ ...s.doc, devices: [...s.doc.devices, device] }) }));
        return id;
      },

      addFile: (partial, position) => {
        const id = makeId("file");
        const file: DiagramFile = {
          id,
          name: "config.yaml",
          fileType: "yaml",
          description: "",
          visual: {
            position: cascade(get().doc.files.length, { x: 100, y: 900 }),
            size: { width: 180, height: 72 },
            color: "#C0392B",
            borderStyle: "dashed",
          },
          ...partial,
        };
        if (position) file.visual = { ...file.visual, position };
        set((s) => ({ doc: touch({ ...s.doc, files: [...s.doc.files, file] }) }));
        return id;
      },

      addAnnotation: (partial, position) => {
        const id = makeId("ann");
        const annotation: Annotation = {
          id,
          kind: "text",
          text: "Label",
          imageAssetId: null,
          visual: {
            position: cascade(get().doc.annotations.length, { x: 100, y: 20 }),
            size: { width: 220, height: 32 },
            fontSize: 14,
            fontWeight: 600,
            color: "#58606C",
            align: "left",
            fill: "transparent",
            borderColor: "#AAB2BE",
            borderStyle: "none",
            borderRadius: 6,
            rotation: 0,
            zIndex: 0,
          },
          ...partial,
        };
        if (position) annotation.visual = { ...annotation.visual, position };
        set((s) => ({
          doc: touch({ ...s.doc, annotations: [...s.doc.annotations, annotation] }),
        }));
        return id;
      },

      updatePackage: (id, patch) =>
        set((s) => ({
          doc: touch({
            ...s.doc,
            packages: s.doc.packages.map((p) => (p.id === id ? { ...p, ...patch } : p)),
          }),
        })),
      updateNode: (id, patch) =>
        set((s) => ({
          doc: touch({
            ...s.doc,
            nodes: s.doc.nodes.map((n) => (n.id === id ? { ...n, ...patch } : n)),
          }),
        })),
      updateEndpoint: (id, patch) =>
        set((s) => ({
          doc: touch({
            ...s.doc,
            endpoints: s.doc.endpoints.map((e) => (e.id === id ? { ...e, ...patch } : e)),
          }),
        })),
      updateDevice: (id, patch) =>
        set((s) => ({
          doc: touch({
            ...s.doc,
            devices: s.doc.devices.map((d) => (d.id === id ? { ...d, ...patch } : d)),
          }),
        })),
      updateFile: (id, patch) =>
        set((s) => ({
          doc: touch({
            ...s.doc,
            files: s.doc.files.map((f) => (f.id === id ? { ...f, ...patch } : f)),
          }),
        })),
      updateAnnotation: (id, patch) =>
        set((s) => ({
          doc: touch({
            ...s.doc,
            annotations: s.doc.annotations.map((a) => (a.id === id ? { ...a, ...patch } : a)),
          }),
        })),

      moveElement: (id, position) => get().moveElements([{ id, position }]),

      moveElements: (moves) =>
        set((s) => {
          const byId = new Map(moves.map((m) => [m.id, m.position]));
          const apply = <T extends { id: string; visual: { position: Vec2 } }>(items: T[]) =>
            items.map((item) => {
              const next = byId.get(item.id);
              return next ? patchVisual(item, next) : item;
            });
          return {
            doc: touch({
              ...s.doc,
              packages: apply(s.doc.packages),
              nodes: apply(s.doc.nodes),
              devices: apply(s.doc.devices),
              files: apply(s.doc.files),
              annotations: apply(s.doc.annotations),
            }),
          };
        }),

      reorderEndpoint: (endpointId, targetIndexInRun) =>
        set((s) => {
          const endpoints = [...s.doc.endpoints];
          const from = endpoints.findIndex((e) => e.id === endpointId);
          if (from < 0) return s;
          const moving = endpoints[from]!;
          const run = endpoints
            .map((e, i) => ({ e, i }))
            .filter((x) => x.e.nodeId === moving.nodeId && x.e.role === moving.role);
          const target = run[Math.max(0, Math.min(run.length - 1, targetIndexInRun))];
          if (!target || target.i === from) return s;
          endpoints.splice(from, 1);
          const insertAt = target.i > from ? target.i : target.i;
          endpoints.splice(insertAt, 0, moving);
          return { doc: touch({ ...s.doc, endpoints }) };
        }),

      setEndpointRole: (endpointId, role) =>
        set((s) => ({
          doc: touch({
            ...s.doc,
            endpoints: s.doc.endpoints.map((e) => {
              if (e.id !== endpointId) return e;
              // Publisher → service server: a msg type no longer fits, so it is
              // swapped for the new kind's default instead of kept.
              const fits = kindOfInterface(e.interface) === KIND_OF_ROLE[role];
              return fits
                ? { ...e, role }
                : { ...e, role, interface: DEFAULT_INTERFACE[KIND_OF_ROLE[role]] };
            }),
          }),
        })),

      deleteElements: (ids) =>
        set((s) => {
          const dead = new Set(ids);
          // edgeOverrides are deliberately NOT pruned here: undoing a deletion
          // must restore the routing. The export path prunes instead.
          const orphanedNodes = s.doc.nodes.map((n) =>
            n.packageId && dead.has(n.packageId) ? { ...n, packageId: null } : n,
          );
          return {
            doc: touch({
              ...s.doc,
              packages: s.doc.packages.filter((p) => !dead.has(p.id)),
              nodes: orphanedNodes.filter((n) => !dead.has(n.id)),
              endpoints: s.doc.endpoints.filter(
                (e) => !dead.has(e.id) && !dead.has(e.nodeId),
              ),
              devices: s.doc.devices.filter((d) => !dead.has(d.id)),
              files: s.doc.files.filter((f) => !dead.has(f.id)),
              annotations: s.doc.annotations.filter((a) => !dead.has(a.id)),
              connections: s.doc.connections.filter(
                (c) =>
                  !dead.has(c.id) &&
                  !dead.has(c.sourceElementId) &&
                  !dead.has(c.targetElementId),
              ),
            }),
          };
        }),

      addConnection: (sourceId, targetId, patch) => {
        const id = makeId("conn");
        set((s) => ({
          doc: touch({
            ...s.doc,
            connections: [
              ...s.doc.connections,
              {
                id,
                sourceElementId: sourceId,
                targetElementId: targetId,
                communication: "topic",
                label: null,
                visual: { arrowEnd: true },
                ...patch,
              },
            ],
          }),
        }));
        return id;
      },

      deleteConnections: (ids) =>
        set((s) => ({
          doc: touch({
            ...s.doc,
            connections: s.doc.connections.filter((c) => !ids.includes(c.id)),
          }),
        })),

      addManualConnection: (sourceId, targetId, label) =>
        set((s) => ({
          doc: touch({
            ...s.doc,
            connections: [
              ...s.doc.connections,
              {
                id: makeId("conn"),
                sourceElementId: sourceId,
                targetElementId: targetId,
                communication: "physical",
                label,
                visual: { dashed: true, color: "#FD5E02", arrowEnd: true },
              },
            ],
          }),
        })),

      updateConnection: (id, patch) =>
        set((s) => ({
          doc: touch({
            ...s.doc,
            connections: s.doc.connections.map((c) =>
              c.id === id ? { ...c, ...patch } : c,
            ),
          }),
        })),

      updateSettings: (patch) =>
        set((s) => ({ doc: touch({ ...s.doc, settings: { ...s.doc.settings, ...patch } }) })),

      setDocumentMeta: (patch) =>
        set((s) => ({ doc: touch({ ...s.doc, document: { ...s.doc.document, ...patch } }) })),

      setSelection: (ids) => set({ selection: ids }),
      setSaveState: (state, error = null) => set({ saveState: state, saveError: error }),
      newDocument: () => set({ doc: emptyDocument(), selection: [] }),
    }),
    {
      limit: 120,
      /**
       * Untracked sets (saveState, selection) still reach handleSet, so without
       * this every autosave pushed a duplicate past state and the first Ctrl+Z
       * after an edit did nothing.
       */
      equality: (past: { doc: DiagramDocument }, current: { doc: DiagramDocument }) =>
        past.doc === current.doc,
      partialize: (state) => {
        const tracked: Record<string, unknown> = {};
        for (const key of trackedKeys) tracked[key] = state[key];
        return tracked as { doc: DiagramDocument };
      },
      /** Same-field edits within 500 ms become one undo step, so typing a name is one press. */
      handleSet: (handleSetCallback) => {
        let timeout: ReturnType<typeof setTimeout> | undefined;
        return (pastState) => {
          if (timeout) clearTimeout(timeout);
          timeout = setTimeout(() => handleSetCallback(pastState), 500);
        };
      },
    },
  ),
);

/**
 * One user gesture, one undo step. Compound actions (paste, duplicate,
 * drag-a-type-onto-canvas) write several times; tracking is paused for the run
 * and a single past state is pushed afterwards.
 */
const HISTORY_LIMIT = 120;

export function transaction<T>(run: () => T): T {
  const temporalStore = useDocumentStore.temporal;
  const before = useDocumentStore.getState().doc;
  temporalStore.getState().pause();
  try {
    return run();
  } finally {
    temporalStore.getState().resume();
    const after = useDocumentStore.getState().doc;
    if (after !== before) {
      const { pastStates } = temporalStore.getState();
      temporalStore.setState({
        pastStates: [...pastStates, { doc: before }].slice(-HISTORY_LIMIT),
        futureStates: [],
      });
    }
  }
}

export const overrideKeyFor = overrideKey;


export const serializeDocument = (doc: DiagramDocument) => writeCanonical(doc);

let saveTimer: ReturnType<typeof setTimeout> | undefined;

export async function saveNow() {
  const { doc, setSaveState } = useDocumentStore.getState();
  setSaveState("saving");
  try {
    await db.documents.put({ id: CURRENT_DOCUMENT_ID, document: doc, savedAt: Date.now() });
    await pushHistory(writeCanonical(doc));
    setSaveState("saved");
  } catch (error) {
    const message = (error as Error).message;
    setSaveState(
      "failed",
      message.toLowerCase().includes("quota")
        ? "Storage is full. Remove large images and try again."
        : message,
    );
  }
}

export function startAutosave() {
  const unsubscribe = useDocumentStore.subscribe((state, previous) => {
    if (state.doc === previous.doc) return;
    if (saveTimer) clearTimeout(saveTimer);
    saveTimer = setTimeout(saveNow, 800);
  });

  const onVisibility = () => {
    if (document.visibilityState === "hidden") void saveNow();
  };
  const onBeforeUnload = (event: BeforeUnloadEvent) => {
    if (!isEmptyDocument(useDocumentStore.getState().doc)) event.preventDefault();
  };
  document.addEventListener("visibilitychange", onVisibility);
  window.addEventListener("beforeunload", onBeforeUnload);

  return () => {
    unsubscribe();
    document.removeEventListener("visibilitychange", onVisibility);
    window.removeEventListener("beforeunload", onBeforeUnload);
  };
}

export async function restoreDocument() {
  const stored = await db.documents.get(CURRENT_DOCUMENT_ID);
  if (!stored) return false;
  useDocumentStore.setState({ doc: stored.document, restoredFromBrowser: true });
  useDocumentStore.temporal.getState().clear();
  return true;
}
