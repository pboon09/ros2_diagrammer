import type { DocumentActions, SetState } from "./types.js";

export const selectionActions = (
  set: SetState,
): Pick<DocumentActions, "setSelection" | "setSaveState"> => ({
  setSelection: (ids) => set({ selection: ids }),
  setSaveState: (state, error = null) => set({ saveState: state, saveError: error }),
});
