import { strings } from "../i18n/strings.js";
import type { DiagramDocument, EdgeVisual, EndpointRole, Vec2 } from "../model/types.js";
import { transaction, useDocumentStore } from "../store/documentStore.js";
import { useUiStore, type Tool } from "../store/uiStore.js";
import type { MenuItem } from "./ContextMenu.tsx";
import { selectableIds, useCommands, mod, modShift } from "./commands.js";
import {
  AlignBottomEdges,
  AlignHCenters,
  AlignLeftEdges,
  AlignRightEdges,
  AlignTopEdges,
  AlignVCenters,
  Add,
  BringToFront,
  Copy,
  Cut,
  Device,
  DistributeH,
  DistributeV,
  Duplicate,
  Edit,
  EyeOff,
  FileText,
  FitView,
  Frame,
  Group,
  Image,
  Layers,
  LeavePackage,
  Lock,
  PackageIcon,
  Paste,
  Reset,
  RosNode,
  SelectAll,
  SendToBack,
  TextTool,
  Trash,
  Ungroup,
  Unlock,
} from "../components/icons.tsx";
import { placeAt } from "./placement.js";
import { nextName } from "./clipboard.js";
import { openLibrary } from "./libraryStore.js";

const EDGE_COLORS: { label: string; value: string }[] = [
  { label: "Default", value: "" },
  { label: "Publisher green", value: "var(--publisher)" },
  { label: "Subscriber blue", value: "var(--subscriber)" },
  { label: "Service indigo", value: "var(--serviceServer)" },
  { label: "Action brown", value: "var(--actionServer)" },
  { label: "Accent orange", value: "#FD5E02" },
  { label: "Muted grey", value: "var(--text-muted)" },
];

const TOOL_ICON: Record<Tool, React.ReactNode> = {
  node: <RosNode />,
  device: <Device />,
  file: <FileText />,
  text: <TextTool />,
  image: <Image />,
  frame: <Frame />,
};

export type Target = NonNullable<ReturnType<typeof useUiStore.getState>["contextMenu"]>["target"];

