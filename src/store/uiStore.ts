import { create } from "zustand";
import type { Arrangement, EndpointRole, Vec2 } from "../model/types.js";
import { useDocumentStore } from "./documentStore.js";

export type Tool =
  | "node"
  | "device"
  | "file"
  | "text"
  | "image"
  | "frame";

export type DrawerTab = "explorer" | "interfaces" | "problems";

export type MenuTarget =
  | { kind: "pane" }
  | { kind: "node"; id: string }
  | { kind: "edge"; id: string };

export interface ContextMenuState {
  x: number;
  y: number;
  target: MenuTarget;
  flowPosition: Vec2;
}

const RECENT_LIMIT = 8;
const RECENT_KEY = "ros2diagrammer.recentInterfaces";
const LAYOUT_KEY = "ros2diagrammer.drawerLayout";

export const DRAWER_MIN = 240;
export const DRAWER_MAX = 480;
export const INSPECTOR_MIN = 260;
export const INSPECTOR_MAX = 520;
export const INSPECTOR_DEFAULT = 300;
const DRAWER_DEFAULT = 300;
const DETAIL_MIN = 0.15;
const DETAIL_MAX = 0.7;

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

const writeStorage = (key: string, value: string) => {
  try {
    localStorage.setItem(key, value);
  } catch {
  }
};

