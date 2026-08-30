import { useMemo, useState } from "react";
import { Eye, EyeOff, ChevronRight, ChevronDown } from "lucide-react";
import { strings } from "../i18n/strings.js";
import { resolveEndpointName } from "../model/resolve.js";
import type { Endpoint, EndpointRole } from "../model/types.js";
import { useDocumentStore } from "../store/documentStore.js";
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

      <ul className="overflow-auto text-[12px]" role="tree">
        {groups.map((group) => {
          const key = group.id ?? "__ungrouped";
          const members = doc.nodes.filter((n) => n.packageId === group.id);
          const isCollapsed = collapsed.has(key);
          return (
            <li key={key} role="treeitem" aria-expanded={!isCollapsed}>
              <div className="flex items-center gap-1 py-0.5">
                <button
                  className="nodrag"
                  aria-label={isCollapsed ? "Expand" : "Collapse"}
                  onClick={() => toggleCollapse(key)}
                >
                  {isCollapsed ? <ChevronRight size={13} /> : <ChevronDown size={13} />}
                </button>
                <span
                  className="mono cursor-pointer"
                  onClick={() => group.id && setSelection([group.id])}
                >
                  {group.label}
                </span>
                {group.id && (
                  <button
                    className="ml-auto"
                    aria-label="Toggle visibility"
                    onClick={() => onToggleHidden(group.id!)}
                  >
                    {hiddenIds.has(group.id) ? <EyeOff size={13} /> : <Eye size={13} />}
                  </button>
                )}
              </div>

              {!isCollapsed && (
                <ul className="pl-4">
                  {members.map((node) => {
                    const nodeCollapsed = collapsed.has(node.id);
                    const nodeEndpoints = doc.endpoints.filter(
                      (e) => e.nodeId === node.id && matches(e),
                    );
                    if (query.trim() && nodeEndpoints.length === 0) return null;
                    return (
                      <li key={node.id} role="treeitem" aria-expanded={!nodeCollapsed}>
                        <div className="flex items-center gap-1 py-0.5">
                          <button
                            aria-label={nodeCollapsed ? "Expand" : "Collapse"}
                            onClick={() => toggleCollapse(node.id)}
                          >
                            {nodeCollapsed ? (
                              <ChevronRight size={13} />
                            ) : (
                              <ChevronDown size={13} />
                            )}
                          </button>
                          <span
                            className="mono cursor-pointer"
                            draggable
                            onDragStart={(event) =>
                              event.dataTransfer.setData("text/node-id", node.id)
                            }
                            onClick={() => setSelection([node.id])}
                          >
                            {node.nodeName}
                          </span>
                          <button
                            className="ml-auto"
                            aria-label="Toggle visibility"
                            onClick={() => onToggleHidden(node.id)}
                          >
                            {hiddenIds.has(node.id) ? (
                              <EyeOff size={13} />
                            ) : (
                              <Eye size={13} />
                            )}
                          </button>
                        </div>

                        {!nodeCollapsed && (
                          <ul className="pl-4">
                            {ROLE_ORDER.map((role: EndpointRole) => {
                              const rows = nodeEndpoints.filter((e) => e.role === role);
                              if (rows.length === 0) return null;
                              return (
                                <li key={role}>
                                  <div
                                    className="section-heading"
                                    style={{ color: roleColor(role) }}
                                  >
                                    {strings.roles[role]}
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
                                        <li
                                          key={endpoint.id}
                                          className="flex items-center gap-1"
                                        >
                                          <span className="mono truncate">{resolved}</span>
                                          <button
                                            className="btn ml-auto py-0 text-[10px]"
                                            onClick={() => onIsolate(resolved)}
                                          >
                                            {strings.panels.isolate}
                                          </button>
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
                      className="text-[11px] py-1 px-1 rounded"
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
