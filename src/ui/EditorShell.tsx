import { useCallback, useEffect, useMemo, useState } from "react";
import { ReactFlowProvider, useReactFlow } from "@xyflow/react";
import { Canvas } from "../flow/Canvas.tsx";
import { strings } from "../i18n/strings.js";
import type { DiagramDocument, EdgeVisual, EndpointRole, Vec2 } from "../model/types.js";
import { useProblems } from "../panels/Problems.tsx";
import { saveNow, transaction, useDocumentStore } from "../store/documentStore.js";
import { isEmptyDocument, visibleElementCount } from "../store/emptyDocument.js";
import { countBySeverity } from "../validate.js";
import type { ComponentType } from "react";
import {
  Box,
  Cpu,
  FileText,
  Image as ImageIcon,
  Square as SquareIcon,
  Type,
  AlignCenterHorizontal,
  AlignCenterVertical,
  AlignEndHorizontal,
  AlignEndVertical,
  AlignStartHorizontal,
  AlignStartVertical,
  ArrowUpToLine,
  ArrowDownToLine,
  ClipboardPaste,
  Copy,
  CopyPlus,
  Group,
  Package as PackageIcon,
  PackageMinus,
  Lock,
  LockOpen,
  MoveHorizontal,
  MoveVertical,
  Maximize2,
  Pencil,
  Plus,
  Route,
  Scissors,
  SquareDashed,
  Trash2,
  Ungroup,
  EyeOff,
  MousePointerSquareDashed,
} from "lucide-react";
import { ContextMenu, type MenuItem } from "./ContextMenu.tsx";
import { alignElements, distributeElements } from "./arrange.js";
import {
  ExportImageDialog,
  ExportJsonDialog,
  ExportWorkspaceDialog,
  MergeDialog,
} from "./dialogs.tsx";
import { EndpointPalette } from "./EndpointPalette.tsx";
import { InspectorPanel } from "./InspectorPanel.tsx";
import {
  importLocalDatabase,
  loadInterfaceDatabase,
  type InterfaceDatabase,
} from "./interfaceRegistry.js";
import { exportDocumentMarkdown, importDocumentJson } from "./io.js";
import { LeftDrawer } from "./LeftDrawer.tsx";
import {
  copyElements,
  cutElements,
  duplicateElements,
  hasClipboard,
  nextName,
  pasteClipboard,
} from "./clipboard.js";
import { INTERFACE_DRAG_TYPE } from "./InterfacesPanel.tsx";
import { ingestImage, placeAt } from "./placement.js";
import { useRoute } from "./router.js";
import { StatusBar } from "./StatusBar.tsx";
import { ToolRail } from "./ToolRail.tsx";
import { TopBar } from "./TopBar.tsx";
import { useUiStore, type Tool } from "./uiStore.js";

const ICON = 14;

const EDGE_COLORS: { label: string; value: string }[] = [
  { label: "Publisher green", value: "var(--publisher)" },
  { label: "Subscriber blue", value: "var(--subscriber)" },
  { label: "Service purple", value: "var(--serviceClient)" },
  { label: "Brand orange", value: "#FD5E02" },
  { label: "Muted grey", value: "var(--text-muted)" },
];

const SHORTCUT_TOOLS: Record<string, Tool> = {
  n: "node",
  d: "device",
  f: "file",
  t: "text",
  i: "image",
  r: "frame",
};

export function EditorShell({ database }: { database: InterfaceDatabase | null }) {
  return (
    <ReactFlowProvider>
      <ShellBody database={database} />
    </ReactFlowProvider>
  );
}

