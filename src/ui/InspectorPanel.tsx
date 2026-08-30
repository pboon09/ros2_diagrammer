import { useCallback } from "react";
import { Pin, PinOff } from "lucide-react";
import { strings } from "../i18n/strings.js";
import { Inspector } from "../panels/Inspector.tsx";
import type { InterfaceDatabase } from "./interfaceRegistry.js";
import { Button, Tooltip } from "./primitives.tsx";
import { useUiStore } from "./uiStore.js";

/** Rendered only when something is selected or the user pinned it open. */
export function InspectorPanel({ database }: { database: InterfaceDatabase | null }) {
  const pinned = useUiStore((s) => s.inspectorPinned);
  const setPinned = useUiStore((s) => s.setInspectorPinned);
  const width = useUiStore((s) => s.inspectorWidth);
  const setWidth = useUiStore((s) => s.setInspectorWidth);

  const onResizeDown = useCallback(
    (event: React.PointerEvent) => {
      event.preventDefault();
      const move = (e: PointerEvent) => setWidth(window.innerWidth - e.clientX);
      const up = () => {
        window.removeEventListener("pointermove", move);
        window.removeEventListener("pointerup", up);
      };
      window.addEventListener("pointermove", move);
      window.addEventListener("pointerup", up);
    },
    [setWidth],
  );

  return (
    <aside
      className="overlay overlay-panel inspector-panel"
      style={{
        top: 48,
        right: 0,
        bottom: 32,
        width,
        // Nine 28px buttons plus dividers need 258px. A 16px gutter leaves 248
        // at the narrowest width, so the gutter tightens there and nowhere else.
        ["--gutter" as string]: width < 320 ? "8px" : "16px",
        borderTopWidth: 0,
        borderBottomWidth: 0,
        borderRightWidth: 0,
        zIndex: 20,
      }}
    >
      <div
        className="inspector-resizer"
        onPointerDown={onResizeDown}
        role="separator"
        aria-label={strings.editor.resizePanel}
      />

      <div className="inspector-head">
        <span className="panel-heading" style={{ color: "var(--text-muted)" }}>
          {strings.panels.inspector}
        </span>
        <Tooltip label={strings.editor.pinInspector} shortcut="]" side="bottom">
          <Button
            variant="icon"
            className="ml-auto"
            active={pinned}
            aria-label={strings.editor.pinInspector}
            onClick={() => setPinned(!pinned)}
          >
            {pinned ? <Pin size={15} /> : <PinOff size={15} />}
          </Button>
        </Tooltip>
      </div>
      <div className="inspector-body">
        <Inspector database={database} />
      </div>
    </aside>
  );
}
