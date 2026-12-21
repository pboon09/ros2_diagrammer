import { create } from "zustand";
import { useUiStore } from "../store/uiStore.js";

const KEY = "ros2diagrammer.library";

const read = (): boolean => {
  try {
    const raw = localStorage.getItem(KEY);
    return raw === null ? true : raw === "1";
  } catch {
    return true;
  }
};

const write = (active: boolean) => {
  try {
    localStorage.setItem(KEY, active ? "1" : "0");
  } catch {
  }
};

interface LibraryState {
  active: boolean;
  setActive: (active: boolean) => void;
}

export const useLibraryStore = create<LibraryState>((set) => ({
  active: read(),
  setActive: (active) => {
    write(active);
    set({ active });
  },
}));

export function openLibrary() {
  useLibraryStore.getState().setActive(true);
  useUiStore.getState().setDrawer(true);
}

export function toggleLibrary() {
  const ui = useUiStore.getState();
  const library = useLibraryStore.getState();
  if (ui.drawerOpen && library.active) {
    ui.setDrawer(false);
    return;
  }
  openLibrary();
}

export function showDrawerTab(tab: "explorer" | "interfaces" | "problems") {
  const ui = useUiStore.getState();
  const library = useLibraryStore.getState();
  if (library.active) {
    library.setActive(false);
    ui.setDrawer(true, tab);
    return;
  }
  ui.toggleDrawer(tab);
}
