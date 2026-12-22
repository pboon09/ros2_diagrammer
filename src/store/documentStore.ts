import { create } from "zustand";
import { temporal } from "zundo";
import { writeCanonical } from "../model/canonicalWriter.js";
import type { DiagramDocument } from "../model/types.js";
import { overrideKey } from "../model/types.js";
import { emptyDocument } from "./emptyDocument.js";
import { trackedKeys } from "./document/helpers.js";
import { connectionActions } from "./document/connectionActions.js";
import { documentActions } from "./document/documentActions.js";
import { elementActions } from "./document/elementActions.js";
import { endpointActions } from "./document/endpointActions.js";
import { nodeActions } from "./document/nodeActions.js";
import { packageActions } from "./document/packageActions.js";
import { createPersistence } from "./document/persistence.js";
import { selectionActions } from "./document/selectionActions.js";
import { shapeActions } from "./document/shapeActions.js";
import type { Store } from "./document/types.js";

export type { SaveState, Store, UiState } from "./document/types.js";

export const useDocumentStore = create<Store>()(
  temporal(
    (set, get) => ({
      doc: emptyDocument(),
      selection: [],
      saveState: "idle",
      saveError: null,
      restoredFromBrowser: false,

      ...documentActions(set, get),
      ...packageActions(set, get),
      ...nodeActions(set, get),
      ...endpointActions(set),
      ...shapeActions(set, get),
      ...elementActions(set, get),
      ...connectionActions(set),
      ...selectionActions(set),
    }),
    {
      limit: 120,
      equality: (past: { doc: DiagramDocument }, current: { doc: DiagramDocument }) =>
        past.doc === current.doc,
      partialize: (state) => {
        const tracked: Record<string, unknown> = {};
        for (const key of trackedKeys) tracked[key] = state[key];
        return tracked as { doc: DiagramDocument };
      },
      handleSet: (handleSetCallback) => {
        let timeout: ReturnType<typeof setTimeout> | undefined;
        let first: Parameters<typeof handleSetCallback>[0] | undefined;
        return (pastState) => {
          if (timeout) clearTimeout(timeout);
          else first = pastState;
          timeout = setTimeout(() => {
            timeout = undefined;
            handleSetCallback(first ?? pastState);
          }, 500);
        };
      },
    },
  ),
);

export const overrideKeyFor = overrideKey;

export const serializeDocument = (doc: DiagramDocument) => writeCanonical(doc);

export const {
  transaction,
  saveNow,
  startAutosave,
  restoreDocument,
  loadStoredVersion,
  keepThisVersion,
  listVersions,
  restoreVersion,
  readStoredRaw,
  setAsideStoredDocument,
  haltSaving,
  deleteAllData,
} = createPersistence(useDocumentStore);
export type { SavedVersion } from "./document/persistence.js";
