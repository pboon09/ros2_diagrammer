import { useCallback, useEffect, useState } from "react";
import { ReactFlowProvider } from "@xyflow/react";
import { Redo2, Undo2 } from "lucide-react";
import { Canvas } from "../flow/Canvas.tsx";
import { strings } from "../i18n/strings.js";
import type { DiagramDocument, EndpointRole } from "../model/types.js";
import { Explorer } from "../panels/Explorer.tsx";
import { Inspector } from "../panels/Inspector.tsx";
import { Problems, useProblems } from "../panels/Problems.tsx";
import { putAsset } from "../store/db.js";
import { saveNow, useDocumentStore } from "../store/documentStore.js";
import { countBySeverity } from "../validate.js";
import { ExportImageDialog, MergeDialog } from "./dialogs.tsx";
import {
  importLocalDatabase,
  loadInterfaceDatabase,
  type InterfaceDatabase,
} from "./interfaceRegistry.js";
import { exportDocumentJson, importDocumentJson } from "./io.js";
import { useTheme } from "./useTheme.js";

type Tab = "explorer" | "interfaces" | "problems";

export function EditorView({ database }: { database: InterfaceDatabase | null }) {
  const doc = useDocumentStore((s) => s.doc);
  const selection = useDocumentStore((s) => s.selection);
  const store = useDocumentStore();
  const temporal = useDocumentStore.temporal;
  const { cycle } = useTheme();

  const [tab, setTab] = useState<Tab>("explorer");
  const [hiddenIds, setHiddenIds] = useState<Set<string>>(new Set());
  const [isolated, setIsolated] = useState<string | null>(null);
  const [mergeCandidate, setMergeCandidate] = useState<DiagramDocument | null>(null);
  const [showExport, setShowExport] = useState(false);
  const [banner, setBanner] = useState(
    () => localStorage.getItem("ros2diagrammer.banner") !== "dismissed",
  );
  const [toast, setToast] = useState<string | null>(null);
  const [localDb, setLocalDb] = useState(database);

  const problems = useProblems(doc, localDb);
  const counts = countBySeverity(problems);

  const toggleHidden = useCallback((id: string) => {
    setHiddenIds((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const onAddEndpoint = useCallback(
    (nodeId: string, role: EndpointRole) => {
      const id = store.addEndpoint(nodeId, role);
      store.setSelection([nodeId]);
      return id;
    },
    [store],
  );

  const onSelectEndpoint = useCallback(
    (endpointId: string) => {
      const endpoint = doc.endpoints.find((e) => e.id === endpointId);
      if (endpoint) store.setSelection([endpoint.nodeId]);
    },
    [doc.endpoints, store],
  );

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const typing =
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.isContentEditable);
      const meta = event.metaKey || event.ctrlKey;

      if (meta && event.key.toLowerCase() === "z") {
        event.preventDefault();
        if (event.shiftKey) temporal.getState().redo();
        else temporal.getState().undo();
        return;
      }
      if (meta && event.key.toLowerCase() === "s") {
        event.preventDefault();
        void exportDocumentJson(doc);
        return;
      }
      if (meta && event.key.toLowerCase() === "e") {
        event.preventDefault();
        setShowExport(true);
        return;
      }
      if (typing) return;
      if (event.key === "Delete" || event.key === "Backspace") {
        if (selection.length) store.deleteElements(selection);
      } else if (event.key.toLowerCase() === "n") store.addNode();
      else if (event.key.toLowerCase() === "p") store.addPackage();
      else if (event.key.toLowerCase() === "d") store.addDevice();
      else if (event.key.toLowerCase() === "t") store.addAnnotation();
      else if (event.key === "Escape") store.setSelection([]);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [doc, selection, store, temporal]);

  const onDropFile = async (file: File) => {
    if (file.type.startsWith("image/")) {
      const assetId = await putAsset(file, file.name);
      store.addAnnotation({ kind: "image", imageAssetId: assetId, text: file.name });
      return;
    }
    const text = await file.text();
    if (file.name.includes("interfaces") || file.name.startsWith("my_")) {
      try {
        const summary = await importLocalDatabase(text);
        setLocalDb(await loadInterfaceDatabase());
        setToast(
          `Imported ${summary.imported} local types, ${summary.shadowing} shadowing bundled ones, ${summary.diverging} diverging.`,
        );
      } catch (error) {
        setToast((error as Error).message);
      }
      return;
    }
    const result = await importDocumentJson(text);
    if (!result.ok) {
      setToast(`${result.errors[0]?.path}: ${result.errors[0]?.message}`);
      return;
    }
    setMergeCandidate(result.document);
  };

  return (
    <div
      className="h-full flex flex-col"
      onDragOver={(event) => event.preventDefault()}
      onDrop={(event) => {
        event.preventDefault();
        const file = event.dataTransfer.files[0];
        if (file) void onDropFile(file);
      }}
    >
      <header
        className="flex items-center gap-3 px-3 py-2 text-[12px]"
        style={{ borderBottom: "1px solid var(--border)", background: "var(--surface)" }}
      >
        <img src="/logo-square.png" alt="" style={{ height: 22, borderRadius: 4 }} />
        <input
          className="field mono"
          style={{ width: 220 }}
          value={doc.document.name}
          onChange={(event) => store.setDocumentMeta({ name: event.target.value })}
        />
        <button className="btn" aria-label={strings.editor.undo} onClick={() => temporal.getState().undo()}>
          <Undo2 size={13} />
        </button>
        <button className="btn" aria-label={strings.editor.redo} onClick={() => temporal.getState().redo()}>
          <Redo2 size={13} />
        </button>
        <span style={{ color: "var(--text-muted)" }}>
          {store.saveState === "saving"
            ? strings.editor.saving
            : store.saveState === "failed"
              ? strings.editor.saveFailed
              : store.restoredFromBrowser
                ? strings.editor.restored
                : strings.editor.saved}
        </span>
        {store.saveState === "failed" && (
          <button className="btn" onClick={() => void saveNow()}>
            {strings.editor.retry}
          </button>
        )}
        <button className="btn ml-auto" onClick={() => setTab("problems")}>
          {strings.editor.validate} · {counts.error}E {counts.warning}W
        </button>
        <label className="btn cursor-pointer">
          Import
          <input
            type="file"
            accept=".json"
            className="hidden"
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) void onDropFile(file);
            }}
          />
        </label>
        <button className="btn" onClick={() => void exportDocumentJson(doc)}>
          Export JSON
        </button>
        <button className="btn" onClick={() => setShowExport(true)}>
          Export PNG
        </button>
        <button className="btn" onClick={cycle} aria-label="Toggle theme">
          Theme
        </button>
      </header>

      {banner && (
        <div
          className="px-3 py-1.5 text-[12px] flex items-center gap-2"
          style={{ background: "var(--brand-50)", color: "#5e2000" }}
        >
          {strings.editor.noAccountBanner}
          <button
            className="btn ml-auto py-0"
            onClick={() => {
              localStorage.setItem("ros2diagrammer.banner", "dismissed");
              setBanner(false);
            }}
          >
            {strings.editor.dismiss}
          </button>
        </div>
      )}

      <div className="flex-1 flex min-h-0">
        <aside
          className="panel p-2 overflow-hidden flex flex-col"
          style={{ width: 300, borderRight: "1px solid var(--border)" }}
        >
          <div className="flex gap-1 mb-2">
            {(["explorer", "interfaces", "problems"] as Tab[]).map((name) => (
              <button
                key={name}
                className="btn py-0 text-[11px]"
                style={{ background: tab === name ? "var(--surface-2)" : undefined }}
                onClick={() => setTab(name)}
              >
                {strings.panels[name]}
              </button>
            ))}
          </div>

          {tab === "explorer" && (
            <Explorer
              hiddenIds={hiddenIds}
              onToggleHidden={toggleHidden}
              isolatedName={isolated}
              onIsolate={setIsolated}
            />
          )}
          {tab === "interfaces" && (
            <InterfacesTab
              database={localDb}
              onImported={async (summary) => {
                setLocalDb(await loadInterfaceDatabase());
                setToast(
                  `Imported ${summary.imported} local types, ${summary.shadowing} shadowing, ${summary.diverging} diverging.`,
                );
              }}
            />
          )}
          {tab === "problems" && <Problems problems={problems} />}
        </aside>

        <main className="flex-1 min-w-0">
          <ReactFlowProvider>
            <Canvas
              hiddenIds={hiddenIds}
              isolatedName={isolated}
              onAddEndpoint={onAddEndpoint}
              onSelectEndpoint={onSelectEndpoint}
            />
          </ReactFlowProvider>
        </main>

        <aside
          className="panel p-2 overflow-auto"
          style={{ width: 320, borderLeft: "1px solid var(--border)" }}
        >
          <div className="flex gap-1 mb-2 flex-wrap">
            <button className="btn py-0 text-[11px]" onClick={() => store.addNode()}>
              + {strings.add.node}
            </button>
            <button className="btn py-0 text-[11px]" onClick={() => store.addPackage()}>
              + {strings.add.package}
            </button>
            <button className="btn py-0 text-[11px]" onClick={() => store.addDevice()}>
              + {strings.add.device}
            </button>
            <button className="btn py-0 text-[11px]" onClick={() => store.addFile()}>
              + {strings.add.file}
            </button>
            <button className="btn py-0 text-[11px]" onClick={() => store.addAnnotation()}>
              + {strings.add.text}
            </button>
            <button
              className="btn py-0 text-[11px]"
              onClick={() => store.addAnnotation({ kind: "image", text: "image" })}
            >
              + {strings.add.image}
            </button>
            <button
              className="btn py-0 text-[11px]"
              onClick={() =>
                store.addAnnotation({
                  kind: "frame",
                  text: "",
                  visual: {
                    position: { x: 200, y: 200 },
                    size: { width: 320, height: 200 },
                    fontSize: 14,
                    fontWeight: 600,
                    color: "#58606C",
                    align: "left",
                    fill: "transparent",
                    borderColor: "#AAB2BE",
                    borderStyle: "dashed",
                    borderRadius: 6,
                    rotation: 0,
                    zIndex: -1,
                  },
                })
              }
            >
              + {strings.add.frame}
            </button>
          </div>
          <Inspector database={localDb} />
        </aside>
      </div>

      {mergeCandidate && (
        <MergeDialog
          base={doc}
          incoming={mergeCandidate}
          onCancel={() => setMergeCandidate(null)}
          onConfirm={(prefix) => {
            store.mergeDocument(mergeCandidate, prefix);
            setMergeCandidate(null);
          }}
        />
      )}
      {showExport && (
        <ExportImageDialog
          documentName={doc.document.name}
          hasSelection={selection.length > 0}
          onClose={() => setShowExport(false)}
        />
      )}
      {toast && (
        <div
          className="fixed bottom-4 left-1/2 -translate-x-1/2 panel border rounded px-3 py-2 text-[12px]"
          role="status"
          onClick={() => setToast(null)}
        >
          {toast}
        </div>
      )}
    </div>
  );
}

