import { useCallback, useMemo, useRef, useState } from "react";
import { useVirtualizer } from "@tanstack/react-virtual";
import {
  ArrowLeftRight,
  ChevronDown,
  ChevronRight,
  Mail,
  Trash2,
  Workflow,
  X,
} from "lucide-react";
import { strings } from "../i18n/strings.js";
import { useDocumentStore } from "../store/documentStore.js";
import type { ImportSummary } from "./interfaceRegistry.js";
import {
  localPackageImpact,
  removeLocalPackage,
  typeString,
  type InterfaceDatabase,
  type InterfaceEntry,
} from "./interfaceRegistry.js";
import { IdlView } from "./IdlView.tsx";
import { ImportInterfacesDialog } from "./ImportInterfacesDialog.tsx";
import { Button, Segmented } from "./primitives.tsx";
import { useUiStore } from "./uiStore.js";

/** The two buttons name the roles the selected type can actually take. */
const INSERT_LABEL = {
  msg: [strings.panels.insertPublisher, strings.panels.insertSubscriber],
  srv: ["+ Service server", "+ Service client"],
  action: ["+ Action server", "+ Action client"],
} as const;

type Kind = "msg" | "srv" | "action";

/**
 * Every row is the same height, so the virtualizer's fixed estimate is exact and
 * no measurement pass is needed. The IDL preview lives in the docked pane below,
 * never in the list — an expanding row is what left gaps between entries.
 */
const ROW_HEIGHT = 30;

type Row =
  | { t: "section"; id: string; label: string; clearable?: boolean }
  | { t: "recent"; id: string; entry: InterfaceEntry; used: boolean }
  | { t: "header"; id: string; pkg: string; count: number; open: boolean }
  | { t: "entry"; id: string; entry: InterfaceEntry; used: boolean };

export const INTERFACE_DRAG_TYPE = "application/ros-interface";

const KIND_ICON = { msg: Mail, srv: ArrowLeftRight, action: Workflow } as const;

