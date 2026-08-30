import { useMemo, useRef, useState } from "react";
import {
  ChevronDown,
  ChevronRight,
  Eye,
  EyeOff,
  FolderPlus,
  Lock,
  Plus,
  Trash2,
} from "lucide-react";
import { strings } from "../i18n/strings.js";
import type { Endpoint } from "../model/types.js";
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

export function Explorer({
  hiddenIds,
  onToggleHidden,
  isolatedName,
  onIsolate,
}: ExplorerProps) {
  const doc = useDocumentStore((s) => s.doc);
  const setSelection = useDocumentStore((s) => s.setSelection);
  const updateNode = useDocumentStore((s) => s.updateNode);
  const updatePackage = useDocumentStore((s) => s.updatePackage);
  const updateDevice = useDocumentStore((s) => s.updateDevice);
  const updateFile = useDocumentStore((s) => s.updateFile);
  const addPackage = useDocumentStore((s) => s.addPackage);
  const addNode = useDocumentStore((s) => s.addNode);
  const deleteElements = useDocumentStore((s) => s.deleteElements);
  const selection = useDocumentStore((s) => s.selection);
  const locked = useUiStore((s) => s.locked);
  const [query, setQuery] = useState("");
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());

  const toggleCollapse = (id: string) =>
    setCollapsed((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const anchor = useRef<string | null>(null);

  /** Shift takes a range, Ctrl/Cmd toggles one, a plain click replaces. */
  const pick = (id: string, event: React.MouseEvent) => {
    if (event.shiftKey && anchor.current && order.includes(anchor.current)) {
      const from = order.indexOf(anchor.current);
      const to = order.indexOf(id);
      const [lo, hi] = from < to ? [from, to] : [to, from];
      setSelection(order.slice(lo, hi + 1));
      return;
    }
    anchor.current = id;
    if (event.ctrlKey || event.metaKey) {
      setSelection(
        selection.includes(id) ? selection.filter((s) => s !== id) : [...selection, id],
      );
    } else {
      setSelection([id]);
    }
  };

  const matches = (endpoint: Endpoint) => {
    if (!query.trim()) return true;
    const q = query.toLowerCase();
    return (
      endpoint.name.toLowerCase().includes(q) ||
      endpoint.interface.toLowerCase().includes(q)
    );
  };
  const nameMatches = (name: string) =>
    !query.trim() || name.toLowerCase().includes(query.trim().toLowerCase());

  const groups = useMemo(() => {
    const buckets: { id: string | null; label: string }[] = doc.packages.map((p) => ({
      id: p.id,
      label: p.name,
    }));
    if (doc.nodes.some((n) => n.packageId == null)) {
      // A UI fiction only — never a stored package.
      buckets.push({ id: null, label: strings.panels.ungrouped });
    }
    return buckets;
  }, [doc.packages, doc.nodes]);

  /**
   * Row ids in the order they are drawn, so Shift takes the range the eye sees:
   * each package then its nodes, then the devices, then the files.
   */
  const order = useMemo(() => {
    const ids: string[] = [];
    for (const group of groups) {
      if (group.id) ids.push(group.id);
      for (const node of doc.nodes.filter((n) => n.packageId === group.id)) ids.push(node.id);
    }
    for (const device of doc.devices) ids.push(device.id);
    for (const file of doc.files) ids.push(file.id);
    return ids;
  }, [groups, doc.nodes, doc.devices, doc.files]);

  const lockMark = (id: string) => (
    <span className="tree-lock" aria-hidden={!locked.includes(id)}>
      {locked.includes(id) ? <Lock size={11} /> : null}
    </span>
  );

  /** Dropping a selection moves every picked node at once, as one undo step. */
  const dropNodes = (event: React.DragEvent, packageId: string | null) => {
    const payload = event.dataTransfer.getData("text/node-id");
    if (!payload) return;
    const ids = payload.split(",").filter(Boolean);
    transaction(() => {
      for (const nodeId of ids) updateNode(nodeId, { packageId });
    });
  };

  const startNodeDrag = (event: React.DragEvent, nodeId: string) => {
    const ids = selection.includes(nodeId)
      ? selection.filter((id) => doc.nodes.some((n) => n.id === id))
      : [nodeId];
    event.dataTransfer.setData("text/node-id", ids.join(","));
  };

  const flatSection = (
    key: string,
    label: string,
    rows: {
      id: string;
      name: string;
      typeLabel: string;
      icon: React.ReactNode;
      commit: (next: string) => void;
    }[],
  ) => {
    const visible = rows.filter((r) => nameMatches(r.name));
    if (rows.length === 0) return null;
    const isCollapsed = collapsed.has(key);
    return (
      <li key={key} role="treeitem" aria-expanded={!isCollapsed}>
        <div className="tree-row" style={{ "--depth": 0 } as React.CSSProperties}>
          <button
            className="tree-chevron nodrag"
            aria-label={isCollapsed ? "Expand" : "Collapse"}
            onClick={() => toggleCollapse(key)}
          >
            {isCollapsed ? <ChevronRight size={13} /> : <ChevronDown size={13} />}
          </button>
          <span className="tree-name" style={{ color: "var(--text-muted)" }}>
            {label}
          </span>
          <span className="tree-count">{rows.length}</span>
          <span className="tree-actions" />
          <span className="tree-eye" />
        </div>
        {!isCollapsed && (
          <ul>
            {visible.map((row) => (
              <li key={row.id} role="treeitem">
                <div
                  className={`tree-row tree-row-typed${selection.includes(row.id) ? " is-selected" : ""}`}
                  style={{ "--depth": 1 } as React.CSSProperties}
                  onClick={(event) => pick(row.id, event)}
                >
                  <span className="tree-chevron">{row.icon}</span>
                  <span className="tree-type">{row.typeLabel}</span>
                  <InlineEdit
                    className="tree-name"
                    elementId={row.id}
                    value={row.name}
                    onCommit={row.commit}
                  />
                  {lockMark(row.id)}
                  <span className="tree-count" />
                  <span className="tree-actions">
                    <button
                      className="tree-eye"
                      aria-label={strings.editor.delete}
                      title={strings.editor.delete}
                      onClick={(event) => {
                        event.stopPropagation();
                        deleteElements([row.id]);
                      }}
                    >
                      <Trash2 size={13} />
                    </button>
                  </span>
                  <button
                    className="tree-eye"
                    aria-label="Toggle visibility"
                    onClick={(event) => {
                      event.stopPropagation();
                      onToggleHidden(row.id);
                    }}
                  >
                    {hiddenIds.has(row.id) ? <EyeOff size={13} /> : <Eye size={13} />}
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </li>
    );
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
            <FolderPlus size={16} />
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
        {groups.map((group) => {
          const key = group.id ?? "__ungrouped";
          const members = doc.nodes.filter((n) => n.packageId === group.id);
          const isCollapsed = collapsed.has(key);
          return (
            <li key={key} role="treeitem" aria-expanded={!isCollapsed}>
              <div
                className={`tree-row${group.id && selection.includes(group.id) ? " is-selected" : ""}`}
                style={{ "--depth": 0 } as React.CSSProperties}
                onClick={(event) => group.id && pick(group.id, event)}
                onDragOver={(event) => event.preventDefault()}
                onDrop={(event) => dropNodes(event, group.id)}
              >
                <button
                  className="tree-chevron nodrag"
                  aria-label={isCollapsed ? "Expand" : "Collapse"}
                  onClick={() => toggleCollapse(key)}
                >
                  {isCollapsed ? <ChevronRight size={13} /> : <ChevronDown size={13} />}
                </button>
                {group.id ? (
                  <InlineEdit
                    className="tree-name"
                    elementId={group.id}
                    value={group.label}
                    validate={(v) => nameError("token", v)}
                    onCommit={(name) => updatePackage(group.id!, { name })}
                  />
                ) : (
                  <span className="tree-name" style={{ color: "var(--text-muted)" }}>
                    {group.label}
                  </span>
                )}
                {group.id ? lockMark(group.id) : <span className="tree-lock" />}
                <span className="tree-count">{members.length}</span>
                {!group.id && <span className="tree-actions" />}
                {group.id && (
                  <span className="tree-actions">
                    <button
                      className="tree-eye"
                      aria-label={strings.panels.addNodeHere}
                      title={strings.panels.addNodeHere}
                      onClick={(event) => {
                        event.stopPropagation();
                        // Created inside this package and straight into rename.
                        const id = addNode({
                          packageId: group.id,
                          nodeName: nextName(
                            "new_node",
                            new Set(doc.nodes.map((n) => n.nodeName)),
                          ),
                        });
                        useUiStore.getState().requestRename(id);
                      }}
                    >
                      <Plus size={13} />
                    </button>
                    <button
                      className="tree-eye"
                      aria-label={strings.panels.deletePackage}
                      title={strings.panels.deletePackage}
                      onClick={(event) => {
                        event.stopPropagation();
                        deleteElements([group.id!]);
                      }}
                    >
                      <Trash2 size={13} />
                    </button>
                  </span>
                )}
                {group.id ? (
                  <button
                    className="tree-eye"
                    aria-label="Toggle visibility"
                    onClick={() => onToggleHidden(group.id!)}
                  >
                    {hiddenIds.has(group.id) ? <EyeOff size={13} /> : <Eye size={13} />}
                  </button>
                ) : (
                  <span className="tree-eye" />
                )}
              </div>

              {!isCollapsed && (
                <ul>
                  {members.map((node) => {
                    const nodeEndpoints = doc.endpoints.filter(
                      (e) => e.nodeId === node.id && matches(e),
                    );
                    if (query.trim() && nodeEndpoints.length === 0 && !nameMatches(node.nodeName))
                      return null;
                    return (
                      <li key={node.id} role="treeitem">
                        <div
                          className={`tree-row${selection.includes(node.id) ? " is-selected" : ""}`}
                          style={{ "--depth": 1 } as React.CSSProperties}
                          draggable
                          onDragStart={(event) => startNodeDrag(event, node.id)}
                          onClick={(event) => pick(node.id, event)}
                        >
                          <span className="tree-chevron" />
                          <InlineEdit
                            className="tree-name"
                            elementId={node.id}
                            value={node.nodeName}
                            validate={(v) => nameError("token", v)}
                            onCommit={(nodeName) => updateNode(node.id, { nodeName })}
                          />
                          {lockMark(node.id)}
                          <span className="tree-count">{nodeEndpoints.length}</span>
                          <span className="tree-actions">
                            <button
                              className="tree-eye"
                              aria-label={strings.panels.deleteNode}
                              title={strings.panels.deleteNode}
                              onClick={(event) => {
                                event.stopPropagation();
                                deleteElements([node.id]);
                              }}
                            >
                              <Trash2 size={13} />
                            </button>
                          </span>
                          <button
                            className="tree-eye"
                            aria-label="Toggle visibility"
                            onClick={(event) => {
                              event.stopPropagation();
                              onToggleHidden(node.id);
                            }}
                          >
                            {hiddenIds.has(node.id) ? (
                              <EyeOff size={13} />
                            ) : (
                              <Eye size={13} />
                            )}
                          </button>
                        </div>

                      </li>
                    );
                  })}

                  {group.id && (
                    <li
                      className="text-[13px] py-1 px-1 rounded"
                      style={{ color: "var(--text-muted)", border: "1px dashed var(--border)" }}
                      onDragOver={(event) => event.preventDefault()}
                      onDrop={(event) => dropNodes(event, group.id)}
                    >
                      Drop a node here to move it into {group.label}
                    </li>
                  )}
                </ul>
              )}
            </li>
          );
        })}

        {flatSection(
          "__devices",
          strings.panels.devices,
          doc.devices.map((device) => {
            const category = deviceCategoryOf(device.category);
            const Icon = category.icon;
            return {
              id: device.id,
              name: device.name,
              typeLabel: category.label,
              icon: <Icon size={13} style={{ color: cssColor(category.color) }} />,
              commit: (name: string) => updateDevice(device.id, { name }),
            };
          }),
        )}

        {flatSection(
          "__files",
          strings.panels.files,
          doc.files.map((file) => {
            const type = fileTypeOf(file.fileType);
            const Icon = type.icon;
            return {
              id: file.id,
              name: file.name,
              typeLabel: type.label,
              icon: <Icon size={13} style={{ color: cssColor(file.visual.color) }} />,
              commit: (name: string) => updateFile(file.id, { name }),
            };
          }),
        )}
      </ul>
    </div>
  );
}
