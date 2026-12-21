import { useCallback, useEffect, useMemo, useState } from "react";
import { ReactFlowProvider, useReactFlow } from "@xyflow/react";
import { Canvas } from "../canvas/Canvas.tsx";
import type { DiagramDocument, EndpointRole } from "../model/types.js";
import { useProblems } from "../panels/Problems.tsx";
import { saveNow, transaction, useDocumentStore } from "../store/documentStore.js";
import { isEmptyDocument, visibleElementCount } from "../store/emptyDocument.js";
import { countBySeverity } from "../validate/validate.js";
import { CanvasContextMenu, type MenuItem } from "./ContextMenu.tsx";
import { useCommands } from "./commands.js";
import { MergeDialog } from "../dialogs/dialogs.tsx";
import { useInterfaceDb } from "../store/interfaceDb.js";
import { loadInterfaceDatabase, type ImportSummary, type InterfaceDatabase } from "../model/interfaceRegistry.js";
import { exportDocumentMarkdown } from "../export/io.js";
import { MenuBar } from "./MenuBar.tsx";
import { TooltipProvider } from "../components/primitives.tsx";
import { useRoute } from "../app/router.js";
import { ActivityBar, LeftPanel, PropertiesPanel } from "./SidePanels.tsx";
import { StatusBar } from "./StatusBar.tsx";
import { Toolbar } from "./Toolbar.tsx";
import { useUiStore } from "../store/uiStore.js";
import { placeAt } from "./placement.js";
import { InlineEdit } from "../canvas/InlineEdit.tsx";
import { nameError } from "../validate/names.js";
import { Close, DocumentImport, PackageIcon } from "../components/icons.tsx";
import { buildMenu } from "./contextMenus.tsx";
import { DialogHost, type DialogKind } from "./DialogHost.tsx";
import { Walkthrough } from "./Walkthrough.tsx";
import { useShortcuts } from "./useShortcuts.js";
import { makeCanvasDrop, useFileImport } from "./useFileDrop.js";

export function EditorShell({ database }: { database: InterfaceDatabase | null }) {
  return (
    <ReactFlowProvider>
      <TooltipProvider>
        <ShellBody database={database} />
      </TooltipProvider>
    </ReactFlowProvider>
  );
}