const readLayout = (): {
  drawerWidth: number;
  detailRatio: number;
  inspectorWidth: number;
} => {
  const fallback = { drawerWidth: DRAWER_DEFAULT, detailRatio: 0.4, inspectorWidth: INSPECTOR_DEFAULT };
  try {
    const raw = localStorage.getItem(LAYOUT_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<typeof fallback>;
    return {
      drawerWidth: clamp(parsed.drawerWidth ?? fallback.drawerWidth, DRAWER_MIN, DRAWER_MAX),
      detailRatio: clamp(parsed.detailRatio ?? fallback.detailRatio, DETAIL_MIN, DETAIL_MAX),
      inspectorWidth: clamp(parsed.inspectorWidth ?? fallback.inspectorWidth, INSPECTOR_MIN, INSPECTOR_MAX),
    };
  } catch {
    return fallback;
  }
};

const PANELS_KEY = "ros2diagrammer.panels";
const readPanels = (): { left: boolean; right: boolean } => {
  try {
    const raw = localStorage.getItem(PANELS_KEY);
    const parsed = raw ? (JSON.parse(raw) as Partial<{ left: boolean; right: boolean }>) : {};
    const roomy = typeof window === "undefined" || window.innerWidth >= 1200;
    return { left: parsed.left ?? roomy, right: parsed.right ?? true };
  } catch {
    return { left: true, right: true };
  }
};
const persistPanels = (left: boolean, right: boolean) => writeStorage(PANELS_KEY, JSON.stringify({ left, right }));

const readRecent = (): string[] => {
  try {
    const raw = localStorage.getItem(RECENT_KEY);
    return raw ? (JSON.parse(raw) as string[]) : [];
  } catch {
    return [];
  }
};

export interface ShapeStyle {
  strokeWidth?: number;
  lineStyle?: "solid" | "dashed" | "dotted";
  fontSize?: number;
  textColor?: string;
  textAlign?: "left" | "center" | "right";
}

interface UiStore {
  armedTool: Tool | null;
  stickyTool: boolean;
  drawerOpen: boolean;
  drawerTab: DrawerTab;
  inspectorPinned: boolean;
  contextMenu: ContextMenuState | null;
  cursor: Vec2 | null;
  hiddenIds: Set<string>;
  isolatedName: string | null;
  showMinimap: boolean;
  recentInterfaces: string[];
  drawerWidth: number;
  detailRatio: number;
  inspectorWidth: number;
  renameRequestId: string | null;
  addingEndpoint: { nodeId: string; role: EndpointRole } | null;
  verticalAlign: Record<string, "top" | "middle" | "bottom">;
  shapeStyle: Record<string, ShapeStyle>;
  groups: Record<string, string[]>;
  locked: string[];
  focus: { kind: "endpoint"; id: string } | null;
  conflictedEndpointIds: Set<string>;
  conflictReasons: Record<string, string>;
  highlightEnabled: boolean;
  autoEdgesEnabled: boolean;

  arm: (tool: Tool | null, sticky?: boolean) => void;
  disarm: () => void;
  setDrawer: (open: boolean, tab?: DrawerTab) => void;
  toggleDrawer: (tab?: DrawerTab) => void;
  setInspectorPinned: (pinned: boolean) => void;
  openMenu: (menu: ContextMenuState) => void;
  closeMenu: () => void;
  setCursor: (position: Vec2) => void;
  toggleHidden: (id: string) => void;
  setIsolated: (name: string | null) => void;
  toggleMinimap: () => void;
  pushRecentInterface: (key: string) => void;
  clearRecentInterfaces: () => void;
  removeRecentInterface: (key: string) => void;
  setDrawerWidth: (width: number) => void;
  setDetailRatio: (ratio: number) => void;
  setInspectorWidth: (width: number) => void;
  requestRename: (id: string | null) => void;
  setAddingEndpoint: (value: { nodeId: string; role: EndpointRole } | null) => void;
  setVerticalAlign: (id: string, value: "top" | "middle" | "bottom") => void;
  setShapeStyle: (id: string, patch: ShapeStyle) => void;
  groupElements: (ids: string[]) => void;
  ungroupElements: (ids: string[]) => void;
  membersOf: (id: string) => string[];
  setConflicts: (ids: Set<string>, reasons: Record<string, string>) => void;
  setFocus: (focus: { kind: "endpoint"; id: string } | null) => void;
  selectedLine: string | null;
  setSelectedLine: (id: string | null) => void;
  toggleHighlight: () => void;
  toggleAutoEdges: () => void;
  toggleLocked: (ids: string[]) => void;
  isLocked: (id: string) => boolean;
}

const initialPanels = readPanels();
const initialLayout = readLayout();

export const useUiStore = create<UiStore>((set, get) => ({
  armedTool: null,
  stickyTool: false,
  drawerOpen: initialPanels.left,
  drawerTab: "explorer",
  inspectorPinned: initialPanels.right,
  contextMenu: null,
  cursor: null,
  hiddenIds: new Set(),
  isolatedName: null,
  showMinimap: false,
  recentInterfaces: readRecent(),
  drawerWidth: initialLayout.drawerWidth,
  detailRatio: initialLayout.detailRatio,
  inspectorWidth: initialLayout.inspectorWidth,
  renameRequestId: null,
  addingEndpoint: null,
  verticalAlign: {},
  shapeStyle: {},
  groups: {},
  locked: [],
  focus: null,
  selectedLine: null,
  conflictedEndpointIds: new Set(),
  conflictReasons: {},
  highlightEnabled: localStorage.getItem("ros2diagrammer.highlight") !== "off",
  autoEdgesEnabled: localStorage.getItem("ros2diagrammer.autoEdges") !== "off",

  arm: (tool, sticky = false) => set({ armedTool: tool, stickyTool: sticky }),
  disarm: () => set({ armedTool: null, stickyTool: false }),
  setDrawer: (open, tab) => {
    set(tab ? { drawerOpen: open, drawerTab: tab } : { drawerOpen: open });
    persistPanels(open, get().inspectorPinned);
  },
  toggleDrawer: (tab) => {
    set((s) =>
      tab && tab !== s.drawerTab
        ? { drawerOpen: true, drawerTab: tab }
        : { drawerOpen: !s.drawerOpen },
    );
    persistPanels(get().drawerOpen, get().inspectorPinned);
  },
  setInspectorPinned: (pinned) => {
    set({ inspectorPinned: pinned });
    persistPanels(get().drawerOpen, pinned);
  },
  openMenu: (menu) => set({ contextMenu: menu }),
  closeMenu: () => set({ contextMenu: null }),
  setCursor: (position) => set({ cursor: position }),
  toggleHidden: (id) =>
    set((s) => {
      const next = new Set(s.hiddenIds);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return { hiddenIds: next };
    }),
  setIsolated: (name) => set({ isolatedName: name }),
  toggleMinimap: () => set((s) => ({ showMinimap: !s.showMinimap })),
  pushRecentInterface: (key) => {
    const next = [key, ...get().recentInterfaces.filter((k) => k !== key)].slice(
      0,
      RECENT_LIMIT,
    );
    writeStorage(RECENT_KEY, JSON.stringify(next));
    set({ recentInterfaces: next });
  },
  clearRecentInterfaces: () => {
    try {
      localStorage.removeItem(RECENT_KEY);
    } catch {
    }
    set({ recentInterfaces: [] });
  },
  removeRecentInterface: (key) => {
    const next = get().recentInterfaces.filter((k) => k !== key);
    writeStorage(RECENT_KEY, JSON.stringify(next));
    set({ recentInterfaces: next });
  },
  setDrawerWidth: (width) => {
    const clamped = clamp(Math.round(width), DRAWER_MIN, DRAWER_MAX);
    set({ drawerWidth: clamped });
    persistLayout(clamped, get().detailRatio, get().inspectorWidth);
  },
  requestRename: (id) => set({ renameRequestId: id }),
  setAddingEndpoint: (value) => set({ addingEndpoint: value }),
  setVerticalAlign: (id, value) =>
    set((s) => ({ verticalAlign: { ...s.verticalAlign, [id]: value } })),
  setShapeStyle: (id, patch) =>
    set((s) => ({
      shapeStyle: { ...s.shapeStyle, [id]: { ...s.shapeStyle[id], ...patch } },
    })),
  groupElements: (ids) => {
    if (ids.length < 2) return;
    const key = ids.join("|");
    useDocumentStore.getState().updateArrangement((a) => ({
      ...a,
      groups: [...a.groups.filter((g) => g.join("|") !== key), ids],
    }));
  },
  ungroupElements: (ids) =>
    useDocumentStore.getState().updateArrangement((a) => ({
      ...a,
      groups: a.groups.filter((members) => !members.some((m) => ids.includes(m))),
    })),
  membersOf: (id) => {
    for (const members of Object.values(get().groups)) {
      if (members.includes(id)) return members;
    }
    return [id];
  },
  setConflicts: (conflictedEndpointIds, conflictReasons) =>
    set({ conflictedEndpointIds, conflictReasons }),
  setFocus: (focus) => set({ focus }),
  setSelectedLine: (selectedLine) => set({ selectedLine }),
  toggleAutoEdges: () =>
    set((s) => {
      const next = !s.autoEdgesEnabled;
      localStorage.setItem("ros2diagrammer.autoEdges", next ? "on" : "off");
      return { autoEdgesEnabled: next };
    }),
  toggleHighlight: () =>
    set((s) => {
      const next = !s.highlightEnabled;
      localStorage.setItem("ros2diagrammer.highlight", next ? "on" : "off");
      return { highlightEnabled: next, focus: next ? s.focus : null };
    }),
  toggleLocked: (ids) => {
    const s = get();
    const expanded = new Set<string>();
    for (const id of ids) {
      for (const member of Object.values(s.groups).find((m) => m.includes(id)) ?? [id]) {
        expanded.add(member);
      }
    }
    const targets = [...expanded];
    const allLocked = targets.every((id) => s.locked.includes(id));
    useDocumentStore.getState().updateArrangement((a) => ({
      ...a,
      locked: allLocked
        ? a.locked.filter((id) => !targets.includes(id))
        : [...new Set([...a.locked, ...targets])],
    }));
  },
  isLocked: (id) => get().locked.includes(id),
  setDetailRatio: (ratio) => {
    const clamped = clamp(ratio, DETAIL_MIN, DETAIL_MAX);
    set({ detailRatio: clamped });
    persistLayout(get().drawerWidth, clamped, get().inspectorWidth);
  },
  setInspectorWidth: (width) => {
    const clamped = clamp(Math.round(width), INSPECTOR_MIN, INSPECTOR_MAX);
    set({ inspectorWidth: clamped });
    persistLayout(get().drawerWidth, get().detailRatio, clamped);
  },
}));

function persistLayout(drawerWidth: number, detailRatio: number, inspectorWidth: number) {
  writeStorage(LAYOUT_KEY, JSON.stringify({ drawerWidth, detailRatio, inspectorWidth }));
}

const fromArrangement = (a: Arrangement | undefined) => ({
  groups: Object.fromEntries((a?.groups ?? []).map((g) => [`grp_${g.join("|")}`, g])),
  locked: a?.locked ?? [],
});

useUiStore.setState(fromArrangement(useDocumentStore.getState().doc.arrangement));
useDocumentStore.subscribe((state, prev) => {
  if (state.doc.arrangement !== prev.doc.arrangement) {
    useUiStore.setState(fromArrangement(state.doc.arrangement));
  }
});
