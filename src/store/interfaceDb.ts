import { create } from "zustand";
import type { InterfaceDatabase } from "../model/interfaceRegistry.js";

export const useInterfaceDb = create<{ database: InterfaceDatabase | null; setDatabase: (database: InterfaceDatabase | null) => void }>(
  (set) => ({
    database: null,
    setDatabase: (database) => set({ database }),
  }),
);
