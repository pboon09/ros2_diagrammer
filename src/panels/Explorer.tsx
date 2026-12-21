import { useMemo, useRef, useState, type ReactNode } from "react";
import { useReactFlow } from "@xyflow/react";
import {
  ChevronDown,
  ChevronRight,
  Close,
  Eye,
  EyeOff,
  Lock,
  PackageIcon,
  RosNode as NodeIcon,
  Search,
  Trash as Trash2,
} from "../components/icons.tsx";
import { strings } from "../i18n/strings.js";
import { transaction, useDocumentStore } from "../store/documentStore.js";
import { InlineEdit } from "../canvas/InlineEdit.tsx";
import { useUiStore } from "../store/uiStore.js";
import { nextName } from "../editor/clipboard.js";
import { deviceCategoryOf, fileIconFor } from "../editor/elementKinds.js";
import { cssColor } from "../components/ColorPicker.tsx";
import { nameError } from "../validate/validate.js";
import { roleColor, shortType } from "../canvas/roles.js";
import type { Endpoint, EndpointRole, RosNode } from "../model/types.js";

export interface ExplorerProps {
  hiddenIds: Set<string>;
  onToggleHidden: (id: string) => void;
  isolatedName: string | null;
  onIsolate: (resolvedName: string | null) => void;
}

const ROLE_ORDER: EndpointRole[] = [
  "publisher",
  "subscriber",
  "serviceServer",
  "serviceClient",
  "actionServer",
  "actionClient",
];

const ROLE_SHORT: Record<EndpointRole, string> = {
  publisher: "pub",
  subscriber: "sub",
  serviceServer: "srv",
  serviceClient: "cli",
  actionServer: "act",
  actionClient: "goal",
};

function Highlight({ text, query }: { text: string; query: string }) {
  const q = query.trim().toLowerCase();
  const at = q ? text.toLowerCase().indexOf(q) : -1;
  if (at < 0) return <>{text}</>;
  return (
    <>
      {text.slice(0, at)}
      <mark>{text.slice(at, at + q.length)}</mark>
      {text.slice(at + q.length)}
    </>
  );
}

