import type { StoreApi } from "zustand";
import type {
  LineLayout,
  Arrangement,
  Annotation,
  DiagramDocument,
  DiagramFile,
  Device,
  Endpoint,
  EndpointRole,
  Package,
  RosNode,
  Vec2,
} from "../../model/types.js";

export type SaveState = "idle" | "saving" | "saved" | "failed" | "conflict" | "recovered";

export interface UiState {
  selection: string[];
  saveState: SaveState;
  saveError: string | null;
  restoredFromBrowser: boolean;
}

export interface DocumentActions {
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
  updateLineLayout: (change: (layout: LineLayout) => LineLayout) => void;
  updateArrangement: (change: (arrangement: Arrangement) => Arrangement) => void;
}

export type Store = { doc: DiagramDocument } & UiState & DocumentActions;

export type SetState = StoreApi<Store>["setState"];
export type GetState = StoreApi<Store>["getState"];
