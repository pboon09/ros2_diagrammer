import { create } from "zustand";
import type { Vec2 } from "../model/types.js";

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
  /** Flow coordinates of the click, so pane items can place elements there. */
  flowPosition: Vec2;
}

const RECENT_LIMIT = 8;
const RECENT_KEY = "ros2diagrammer.recentInterfaces";
const LAYOUT_KEY = "ros2diagrammer.drawerLayout";

export const DRAWER_MIN = 240;
export const DRAWER_MAX = 480;

const readLayout = (): { drawerWidth: number; detailRatio: number } => {
  const fallback = { drawerWidth: 300, detailRatio: 0.4 };
  try {
    const raw = localStorage.getItem(LAYOUT_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<typeof fallback>;
    return {
      drawerWidth: Math.min(
        DRAWER_MAX,
        Math.max(DRAWER_MIN, parsed.drawerWidth ?? fallback.drawerWidth),
      ),
      detailRatio: Math.min(0.7, Math.max(0.15, parsed.detailRatio ?? fallback.detailRatio)),
    };
  } catch {
    return fallback;
  }
};

const readRecent = (): string[] => {
  try {
    const raw = localStorage.getItem(RECENT_KEY);
    return raw ? (JSON.parse(raw) as string[]) : [];
  } catch {
    return [];
  }
};

/** UI-only state. Deliberately outside the document store so none of it enters undo. */
export interface UiStore {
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
  /** Set by the context menu so the shape's own inline field opens. */
  renameRequestId: string | null;
  /**
   * Vertical alignment, grouping and locking live here rather than in the
   * document: the schema is .strict() and src/model is off-limits this round,
   * so a new persisted field would fail import. They reset on reload.
   */
  verticalAlign: Record<string, "top" | "middle" | "bottom">;
  groups: Record<string, string[]>;
  locked: string[];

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
  setDrawerWidth: (width: number) => void;
  setDetailRatio: (ratio: number) => void;
  requestRename: (id: string | null) => void;
  setVerticalAlign: (id: string, value: "top" | "middle" | "bottom") => void;
  groupElements: (ids: string[]) => void;
  ungroupElements: (ids: string[]) => void;
  membersOf: (id: string) => string[];
  toggleLocked: (ids: string[]) => void;
  isLocked: (id: string) => boolean;
}

export const useUiStore = create<UiStore>((set, get) => ({
  armedTool: null,
  stickyTool: false,
  drawerOpen: false,
  drawerTab: "explorer",
  inspectorPinned: false,
  contextMenu: null,
  cursor: null,
  hiddenIds: new Set(),
  isolatedName: null,
  showMinimap: false,
  recentInterfaces: readRecent(),
  drawerWidth: readLayout().drawerWidth,
  detailRatio: readLayout().detailRatio,
  renameRequestId: null,
  verticalAlign: {},
  groups: {},
  locked: [],

  arm: (tool, sticky = false) => set({ armedTool: tool, stickyTool: sticky }),
  disarm: () => set({ armedTool: null, stickyTool: false }),
  setDrawer: (open, tab) => set(tab ? { drawerOpen: open, drawerTab: tab } : { drawerOpen: open }),
  toggleDrawer: (tab) =>
    set((s) =>
      tab && tab !== s.drawerTab
        ? { drawerOpen: true, drawerTab: tab }
        : { drawerOpen: !s.drawerOpen },
    ),
  setInspectorPinned: (pinned) => set({ inspectorPinned: pinned }),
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
    try {
      localStorage.setItem(RECENT_KEY, JSON.stringify(next));
    } catch {
      /* private mode: recents are a convenience, not state worth failing over */
    }
    set({ recentInterfaces: next });
  },
  setDrawerWidth: (width) => {
    const clamped = Math.min(DRAWER_MAX, Math.max(DRAWER_MIN, Math.round(width)));
    set({ drawerWidth: clamped });
    persistLayout(clamped, get().detailRatio);
  },
  requestRename: (id) => set({ renameRequestId: id }),
  setVerticalAlign: (id, value) =>
    set((s) => ({ verticalAlign: { ...s.verticalAlign, [id]: value } })),
  groupElements: (ids) => {
    if (ids.length < 2) return;
    const key = `grp_${ids.join("|")}`;
    set((s) => ({ groups: { ...s.groups, [key]: ids } }));
  },
  ungroupElements: (ids) =>
    set((s) => {
      const next = { ...s.groups };
      for (const [key, members] of Object.entries(next)) {
        if (members.some((m) => ids.includes(m))) delete next[key];
      }
      return { groups: next };
    }),
  membersOf: (id) => {
    for (const members of Object.values(get().groups)) {
      if (members.includes(id)) return members;
    }
    return [id];
  },
  toggleLocked: (ids) =>
    set((s) => {
      const allLocked = ids.every((id) => s.locked.includes(id));
      return {
        locked: allLocked
          ? s.locked.filter((id) => !ids.includes(id))
          : [...new Set([...s.locked, ...ids])],
      };
    }),
  isLocked: (id) => get().locked.includes(id),
  setDetailRatio: (ratio) => {
    const clamped = Math.min(0.7, Math.max(0.15, ratio));
    set({ detailRatio: clamped });
    persistLayout(get().drawerWidth, clamped);
  },
}));

function persistLayout(drawerWidth: number, detailRatio: number) {
  try {
    localStorage.setItem(LAYOUT_KEY, JSON.stringify({ drawerWidth, detailRatio }));
  } catch {
    /* private mode: layout is a convenience, not state worth failing over */
  }
}