export function Explorer({ hiddenIds, onToggleHidden, isolatedName, onIsolate }: ExplorerProps) {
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
  const focus = useUiStore((s) => s.focus);
  const { getInternalNode, setCenter, getZoom } = useReactFlow();

  const [query, setQuery] = useState("");
  const [closed, setClosed] = useState<Set<string>>(new Set());
  const [openNodes, setOpenNodes] = useState<Set<string>>(new Set());
  const anchor = useRef<string | null>(null);

  const q = query.trim().toLowerCase();
  const searching = q.length > 0;
  const has = (text: string) => text.toLowerCase().includes(q);

  const endpointsByNode = useMemo(() => {
    const map = new Map<string, Endpoint[]>();
    for (const e of doc.endpoints) map.set(e.nodeId, [...(map.get(e.nodeId) ?? []), e]);
    for (const list of map.values()) list.sort((a, b) => ROLE_ORDER.indexOf(a.role) - ROLE_ORDER.indexOf(b.role));
    return map;
  }, [doc.endpoints]);

  const toggleSet = (set: Set<string>, id: string) => {
    const next = new Set(set);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    return next;
  };

  const reveal = (id: string) => {
    const node = getInternalNode(id);
    if (!node) return;
    const w = node.measured.width ?? node.width ?? 0;
    const h = node.measured.height ?? node.height ?? 0;
    const p = node.internals.positionAbsolute;
    setCenter(p.x + w / 2, p.y + h / 2, { zoom: Math.max(getZoom(), 0.85), duration: 350 });
  };

  const order = useRef<string[]>([]);
  order.current = [];

  const pick = (id: string, event: React.MouseEvent) => {
    useUiStore.getState().setSelectedLine(null);
    if (event.shiftKey && anchor.current) {
      const from = order.current.indexOf(anchor.current);
      const to = order.current.indexOf(id);
      if (from >= 0 && to >= 0) {
        const [lo, hi] = from < to ? [from, to] : [to, from];
        setSelection(order.current.slice(lo, hi + 1));
        return;
      }
    }
    anchor.current = id;
    if (event.ctrlKey || event.metaKey) {
      setSelection(selection.includes(id) ? selection.filter((s) => s !== id) : [...selection, id]);
      return;
    }
    setSelection([id]);
    reveal(id);
  };

  const pickEndpoint = (endpoint: Endpoint) => {
    const ui = useUiStore.getState();
    setSelection([endpoint.nodeId]);
    ui.setSelectedLine(null);
    if (ui.highlightEnabled) ui.setFocus({ kind: "endpoint", id: endpoint.id });
    reveal(endpoint.nodeId);
  };

  const remove = (ids: string[], message: string | null) => {
    if (message && !window.confirm(message)) return;
    transaction(() => deleteElements(ids));
    setSelection([]);
  };

  const dropInto = (event: React.DragEvent, packageId: string | null) => {
    const payload = event.dataTransfer.getData("text/node-id");
    if (!payload) return;
    event.preventDefault();
    const ids = payload.split(",").filter(Boolean);
    transaction(() => {
      for (const id of ids) updateNode(id, { packageId });
    });
  };

  const actions = (ids: string[], id: string, confirm: string | null) => {
    const hidden = ids.length > 0 && ids.every((x) => hiddenIds.has(x));
    return (
      <span className={`outline-actions${hidden ? " is-pinned" : ""}`}>
        {locked.includes(id) && <Lock size={12} className="outline-lock" />}
        <button
          type="button"
          className="outline-act"
          title={hidden ? "Show on canvas" : "Hide on canvas"}
          aria-label={hidden ? "Show on canvas" : "Hide on canvas"}
          onClick={(event) => {
            event.stopPropagation();
            for (const x of ids) if (hiddenIds.has(x) === hidden) onToggleHidden(x);
          }}
        >
          {hidden ? <EyeOff size={14} /> : <Eye size={14} />}
        </button>
        <button
          type="button"
          className="outline-act is-danger"
          title={strings.editor.delete}
          aria-label={strings.editor.delete}
          onClick={(event) => {
            event.stopPropagation();
            const multi = selection.includes(id) && selection.length > 1;
            remove(multi ? selection : ids, multi ? strings.panels.confirmDeleteSelection(selection.length) : confirm);
          }}
        >
          <Trash2 size={14} />
        </button>
      </span>
    );
  };

  const nodeMatches = (node: RosNode) =>
    has(node.nodeName) ||
    has(node.executable) ||
    (endpointsByNode.get(node.id) ?? []).some((e) => has(e.name) || has(e.interface));

  const nodeRow = (node: RosNode, depth: number): ReactNode => {
    if (searching && !nodeMatches(node)) return null;
    const endpoints = endpointsByNode.get(node.id) ?? [];
    const shown = searching ? endpoints.filter((e) => has(e.name) || has(e.interface)) : endpoints;
    const expanded = searching ? shown.length > 0 : openNodes.has(node.id);
    const counts = ROLE_ORDER.map((role) => [role, endpoints.filter((e) => e.role === role).length] as const).filter(
      ([, n]) => n > 0,
    );
    order.current.push(node.id);
    const hidden = hiddenIds.has(node.id);
    return (
      <li key={node.id} role="treeitem" aria-expanded={expanded}>
        <div
          className={`outline-row is-node${selection.includes(node.id) ? " is-selected" : ""}${hidden ? " is-hidden" : ""}`}
          style={{ ["--depth" as string]: depth }}
          onClick={(event) => pick(node.id, event)}
          draggable
          onDragStart={(event) => {
            const ids = selection.includes(node.id) ? selection : [node.id];
            event.dataTransfer.setData("text/node-id", ids.join(","));
          }}
        >
          <button
            type="button"
            className="outline-twist"
            aria-label={expanded ? "Hide interfaces" : "Show interfaces"}
            disabled={endpoints.length === 0}
            onClick={(event) => {
              event.stopPropagation();
              setOpenNodes((s) => toggleSet(s, node.id));
            }}
          >
            {endpoints.length > 0 && (expanded ? <ChevronDown size={14} /> : <ChevronRight size={14} />)}
          </button>
          <span className={`outline-lang is-${node.language}`}>{node.language === "cpp" ? "C++" : "Py"}</span>
          {searching ? (
            <span className="outline-name">
              <Highlight text={node.nodeName} query={query} />
            </span>
          ) : (
            <InlineEdit
              className="outline-name"
              elementId={node.id}
              value={node.nodeName}
              validate={(v) => nameError("token", v)}
              onCommit={(nodeName) => updateNode(node.id, { nodeName })}
            />
          )}
          <span className="outline-roles" title={counts.map(([r, n]) => `${n} ${strings.roles[r]}`).join(", ")}>
            {counts.map(([role, n]) => (
              <span key={role} className="outline-role" style={{ ["--role" as string]: roleColor(role) }}>
                {n}
                <small>{ROLE_SHORT[role]}</small>
              </span>
            ))}
          </span>
          {actions([node.id], node.id, null)}
        </div>
        {expanded && (
          <ul role="group">
            {shown.map((e) => (
              <li key={e.id} role="treeitem">
                <div
                  className={`outline-row is-endpoint${focus?.id === e.id ? " is-focused" : ""}`}
                  style={{ ["--depth" as string]: depth + 1, ["--role" as string]: roleColor(e.role) }}
                  title={`${strings.roles[e.role]} · ${e.name} · ${e.interface}`}
                  onClick={(event) => {
                    event.stopPropagation();
                    pickEndpoint(e);
                  }}
                >
                  <span className="outline-twist" />
                  <span className="outline-role-bar" />
                  <span className="outline-topic mono">
                    <Highlight text={e.name} query={query} />
                  </span>
                  <span className="outline-type mono">
                    <Highlight text={shortType(e.interface, false)} query={query} />
                  </span>
                </div>
              </li>
            ))}
          </ul>
        )}
      </li>
    );
  };

  const section = (id: string, title: string, count: number, ids: string[], children: ReactNode) => {
    const open = searching || !closed.has(id);
    const hidden = ids.length > 0 && ids.every((x) => hiddenIds.has(x));
    return (
      <section className="outline-section">
        <div className="outline-section-head" onClick={() => setClosed((s) => toggleSet(s, id))}>
          {open ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
          <span className="outline-section-title">{title}</span>
          <span className="outline-section-count">{count}</span>
          {ids.length > 0 && (
            <button
              type="button"
              className={`outline-act${hidden ? " is-on" : ""}`}
              title={hidden ? "Show all on canvas" : "Hide all on canvas"}
              aria-label={hidden ? "Show all on canvas" : "Hide all on canvas"}
              onClick={(event) => {
                event.stopPropagation();
                for (const x of ids) if (hiddenIds.has(x) === hidden) onToggleHidden(x);
              }}
            >
              {hidden ? <EyeOff size={14} /> : <Eye size={14} />}
            </button>
          )}
        </div>
        {open && <ul role="tree">{children}</ul>}
      </section>
    );
  };

  const loose = doc.nodes.filter((n) => n.packageId === null);
  const packageRows = doc.packages
    .map((pkg) => {
      const members = doc.nodes.filter((n) => n.packageId === pkg.id);
      const matches = !searching || has(pkg.name) || members.some(nodeMatches);
      if (!matches) return null;
      const open = searching || !closed.has(pkg.id);
      order.current.push(pkg.id);
      const color = cssColor(pkg.visual.color);
      const ids = [pkg.id, ...members.map((n) => n.id)];
      return (
        <li key={pkg.id} role="treeitem" aria-expanded={open}>
          <div
            className={`outline-row is-package${selection.includes(pkg.id) ? " is-selected" : ""}`}
            style={{ ["--depth" as string]: 0, ["--pkg" as string]: color }}
            onClick={(event) => pick(pkg.id, event)}
            onDragOver={(event) => event.preventDefault()}
            onDrop={(event) => dropInto(event, pkg.id)}
          >
            <button
              type="button"
              className="outline-twist"
              aria-label={open ? "Collapse" : "Expand"}
              onClick={(event) => {
                event.stopPropagation();
                setClosed((s) => toggleSet(s, pkg.id));
              }}
            >
              {open ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
            </button>
            <PackageIcon size={16} className="outline-pkg-icon" />
            <InlineEdit
              className="outline-name"
              elementId={pkg.id}
              value={pkg.name}
              validate={(v) => nameError("token", v)}
              onCommit={(name) => updatePackage(pkg.id, { name })}
            />
            <span className="outline-badge" title={`${members.length} nodes`}>
              {members.length}
            </span>
            {actions(ids, pkg.id, strings.panels.confirmDeletePackage(pkg.name, members.length))}
          </div>
          {open && (
            <ul role="group">
              {members.length === 0 && !searching && !doc.files.some((f) => f.packageId === pkg.id) && (
                <li className="outline-empty-row" style={{ ["--depth" as string]: 1 }}>
                  No nodes yet. Select this package, then click + Node above.
                </li>
              )}
              {members.map((n) => nodeRow(n, 1))}
              {!searching &&
                doc.files
                  .filter((f) => f.packageId === pkg.id)
                  .map((file) => {
                    const Icon = fileIconFor(file.name, file.fileType);
                    return (
                      <li key={file.id} role="treeitem">
                        <div
                          className={`outline-row${selection.includes(file.id) ? " is-selected" : ""}`}
                          style={{ ["--depth" as string]: 1 }}
                          onClick={(event) => pick(file.id, event)}
                        >
                          <span className="outline-twist" />
                          <span className="outline-leaf-icon">
                            <Icon size={16} style={{ color: cssColor(file.visual.color) }} />
                          </span>
                          <span className="outline-name mono">{file.name}</span>
                        </div>
                      </li>
                    );
                  })}
            </ul>
          )}
        </li>
      );
    })
    .filter(Boolean);

  const looseVisible = loose.filter((n) => !searching || nodeMatches(n));
  const looseOpen = searching || !closed.has("__loose");

  const devices = doc.devices.filter((d) => !searching || has(d.name) || has(d.category));
  const files = doc.files.filter((f) => !searching || has(f.name));

  const leaf = (
    id: string,
    name: string,
    icon: ReactNode,
    rename: (next: string) => void,
    detail?: string,
  ): ReactNode => {
    order.current.push(id);
    return (
      <li key={id} role="treeitem">
        <div
          className={`outline-row${selection.includes(id) ? " is-selected" : ""}${hiddenIds.has(id) ? " is-hidden" : ""}`}
          style={{ ["--depth" as string]: 0 }}
          onClick={(event) => pick(id, event)}
        >
          <span className="outline-twist" />
          <span className="outline-leaf-icon">{icon}</span>
          {searching ? (
            <span className="outline-name">
              <Highlight text={name} query={query} />
            </span>
          ) : (
            <InlineEdit className="outline-name" elementId={id} value={name} onCommit={rename} />
          )}
          {detail && <span className="outline-detail">{detail}</span>}
          {actions([id], id, null)}
        </div>
      </li>
    );
  };

  const empty = doc.nodes.length === 0 && doc.packages.length === 0 && doc.devices.length === 0 && doc.files.length === 0;
  const nothingFound =
    searching && packageRows.length === 0 && looseVisible.length === 0 && devices.length === 0 && files.length === 0;

  const newPackage = () => {
    const id = addPackage({ name: nextName("new_package", new Set(doc.packages.map((p) => p.name))) });
    useUiStore.getState().requestRename(id);
  };
  const newNode = () => {
    const selectedPackage = doc.packages.find((p) => selection.length === 1 && selection[0] === p.id);
    const id = addNode({
      nodeName: nextName("new_node", new Set(doc.nodes.map((n) => n.nodeName))),
      ...(selectedPackage ? { packageId: selectedPackage.id } : {}),
    });
    setSelection([id]);
    useUiStore.getState().requestRename(id);
  };

  return (
    <div className="outline">
      <div className="outline-top">
        <label className="outline-search">
          <Search size={16} />
          <input
            aria-label={strings.panels.search}
            placeholder="Find a node, topic or type"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Escape") setQuery("");
            }}
          />
          {query && (
            <button type="button" className="outline-act" aria-label="Clear search" onClick={() => setQuery("")}>
              <Close size={14} />
            </button>
          )}
        </label>
        <div className="outline-create">
          <button type="button" className="btn btn-sm" onClick={newPackage}>
            <PackageIcon size={14} /> Package
          </button>
          <button
            type="button"
            className="btn btn-sm"
            onClick={newNode}
            title="Adds a node; if a package is selected, the node goes inside it"
          >
            <NodeIcon size={14} /> Node
          </button>
        </div>
      </div>

      {isolatedName && (
        <button type="button" className="btn btn-sm outline-isolate" onClick={() => onIsolate(null)}>
          {strings.panels.clearIsolate} — <span className="mono">{isolatedName}</span>
        </button>
      )}

      <div className="outline-body">
        {empty ? (
          <div className="outline-empty">
            <p>Nothing in this diagram yet.</p>
            <button type="button" className="btn btn-primary btn-sm" onClick={newPackage}>
              <PackageIcon size={14} /> Create a package
            </button>
          </div>
        ) : nothingFound ? (
          <div className="outline-empty">
            <p>
              Nothing matches <span className="mono">{query}</span>.
            </p>
          </div>
        ) : (
          <>
            {(doc.packages.length > 0 || doc.nodes.length > 0) && (packageRows.length > 0 || looseVisible.length > 0) && (
              section(
                "__packages",
                "Packages & nodes",
                doc.nodes.length,
                [...doc.packages.map((p) => p.id), ...doc.nodes.map((n) => n.id)],
                <>
                {packageRows}
                {looseVisible.length > 0 && (
                  <li role="treeitem" aria-expanded={looseOpen}>
                    <div
                      className="outline-row is-package is-loose"
                      style={{ ["--depth" as string]: 0 }}
                      onClick={() => setClosed((s) => toggleSet(s, "__loose"))}
                      onDragOver={(event) => event.preventDefault()}
                      onDrop={(event) => dropInto(event, null)}
                      title="Nodes that are not in a package. Drag a node onto a package to move it."
                    >
                      <span className="outline-twist">
                        {looseOpen ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                      </span>
                      <PackageIcon size={16} className="outline-pkg-icon" />
                      <span className="outline-name">No package</span>
                      <span className="outline-badge">{loose.length}</span>
                    </div>
                    {looseOpen && <ul role="group">{looseVisible.map((n) => nodeRow(n, 1))}</ul>}
                  </li>
                )}
                </>,
              )
            )}

            {devices.length > 0 && (
              section(
                "__devices",
                "Hardware",
                doc.devices.length,
                doc.devices.map((d) => d.id),
                devices.map((device) => {
                  const category = deviceCategoryOf(device.category);
                  const Icon = category.icon;
                  return leaf(
                    device.id,
                    device.name,
                    <Icon size={16} style={{ color: cssColor(category.color) }} />,
                    (name) => updateDevice(device.id, { name }),
                    category.label,
                  );
                }),
              )
            )}

            {files.length > 0 && (
              section(
                "__files",
                "Files",
                doc.files.length,
                doc.files.map((f) => f.id),
                files.map((file) => {
                  const Icon = fileIconFor(file.name, file.fileType);
                  return leaf(
                    file.id,
                    file.name,
                    <Icon size={16} style={{ color: cssColor(file.visual.color) }} />,
                    (name) => updateFile(file.id, { name }),
                    doc.packages.find((p) => p.id === file.packageId)?.name ?? "not exported",
                  );
                }),
              )
            )}
          </>
        )}
      </div>
      <p className="outline-foot">Click to find it on the canvas · double-click to rename · drag a node onto a package</p>
    </div>
  );
}