function InterfacesTab({
  database,
  onImported,
}: {
  database: InterfaceDatabase | null;
  onImported: (summary: {
    imported: number;
    shadowing: number;
    diverging: number;
  }) => void;
}) {
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<string | null>(null);
  const entries = (database?.entries ?? [])
    .filter((entry) =>
      query.trim()
        ? `${entry.package}/${entry.kind}/${entry.name}`
            .toLowerCase()
            .includes(query.toLowerCase())
        : true,
    )
    .slice(0, 300);

  return (
    <div className="flex flex-col h-full text-[12px]">
      <label className="btn cursor-pointer mb-2 text-center">
        {strings.panels.importDatabase}
        <input
          type="file"
          accept=".json"
          className="hidden"
          onChange={async (event) => {
            const file = event.target.files?.[0];
            if (!file) return;
            onImported(await importLocalDatabase(await file.text()));
          }}
        />
      </label>
      <input
        className="field mb-2"
        placeholder="Search types"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
      />
      <ul className="overflow-auto flex-1">
        {entries.map((entry) => {
          const full = `${entry.package}/${entry.kind}/${entry.name}`;
          return (
            <li key={full}>
              <button
                className="mono text-left w-full truncate py-0.5"
                onClick={() => setSelected(selected === full ? null : full)}
              >
                {full}
                {entry.local && (
                  <span
                    className="ml-1 text-[9px] uppercase px-1 rounded"
                    style={{ background: "var(--accent)", color: "#fff" }}
                  >
                    {strings.panels.localBadge}
                  </span>
                )}
              </button>
              {selected === full && (
                <pre
                  className="mono inset text-[10px] p-1.5 rounded mb-1"
                  style={{ whiteSpace: "pre-wrap" }}
                >
                  {entry.definition}
                </pre>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
