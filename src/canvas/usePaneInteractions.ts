import { useCallback, useState } from "react";
import { useReactFlow } from "@xyflow/react";
import { placeAt } from "../editor/placement.js";
import { useUiStore, type MenuTarget } from "../store/uiStore.js";

export function usePaneInteractions() {
  const { screenToFlowPosition } = useReactFlow();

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
      if (!ui.armedTool || event.button !== 0) return;
      if (!(event.target as HTMLElement).classList.contains("react-flow__pane")) return;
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
    [screenToFlowPosition],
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