export function InterfacesPanel({
  database,
  onImported,
}: {
  database: InterfaceDatabase | null;
  onImported: (summary: ImportSummary) => void;
}) {
  const [kind, setKind] = useState<Kind>("msg");
  const [importOpen, setImportOpen] = useState(false);

  /** Names the cost before removing: how many entries, and how many endpoints lose their type. */
  const confirmRemovePackage = async (pkg: string) => {
    if (!database) return;
    const impact = localPackageImpact(
      database,
      useDocumentStore.getState().doc,
      pkg,
    );
    const message =
      impact.usedBy > 0
        ? strings.panels.confirmRemovePackageInUse(pkg, impact.entries, impact.usedBy)
        : strings.panels.confirmRemovePackage(pkg, impact.entries);
    if (!window.confirm(message)) return;
    const removed = await removeLocalPackage(pkg);
    onImported({
      imported: -removed,
      shadowing: 0,
      diverging: 0,
      packages: [pkg],
      byKind: { msg: 0, srv: 0, action: 0 },
      shadowedPackages: [],
    });
  };
  const [query, setQuery] = useState("");
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const [selected, setSelected] = useState<string | null>(null);

  const endpoints = useDocumentStore((s) => s.doc.endpoints);
  const selection = useDocumentStore((s) => s.selection);
  const nodes = useDocumentStore((s) => s.doc.nodes);
  const addEndpoint = useDocumentStore((s) => s.addEndpoint);
  const recent = useUiStore((s) => s.recentInterfaces);
  const pushRecent = useUiStore((s) => s.pushRecentInterface);
  const detailRatio = useUiStore((s) => s.detailRatio);
  const setDetailRatio = useUiStore((s) => s.setDetailRatio);

  const usedTypes = useMemo(() => new Set(endpoints.map((e) => e.interface)), [endpoints]);
  const selectedNodeId = useMemo(
    () => selection.find((id) => nodes.some((n) => n.id === id)) ?? null,
    [selection, nodes],
  );

  const splitRef = useRef<HTMLDivElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  const rows: Row[] = useMemo(() => {
    if (!database) return [];
    const term = query.trim().toLowerCase();
    const inKind = database.entries.filter((e) => e.kind === kind);
    const matching = term
      ? inKind.filter((e) => typeString(e).toLowerCase().includes(term))
      : inKind;

    const out: Row[] = [];

    if (!term && recent.length > 0) {
      const recentEntries = recent
        .map((key) => database.byKey.get(key))
        .filter((e): e is InterfaceEntry => !!e && e.kind === kind);
      if (recentEntries.length) {
        out.push({
          t: "section",
          id: "sec-recent",
          label: strings.panels.recentlyUsed,
          clearable: true,
        });
        for (const entry of recentEntries) {
          const key = typeString(entry);
          out.push({ t: "recent", id: `r-${key}`, entry, used: usedTypes.has(key) });
        }
      }
    }

    const byPackage = new Map<string, InterfaceEntry[]>();
    for (const entry of matching) {
      const list = byPackage.get(entry.package);
      if (list) list.push(entry);
      else byPackage.set(entry.package, [entry]);
    }

    out.push({ t: "section", id: "sec-all", label: strings.panels.allTypes });
    for (const pkg of [...byPackage.keys()].sort()) {
      const entries = byPackage.get(pkg)!;
      // A search expands only the packages that matched; clearing it collapses again.
      const open = term ? true : expanded.has(pkg);
      out.push({ t: "header", id: `h-${pkg}`, pkg, count: entries.length, open });
      if (!open) continue;
      for (const entry of entries) {
        const key = typeString(entry);
        out.push({ t: "entry", id: key, entry, used: usedTypes.has(key) });
      }
    }
    return out;
  }, [database, kind, query, expanded, recent, usedTypes]);

  const virtualizer = useVirtualizer({
    count: rows.length,
    getScrollElement: () => scrollRef.current,
    estimateSize: () => ROW_HEIGHT,
    overscan: 10,
  });

  const selectedEntry = useMemo(() => {
    if (!selected || !database) return null;
    return database.byKey.get(selected.replace(/^r-/, "")) ?? null;
  }, [selected, database]);

  const insert = (entry: InterfaceEntry, role: "publisher" | "subscriber") => {
    if (!selectedNodeId) return;
    addEndpoint(selectedNodeId, role, { interface: typeString(entry) });
    pushRecent(typeString(entry));
  };

  const onDividerDown = useCallback(
    (event: React.PointerEvent) => {
      event.preventDefault();
      const box = splitRef.current?.getBoundingClientRect();
      if (!box) return;
      const move = (e: PointerEvent) =>
        setDetailRatio((box.bottom - e.clientY) / box.height);
      const up = () => {
        window.removeEventListener("pointermove", move);
        window.removeEventListener("pointerup", up);
      };
      window.addEventListener("pointermove", move);
      window.addEventListener("pointerup", up);
    },
    [setDetailRatio],
  );

  return (
    <div className="flex flex-col h-full" style={{ fontSize: 13 }}>
      <button className="btn mb-2" onClick={() => setImportOpen(true)}>
        {strings.panels.importDatabase}
      </button>
      {importOpen && (
        <ImportInterfacesDialog
          onClose={() => setImportOpen(false)}
          onDone={(summary) => onImported(summary)}
        />
      )}

      <div className="mb-2">
        <Segmented<Kind>
          value={kind}
          onChange={(next) => {
            setKind(next);
            setSelected(null);
          }}
          options={[
            { value: "msg", label: "msg" },
            { value: "srv", label: "srv" },
            { value: "action", label: "action" },
          ]}
        />
      </div>

      <input
        className="field mb-2"
        placeholder={strings.panels.searchTypes}
        value={query}
        onChange={(event) => setQuery(event.target.value)}
      />

      <div ref={splitRef} className="flex-1 flex flex-col" style={{ minHeight: 0 }}>
        <div
          ref={scrollRef}
          style={{ flex: 1, minHeight: 0, overflowY: "auto", overflowX: "hidden" }}
        >
          <div style={{ height: virtualizer.getTotalSize(), position: "relative" }}>
            {virtualizer.getVirtualItems().map((item) => {
              const row = rows[item.index]!;
              const common = {
                position: "absolute" as const,
                top: 0,
                left: 0,
                width: "100%",
                height: ROW_HEIGHT,
                transform: `translateY(${item.start}px)`,
              };

              if (row.t === "section") {
                return (
                  <div
                    key={row.id}
                    className="panel-heading flex items-center"
                    style={{ ...common, padding: "0 2px" }}
                  >
                    {row.label}
                    {row.clearable && (
                      <button
                        className="tree-eye"
                        style={{ marginLeft: "auto" }}
                        aria-label={strings.panels.clearRecent}
                        title={strings.panels.clearRecent}
                        onClick={() => useUiStore.getState().clearRecentInterfaces()}
                      >
                        <X size={13} />
                      </button>
                    )}
                  </div>
                );
              }

              if (row.t === "header") {
                const isLocal =
                  !!database &&
                  database.entries.some((e) => e.local && e.package === row.pkg);
                return (
                  <div key={row.id} className="iface-header" style={common}>
                    <button
                      className="menu-item"
                      onClick={() =>
                        setExpanded((current) => {
                          const next = new Set(current);
                          if (next.has(row.pkg)) next.delete(row.pkg);
                          else next.add(row.pkg);
                          return next;
                        })
                      }
                    >
                      {row.open ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                      <span className="truncate">{row.pkg}</span>
                      {isLocal && <span className="badge">{strings.panels.localBadge}</span>}
                      <span style={{ marginLeft: "auto", color: "var(--text-muted)" }}>
                        {row.count}
                      </span>
                    </button>
                    {isLocal && (
                      <button
                        className="tree-btn"
                        aria-label={strings.panels.removePackage}
                        title={strings.panels.removePackage}
                        onClick={() => void confirmRemovePackage(row.pkg)}
                      >
                        <Trash2 size={13} />
                      </button>
                    )}
                  </div>
                );
              }

              const full = typeString(row.entry);
              if (row.t === "recent") {
                return (
                  <div key={row.id} style={{ ...common, display: "flex" }}>
                    <button
                      data-iface-row
                      draggable
                      onDragStart={(event) => {
                        event.dataTransfer.setData(INTERFACE_DRAG_TYPE, full);
                        event.dataTransfer.effectAllowed = "copy";
                      }}
                      className={`menu-item mono${selected === row.id ? " is-selected" : ""}`}
                      style={{ paddingLeft: 22 }}
                      title={full}
                      onClick={() => setSelected(row.id)}
                    >
                      <span className="truncate">{row.entry.name}</span>
                      {row.entry.local && (
                        <span className="badge" style={{ marginLeft: "auto" }}>
                          {strings.panels.localBadge}
                        </span>
                      )}
                    </button>
                    <button
                      className="tree-eye"
                      aria-label={strings.panels.removeRecent}
                      title={strings.panels.removeRecent}
                      onClick={() => useUiStore.getState().removeRecentInterface(full)}
                    >
                      <X size={13} />
                    </button>
                  </div>
                );
              }
              return (
                <button
                  key={row.id}
                  data-iface-row
                  draggable
                  onDragStart={(event) => {
                    event.dataTransfer.setData(INTERFACE_DRAG_TYPE, full);
                    event.dataTransfer.effectAllowed = "copy";
                  }}
                  className={`menu-item mono${selected === row.id ? " is-selected" : ""}`}
                  style={{ ...common, paddingLeft: 22 }}
                  title={full}
                  onClick={() => setSelected(row.id)}
                >
                  {row.used && (
                    <span
                      title={strings.panels.usedHere}
                      style={{
                        width: 6,
                        height: 6,
                        borderRadius: 999,
                        background: "var(--accent)",
                        flex: "0 0 auto",
                      }}
                    />
                  )}
                  {(() => {
                    const Icon = KIND_ICON[row.entry.kind];
                    return <Icon size={13} style={{ flex: "0 0 auto", opacity: 0.7 }} />;
                  })()}
                  <span className="truncate">{row.entry.name}</span>
                  {row.entry.local && (
                    <span className="badge" style={{ marginLeft: "auto" }}>
                      {strings.panels.localBadge}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        <div className="split-divider" onPointerDown={onDividerDown} />

        <div
          className="flex flex-col"
          style={{ height: `${Math.round(detailRatio * 100)}%`, minHeight: 80 }}
        >
          {selectedEntry ? (
            <>
              <div className="mono truncate" style={{ padding: "4px 2px" }} title={typeString(selectedEntry)}>
                {typeString(selectedEntry)}
              </div>
              <IdlView
                definition={selectedEntry.definition}
                style={{ flex: 1, minHeight: 0, overflow: "auto" }}
              />
              <div className="flex gap-1 mt-2">
                <Button
                  className="btn-sm"
                  disabled={!selectedNodeId}
                  title={selectedNodeId ? undefined : strings.panels.selectNodeFirst}
                  onClick={() => insert(selectedEntry, "publisher")}
                >
                  {INSERT_LABEL[selectedEntry.kind][0]}
                </Button>
                <Button
                  className="btn-sm"
                  disabled={!selectedNodeId}
                  title={selectedNodeId ? undefined : strings.panels.selectNodeFirst}
                  onClick={() => insert(selectedEntry, "subscriber")}
                >
                  {INSERT_LABEL[selectedEntry.kind][1]}
                </Button>
              </div>
              {!selectedNodeId && (
                <p style={{ color: "var(--text-muted)", marginTop: 4 }}>
                  {strings.panels.selectNodeFirst}
                </p>
              )}
            </>
          ) : (
            <p style={{ color: "var(--text-muted)", padding: "8px 2px" }}>
              {strings.panels.pickTypeHint}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
