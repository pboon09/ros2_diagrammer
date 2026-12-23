import { useMemo } from "react";
import { useReactFlow } from "@xyflow/react";
import { useStore } from "zustand";
import { transaction, useDocumentStore } from "../store/documentStore.js";
import { alignElements, distributeElements, type AlignMode } from "./arrange.js";
import {
  copyElements,
  cutElements,
  duplicateElements,
  hasClipboard,
  nextName,
  pasteClipboard,
} from "./clipboard.js";
import { useUiStore, type Tool } from "../store/uiStore.js";
import type { DiagramDocument } from "../model/types.js";

export function selectableIds(): string[] {
  const { doc } = useDocumentStore.getState();
  const ui = useUiStore.getState();
  return [
    ...doc.packages.map((p) => p.id),
    ...doc.nodes.map((n) => n.id),
    ...doc.devices.map((d) => d.id),
    ...doc.files.map((f) => f.id),
    ...doc.annotations.map((a) => a.id),
  ].filter((id) => !ui.hiddenIds.has(id) && !ui.isLocked(id));
}

export const newPackageName = (doc: DiagramDocument) =>
  nextName("new_package", new Set(doc.packages.map((p) => p.name)));

export function useCommands() {
  const { zoomIn, zoomOut, zoomTo, fitView, screenToFlowPosition } = useReactFlow();
  const temporal = useDocumentStore.temporal;
  const canUndo = useStore(temporal, (t) => t.pastStates.length > 0);
  const canRedo = useStore(temporal, (t) => t.futureStates.length > 0);
  const selection = useDocumentStore((s) => s.selection);

  return useMemo(() => {
    const sel = () => useDocumentStore.getState().selection;
    const unlocked = (ids: string[]) => ids.filter((id) => !useUiStore.getState().isLocked(id));
    const zBump = (delta: number) =>
      transaction(() => {
        const store = useDocumentStore.getState();
        for (const id of sel()) {
          const a = store.doc.annotations.find((x) => x.id === id);
          if (a) store.updateAnnotation(id, { visual: { ...a.visual, zIndex: a.visual.zIndex + delta } });
        }
      });

    return {
      canUndo,
      canRedo,
      hasSelection: selection.length > 0,
      multiSelection: selection.length > 1,
      selection,

      undo: () => temporal.getState().undo(),
      redo: () => temporal.getState().redo(),

      cut: () => sel().length && cutElements(unlocked(sel())),
      copy: () => sel().length && copyElements(sel()),
      paste: (at?: { x: number; y: number }) => {
        if (!hasClipboard()) return;
        pasteClipboard(at ?? useUiStore.getState().cursor ?? undefined);
      },
      canPaste: hasClipboard,
      duplicate: () => sel().length && duplicateElements(unlocked(sel())),
      remove: () => {
        const ids = unlocked(sel());
        if (ids.length) useDocumentStore.getState().deleteElements(ids);
      },
      selectAll: () => useDocumentStore.getState().setSelection(selectableIds()),
      selectNone: () => {
        useDocumentStore.getState().setSelection([]);
        useUiStore.getState().setFocus(null);
      },
      toggleLock: () => sel().length && useUiStore.getState().toggleLocked(sel()),
      rename: () => {
        const id = sel()[0];
        if (id) useUiStore.getState().requestRename(id);
      },

      arm: (tool: Tool) => useUiStore.getState().arm(tool),
      disarm: () => useUiStore.getState().disarm(),

      align: (mode: AlignMode) => sel().length > 1 && alignElements(sel(), mode),
      distribute: (axis: "horizontal" | "vertical") =>
        sel().length > 2 && distributeElements(sel(), axis),
      group: () => sel().length > 1 && useUiStore.getState().groupElements(sel()),
      ungroup: () => sel().length && useUiStore.getState().ungroupElements(sel()),
      bringToFront: () => zBump(1),
      sendToBack: () => zBump(-1),
      newPackageFromSelection: () => {
        const store = useDocumentStore.getState();
        const nodes = sel().filter((id) => store.doc.nodes.some((n) => n.id === id));
        if (!nodes.length) return;
        let pkgId = "";
        transaction(() => {
          const s = useDocumentStore.getState();
          pkgId = s.addPackage({ name: newPackageName(s.doc) });
          for (const id of nodes) s.updateNode(id, { packageId: pkgId });
        });
        setTimeout(() => useUiStore.getState().requestRename(pkgId), 50);
      },
      addPackage: () => {
        const s = useDocumentStore.getState();
        const id = s.addPackage({ name: newPackageName(s.doc) });
        s.setSelection([id]);
      },

      zoomIn: () => zoomIn({ duration: 120 }),
      zoomOut: () => zoomOut({ duration: 120 }),
      zoomReset: () => zoomTo(1, { duration: 160 }),
      fit: () => fitView({ padding: 0.15, duration: 200, maxZoom: 1.5 }),
      fitSelection: () => {
        const ids = sel();
        if (ids.length) fitView({ nodes: ids.map((id) => ({ id })), padding: 0.3, duration: 200, maxZoom: 2 });
      },
      centre: () => screenToFlowPosition({ x: window.innerWidth / 2, y: window.innerHeight / 2 }),

      toggleLeftPanel: () => useUiStore.getState().toggleDrawer(),
      toggleRightPanel: () => {
        const ui = useUiStore.getState();
        ui.setInspectorPinned(!ui.inspectorPinned);
      },
    };
  }, [canUndo, canRedo, selection, temporal, zoomIn, zoomOut, zoomTo, fitView, screenToFlowPosition]);
}

export type Commands = ReturnType<typeof useCommands>;

const isMac = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform);
export const mod = (key: string) => (isMac ? `⌘${key}` : `Ctrl+${key}`);
export const modShift = (key: string) => (isMac ? `⇧⌘${key}` : `Ctrl+Shift+${key}`);
