import { useReactFlow, useViewport } from "@xyflow/react";
import {
  AlertTriangle,
  FolderTree,
  Highlighter,
  Layers,
  Map,
  Maximize2,
  Minus,
  Plus,
  Spline,
} from "lucide-react";
import { strings } from "../i18n/strings.js";
import { useDocumentStore } from "../store/documentStore.js";
import { Button, Tooltip } from "./primitives.tsx";
import { useUiStore, type DrawerTab } from "./uiStore.js";

const TAB_ICON = {
  explorer: FolderTree,
  interfaces: Layers,
  problems: AlertTriangle,
} as const;

const TABS: DrawerTab[] = ["explorer", "interfaces", "problems"];

export function StatusBar({ problemCount }: { problemCount: number }) {
  const { zoomIn, zoomOut, fitView } = useReactFlow();
  const { zoom } = useViewport();
  const drawerOpen = useUiStore((s) => s.drawerOpen);
  const drawerTab = useUiStore((s) => s.drawerTab);
  const toggleDrawer = useUiStore((s) => s.toggleDrawer);
  const showMinimap = useUiStore((s) => s.showMinimap);
  const highlightEnabled = useUiStore((s) => s.highlightEnabled);
  const toggleHighlight = useUiStore((s) => s.toggleHighlight);
  const autoEdgesEnabled = useUiStore((s) => s.autoEdgesEnabled);
  const toggleAutoEdges = useUiStore((s) => s.toggleAutoEdges);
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
      {TABS.map((tab) => {
        const Icon = TAB_ICON[tab];
        return (
        <Button
          key={tab}
          variant="ghost"
          className="btn-sm"
          active={drawerOpen && drawerTab === tab}
          onClick={() => toggleDrawer(tab)}
        >
          <Icon size={13} />
          {strings.panels[tab]}
          {tab === "problems" && problemCount > 0 ? ` (${problemCount})` : ""}
        </Button>
        );
      })}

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
        <Tooltip label={strings.editor.autoEdges} side="bottom">
          <Button
            variant="ghost"
            className="btn-sm"
            active={autoEdgesEnabled}
            aria-label={strings.editor.autoEdges}
            aria-pressed={autoEdgesEnabled}
            onClick={toggleAutoEdges}
            // The plain ghost button has no "on" look, so the state is spelled
            // out: a green dot and full-strength text when on, greyed when off.
            style={{
              color: autoEdgesEnabled ? "var(--text)" : "var(--text-muted)",
              opacity: autoEdgesEnabled ? 1 : 0.7,
            }}
          >
            <span
              aria-hidden
              style={{
                width: 8,
                height: 8,
                borderRadius: 999,
                background: autoEdgesEnabled ? "var(--success, #22a06b)" : "transparent",
                border: `1.5px solid ${autoEdgesEnabled ? "var(--success, #22a06b)" : "var(--text-muted)"}`,
                flex: "none",
              }}
            />
            <Spline size={14} />
            {strings.editor.autoEdgesShort}
            <span style={{ fontWeight: 600, minWidth: 24, textAlign: "left" }}>
              {autoEdgesEnabled ? strings.editor.on : strings.editor.off}
            </span>
          </Button>
        </Tooltip>
        <Tooltip label={strings.editor.highlight} side="bottom">
          <Button
            variant="ghost"
            className="btn-sm"
            active={highlightEnabled}
            aria-label={strings.editor.highlight}
            onClick={toggleHighlight}
          >
            <Highlighter size={14} />
          </Button>
        </Tooltip>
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
