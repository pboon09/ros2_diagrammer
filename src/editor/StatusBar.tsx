import { useMemo } from "react";
import { useViewport } from "@xyflow/react";
import { strings } from "../i18n/strings.js";
import { useDocumentStore } from "../store/documentStore.js";
import { ErrorIcon, Warning } from "../components/icons.tsx";
import { useUiStore } from "../store/uiStore.js";

export function StatusBar({ errors, warnings }: { errors: number; warnings: number }) {
  const { zoom } = useViewport();
  const nodes = useDocumentStore((s) => s.doc.nodes.length);
  const endpoints = useDocumentStore((s) => s.doc.endpoints);
  const distro = useDocumentStore((s) => s.doc.document.rosDistro);
  const snap = useDocumentStore((s) => s.doc.settings.snapToGrid);
  const updateSettings = useDocumentStore((s) => s.updateSettings);
  const selectionCount = useDocumentStore((s) => s.selection.length);
  const cursor = useUiStore((s) => s.cursor);
  const setDrawer = useUiStore((s) => s.setDrawer);
  const armedTool = useUiStore((s) => s.armedTool);

  const topics = useMemo(() => {
    const names = new Set<string>();
    for (const e of endpoints) if (e.role === "publisher" || e.role === "subscriber") names.add(e.name);
    return names.size;
  }, [endpoints]);

  return (
    <footer className="statusbar">
      <button className={`status-item${errors ? " is-error" : ""}`} onClick={() => setDrawer(true, "problems")} title="Show problems">
        <ErrorIcon size={16} />
        {errors}
      </button>
      <button className={`status-item${warnings ? " is-warning" : ""}`} onClick={() => setDrawer(true, "problems")} title="Show problems">
        <Warning size={16} />
        {warnings}
      </button>
      <span className="status-sep" />
      <span className="status-item">
        {nodes} {nodes === 1 ? "node" : "nodes"} · {topics} {topics === 1 ? "topic" : "topics"}
      </span>
      {selectionCount > 0 && (
        <>
          <span className="status-sep" />
          <span className="status-item">{strings.editor.selected(selectionCount)}</span>
        </>
      )}
      {armedTool && (
        <>
          <span className="status-sep" />
          <span className="status-item">
            Click or drag on the canvas to place {strings.add[armedTool].toLowerCase()} · Esc to cancel
          </span>
        </>
      )}

      <span className="status-spacer" />

      {cursor && (
        <span className="status-item hide-sm mono" style={{ fontSize: 11 }}>
          x {Math.round(cursor.x)} · y {Math.round(cursor.y)}
        </span>
      )}
      <button className="status-item hide-sm" onClick={() => updateSettings({ snapToGrid: !snap })} title="Toggle snap to grid">
        Snap {snap ? "on" : "off"}
      </button>
      <span className="status-item hide-sm">ROS 2 {distro ? distro[0]!.toUpperCase() + distro.slice(1) : ""}</span>
      <span className="status-item mono" style={{ fontSize: 11 }}>{Math.round(zoom * 100)}%</span>
    </footer>
  );
}