function ShellBody({ database }: { database: InterfaceDatabase | null }) {
  const doc = useDocumentStore((s) => s.doc);
  const selection = useDocumentStore((s) => s.selection);
  const setSelection = useDocumentStore((s) => s.setSelection);
  const addEndpoint = useDocumentStore((s) => s.addEndpoint);
  const mergeDocumentAction = useDocumentStore((s) => s.mergeDocument);

  const contextMenu = useUiStore((s) => s.contextMenu);
  const closeMenu = useUiStore((s) => s.closeMenu);
  const hiddenIds = useUiStore((s) => s.hiddenIds);

  const [, navigate] = useRoute();
  const { screenToFlowPosition } = useReactFlow();
  const c = useCommands();

  const [localDb, setLocalDb] = useState(database);
  const [mergeCandidate, setMergeCandidate] = useState<DiagramDocument | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [dialog, setDialog] = useState<DialogKind>(null);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 6000);
    return () => window.clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    useInterfaceDb.getState().setDatabase(localDb);
  }, [localDb]);

  const problems = useProblems(doc, localDb);
  const counts = countBySeverity(problems);
  const exportDisabled = visibleElementCount(doc, hiddenIds) === 0;

  const onImported = useCallback(async (summary: ImportSummary) => {
    setLocalDb(await loadInterfaceDatabase());
    setToast(
      `Imported ${summary.imported} local types, ${summary.shadowing} shadowing bundled ones, ${summary.diverging} diverging.`,
    );
  }, []);

  const onAddEndpoint = useCallback(
    (nodeId: string, role: EndpointRole) => {
      setSelection([nodeId]);
      useUiStore.getState().setAddingEndpoint({ nodeId, role });
    },
    [setSelection],
  );

  const onSelectEndpoint = useCallback(
    (endpointId: string) => {
      const endpoint = useDocumentStore.getState().doc.endpoints.find((e) => e.id === endpointId);
      if (!endpoint) return;
      const ui = useUiStore.getState();
      setSelection([endpoint.nodeId]);
      ui.setFocus(ui.highlightEnabled ? { kind: "endpoint", id: endpointId } : null);
    },
    [setSelection],
  );

  const { handleFile, openFile } = useFileImport(c, onImported, setToast, setMergeCandidate);
  useShortcuts(c, openFile, setDialog);

  const menuItems: MenuItem[] = useMemo(
    () => (contextMenu ? buildMenu(contextMenu.target, contextMenu.flowPosition, selection, doc, c, onAddEndpoint) : []),
    [contextMenu, selection, doc, c, onAddEndpoint],
  );

  const needsFirstNode = doc.packages.length > 0 && doc.nodes.length === 0;

  const createPackage = () => {
    c.addPackage();
    const id = useDocumentStore.getState().selection[0];
    if (id) window.setTimeout(() => useUiStore.getState().requestRename(id), 50);
    window.setTimeout(() => c.fit(), 60);
  };

  const goHome = () => void saveNow().then(() => navigate({ kind: "landing" }));

  return (
    <div className="app">
      <MenuBar
        commands={c}
        exportDisabled={exportDisabled}
        onHome={goHome}
        onNewDocument={() => (isEmptyDocument(doc) ? undefined : setDialog("new"))}
        onImportDiagram={(file) => void handleFile(file, c.centre())}
        onImportInterfaces={() => setDialog("interfaces")}
        onExportImage={() => setDialog("image")}
        onExportJson={() => setDialog("json")}
        onExportMarkdown={() => exportDocumentMarkdown(doc)}
        onExportWorkspace={() => setDialog("workspace")}
        onShortcuts={() => setDialog("shortcuts")}
        onAbout={() => setDialog("about")}
        onVersions={() => setDialog("versions")}
        onDeleteEverything={() => setDialog("wipe")}
      />
      <Toolbar
        commands={c}
        exportDisabled={exportDisabled}
        onExportImage={() => setDialog("image")}
        onExportJson={() => setDialog("json")}
        onExportMarkdown={() => exportDocumentMarkdown(doc)}
        onExportWorkspace={() => setDialog("workspace")}
      />

      <div className="workbench">
        <ActivityBar problemCount={counts.error + counts.warning} errorCount={counts.error} />
        <LeftPanel database={localDb} problems={problems} onImported={(s) => void onImported(s)} />

        <CanvasContextMenu
          items={menuItems}
          onOpen={(event) => {
            if (!useUiStore.getState().contextMenu) {
              useUiStore.getState().openMenu({
                x: event.clientX,
                y: event.clientY,
                target: { kind: "pane" },
                flowPosition: screenToFlowPosition({ x: event.clientX, y: event.clientY }),
              });
            }
          }}
          onClose={closeMenu}
        >
          <main
            className="canvas-host"
            onDragOver={(event) => event.preventDefault()}
            onDrop={makeCanvasDrop(screenToFlowPosition, addEndpoint, handleFile)}
          >
            <Canvas onAddEndpoint={onAddEndpoint} onSelectEndpoint={onSelectEndpoint} inspectorOpen={false} />
            {isEmptyDocument(doc) && (
              <div className="canvas-empty">
                <div className="start-card">
                  <strong className="start-card-title">Start a ROS 2 diagram</strong>
                  <div className="start-card-actions">
                    <button type="button" className="btn btn-primary" data-tour="start" onClick={createPackage}>
                      <PackageIcon size={16} />
                      Create package
                    </button>
                    <button type="button" className="btn" onClick={openFile}>
                      <DocumentImport size={16} />
                      Import .json
                    </button>
                  </div>
                </div>
              </div>
            )}
            {needsFirstNode && <FirstNodeHint />}
          </main>
        </CanvasContextMenu>

        <PropertiesPanel database={localDb} />
      </div>

      <StatusBar errors={counts.error} warnings={counts.warning} />
      <Walkthrough />

      {mergeCandidate && (
        <MergeDialog
          base={doc}
          incoming={mergeCandidate}
          onCancel={() => setMergeCandidate(null)}
          onConfirm={(prefix) => {
            mergeDocumentAction(mergeCandidate, prefix);
            setMergeCandidate(null);
          }}
        />
      )}

      <DialogHost
        dialog={dialog}
        doc={doc}
        selection={selection}
        hiddenIds={hiddenIds}
        onClose={() => setDialog(null)}
        onImported={(summary) => void onImported(summary)}
      />

      {toast && (
        <div className="toast" role="status" onClick={() => setToast(null)}>
          {toast}
        </div>
      )}
    </div>
  );
}

function FirstNodeHint() {
  const packages = useDocumentStore((s) => s.doc.packages);
  const update = useDocumentStore((s) => s.updatePackage);
  const [closed, setClosed] = useState<string | null>(null);
  const latest = packages[packages.length - 1];
  if (!latest || closed === latest.id) return null;
  const add = (language: "python" | "cpp") => {
    const at = latest.visual.position;
    const id = useDocumentStore
      .getState()
      .addNode({ packageId: latest.id, language }, { x: at.x + 40, y: at.y + 50 });
    useDocumentStore.getState().setSelection([id]);
  };
  return (
    <div className="canvas-hint">
      <PackageIcon size={16} />
      <InlineEdit
        elementId={latest.id}
        className="canvas-hint-name mono"
        title="Double-click to rename"
        value={latest.name}
        validate={(v) => nameError("token", v)}
        onCommit={(name) => update(latest.id, { name })}
      />
      <span className="canvas-hint-muted">is empty. Add a node:</span>
      <button type="button" className="btn btn-sm" onClick={() => add("python")}>
        Python node
      </button>
      <button type="button" className="btn btn-sm" onClick={() => add("cpp")}>
        C++ node
      </button>
      <button
        type="button"
        className="btn btn-icon btn-sm canvas-hint-close"
        aria-label="Close"
        title="Close"
        onClick={() => setClosed(latest.id)}
      >
        <Close size={14} />
      </button>
    </div>
  );
}
