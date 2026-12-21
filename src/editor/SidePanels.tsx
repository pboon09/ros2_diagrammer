import { useCallback, useState, type ReactNode } from "react";
import { useShallow } from "zustand/react/shallow";
import { strings } from "../i18n/strings.js";
import type { DiagramDocument } from "../model/types.js";
import { Explorer } from "../panels/Explorer.tsx";
import { Inspector } from "../panels/inspector/Inspector.tsx";
import { Problems } from "../panels/Problems.tsx";
import { useDocumentStore } from "../store/documentStore.js";
import type { Problem } from "../validate/validate.js";
import { deviceCategoryOf, fileTypeOf } from "./elementKinds.js";
import { Add, Close, Layers, Tree, Warning } from "../components/icons.tsx";
import type { ImportSummary, InterfaceDatabase } from "../model/interfaceRegistry.js";
import { InterfacesPanel } from "../panels/interfaces/InterfacesPanel.tsx";
import { Button, Tooltip } from "../components/primitives.tsx";
import { LibraryPanel } from "../panels/library/LibraryPanel.tsx";
import { useUiStore, type DrawerTab } from "../store/uiStore.js";
import { showDrawerTab, toggleLibrary, useLibraryStore } from "./libraryStore.js";

const TABS: { tab: DrawerTab; icon: ReactNode; label: string; short: string; hint: string }[] = [
  {
    tab: "explorer",
    icon: <Tree size={22} />,
    label: strings.panels.explorer,
    short: "Explorer",
    hint: "Everything in the diagram: packages, nodes, topics, hardware, files",
  },
  {
    tab: "interfaces",
    icon: <Layers size={22} />,
    label: strings.panels.interfaces,
    short: "Interfaces",
    hint: "Message, service and action types",
  },
  {
    tab: "problems",
    icon: <Warning size={22} />,
    label: strings.panels.problems,
    short: "Problems",
    hint: "Errors and warnings in the diagram",
  },
];

function useResize(edge: "right" | "left", setWidth: (w: number) => void) {
  const [dragging, setDragging] = useState(false);
  const onPointerDown = useCallback(
    (event: React.PointerEvent) => {
      event.preventDefault();
      const panel = (event.currentTarget as HTMLElement).parentElement;
      const rect = panel?.getBoundingClientRect();
      if (!rect) return;
      setDragging(true);
      const move = (e: PointerEvent) =>
        setWidth(edge === "right" ? e.clientX - rect.left : rect.right - e.clientX);
      const up = () => {
        setDragging(false);
        window.removeEventListener("pointermove", move);
        window.removeEventListener("pointerup", up);
      };
      window.addEventListener("pointermove", move);
      window.addEventListener("pointerup", up);
    },
    [edge, setWidth],
  );
  return { onPointerDown, dragging };
}

export function ActivityBar({ problemCount, errorCount }: { problemCount: number; errorCount: number }) {
  const open = useUiStore((s) => s.drawerOpen);
  const tab = useUiStore((s) => s.drawerTab);
  const libraryActive = useLibraryStore((s) => s.active);
  const libraryOpen = open && libraryActive;
  return (
    <nav className="activity-bar" aria-label="Panels">
      <Tooltip label="Add packages, nodes, hardware and files" side="right">
        <button
          type="button"
          className={`activity-btn${libraryOpen ? " is-active" : ""}`}
          aria-label="Library"
          data-tour="add"
          aria-pressed={libraryOpen}
          onClick={toggleLibrary}
        >
          <Add size={22} />
          <span className="activity-label">Add</span>
        </button>
      </Tooltip>
      {TABS.map(({ tab: t, icon, label, short, hint }) => {
        const active = open && !libraryActive && tab === t;
        return (
          <Tooltip key={t} label={hint} side="right">
            <button
              type="button"
              className={`activity-btn${active ? " is-active" : ""}`}
              aria-label={label}
              aria-pressed={active}
              data-tour={t === "explorer" ? "explorer" : undefined}
              onClick={() => showDrawerTab(t)}
            >
              {icon}
              <span className="activity-label">{short}</span>
              {t === "problems" && problemCount > 0 && (
                <span className={`count ${errorCount > 0 ? "is-error" : "is-warning"}`}>{problemCount}</span>
              )}
            </button>
          </Tooltip>
        );
      })}
    </nav>
  );
}

