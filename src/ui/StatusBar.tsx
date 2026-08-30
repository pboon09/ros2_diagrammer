import { useReactFlow, useViewport } from "@xyflow/react";
import { Layers, Map, Minus, Plus, Maximize2 } from "lucide-react";
import { strings } from "../i18n/strings.js";
import { useDocumentStore } from "../store/documentStore.js";
import { Button, Tooltip } from "./primitives.tsx";
import { useUiStore, type DrawerTab } from "./uiStore.js";

const TABS: DrawerTab[] = ["explorer", "interfaces", "problems"];

export function StatusBar({ problemCount }: { problemCount: number }) {
  const { zoomIn, zoomOut, fitView } = useReactFlow();
  const { zoom } = useViewport();
  const drawerOpen = useUiStore((s) => s.drawerOpen);
  const drawerTab = useUiStore((s) => s.drawerTab);
  const toggleDrawer = useUiStore((s) => s.toggleDrawer);
  const showMinimap = useUiStore((s) => s.showMinimap);
  const toggleMinimap = useUiStore((s) => s.toggleMinimap);
  const selectionCount = useDocumentStore((s) => s.selection.length);

  return (
    <footer
      className="overlay flex items-center gap-1 px-2"
      style={{
        left: 0,
        right: 0,
        bottom: 0,
        height: 32,
        background: "var(--surface)",
        borderTop: "1px solid var(--border)",
        fontSize: 13,
        zIndex: 30,
      }}
    >
      {TABS.map((tab) => (
        <Button
          key={tab}
          variant="ghost"
          className="btn-sm"
          active={drawerOpen && drawerTab === tab}
          onClick={() => toggleDrawer(tab)}
        >
          <Layers size={13} />
          {strings.panels[tab]}
          {tab === "problems" && problemCount > 0 ? ` (${problemCount})` : ""}
        </Button>
      ))}

      <span style={{ color: "var(--text-muted)", marginLeft: 12 }}>
        {selectionCount > 0 ? strings.editor.selected(selectionCount) : ""}
      </span>

      <div className="ml-auto flex items-center gap-1">
        <Tooltip label={strings.editor.zoomOut} side="bottom">
          <Button variant="ghost" className="btn-sm" aria-label={strings.editor.zoomOut} onClick={() => zoomOut()}>
            <Minus size={14} />
          </Button>
        </Tooltip>
        <Tooltip label={strings.editor.fitView} side="bottom">
          <Button variant="ghost" className="btn-sm" aria-label={strings.editor.fitView} onClick={() => fitView({ padding: 0.2 })}>
            <Maximize2 size={13} />
          </Button>
        </Tooltip>
        <Tooltip label={strings.editor.zoomIn} side="bottom">
          <Button variant="ghost" className="btn-sm" aria-label={strings.editor.zoomIn} onClick={() => zoomIn()}>
            <Plus size={14} />
          </Button>
        </Tooltip>
        <span
          className="mono"
          style={{ width: 52, textAlign: "right", color: "var(--text-muted)" }}
        >
          {Math.round(zoom * 100)}%
        </span>
        <Tooltip label={strings.editor.minimap} side="bottom">
          <Button
            variant="ghost"
            className="btn-sm"
            active={showMinimap}
            aria-label={strings.editor.minimap}
            onClick={toggleMinimap}
          >
            <Map size={14} />
          </Button>
        </Tooltip>
      </div>
    </footer>
  );
}
