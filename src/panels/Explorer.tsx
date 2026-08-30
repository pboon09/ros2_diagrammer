import { useRef, useState } from "react";
import { Box, ChevronDown, ChevronRight, Eye, EyeOff, Folder, Lock, Plus, Trash2 } from "lucide-react";
import { strings } from "../i18n/strings.js";
import { transaction, useDocumentStore } from "../store/documentStore.js";
import { InlineEdit } from "../flow/InlineEdit.tsx";
import { useUiStore } from "../ui/uiStore.js";
import { nextName } from "../ui/clipboard.js";
import { Button, Tooltip } from "../ui/primitives.tsx";
import { deviceCategoryOf, fileTypeOf } from "../ui/elementKinds.js";
import { cssColor } from "../ui/ColorPicker.tsx";
import { nameError } from "../validate.js";

export interface ExplorerProps {
  hiddenIds: Set<string>;
  onToggleHidden: (id: string) => void;
  isolatedName: string | null;
  onIsolate: (resolvedName: string | null) => void;
}

/**
 * The whole tree as one flat list of visible rows. Nesting is expressed by
 * `depth` alone, which keeps the range selection in V2 a simple slice and lets
 * one row shape draw every level.
 */
interface Row {
  id: string;
  depth: 0 | 1 | 2;
  label: string;
  icon: React.ReactNode;
  /** Elements this row stands for: itself, or everything beneath it. */
  members: string[];
  count?: number;
  expandable?: boolean;
  /** Selectable rows are real elements; a group heading is not. */
  selectable: boolean;
  deleteConfirm?: string;
  validate?: (next: string) => string | null;
  rename?: (next: string) => void;
}