export function buildMenu(
  target: Target,
  at: Vec2,
  selection: string[],
  doc: DiagramDocument,
  c: ReturnType<typeof useCommands>,
  onAddEndpoint: (nodeId: string, role: EndpointRole) => void,
): MenuItem[] {
  const ui = useUiStore.getState();
  const store = useDocumentStore.getState();
  const sep = (id: string): MenuItem => ({ id, label: "", separator: true });

  if (target.kind === "pane") {
    const tools: Tool[] = ["node", "device", "file", "text", "image", "frame"];
    return [
      ...tools.map<MenuItem>((tool) => ({
        id: `add-${tool}`,
        label: `${strings.editor.addPrefix} ${strings.add[tool].toLowerCase()}`,
        icon: TOOL_ICON[tool],
        onSelect: () => placeAt(tool, at),
      })),
      {
        id: "add-package",
        label: "Add package",
        icon: <PackageIcon />,
        onSelect: () =>
          transaction(() => {
            const s = useDocumentStore.getState();
            const id = s.addPackage(
              { name: nextName("new_package", new Set(s.doc.packages.map((p) => p.name))) },
              at,
            );
            s.setSelection([id]);
          }),
      },
      { id: "open-library", label: "Open Library", icon: <Layers />, onSelect: openLibrary },
      sep("s1"),
      {
        id: "paste",
        label: strings.editor.paste,
        icon: <Paste />,
        shortcut: mod("V"),
        disabled: !c.canPaste(),
        onSelect: () => c.paste(at),
      },
      {
        id: "selectAll",
        label: strings.editor.selectAll,
        icon: <SelectAll />,
        shortcut: mod("A"),
        onSelect: () => store.setSelection(selectableIds()),
      },
      { id: "fit", label: strings.editor.fitView, icon: <FitView />, shortcut: "⇧1", onSelect: c.fit },
    ];
  }

  if (target.kind === "node") {
    const id = target.id;
    const node = doc.nodes.find((n) => n.id === id);
    const annotation = doc.annotations.find((a) => a.id === id);
    const targets = selection.includes(id) && selection.length > 1 ? selection : [id];
    const allLocked = targets.every((t) => ui.isLocked(t));
    const editable = targets.filter((t) => !ui.isLocked(t));
    const items: MenuItem[] = [];

    if (targets.length === 1) {
      items.push({ id: "rename", label: strings.editor.rename, icon: <Edit />, shortcut: "F2", onSelect: () => ui.requestRename(id) });
    }
    if (node) {
      items.push(
        { id: "addPub", label: strings.editor.addPublisher, icon: <Add />, onSelect: () => onAddEndpoint(id, "publisher") },
        { id: "addSub", label: strings.editor.addSubscriber, icon: <Add />, onSelect: () => onAddEndpoint(id, "subscriber") },
        {
          id: "more-endpoints",
          label: "Add interface",
          icon: <Add />,
          children: (
            [
              ["serviceServer", "Service server"],
              ["serviceClient", "Service client"],
              ["actionServer", "Action server"],
              ["actionClient", "Action client"],
            ] as [EndpointRole, string][]
          ).map(([role, label]) => ({ id: `add-${role}`, label, onSelect: () => onAddEndpoint(id, role) })),
        },
      );
    }
    items.push(sep("s-edit"));
    items.push(
      { id: "cut", label: strings.editor.cut, icon: <Cut />, shortcut: mod("X"), disabled: allLocked, onSelect: () => (store.setSelection(targets), c.cut()) },
      { id: "copy", label: strings.editor.copy, icon: <Copy />, shortcut: mod("C"), onSelect: () => (store.setSelection(targets), c.copy()) },
      {
        id: "duplicate",
        label: strings.editor.duplicate,
        icon: <Duplicate />,
        shortcut: mod("D"),
        disabled: allLocked,
        onSelect: () => (store.setSelection(targets), c.duplicate()),
      },
    );

    if (targets.length > 1) {
      const align = (mode: Parameters<typeof c.align>[0], label: string, icon: React.ReactNode): MenuItem => ({
        id: `align-${mode}`,
        label,
        icon,
        onSelect: () => (store.setSelection(targets), c.align(mode)),
      });
      items.push(sep("s-arrange"), {
        id: "arrange",
        label: "Align and distribute",
        icon: <AlignLeftEdges />,
        children: [
          align("left", strings.editor.alignLeft, <AlignLeftEdges />),
          align("center", strings.editor.alignCentre, <AlignHCenters />),
          align("right", strings.editor.alignRight, <AlignRightEdges />),
          align("top", strings.editor.alignTop, <AlignTopEdges />),
          align("middle", strings.editor.alignMiddle, <AlignVCenters />),
          align("bottom", strings.editor.alignBottom, <AlignBottomEdges />),
          sep("s-dist"),
          {
            id: "dist-h",
            label: strings.editor.distributeH,
            icon: <DistributeH />,
            disabled: targets.length < 3,
            onSelect: () => (store.setSelection(targets), c.distribute("horizontal")),
          },
          {
            id: "dist-v",
            label: strings.editor.distributeV,
            icon: <DistributeV />,
            disabled: targets.length < 3,
            onSelect: () => (store.setSelection(targets), c.distribute("vertical")),
          },
        ],
      });
      items.push({ id: "group", label: strings.editor.group, icon: <Group />, shortcut: mod("G"), onSelect: () => ui.groupElements(targets) });
    }
    if (ui.membersOf(id).length > 1) {
      items.push({ id: "ungroup", label: strings.editor.ungroup, icon: <Ungroup />, shortcut: modShift("G"), onSelect: () => ui.ungroupElements(targets) });
    }

    const rosTargets = targets.filter((t) => doc.nodes.some((n) => n.id === t));
    if (rosTargets.length) {
      const currentPkgs = new Set(rosTargets.map((t) => doc.nodes.find((n) => n.id === t)?.packageId ?? null));
      items.push({
        id: "package",
        label: "Package",
        icon: <PackageIcon />,
        children: [
          ...doc.packages
            .filter((p) => p.kind !== "interface")
            .map<MenuItem>((p) => ({
              id: `pkg-${p.id}`,
              label: p.name,
              disabled: currentPkgs.size === 1 && currentPkgs.has(p.id),
              onSelect: () => transaction(() => rosTargets.forEach((t) => useDocumentStore.getState().updateNode(t, { packageId: p.id }))),
            })),
          sep("s-pkg"),
          {
            id: "pkg-new",
            label: strings.editor.newPackageFromSelection,
            icon: <Add />,
            onSelect: () => (store.setSelection(rosTargets), c.newPackageFromSelection()),
          },
          {
            id: "pkg-none",
            label: strings.editor.removeFromPackage,
            icon: <LeavePackage />,
            disabled: currentPkgs.size === 1 && currentPkgs.has(null),
            onSelect: () => transaction(() => rosTargets.forEach((t) => useDocumentStore.getState().updateNode(t, { packageId: null }))),
          },
        ],
      });
    }

    items.push(sep("s-view"));
    if (annotation) {
      items.push(
        { id: "front", label: strings.editor.bringToFront, icon: <BringToFront />, onSelect: () => (store.setSelection([id]), c.bringToFront()) },
        { id: "back", label: strings.editor.sendToBack, icon: <SendToBack />, onSelect: () => (store.setSelection([id]), c.sendToBack()) },
      );
    }
    items.push(
      {
        id: "lock",
        label: allLocked ? strings.editor.unlock : strings.editor.lock,
        icon: allLocked ? <Unlock /> : <Lock />,
        shortcut: "L",
        onSelect: () => ui.toggleLocked(targets),
      },
      { id: "hide", label: strings.editor.hide, icon: <EyeOff />, onSelect: () => targets.forEach((t) => ui.toggleHidden(t)) },
      sep("s-del"),
      {
        id: "delete",
        label: strings.editor.delete,
        icon: <Trash />,
        shortcut: "Del",
        danger: true,
        disabled: editable.length === 0,
        title: allLocked ? strings.editor.lockedHint : undefined,
        onSelect: () => store.deleteElements(editable),
      },
    );
    return items;
  }

  const key = target.id;
  const existing = doc.connections.find((x) => x.id === key);
  const patchEdge = (next: Partial<EdgeVisual>) => {
    if (existing) store.updateConnection(key, { visual: { ...existing.visual, ...next } });
  };
  return [
    {
      id: "color",
      label: "Colour",
      children: EDGE_COLORS.map((color) => ({
        id: `color-${color.label}`,
        label: color.label,
        icon: <span className="swatch" style={{ background: color.value || "var(--text-muted)" }} />,
        onSelect: () => patchEdge({ color: color.value || null } as Partial<EdgeVisual>),
      })),
    },
    { id: "reset", label: strings.editor.resetRouting, icon: <Reset />, onSelect: () => patchEdge({ segmentOffsets: [] }) },
    sep("s5"),
    { id: "hideEdge", label: strings.editor.hide, icon: <EyeOff />, onSelect: () => patchEdge({ hidden: true }) },
    { id: "deleteEdge", label: strings.editor.delete, icon: <Trash />, shortcut: "Del", danger: true, onSelect: () => store.deleteConnections([key]) },
  ];
}
