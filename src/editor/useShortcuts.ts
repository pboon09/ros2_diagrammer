import { useEffect } from "react";
import { useDocumentStore } from "../store/documentStore.js";
import { visibleElementCount } from "../store/emptyDocument.js";
import { useUiStore, type Tool } from "../store/uiStore.js";
import { ingestImage } from "./placement.js";
import type { useCommands } from "./commands.js";
import type { DialogKind } from "./DialogHost.tsx";

const SHORTCUT_TOOLS: Record<string, Tool> = {
  n: "node",
  d: "device",
  f: "file",
  t: "text",
  i: "image",
  r: "frame",
};

export function useShortcuts(
  c: ReturnType<typeof useCommands>,
  openFile: () => void,
  setDialog: (dialog: DialogKind) => void,
) {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const typing =
        !!target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable);
      const meta = event.metaKey || event.ctrlKey;
      const key = event.key.toLowerCase();
      const canExport = () => visibleElementCount(useDocumentStore.getState().doc, useUiStore.getState().hiddenIds) > 0;

      if (meta) {
        if (key === "z" && !typing) {
          event.preventDefault();
          if (event.shiftKey) c.redo();
          else c.undo();
        } else if (key === "y" && !typing) {
          event.preventDefault();
          c.redo();
        } else if (key === "s") {
          event.preventDefault();
          if (canExport()) setDialog("json");
        } else if (key === "e") {
          event.preventDefault();
          if (canExport()) setDialog("image");
        } else if (key === "o") {
          event.preventDefault();
          openFile();
        } else if (key === "0" && !typing) {
          event.preventDefault();
          c.zoomReset();
        } else if (typing) {
          return;
        } else if (key === "v" && !event.shiftKey) {
          if (!c.canPaste()) return;
          event.preventDefault();
          c.paste();
        } else if (key === "c" && !event.shiftKey) {
          if (c.hasSelection) {
            event.preventDefault();
            c.copy();
          }
        } else if (key === "x" && !event.shiftKey) {
          if (c.hasSelection) {
            event.preventDefault();
            c.cut();
          }
        } else if (key === "d" && !event.shiftKey) {
          event.preventDefault();
          c.duplicate();
        } else if (key === "a") {
          event.preventDefault();
          c.selectAll();
        } else if (key === "g") {
          event.preventDefault();
          if (event.shiftKey) c.ungroup();
          else c.group();
        }
        return;
      }
      if (typing || event.altKey) return;

      if (event.key === "Escape") {
        const ui = useUiStore.getState();
        if (ui.armedTool) ui.disarm();
        else c.selectNone();
        return;
      }
      if (event.key === "Delete" || event.key === "Backspace") {
        event.preventDefault();
        c.remove();
        return;
      }
      if (event.key === "F2") {
        event.preventDefault();
        c.rename();
        return;
      }
      if (event.key === "?") return setDialog("shortcuts");
      if (event.key === "!" || (event.shiftKey && event.code === "Digit1")) return c.fit();
      if (event.key === "@" || (event.shiftKey && event.code === "Digit2")) return c.fitSelection();
      if (event.key === "+" || event.key === "=") return c.zoomIn();
      if (event.key === "-" || event.key === "_") return c.zoomOut();
      if (event.key === "[") return c.toggleLeftPanel();
      if (event.key === "]") return c.toggleRightPanel();
      if (event.shiftKey) return;
      if (key === "l") return c.toggleLock();
      if (key === "v") return c.disarm();
      const tool = SHORTCUT_TOOLS[key];
      if (tool) c.arm(tool);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [c, openFile]);

  useEffect(() => {
    const onPaste = (event: ClipboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable)) {
        return;
      }
      const items = Array.from(event.clipboardData?.items ?? []);
      const file = items.find((item) => item.type.startsWith("image/"))?.getAsFile();
      if (!file) return;
      event.preventDefault();
      void ingestImage(file, useUiStore.getState().cursor ?? c.centre());
    };
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  }, [c]);
}
