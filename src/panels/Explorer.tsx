import { useMemo, useState } from "react";
import { ChevronDown, ChevronRight, Eye, EyeOff, FolderPlus, Plus, Trash2 } from "lucide-react";
import { strings } from "../i18n/strings.js";
import { resolveEndpointName } from "../model/resolve.js";
import type { Endpoint, EndpointRole } from "../model/types.js";
import { useDocumentStore } from "../store/documentStore.js";
import { InlineEdit } from "../flow/InlineEdit.tsx";
import { useUiStore } from "../ui/uiStore.js";
import { Button, Tooltip } from "../ui/primitives.tsx";
import { ROLE_ORDER, roleColor } from "../flow/roles.js";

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
  const addPackage = useDocumentStore((s) => s.addPackage);
  const addNode = useDocumentStore((s) => s.addNode);
  const deleteElements = useDocumentStore((s) => s.deleteElements);
  const selection = useDocumentStore((s) => s.selection);
  const [query, setQuery] = useState("");
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());

  const toggleCollapse = (id: string) =>
    setCollapsed((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const packagesById = useMemo(
    () => new Map(doc.packages.map((p) => [p.id, p])),
    [doc.packages],
  );

  const matches = (endpoint: Endpoint) => {
    if (!query.trim()) return true;
    const q = query.toLowerCase();
    return (
      endpoint.name.toLowerCase().includes(q) ||
      endpoint.interface.toLowerCase().includes(q)
    );
  };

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
              const id = addPackage();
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
              const id = addNode();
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
                    onCommit={(name) => updatePackage(group.id!, { name })}
                  />
                ) : (
                  <span className="tree-name" style={{ color: "var(--text-muted)" }}>
                    {group.label}
                  </span>
                )}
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
                        const id = addNode({ packageId: group.id });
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
                    const nodeCollapsed = collapsed.has(node.id);
                    const nodeEndpoints = doc.endpoints.filter(
                      (e) => e.nodeId === node.id && matches(e),
                    );
                    if (query.trim() && nodeEndpoints.length === 0) return null;
                    return (
                      <li key={node.id} role="treeitem" aria-expanded={!nodeCollapsed}>
                        <div
                          className={`tree-row${selection.includes(node.id) ? " is-selected" : ""}`}
                          style={{ "--depth": 1 } as React.CSSProperties}
                          draggable
                          onDragStart={(event) =>
                            event.dataTransfer.setData("text/node-id", node.id)
                          }
                          onClick={() => setSelection([node.id])}
                        >
                          <button
                            className="tree-chevron"
                            aria-label={nodeCollapsed ? "Expand" : "Collapse"}
                            onClick={(event) => {
                              event.stopPropagation();
                              toggleCollapse(node.id);
                            }}
                          >
                            {nodeCollapsed ? (
                              <ChevronRight size={13} />
                            ) : (
                              <ChevronDown size={13} />
                            )}
                          </button>
                          <InlineEdit
                            className="tree-name"
                            elementId={node.id}
                            value={node.nodeName}
                            onCommit={(nodeName) => updateNode(node.id, { nodeName })}
                          />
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

                        {!nodeCollapsed && (
                          <ul>
                            {ROLE_ORDER.map((role: EndpointRole) => {
                              const rows = nodeEndpoints.filter((e) => e.role === role);
                              if (rows.length === 0) return null;
                              return (
                                <li key={role}>
                                  <div
                                    className="tree-row tree-role"
                                    style={{ "--depth": 2, color: roleColor(role) } as React.CSSProperties}
                                  >
                                    <span className="tree-chevron" />
                                    <span className="tree-name">{strings.roles[role]}</span>
                                    <span className="tree-count">{rows.length}</span>
                                    <span className="tree-actions" />
                                    <span className="tree-eye" />
                                  </div>
                                  <ul>
                                    {rows.map((endpoint) => {
                                      const resolved = resolveEndpointName(
                                        endpoint,
                                        node,
                                        node.packageId
                                          ? (packagesById.get(node.packageId) ?? null)
                                          : null,
                                      );
                                      return (
                                        <li key={endpoint.id}>
                                          <div
                                            className="tree-row"
                                            style={{ "--depth": 3 } as React.CSSProperties}
                                          >
                                            <span className="tree-chevron" />
                                            <span
                                              className="tree-leaf truncate"
                                              title={`${resolved} : ${endpoint.interface}`}
                                            >
                                              {resolved}
                                            </span>
                                            <button
                                              className="tree-count tree-action"
                                              onClick={() => onIsolate(resolved)}
                                            >
                                              {strings.panels.isolate}
                                            </button>
                                            <span className="tree-actions" />
                                            <span className="tree-eye" />
                                          </div>
                                        </li>
                                      );
                                    })}
                                  </ul>
                                </li>
                              );
                            })}
                          </ul>
                        )}
                      </li>
                    );
                  })}

                  {group.id && (
                    <li
                      className="text-[13px] py-1 px-1 rounded"
                      style={{ color: "var(--text-muted)", border: "1px dashed var(--border)" }}
                      onDragOver={(event) => event.preventDefault()}
                      onDrop={(event) => {
                        const nodeId = event.dataTransfer.getData("text/node-id");
                        if (nodeId) updateNode(nodeId, { packageId: group.id });
                      }}
                    >
                      Drop a node here to move it into {group.label}
                    </li>
                  )}
                </ul>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