function ShellBody({ database }: { database: InterfaceDatabase | null }) {
  const doc = useDocumentStore((s) => s.doc);
  const selection = useDocumentStore((s) => s.selection);
  const setSelection = useDocumentStore((s) => s.setSelection);
  const deleteElements = useDocumentStore((s) => s.deleteElements);
  const addNode = useDocumentStore((s) => s.addNode);
  const addPackage = useDocumentStore((s) => s.addPackage);
  const addDevice = useDocumentStore((s) => s.addDevice);
  const addFile = useDocumentStore((s) => s.addFile);
  const addAnnotation = useDocumentStore((s) => s.addAnnotation);
  const updatePackage = useDocumentStore((s) => s.updatePackage);
  const updateDevice = useDocumentStore((s) => s.updateDevice);
  const updateFile = useDocumentStore((s) => s.updateFile);
  const addEndpoint = useDocumentStore((s) => s.addEndpoint);
  const updateNode = useDocumentStore((s) => s.updateNode);
  const updateAnnotation = useDocumentStore((s) => s.updateAnnotation);
  const updateConnection = useDocumentStore((s) => s.updateConnection);
  const deleteConnections = useDocumentStore((s) => s.deleteConnections);
  const mergeDocumentAction = useDocumentStore((s) => s.mergeDocument);
  const temporal = useDocumentStore.temporal;

  const contextMenu = useUiStore((s) => s.contextMenu);
  const closeMenu = useUiStore((s) => s.closeMenu);
  const inspectorPinned = useUiStore((s) => s.inspectorPinned);
  const toggleHidden = useUiStore((s) => s.toggleHidden);
  const hiddenIds = useUiStore((s) => s.hiddenIds);

  const [, navigate] = useRoute();
  const { fitView, screenToFlowPosition } = useReactFlow();

  const [localDb, setLocalDb] = useState(database);
  const [mergeCandidate, setMergeCandidate] = useState<DiagramDocument | null>(null);
  const [showExport, setShowExport] = useState(false);
  const [showJsonExport, setShowJsonExport] = useState(false);
  const [showWorkspaceExport, setShowWorkspaceExport] = useState(false);
  const [smallScreen, setSmallScreen] = useState(
    () => window.innerWidth < 768 && localStorage.getItem("ros2diagrammer.smallNotice") !== "seen",
  );
  const [toast, setToast] = useState<string | null>(null);
  const [palette, setPalette] = useState<{ endpointId: string; role: EndpointRole } | null>(
    null,
  );

  const problems = useProblems(doc, localDb);
  const counts = countBySeverity(problems);
  const inspectorOpen = inspectorPinned || selection.length > 0;

  const onAddEndpoint = useCallback(
    (nodeId: string, role: EndpointRole) => {
      const id = addEndpoint(nodeId, role);
      setSelection([nodeId]);
      setPalette({ endpointId: id, role });
    },
    [addEndpoint, setSelection],
  );

  const onSelectEndpoint = useCallback(
    (endpointId: string) => {
      const endpoint = doc.endpoints.find((e) => e.id === endpointId);
      if (!endpoint) return;
      const ui = useUiStore.getState();
      setSelection([endpoint.nodeId]);
      // A row click is the only thing that reveals a relationship. With the
      // status-bar toggle off it still selects the node, it just shows nothing.
      ui.setFocus(ui.highlightEnabled ? { kind: "endpoint", id: endpointId } : null);
    },
    [doc.endpoints, setSelection],
  );

  const handleFile = useCallback(
    async (file: File, position: Vec2) => {
      if (file.type.startsWith("image/")) {
        await ingestImage(file, position);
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
    },
    [],
  );

  // Keyboard: tools arm, Escape disarms, brackets drive the panels.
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
        if (visibleElementCount(doc, useUiStore.getState().hiddenIds) > 0) setShowJsonExport(true);
        return;
      }
      if (meta && event.key.toLowerCase() === "e") {
        event.preventDefault();
        if (visibleElementCount(doc, useUiStore.getState().hiddenIds) > 0) setShowExport(true);
        return;
      }
      if (meta && !event.shiftKey && "cxvd".includes(event.key.toLowerCase())) {
        if (typing) return;
        const key = event.key.toLowerCase();
        if (key === "v") {
          // An image on the system clipboard is handled by the paste listener.
          if (!hasClipboard()) return;
          event.preventDefault();
          pasteClipboard(useUiStore.getState().cursor ?? undefined);
          return;
        }
        if (!selection.length) return;
        event.preventDefault();
        if (key === "c") copyElements(selection);
        else if (key === "x") cutElements(selection);
        else if (key === "d") duplicateElements(selection);
        return;
      }
      if (meta && event.key.toLowerCase() === "a") {
        // Inside a field Ctrl/Cmd+A keeps its normal meaning.
        if (typing) return;
        event.preventDefault();
        const ui = useUiStore.getState();
        setSelection(
          [
            ...doc.packages.map((p) => p.id),
            ...doc.nodes.map((n) => n.id),
            ...doc.devices.map((d) => d.id),
            ...doc.files.map((f) => f.id),
            ...doc.annotations.map((a) => a.id),
          ].filter((id) => !ui.hiddenIds.has(id) && !ui.isLocked(id)),
        );
        return;
      }
      if (typing || meta) return;

      const ui = useUiStore.getState();
      if (event.key.toLowerCase() === "l" && selection.length) {
        ui.toggleLocked(selection);
        return;
      }
      if (event.key === "[") ui.toggleDrawer();
      else if (event.key === "]") ui.setInspectorPinned(!ui.inspectorPinned);
      else if (event.key === "Escape") {
        ui.disarm();
        ui.closeMenu();
        ui.setFocus(null);
        setSelection([]);
      } else if (event.key === "Delete" || event.key === "Backspace") {
        const unlocked = selection.filter((id) => !useUiStore.getState().isLocked(id));
        if (unlocked.length) deleteElements(unlocked);
      } else {
        const tool = SHORTCUT_TOOLS[event.key.toLowerCase()];
        if (tool) ui.arm(tool);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [doc, selection, deleteElements, setSelection, temporal]);

  // Clipboard images take the same path as a dropped file.
  useEffect(() => {
    const onPaste = (event: ClipboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.isContentEditable)
      ) {
        return;
      }
      const items = Array.from(event.clipboardData?.items ?? []);
      const image = items.find((item) => item.type.startsWith("image/"));
      const file = image?.getAsFile();
      if (!file) return;
      event.preventDefault();
      const at =
        useUiStore.getState().cursor ??
        screenToFlowPosition({ x: window.innerWidth / 2, y: window.innerHeight / 2 });
      void ingestImage(file, at);
    };
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  }, [screenToFlowPosition]);

  const menuItems: MenuItem[] = useMemo(() => {
    if (!contextMenu) return [];
    const at = contextMenu.flowPosition;

    if (contextMenu.target.kind === "pane") {
      // Same icon as the tool rail, so the two surfaces read as one vocabulary.
      const TOOL_ICON: Record<Tool, ComponentType<{ size?: number }>> = {
        node: Box,
        device: Cpu,
        file: FileText,
        text: Type,
        image: ImageIcon,
        frame: SquareIcon,
      };
      const add = (tool: Tool): MenuItem => {
        const Icon = TOOL_ICON[tool];
        return {
          id: `add-${tool}`,
          label: `${strings.editor.addPrefix} ${strings.add[tool]}`,
          icon: <Icon size={ICON} />,
          onSelect: () => placeAt(tool, at),
        };
      };
      return [
        add("node"),
        add("device"),
        add("file"),
        add("text"),
        add("image"),
        add("frame"),
        { id: "s1", label: "", separator: true },
        {
          id: "paste",
          label: strings.editor.paste,
          icon: <ClipboardPaste size={ICON} />,
          shortcut: "⌘V",
          disabled: !hasClipboard(),
          onSelect: () => pasteClipboard(at),
        },
        {
          id: "selectAll",
          label: strings.editor.selectAll,
          icon: <MousePointerSquareDashed size={ICON} />,
          shortcut: "⌘A",
          onSelect: () => {
            const hidden = useUiStore.getState().hiddenIds;
            setSelection(
              [
                ...doc.packages.map((p) => p.id),
                ...doc.nodes.map((n) => n.id),
                ...doc.devices.map((d) => d.id),
                ...doc.files.map((f) => f.id),
                ...doc.annotations.map((a) => a.id),
              ].filter((id) => !hidden.has(id)),
            );
          },
        },
        {
          id: "fit",
          label: strings.editor.fitView,
          icon: <Maximize2 size={ICON} />,
          onSelect: () => fitView({ padding: 0.2 }),
        },
      ];
    }

    if (contextMenu.target.kind === "node") {
      const id = contextMenu.target.id;
      const node = doc.nodes.find((n) => n.id === id);
      const annotation = doc.annotations.find((a) => a.id === id);
      const pkg = doc.packages.find((p) => p.id === id);
      const device = doc.devices.find((d) => d.id === id);
      const diagramFile = doc.files.find((f) => f.id === id);
      const items: MenuItem[] = [];

      // draw.io renames inline on the shape, so the menu just opens that field.
      const rename: MenuItem = {
        id: "rename",
        label: strings.editor.rename,
        icon: <Pencil size={ICON} />,
        shortcut: "F2",
        onSelect: () => useUiStore.getState().requestRename(id),
      };

      const targets = selection.includes(id) && selection.length > 1 ? selection : [id];
      const ui = useUiStore.getState();
      const allLocked = targets.every((t) => ui.isLocked(t));

      items.push({
        id: "cut",
        label: strings.editor.cut,
        disabled: allLocked,
        icon: <Scissors size={ICON} />,
        shortcut: "⌘X",
        onSelect: () => cutElements(targets),
      });
      items.push({
        id: "copy",
        label: strings.editor.copy,
        icon: <Copy size={ICON} />,
        shortcut: "⌘C",
        onSelect: () => copyElements(targets),
      });

      if (targets.length > 1) {
        items.push({ id: "s-align", label: "", separator: true });
        const alignItem = (
          mode: Parameters<typeof alignElements>[1],
          label: string,
          icon: React.ReactNode,
        ): MenuItem => ({
          id: `align-${mode}`,
          label,
          icon,
          onSelect: () => alignElements(targets, mode),
        });
        items.push(
          alignItem("left", strings.editor.alignLeft, <AlignStartVertical size={ICON} />),
          alignItem("center", strings.editor.alignCentre, <AlignCenterVertical size={ICON} />),
          alignItem("right", strings.editor.alignRight, <AlignEndVertical size={ICON} />),
          alignItem("top", strings.editor.alignTop, <AlignStartHorizontal size={ICON} />),
          alignItem("middle", strings.editor.alignMiddle, <AlignCenterHorizontal size={ICON} />),
          alignItem("bottom", strings.editor.alignBottom, <AlignEndHorizontal size={ICON} />),
        );
        if (targets.length > 2) {
          items.push({
            id: "dist-h",
            label: strings.editor.distributeH,
            icon: <MoveHorizontal size={ICON} />,
            onSelect: () => distributeElements(targets, "horizontal"),
          });
          items.push({
            id: "dist-v",
            label: strings.editor.distributeV,
            icon: <MoveVertical size={ICON} />,
            onSelect: () => distributeElements(targets, "vertical"),
          });
        }
        const rosTargets = targets.filter((t) => doc.nodes.some((n) => n.id === t));
        if (rosTargets.length > 1) {
          items.push({
            id: "new-package",
            label: strings.editor.newPackageFromSelection,
            icon: <PackageIcon size={ICON} />,
            onSelect: () => {
              transaction(() => {
                const store = useDocumentStore.getState();
                const pkgId = store.addPackage({
                  name: nextName("new_package", new Set(doc.packages.map((p) => p.name))),
                });
                for (const t of rosTargets) store.updateNode(t, { packageId: pkgId });
              });
              // Straight into naming it, on the frame's own label.
              const created = useDocumentStore.getState().doc.packages.at(-1);
              if (created) setTimeout(() => useUiStore.getState().requestRename(created.id), 50);
            },
          });
        }
        items.push({
          id: "group",
          label: strings.editor.group,
          icon: <Group size={ICON} />,
          shortcut: "⌘G",
          onSelect: () => ui.groupElements(targets),
        });
      }

      if (ui.membersOf(id).length > 1) {
        items.push({
          id: "ungroup",
          label: strings.editor.ungroup,
          icon: <Ungroup size={ICON} />,
          shortcut: "⇧⌘G",
          onSelect: () => ui.ungroupElements(targets),
        });
      }

      const inPackage = targets.filter((t) => doc.nodes.find((n) => n.id === t)?.packageId);
      if (inPackage.length) {
        items.push({
          id: "leave-package",
          label: strings.editor.removeFromPackage,
          icon: <PackageMinus size={ICON} />,
          onSelect: () =>
            transaction(() => {
              for (const t of inPackage) useDocumentStore.getState().updateNode(t, { packageId: null });
            }),
        });
      }

      items.push({
        id: "lock",
        label: allLocked ? strings.editor.unlock : strings.editor.lock,
        icon: allLocked ? <LockOpen size={ICON} /> : <Lock size={ICON} />,
        onSelect: () => ui.toggleLocked(targets),
      });
      items.push({ id: "s-edit", label: "", separator: true });

      if (node || pkg || device || diagramFile || annotation) {
        items.push(rename);
        items.push({
          id: "duplicate",
          label: strings.editor.duplicate,
          icon: <CopyPlus size={ICON} />,
          shortcut: "⌘D",
          onSelect: () => duplicateElements([id]),
        });
      }


      if (node) {
        items.push({
          id: "duplicate",
          label: strings.editor.duplicate,
          icon: <CopyPlus size={ICON} />,
          shortcut: "⌘D",
          onSelect: () => duplicateElements([id]),
        });
        items.push({
          id: "addPub",
          label: strings.editor.addPublisher,
          icon: <Plus size={ICON} />,
          onSelect: () => onAddEndpoint(id, "publisher"),
        });
        items.push({
          id: "addSub",
          label: strings.editor.addSubscriber,
          icon: <Plus size={ICON} />,
          onSelect: () => onAddEndpoint(id, "subscriber"),
        });
      }

      items.push({
        id: "hide",
        label: strings.editor.hide,
        icon: <EyeOff size={ICON} />,
        onSelect: () => toggleHidden(id),
      });

      if (annotation) {
        items.push({
          id: "front",
          label: strings.editor.bringToFront,
          icon: <ArrowUpToLine size={ICON} />,
          onSelect: () =>
            updateAnnotation(id, {
              visual: { ...annotation.visual, zIndex: annotation.visual.zIndex + 1 },
            }),
        });
        items.push({
          id: "back",
          label: strings.editor.sendToBack,
          icon: <ArrowDownToLine size={ICON} />,
          onSelect: () =>
            updateAnnotation(id, {
              visual: { ...annotation.visual, zIndex: annotation.visual.zIndex - 1 },
            }),
        });
      }

      items.push({ id: "s2", label: "", separator: true });
      items.push({
        id: "delete",
        label: strings.editor.delete,
        icon: <Trash2 size={ICON} />,
        shortcut: "Del",
        disabled: allLocked,
        title: allLocked ? strings.editor.lockedHint : undefined,
        onSelect: () => deleteElements(targets.filter((t) => !ui.isLocked(t))),
      });

      if (node) {
        items.push({ id: "s3", label: "", separator: true });
        items.push({
          id: "pkg-none",
          label: strings.editor.packageNone,
          disabled: node.packageId === null,
          onSelect: () => updateNode(id, { packageId: null }),
        });
        for (const pkg of doc.packages) {
          items.push({
            id: `pkg-${pkg.id}`,
            label: `${strings.editor.movePackage} ${pkg.name}`,
            disabled: node.packageId === pkg.id,
            onSelect: () => updateNode(id, { packageId: pkg.id }),
          });
        }
      }
      return items;
    }

    const key = contextMenu.target.id;
    // Every edge is drawn now, so every edge is deletable and editable.
    const patchEdge = (id: string, next: Partial<EdgeVisual>) => {
      const existing = doc.connections.find((c) => c.id === id);
      if (existing) updateConnection(id, { visual: { ...existing.visual, ...next } });
    };
    return [
      { id: "s4", label: "", separator: true },
      ...EDGE_COLORS.map((color) => ({
        id: `color-${color.value}`,
        label: color.label,
        onSelect: () => patchEdge(key, { color: color.value }),
      })),
      { id: "s5", label: "", separator: true },
      {
        id: "reset",
        label: strings.editor.resetRouting,
        icon: <Route size={ICON} />,
        onSelect: () => patchEdge(key, { segmentOffsets: [] }),
      },
      {
        id: "hideEdge",
        label: strings.editor.hide,
        icon: <EyeOff size={ICON} />,
        onSelect: () => patchEdge(key, { hidden: true }),
      },
      {
        id: "deleteEdge",
        label: strings.editor.delete,
        icon: <Trash2 size={ICON} />,
        onSelect: () => deleteConnections([key]),
      },
    ];
  }, [
    contextMenu,
    selection,
    doc,
    addNode,
    addPackage,
    addDevice,
    addFile,
    addAnnotation,
    updatePackage,
    updateDevice,
    updateFile,
    addEndpoint,
    onAddEndpoint,
    updateNode,
    updateAnnotation,
    updateConnection,
    deleteConnections,
    deleteElements,
    setSelection,
    toggleHidden,
    fitView,
  ]);

  return (
    <div
      className="editor-root"
      onDragOver={(event) => event.preventDefault()}
      onDrop={(event) => {
        event.preventDefault();
        const at = screenToFlowPosition({ x: event.clientX, y: event.clientY });

        const interfaceType = event.dataTransfer.getData(INTERFACE_DRAG_TYPE);
        if (interfaceType) {
          const card = (event.target as HTMLElement).closest<HTMLElement>(
            ".react-flow__node-rosNode",
          );
          if (card) {
            const box = card.getBoundingClientRect();
            // Top half publishes, bottom half subscribes — the same reading as
            // the card's own layout, sources right, sinks left.
            const role = event.clientY < box.top + box.height / 2 ? "publisher" : "subscriber";
            const id = card.getAttribute("data-id");
            if (id) addEndpoint(id, role, { interface: interfaceType });
          } else {
            transaction(() => {
              const nodeId = placeAt("node", at);
              addEndpoint(nodeId, "publisher", { interface: interfaceType });
            });
          }
          return;
        }

        const file = event.dataTransfer.files[0];
        if (file) void handleFile(file, at);
      }}
    >
      <div className="canvas-layer">
        <Canvas
          onAddEndpoint={onAddEndpoint}
          onSelectEndpoint={onSelectEndpoint}
          inspectorOpen={inspectorOpen}
        />
      </div>

      <TopBar
        errors={counts.error}
        warnings={counts.warning}
        onHome={() => {
          void saveNow().then(() => navigate({ kind: "landing" }));
        }}
        onShowProblems={() => useUiStore.getState().setDrawer(true, "problems")}
        onImport={(file) =>
          void handleFile(file, screenToFlowPosition({ x: 300, y: 200 }))
        }
        onExportJson={() => setShowJsonExport(true)}
        onExportPng={() => setShowExport(true)}
        onExportMarkdown={() => exportDocumentMarkdown(doc)}
        onExportWorkspace={() => setShowWorkspaceExport(true)}
        exportDisabled={visibleElementCount(doc, hiddenIds) === 0}
        exportDisabledReason={
          isEmptyDocument(doc)
            ? strings.editor.nothingToExport
            : strings.editor.nothingVisible
        }
      />

      <ToolRail />

      <LeftDrawer
        database={localDb}
        problems={problems}
        onImported={async (summary) => {
          setLocalDb(await loadInterfaceDatabase());
          setToast(
            `Imported ${summary.imported} local types, ${summary.shadowing} shadowing, ${summary.diverging} diverging.`,
          );
        }}
      />

      {inspectorOpen && <InspectorPanel database={localDb} />}

      <StatusBar problemCount={counts.error + counts.warning} />

      {contextMenu && (
        <ContextMenu
          x={contextMenu.x}
          y={contextMenu.y}
          items={menuItems}
          onClose={closeMenu}
        />
      )}

      {palette && (
        <EndpointPalette
          database={localDb}
          endpointId={palette.endpointId}
          role={palette.role}
          onClose={() => setPalette(null)}
        />
      )}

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

      {showWorkspaceExport && (
        <ExportWorkspaceDialog doc={doc} onClose={() => setShowWorkspaceExport(false)} />
      )}

      {showJsonExport && (
        <ExportJsonDialog doc={doc} onClose={() => setShowJsonExport(false)} />
      )}

      {showExport && (
        <ExportImageDialog
          documentName={doc.document.name}
          hasSelection={selection.length > 0}
          selectionAllHidden={
            selection.length > 0 && visibleElementCount(doc, hiddenIds, selection) === 0
          }
          onClose={() => setShowExport(false)}
        />
      )}

      {smallScreen && (
        <div className="small-screen-notice overlay-panel" role="status">
          {strings.editor.smallScreen}
          <button
            className="btn btn-sm btn-auto"
            onClick={() => {
              localStorage.setItem("ros2diagrammer.smallNotice", "seen");
              setSmallScreen(false);
            }}
          >
            {strings.editor.dismiss}
          </button>
        </div>
      )}

      {toast && (
        <div
          className="overlay overlay-panel"
          style={{
            left: "50%",
            bottom: 48,
            transform: "translateX(-50%)",
            borderRadius: 8,
            padding: "8px 12px",
            fontSize: 13,
            zIndex: 50,
          }}
          role="status"
          onClick={() => setToast(null)}
        >
          {toast}
        </div>
      )}
    </div>
  );
}
