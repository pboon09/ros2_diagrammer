import { useCallback, useEffect, useRef, useState } from "react";
import { useReactFlow } from "@xyflow/react";
import { placeAt } from "../editor/placement.js";
import { NATIVE_MENU_WINDOW_MS } from "../editor/ContextMenu.tsx";
import { useUiStore, type MenuTarget } from "../store/uiStore.js";

const DRAG_THRESHOLD_PX = 4;

export function usePaneInteractions() {
  const { screenToFlowPosition, getViewport, setViewport } = useReactFlow();
  const lastMenuAt = useRef(-Infinity);
  const allowNative = useRef(false);

  useEffect(() => {
    const block = (event: MouseEvent) => {
      if (!event.isTrusted) return;
      if (!(event.target as HTMLElement).classList?.contains("react-flow__pane")) return;
      if (allowNative.current) {
        allowNative.current = false;
        return;
      }
      event.preventDefault();
      event.stopPropagation();
    };
    window.addEventListener("contextmenu", block, true);
    return () => window.removeEventListener("contextmenu", block, true);
  }, []);

  const startRightPan = useCallback(
    (event: React.PointerEvent) => {
      if (performance.now() - lastMenuAt.current < NATIVE_MENU_WINDOW_MS) {
        lastMenuAt.current = -Infinity;
        allowNative.current = true;
        return;
      }
      allowNative.current = false;
      const pane = event.target as HTMLElement;
      const start = { x: event.clientX, y: event.clientY };
      const view = getViewport();
      let moved = false;
      const move = (e: PointerEvent) => {
        const dx = e.clientX - start.x;
        const dy = e.clientY - start.y;
        if (!moved && Math.hypot(dx, dy) < DRAG_THRESHOLD_PX) return;
        moved = true;
        void setViewport({ x: view.x + dx, y: view.y + dy, zoom: view.zoom });
      };
      const up = (e: PointerEvent) => {
        window.removeEventListener("pointermove", move);
        window.removeEventListener("pointerup", up);
        if (moved) return;
        lastMenuAt.current = performance.now();
        pane.dispatchEvent(
          new MouseEvent("contextmenu", {
            bubbles: true,
            cancelable: true,
            button: 2,
            clientX: e.clientX,
            clientY: e.clientY,
          }),
        );
      };
      window.addEventListener("pointermove", move);
      window.addEventListener("pointerup", up);
    },
    [getViewport, setViewport],
  );

  const [connecting, setConnecting] = useState(false);

  const onPaneClick = useCallback(() => {
    const ui = useUiStore.getState();
    if (ui.contextMenu) ui.closeMenu();
    ui.setFocus(null);
    ui.setSelectedLine(null);
  }, []);

  const [draft, setDraft] = useState<{ x: number; y: number; w: number; h: number } | null>(
    null,
  );

  const onPaneMouseDown = useCallback(
    (event: React.PointerEvent) => {
      const ui = useUiStore.getState();
      if (!(event.target as HTMLElement).classList.contains("react-flow__pane")) return;
      if (event.button === 2) {
        startRightPan(event);
        return;
      }
      if (!ui.armedTool || event.button !== 0) return;
      event.preventDefault();

      if (ui.armedTool === "node") {
        placeAt("node", screenToFlowPosition({ x: event.clientX, y: event.clientY }));
        if (!ui.stickyTool) ui.disarm();
        return;
      }
      const origin = { x: event.clientX, y: event.clientY };
      let last = origin;

      const move = (e: PointerEvent) => {
        last = { x: e.clientX, y: e.clientY };
        setDraft({
          x: Math.min(origin.x, last.x),
          y: Math.min(origin.y, last.y),
          w: Math.abs(last.x - origin.x),
          h: Math.abs(last.y - origin.y),
        });
      };
      const up = () => {
        window.removeEventListener("pointermove", move);
        window.removeEventListener("pointerup", up);
        setDraft(null);
        const topLeft = screenToFlowPosition({
          x: Math.min(origin.x, last.x),
          y: Math.min(origin.y, last.y),
        });
        const bottomRight = screenToFlowPosition({
          x: Math.max(origin.x, last.x),
          y: Math.max(origin.y, last.y),
        });
        placeAt(ui.armedTool!, topLeft, {
          width: Math.round(bottomRight.x - topLeft.x),
          height: Math.round(bottomRight.y - topLeft.y),
        });
        if (!useUiStore.getState().stickyTool) useUiStore.getState().disarm();
      };
      window.addEventListener("pointermove", move);
      window.addEventListener("pointerup", up);
    },
    [screenToFlowPosition, startRightPan],
  );

  const onPaneMouseMove = useCallback(
    (event: React.MouseEvent) => {
      useUiStore
        .getState()
        .setCursor(screenToFlowPosition({ x: event.clientX, y: event.clientY }));
    },
    [screenToFlowPosition],
  );

  const openMenu = useCallback(
    (event: React.MouseEvent, target: MenuTarget) => {
      useUiStore.getState().openMenu({
        x: event.clientX,
        y: event.clientY,
        target,
        flowPosition: screenToFlowPosition({ x: event.clientX, y: event.clientY }),
      });
    },
    [screenToFlowPosition],
  );

  return { connecting, setConnecting, draft, onPaneClick, onPaneMouseDown, onPaneMouseMove, openMenu };
}