export function LeftPanel({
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
  const width = useUiStore((s) => s.drawerWidth);
  const setDrawerWidth = useUiStore((s) => s.setDrawerWidth);
  const hiddenIds = useUiStore((s) => s.hiddenIds);
  const toggleHidden = useUiStore((s) => s.toggleHidden);
  const isolatedName = useUiStore((s) => s.isolatedName);
  const setIsolated = useUiStore((s) => s.setIsolated);
  const libraryActive = useLibraryStore((s) => s.active);
  const resize = useResize("right", setDrawerWidth);

  if (!open) return null;
  const label = libraryActive ? "Library" : (TABS.find((t) => t.tab === tab)?.label ?? "");

  return (
    <aside className="side-panel is-left" style={{ width }} aria-label={label}>
      <div className="panel-header">
        <span className="panel-title">{label}</span>
        <span className="panel-actions">
          <Button variant="icon" className="btn-sm" aria-label={strings.editor.closeDrawer} onClick={() => setDrawer(false)}>
            <Close size={16} />
          </Button>
        </span>
      </div>
      <div className="panel-body">
        {libraryActive && <LibraryPanel />}
        {!libraryActive && tab === "explorer" && (
          <Explorer
            hiddenIds={hiddenIds}
            onToggleHidden={toggleHidden}
            isolatedName={isolatedName}
            onIsolate={setIsolated}
          />
        )}
        {!libraryActive && tab === "interfaces" && <InterfacesPanel database={database} onImported={onImported} />}
        {!libraryActive && tab === "problems" && <Problems problems={problems} />}
      </div>
      <div
        className={`panel-resizer${resize.dragging ? " is-dragging" : ""}`}
        onPointerDown={resize.onPointerDown}
        role="separator"
        aria-orientation="vertical"
        aria-label={strings.editor.resizePanel}
      />
    </aside>
  );
}

export function PropertiesPanel({ database }: { database: InterfaceDatabase | null }) {
  const open = useUiStore((s) => s.inspectorPinned);
  const setOpen = useUiStore((s) => s.setInspectorPinned);
  const width = useUiStore((s) => s.inspectorWidth);
  const setWidth = useUiStore((s) => s.setInspectorWidth);
  const { title, subtitle } = useDocumentStore(
    useShallow((s) => describeSelection(s.doc, s.selection)),
  );
  const resize = useResize("left", setWidth);

  if (!open) return null;
  return (
    <aside className="side-panel is-right" style={{ width }} aria-label="Properties">
      <div
        className={`panel-resizer${resize.dragging ? " is-dragging" : ""}`}
        onPointerDown={resize.onPointerDown}
        role="separator"
        aria-orientation="vertical"
        aria-label={strings.editor.resizePanel}
      />
      <div className="panel-header">
        <span className="panel-title" title={title}>{title}</span>
        <span className="panel-sub">{subtitle}</span>
        <span className="panel-actions">
          <Button variant="icon" className="btn-sm" aria-label="Close properties" onClick={() => setOpen(false)}>
            <Close size={16} />
          </Button>
        </span>
      </div>
      <div className="props-body">
        <Inspector database={database} />
      </div>
    </aside>
  );
}

function describeSelection(doc: DiagramDocument, selection: string[]): { title: string; subtitle: string } {
  if (selection.length === 0) return { title: "Diagram", subtitle: doc.document.rosDistro || "" };
  if (selection.length > 1) return { title: `${selection.length} selected`, subtitle: "" };
  const id = selection[0]!;
  const node = doc.nodes.find((n) => n.id === id);
  if (node) {
    const kind = node.kind === "lifecycle" ? "Lifecycle node" : node.kind === "component" ? "Component" : "Node";
    return { title: node.nodeName, subtitle: kind };
  }
  const pkg = doc.packages.find((p) => p.id === id);
  if (pkg) return { title: pkg.name, subtitle: pkg.kind === "interface" ? "Interface package" : "Package" };
  const device = doc.devices.find((d) => d.id === id);
  if (device) return { title: device.name, subtitle: deviceCategoryOf(device.category).label };
  const file = doc.files.find((f) => f.id === id);
  if (file) return { title: file.name, subtitle: fileTypeOf(file.fileType).label };
  const annotation = doc.annotations.find((a) => a.id === id);
  if (annotation) {
    const kind = annotation.kind === "text" ? "Text" : annotation.kind === "image" ? "Image" : "Frame";
    return { title: annotation.kind === "text" ? annotation.text || kind : kind, subtitle: kind === "Text" ? "Text" : "" };
  }
  const connection = doc.connections.find((c) => c.id === id);
  if (connection) return { title: connection.label || "Arrow", subtitle: connection.auto ? "Automatic arrow" : "Arrow" };
  return { title: "Properties", subtitle: "" };
}
