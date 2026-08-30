import { useCallback } from "react";
import { X } from "lucide-react";
import { strings } from "../i18n/strings.js";
import { Explorer } from "../panels/Explorer.tsx";
import { Problems } from "../panels/Problems.tsx";
import type { Problem } from "../validate.js";
import { InterfacesPanel } from "./InterfacesPanel.tsx";
import type { ImportSummary } from "./interfaceRegistry.js";
import type { InterfaceDatabase } from "./interfaceRegistry.js";
import { Button } from "./primitives.tsx";
import { useUiStore, type DrawerTab } from "./uiStore.js";

const TABS: DrawerTab[] = ["explorer", "interfaces", "problems"];

export function LeftDrawer({
  database,
  problems,
  onImported,
}: {
  database: InterfaceDatabase | null;
  problems: Problem[];
  onImported: (summary: ImportSummary) => void;
}) {
  const open = useUiStore((s) => s.drawerOpen);
  const tab = useUiStore((s) => s.drawerTab);
  const setDrawer = useUiStore((s) => s.setDrawer);
  const hiddenIds = useUiStore((s) => s.hiddenIds);
  const toggleHidden = useUiStore((s) => s.toggleHidden);
  const isolatedName = useUiStore((s) => s.isolatedName);
  const setIsolated = useUiStore((s) => s.setIsolated);
  const width = useUiStore((s) => s.drawerWidth);
  const setDrawerWidth = useUiStore((s) => s.setDrawerWidth);

  const onResizeDown = useCallback(
    (event: React.PointerEvent) => {
      event.preventDefault();
      const move = (e: PointerEvent) => setDrawerWidth(e.clientX - 48);
      const up = () => {
        window.removeEventListener("pointermove", move);
        window.removeEventListener("pointerup", up);
      };
      window.addEventListener("pointermove", move);
      window.addEventListener("pointerup", up);
    },
    [setDrawerWidth],
  );

  return (
    <aside
      className="overlay overlay-panel flex flex-col p-2"
      aria-hidden={!open}
      style={{
        top: 48,
        left: 48,
        bottom: 32,
        width,
        // On a narrow window the panels would eat the canvas at their stored
        // width, so each one gives way rather than squeezing the drawing area.
        maxWidth: "calc(100vw - 48px - 200px)",
        borderTopWidth: 0,
        borderBottomWidth: 0,
        transformOrigin: "bottom left",
        transform: open ? "translateY(0)" : "translateY(110%)",
        visibility: open ? "visible" : "hidden",
        transition:
          "transform 200ms cubic-bezier(0.2, 0, 0, 1), opacity 200ms cubic-bezier(0.2, 0, 0, 1), visibility 200ms",
        opacity: open ? 1 : 0,
        zIndex: 20,
      }}
    >
      <div className="flex items-center gap-1 mb-2">
        {TABS.map((name) => (
          <Button
            key={name}
            variant="ghost"
            className="btn-sm"
            active={tab === name}
            onClick={() => setDrawer(true, name)}
          >
            {strings.panels[name]}
          </Button>
        ))}
        <Button
          variant="icon"
          className="ml-auto"
          aria-label={strings.editor.closeDrawer}
          onClick={() => setDrawer(false)}
        >
          <X size={15} />
        </Button>
      </div>

      <div
        className="drawer-resizer"
        onPointerDown={onResizeDown}
        role="separator"
        aria-label={strings.editor.resizePanel}
      />

      <div className="flex-1 min-h-0 overflow-hidden">
        {tab === "explorer" && (
          <Explorer
            hiddenIds={hiddenIds}
            onToggleHidden={toggleHidden}
            isolatedName={isolatedName}
            onIsolate={setIsolated}
          />
        )}
        {tab === "interfaces" && (
          <InterfacesPanel database={database} onImported={onImported} />
        )}
        {tab === "problems" && <Problems problems={problems} />}
      </div>
    </aside>
  );
}