export function Explorer({
  hiddenIds,
  onToggleHidden,
  isolatedName,
  onIsolate,
}: ExplorerProps) {
  const doc = useDocumentStore((s) => s.doc);
  const selection = useDocumentStore((s) => s.selection);
  const setSelection = useDocumentStore((s) => s.setSelection);
  const updateNode = useDocumentStore((s) => s.updateNode);
  const updatePackage = useDocumentStore((s) => s.updatePackage);
  const updateDevice = useDocumentStore((s) => s.updateDevice);
  const updateFile = useDocumentStore((s) => s.updateFile);
  const addPackage = useDocumentStore((s) => s.addPackage);
  const addNode = useDocumentStore((s) => s.addNode);
  const deleteElements = useDocumentStore((s) => s.deleteElements);
  const locked = useUiStore((s) => s.locked);

  const [query, setQuery] = useState("");
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
  const anchor = useRef<string | null>(null);

  const open = (id: string) => !collapsed.has(id);
  const toggle = (id: string) =>
    setCollapsed((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const rosName = (next: string) => nameError("token", next);
  const hit = (label: string) =>
    !query.trim() || label.toLowerCase().includes(query.trim().toLowerCase());

  const nodeRow = (node: (typeof doc.nodes)[number]): Row => ({
    id: node.id,
    depth: 2,
    label: node.nodeName,
    icon: <Box size={13} style={{ color: "var(--text-muted)" }} />,
    members: [node.id],
    selectable: true,
    validate: rosName,
    rename: (nodeName: string) => updateNode(node.id, { nodeName }),
  });

  const rows: Row[] = [];

  // ---- Packages, with their nodes nested one step further in ----
  const loose = doc.nodes.filter((n) => n.packageId === null);
  const packageMembers = doc.nodes.map((n) => n.id);
  rows.push({
    id: "__packages",
    depth: 0,
    label: strings.panels.packages,
    icon: null,
    members: [...doc.packages.map((p) => p.id), ...packageMembers],
    count: doc.packages.length + (loose.length ? 1 : 0),
    expandable: true,
    selectable: false,
    deleteConfirm: strings.panels.confirmDeleteGroup(doc.packages.length + doc.nodes.length),
  });

  if (open("__packages")) {
    for (const pkg of doc.packages) {
      const members = doc.nodes.filter((n) => n.packageId === pkg.id);
      rows.push({
        id: pkg.id,
        depth: 1,
        label: pkg.name,
        icon: <Folder size={13} style={{ color: cssColor(pkg.visual.color) }} />,
        members: [pkg.id, ...members.map((n) => n.id)],
        count: members.length,
        expandable: true,
        selectable: true,
        deleteConfirm: strings.panels.confirmDeletePackage(pkg.name, members.length),
        validate: rosName,
        rename: (name: string) => updatePackage(pkg.id, { name }),
      });
      if (open(pkg.id)) {
        for (const node of members) if (hit(node.nodeName)) rows.push(nodeRow(node));
      }
    }
    if (loose.length) {
      rows.push({
        id: "__ungrouped",
        depth: 1,
        label: strings.panels.ungrouped,
        icon: <Folder size={13} style={{ color: "var(--text-muted)" }} />,
        members: loose.map((n) => n.id),
        count: loose.length,
        expandable: true,
        selectable: false,
        deleteConfirm: strings.panels.confirmDeleteGroup(loose.length),
      });
      if (open("__ungrouped")) {
        for (const node of loose) if (hit(node.nodeName)) rows.push(nodeRow(node));
      }
    }
  }

  // ---- Devices and Files: flat, no children ----
  const flat = (
    key: string,
    label: string,
    items: { id: string; name: string; icon: React.ReactNode; rename: (next: string) => void }[],
  ) => {
    rows.push({
      id: key,
      depth: 0,
      label,
      icon: null,
      members: items.map((i) => i.id),
      count: items.length,
      expandable: true,
      selectable: false,
      deleteConfirm: strings.panels.confirmDeleteGroup(items.length),
    });
    if (!open(key)) return;
    for (const item of items) {
      if (!hit(item.name)) continue;
      rows.push({
        id: item.id,
        depth: 1,
        label: item.name,
        icon: item.icon,
        members: [item.id],
        selectable: true,
        rename: item.rename,
      });
    }
  };

  flat(
    "__devices",
    strings.panels.devices,
    doc.devices.map((device) => {
      const category = deviceCategoryOf(device.category);
      const Icon = category.icon;
      return {
        id: device.id,
        name: device.name,
        icon: <Icon size={13} style={{ color: cssColor(category.color) }} />,
        rename: (name: string) => updateDevice(device.id, { name }),
      };
    }),
  );

  flat(
    "__files",
    strings.panels.files,
    doc.files.map((file) => {
      const type = fileTypeOf(file.fileType);
      const Icon = type.icon;
      return {
        id: file.id,
        name: file.name,
        icon: <Icon size={13} style={{ color: cssColor(file.visual.color) }} />,
        rename: (name: string) => updateFile(file.id, { name }),
      };
    }),
  );

  const selectable = rows.filter((r) => r.selectable);

  /** Shift takes a range of the rows as drawn, Ctrl/Cmd toggles one. */
  const pick = (row: Row, event: React.MouseEvent) => {
    if (!row.selectable) return;
    if (event.shiftKey && anchor.current) {
      const from = selectable.findIndex((r) => r.id === anchor.current);
      const to = selectable.findIndex((r) => r.id === row.id);
      if (from >= 0 && to >= 0) {
        const [lo, hi] = from < to ? [from, to] : [to, from];
        setSelection(selectable.slice(lo, hi + 1).map((r) => r.id));
        return;
      }
    }
    anchor.current = row.id;
    if (event.ctrlKey || event.metaKey) {
      setSelection(
        selection.includes(row.id)
          ? selection.filter((id) => id !== row.id)
          : [...selection, row.id],
      );
    } else {
      setSelection([row.id]);
    }
  };

  /** Deleting a multi-selection is one confirmation and one undo step. */
  const removeRow = (row: Row) => {
    const multi = row.selectable && selection.includes(row.id) && selection.length > 1;
    const targets = multi ? selection : row.members;
    const message = multi
      ? strings.panels.confirmDeleteSelection(selection.length)
      : (row.deleteConfirm ?? null);
    if (message && !window.confirm(message)) return;
    transaction(() => deleteElements(targets));
    setSelection([]);
  };

  const dropInto = (event: React.DragEvent, packageId: string | null) => {
    const payload = event.dataTransfer.getData("text/node-id");
    if (!payload) return;
    const ids = payload.split(",").filter(Boolean);
    transaction(() => {
      for (const id of ids) updateNode(id, { packageId });
    });
  };

  return (
    <div className="flex flex-col h-full">
      <div className="flex items-center gap-1 mb-2">
        <span className="panel-heading" style={{ marginRight: "auto" }}>
          {strings.panels.explorer}
        </span>
        <Tooltip label={strings.panels.addPackage} side="bottom">
          <Button
            variant="icon"
            aria-label={strings.panels.addPackage}
            onClick={() => {
              const id = addPackage({
                name: nextName("new_package", new Set(doc.packages.map((p) => p.name))),
              });
              useUiStore.getState().requestRename(id);
            }}
          >
            <Folder size={16} />
          </Button>
        </Tooltip>
        <Tooltip label={strings.panels.addNode} side="bottom">
          <Button
            variant="icon"
            aria-label={strings.panels.addNode}
            onClick={() => {
              const id = addNode({
                nodeName: nextName("new_node", new Set(doc.nodes.map((n) => n.nodeName))),
              });
              useUiStore.getState().requestRename(id);
            }}
          >
            <Plus size={16} />
          </Button>
        </Tooltip>
      </div>

      <input
        className="field mb-2"
        placeholder={strings.panels.search}
        value={query}
        onChange={(event) => setQuery(event.target.value)}
      />

      {isolatedName && (
        <button className="btn mb-2 text-left" onClick={() => onIsolate(null)}>
          {strings.panels.clearIsolate} — <span className="mono">{isolatedName}</span>
        </button>
      )}

      <ul className="tree overflow-auto" role="tree">
        {rows.map((row) => {
          const allHidden =
            row.members.length > 0 && row.members.every((id) => hiddenIds.has(id));
          const isPackageRow = row.depth === 1 && row.id.startsWith("pkg");
          return (
            <li key={row.id} role="treeitem">
              <div
                className={`tree-row${selection.includes(row.id) ? " is-selected" : ""}`}
                data-depth={row.depth}
                onClick={(event) => pick(row, event)}
                {...(row.depth === 2
                  ? {
                      draggable: true,
                      onDragStart: (event: React.DragEvent) => {
                        const ids = selection.includes(row.id) ? selection : [row.id];
                        event.dataTransfer.setData("text/node-id", ids.join(","));
                      },
                    }
                  : {})}
                {...(isPackageRow || row.id === "__ungrouped"
                  ? {
                      onDragOver: (event: React.DragEvent) => event.preventDefault(),
                      onDrop: (event: React.DragEvent) =>
                        dropInto(event, row.id === "__ungrouped" ? null : row.id),
                    }
                  : {})}
              >
                {row.expandable ? (
                  <button
                    className="tree-btn"
                    aria-label={open(row.id) ? "Collapse" : "Expand"}
                    onClick={(event) => {
                      event.stopPropagation();
                      toggle(row.id);
                    }}
                  >
                    {open(row.id) ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
                  </button>
                ) : (
                  <span className="tree-btn">{row.icon}</span>
                )}

                {row.expandable && row.icon ? (
                  <span className="tree-icon">{row.icon}</span>
                ) : (
                  <span className="tree-icon" />
                )}

                {row.rename ? (
                  <InlineEdit
                    className="tree-name"
                    elementId={row.id}
                    value={row.label}
                    {...(row.validate ? { validate: row.validate } : {})}
                    onCommit={row.rename}
                  />
                ) : (
                  <span className="tree-name" style={{ color: "var(--text-muted)" }}>
                    {row.label}
                  </span>
                )}

                <span className="tree-count">
                  {locked.includes(row.id) ? <Lock size={11} /> : (row.count ?? "")}
                </span>

                <button
                  className="tree-btn"
                  aria-label={strings.panels.hideItem}
                  title={strings.panels.hideItem}
                  onClick={(event) => {
                    event.stopPropagation();
                    for (const id of row.members) {
                      if (hiddenIds.has(id) === allHidden) onToggleHidden(id);
                    }
                  }}
                >
                  {allHidden ? <EyeOff size={13} /> : <Eye size={13} />}
                </button>

                <button
                  className="tree-btn"
                  aria-label={strings.editor.delete}
                  title={strings.editor.delete}
                  onClick={(event) => {
                    event.stopPropagation();
                    removeRow(row);
                  }}
                >
                  <Trash2 size={13} />
                </button>
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
