import { useState } from "react";
import { strings } from "../i18n/strings.js";
import { resolveEndpointName } from "../model/resolve.js";
import type {
  Annotation,
  EdgeVisual,
  EdgeShape,
  EndpointRole,
} from "../model/types.js";
import { transaction, useDocumentStore } from "../store/documentStore.js";
import { COMPATIBLE_ROLES, ROLE_ORDER, roleColor } from "../flow/roles.js";
import { putAsset } from "../store/db.js";
import { ColorPicker, cssColor } from "../ui/ColorPicker.tsx";
import {
  AppearanceSection,
  HORIZONTAL_OPTIONS,
  IconGroup,
  IconToggles,
  TextStyleToolbar,
  VERTICAL_OPTIONS,
} from "./Appearance.tsx";
import {
  AlignCenter,
  Plus,
  ArrowLeft,
  ArrowRight,
  ChevronsDownUp,
  ChevronsUpDown,
  Type,
} from "lucide-react";

const KNOWN_TYPES = ["yaml", "yml", "urdf", "xacro", "pcd", "json", "py", "cpp", "cfg", "xml", "sdf"];

/** bringup.launch.py reads as launch; map.yaml as yaml; anything else as other. */
export function inferFileType(name: string): string {
  const lower = name.toLowerCase();
  if (/\.launch(\.[a-z]+)?$/.test(lower)) return "launch";
  const suffix = lower.split(".").pop() ?? "";
  if (suffix === lower) return "other";
  if (suffix === "yml") return "yaml";
  return KNOWN_TYPES.includes(suffix) ? suffix : "other";
}
import { useUiStore } from "../ui/uiStore.js";
import { nextName } from "../ui/clipboard.js";
import { fitToContent } from "../ui/fitToContent.js";
import { alignElements, distributeElements } from "../ui/arrange.js";
import { Segmented } from "../ui/primitives.tsx";
import { InterfacePicker } from "./InterfacePicker.tsx";
import type { InterfaceDatabase } from "../ui/interfaceRegistry.js";

const SHAPES: EdgeShape[] = ["straight", "step", "smoothstep", "bezier"];

function Field({
  label,
  value,
  onCommit,
  mono = false,
  title,
}: {
  label: string;
  value: string;
  onCommit: (next: string) => void;
  mono?: boolean;
  title?: string;
}) {
  const [draft, setDraft] = useState(value);
  const [editing, setEditing] = useState(false);
  return (
    <label className="insp-field" title={title}>
      <span className="panel-heading insp-value">{label}</span>
      <input
        className={`field ${mono ? "mono" : ""}`}
        value={editing ? draft : value}
        onFocus={() => {
          setDraft(value);
          setEditing(true);
        }}
        onChange={(event) => setDraft(event.target.value)}
        onBlur={() => {
          setEditing(false);
          if (draft !== value) onCommit(draft);
        }}
        onKeyDown={(event) => {
          if (event.key === "Enter") event.currentTarget.blur();
          if (event.key === "Escape") {
            setDraft(value);
            setEditing(false);
            event.currentTarget.blur();
          }
        }}
      />
    </label>
  );
}

export function Inspector({ database }: { database: InterfaceDatabase | null }) {
  const doc = useDocumentStore((s) => s.doc);
  const selection = useDocumentStore((s) => s.selection);
  // Actions are stable references, so subscribing to each one keeps the
  // Inspector out of every unrelated store update (a drag used to re-render it).
  const store = {
    deleteElements: useDocumentStore((s) => s.deleteElements),
    updatePackage: useDocumentStore((s) => s.updatePackage),
    updateNode: useDocumentStore((s) => s.updateNode),
    updateEndpoint: useDocumentStore((s) => s.updateEndpoint),
    updateDevice: useDocumentStore((s) => s.updateDevice),
    updateFile: useDocumentStore((s) => s.updateFile),
    updateAnnotation: useDocumentStore((s) => s.updateAnnotation),
    updateConnection: useDocumentStore((s) => s.updateConnection),
    addEndpoint: useDocumentStore((s) => s.addEndpoint),
    setEndpointRole: useDocumentStore((s) => s.setEndpointRole),
  };
  const [pickerFor, setPickerFor] = useState<string | null>(null);
  const [newPackageFor, setNewPackageFor] = useState<string | null>(null);
  const verticalAlign = useUiStore((s) => s.verticalAlign);
  const setVerticalAlign = useUiStore((s) => s.setVerticalAlign);
  const shapeStyle = useUiStore((s) => s.shapeStyle);
  const setShapeStyle = useUiStore((s) => s.setShapeStyle);
  const groupElements = useUiStore((s) => s.groupElements);
  const ungroupElements = useUiStore((s) => s.ungroupElements);
  const toggleLocked = useUiStore((s) => s.toggleLocked);
  const locked = useUiStore((s) => s.locked);

  if (selection.length === 0) {
    return (
      <p style={{ color: "var(--text-muted)" }}>
        {strings.panels.noSelection}
      </p>
    );
  }

  if (selection.length > 1) {
    return (
      <div className="insp-section">
        <p style={{ color: "var(--text-muted)", marginBottom: 12 }}>
          {selection.length} elements selected.
        </p>

        <div className="insp-field">
          <span className="panel-heading">{strings.editor.alignLeft.split(" ")[0]}</span>
          <div className="insp-row">
            {(["left", "center", "right"] as const).map((mode) => (
              <button key={mode} className="btn" onClick={() => alignElements(selection, mode)}>
                {mode}
              </button>
            ))}
          </div>
          <div className="insp-row mt-2">
            {(["top", "middle", "bottom"] as const).map((mode) => (
              <button key={mode} className="btn" onClick={() => alignElements(selection, mode)}>
                {mode}
              </button>
            ))}
          </div>
        </div>

        {selection.length > 2 && (
          <div className="insp-row mb-3">
            <button className="btn" onClick={() => distributeElements(selection, "horizontal")}>
              {strings.editor.distributeH.split(" ")[0]} H
            </button>
            <button className="btn" onClick={() => distributeElements(selection, "vertical")}>
              {strings.editor.distributeV.split(" ")[0]} V
            </button>
          </div>
        )}

        <div className="insp-row mb-3">
          <button className="btn" onClick={() => groupElements(selection)}>
            {strings.editor.group}
          </button>
          <button className="btn" onClick={() => ungroupElements(selection)}>
            {strings.editor.ungroup}
          </button>
        </div>

        <div className="insp-row">
          <button className="btn" onClick={() => toggleLocked(selection)}>
            {selection.every((id) => locked.includes(id))
              ? strings.editor.unlock
              : strings.editor.lock}
          </button>
          <button
            className="btn"
            disabled={selection.every((sid) => locked.includes(sid))}
            onClick={() =>
              store.deleteElements(selection.filter((sid) => !locked.includes(sid)))
            }
          >
            {strings.editor.delete}
          </button>
        </div>
      </div>
    );
  }

  const id = selection[0]!;
  const lockRow = (
    <div className="insp-row mt-2">
      <button className="btn" onClick={() => fitToContent([id])}>
        {strings.editor.fitToContent}
      </button>
      <button className="btn" onClick={() => toggleLocked([id])}>
        {locked.includes(id) ? strings.editor.unlock : strings.editor.lock}
      </button>
    </div>
  );
  const pkg = doc.packages.find((p) => p.id === id);
  const node = doc.nodes.find((n) => n.id === id);
  const device = doc.devices.find((d) => d.id === id);
  const file = doc.files.find((f) => f.id === id);
  const annotation = doc.annotations.find((a) => a.id === id);
  const connection = doc.connections.find((c) => c.id === id);

  if (pkg) {
    return (
      <div className="insp-section">
        <Field label="Name" value={pkg.name} mono onCommit={(name) => store.updatePackage(pkg.id, { name })} />
        <Field
          label="Namespace"
          value={pkg.namespace}
          mono
          onCommit={(namespace) => store.updatePackage(pkg.id, { namespace })}
        />
        <label className="insp-field">
          <span className="panel-heading">Kind</span>
          <select
            className="field"
            value={pkg.kind}
            onChange={(event) =>
              store.updatePackage(pkg.id, { kind: event.target.value as "pkg" | "interface" })
            }
          >
            <option value="pkg">pkg</option>
            <option value="interface">interface</option>
          </select>
        </label>
        <label className="insp-field">
          <span className="panel-heading">Build type</span>
          <select
            className="field"
            value={pkg.buildType}
            onChange={(event) =>
              store.updatePackage(pkg.id, {
                buildType: event.target.value as "ament_cmake" | "ament_python",
              })
            }
          >
            <option value="ament_cmake">ament_cmake</option>
            <option value="ament_python">ament_python</option>
          </select>
        </label>
        
        <label className="insp-field">
          <span className="panel-heading">{strings.panels.note}</span>
          <textarea
            className="field"
            placeholder={strings.panels.notePlaceholder}
            value={pkg.description}
            onChange={(event) => store.updatePackage(pkg.id, { description: event.target.value })}
          />
        </label>
        {lockRow}
        <button className="btn" onClick={() => store.deleteElements([pkg.id])}>Delete package</button>
      </div>
    );
  }

  if (node) {
    const endpoints = doc.endpoints.filter((e) => e.nodeId === node.id);
    const nodePkg = node.packageId
      ? (doc.packages.find((p) => p.id === node.packageId) ?? null)
      : null;
    return (
      <div className="insp-section">
        <Field label="Executable" value={node.executable} mono onCommit={(executable) => store.updateNode(node.id, { executable })} />
        <Field label="Node name" value={node.nodeName} mono onCommit={(nodeName) => store.updateNode(node.id, { nodeName })} />
        <Field
          label="Namespace"
          title="Blank means root; leave unset to inherit from the package."
          value={node.namespaceOverride ?? ""}
          mono
          onCommit={(value) =>
            store.updateNode(node.id, { namespaceOverride: value === "" ? null : value })
          }
        />
        <div className="insp-field">
          <span className="panel-heading">Package</span>
          {newPackageFor === node.id ? (
            <input
              autoFocus
              className="field"
              placeholder={strings.panels.newPackageName}
              onBlur={() => setNewPackageFor(null)}
              onKeyDown={(event) => {
                if (event.key === "Escape") setNewPackageFor(null);
                if (event.key !== "Enter") return;
                const name = event.currentTarget.value.trim();
                if (!name) return setNewPackageFor(null);
                // Create and assign as one action, so one Ctrl+Z undoes both.
                transaction(() => {
                  const id = useDocumentStore.getState().addPackage({
                    name: nextName(name, new Set(doc.packages.map((p) => p.name))),
                  });
                  useDocumentStore.getState().updateNode(node.id, { packageId: id });
                });
                setNewPackageFor(null);
              }}
            />
          ) : (
            <select
              className="field"
              value={node.packageId ?? ""}
              onChange={(event) => {
                if (event.target.value === "__new") {
                  setNewPackageFor(node.id);
                  return;
                }
                store.updateNode(node.id, { packageId: event.target.value || null });
              }}
            >
              <option value="">{strings.panels.ungrouped}</option>
              {doc.packages
                .filter((p) => p.kind === "pkg")
                .map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              <option value="__new">{strings.panels.newPackage}</option>
            </select>
          )}
        </div>
        <label className="insp-field">
          <span className="panel-heading">{strings.panels.note}</span>
          <textarea
            className="field"
            placeholder={strings.panels.notePlaceholder}
            value={node.description}
            onChange={(event) => store.updateNode(node.id, { description: event.target.value })}
          />
        </label>


        {ROLE_ORDER.map((role) => {
          const rows = endpoints.filter((e) => e.role === role);
          return (
          <div key={role} className="mb-3">
            <div className="flex items-center gap-2">
              <span
                className="panel-heading insp-value"
                style={{ color: roleColor(role), opacity: rows.length ? 1 : 0.55 }}
              >
                {strings.roles[role]}
              </span>
              <span className="icon-group ml-auto">
                <button
                  type="button"
                  aria-label={`Add ${strings.roles[role]}`}
                  title={`Add ${strings.roles[role]}`}
                  onClick={() => store.addEndpoint(node.id, role)}
                >
                  <Plus size={16} />
                </button>
              </span>
            </div>
            {endpoints
              .filter((e) => e.role === role)
              .map((endpoint) => (
                <div key={endpoint.id} className="inset rounded p-2 mt-2" style={{ minWidth: 0 }}>
                  <input
                    className="field mono mb-2"
                    value={endpoint.name}
                    onChange={(event) =>
                      store.updateEndpoint(endpoint.id, { name: event.target.value })
                    }
                  />
                  <div className="insp-row mb-2">
                    <select
                      className="field"
                      style={{ flex: "0 0 92px" }}
                      value={endpoint.nameScope}
                      onChange={(event) =>
                        store.updateEndpoint(endpoint.id, {
                          nameScope: event.target.value as "relative" | "absolute",
                        })
                      }
                    >
                      <option value="relative">relative</option>
                      <option value="absolute">absolute</option>
                    </select>
                    <button
                      className="btn mono text-left"
                      style={{ justifyContent: "flex-start" }}
                      title={endpoint.interface}
                      onClick={() => setPickerFor(endpoint.id)}
                    >
                      <span className="insp-value">{endpoint.interface}</span>
                    </button>
                  </div>
                  <div
                    className="mono insp-value mb-2"
                    style={{ color: "var(--text-muted)" }}
                    title={resolveEndpointName(endpoint, node, nodePkg)}
                  >
                    {resolveEndpointName(endpoint, node, nodePkg)}
                  </div>
                  <div className="insp-row">
                    <button
                      className="btn"
                      title="Move to the opposite section"
                      onClick={() =>
                        store.setEndpointRole(endpoint.id, COMPATIBLE_ROLES[role as EndpointRole])
                      }
                    >
                      → {strings.roles[COMPATIBLE_ROLES[role as EndpointRole]]}
                    </button>
                    <button
                      className="btn"
                      onClick={() => store.deleteElements([endpoint.id])}
                    >
                      Delete
                    </button>
                  </div>

                  {pickerFor === endpoint.id && (
                    <div className="mt-1">
                      <InterfacePicker
                        database={database}
                        role={endpoint.role}
                        value={endpoint.interface}
                        enabledPackages={doc.settings.enabledInterfacePackages}
                        onPick={(fullType) => {
                          store.updateEndpoint(endpoint.id, { interface: fullType });
                          setPickerFor(null);
                        }}
                        onClose={() => setPickerFor(null)}
                      />
                    </div>
                  )}
                </div>
              ))}
          </div>
          );
        })}

        {lockRow}
        <button className="btn" onClick={() => store.deleteElements([node.id])}>Delete node</button>
      </div>
    );
  }

  if (device) {
    return (
      <div className="insp-section">
        <Field label="Name" value={device.name} onCommit={(name) => store.updateDevice(device.id, { name })} />
        <Field label="Category" value={device.category} onCommit={(category) => store.updateDevice(device.id, { category })} />
        <label className="insp-field">
          <span className="panel-heading">Image</span>
          <input
            className="field"
            type="file"
            accept="image/*"
            onChange={async (event) => {
              const chosen = event.target.files?.[0];
              if (!chosen) return;
              const assetId = await putAsset(chosen, chosen.name);
              store.updateDevice(device.id, { imageAssetId: assetId });
            }}
          />
        </label>
        <AppearanceSection
          color={`token:border-strong`}
          onColor={() => undefined}
          strokeWidth={shapeStyle[device.id]?.strokeWidth ?? 1}
          onStrokeWidth={(strokeWidth) => setShapeStyle(device.id, { strokeWidth })}
          lineStyle={
            shapeStyle[device.id]?.lineStyle ??
            (device.visual.frameStyle === "dashed" ? "dashed" : "solid")
          }
          onLineStyle={(lineStyle) => {
            setShapeStyle(device.id, { lineStyle });
            store.updateDevice(device.id, {
              visual: {
                ...device.visual,
                frameStyle: lineStyle === "dashed" ? "dashed" : "solid",
              },
            });
          }}
        >
          <div className="toolbar-row mt-2">
            <IconGroup<"above" | "inside" | "below">
              label={strings.panels.label}
              value={device.visual.labelPosition}
              onChange={(labelPosition) =>
                store.updateDevice(device.id, {
                  visual: { ...device.visual, labelPosition },
                })
              }
              options={[
                { value: "above", icon: ChevronsUpDown, label: "Label above" },
                { value: "inside", icon: AlignCenter, label: "Label inside" },
                { value: "below", icon: ChevronsDownUp, label: "Label below" },
              ]}
            />
            <IconToggles
              label={strings.panels.textStyle}
              options={[
                {
                  id: "show",
                  icon: Type,
                  label: "Show label",
                  active: device.visual.showLabel,
                  onToggle: () =>
                    store.updateDevice(device.id, {
                      visual: { ...device.visual, showLabel: !device.visual.showLabel },
                    }),
                },
              ]}
            />
          </div>
        </AppearanceSection>
        {lockRow}
        <button className="btn" onClick={() => store.deleteElements([device.id])}>Delete device</button>
      </div>
    );
  }

  if (file) {
    return (
      <div className="insp-section">
        <Field
          label="Name"
          value={file.name}
          mono
          title={strings.panels.fileTypeHint}
          onCommit={(name) =>
            store.updateFile(file.id, { name, fileType: inferFileType(name) })
          }
        />
        <div className="insp-field">
          <span className="panel-heading">{strings.panels.icon}</span>
          <span className="badge" style={{ background: cssColor(file.visual.color) }}>
            {file.fileType}
          </span>
        </div>
        <AppearanceSection
          color={file.visual.color}
          onColor={(color) => store.updateFile(file.id, { visual: { ...file.visual, color } })}
          strokeWidth={shapeStyle[file.id]?.strokeWidth ?? 1}
          onStrokeWidth={(strokeWidth) => setShapeStyle(file.id, { strokeWidth })}
          lineStyle={
            shapeStyle[file.id]?.lineStyle ??
            (file.visual.borderStyle === "dashed" ? "dashed" : "solid")
          }
          onLineStyle={(lineStyle) => {
            setShapeStyle(file.id, { lineStyle });
            store.updateFile(file.id, {
              visual: {
                ...file.visual,
                borderStyle: lineStyle === "dashed" ? "dashed" : "solid",
              },
            });
          }}
        />
        {lockRow}
        <button className="btn" onClick={() => store.deleteElements([file.id])}>Delete file</button>
      </div>
    );
  }

  if (annotation) {
    // Read through the store, not the render closure: three quick toggles would
    // otherwise each spread the same stale visual and undo one another.
    const patchVisual = (patch: Partial<Annotation["visual"]>) => {
      const live = useDocumentStore
        .getState()
        .doc.annotations.find((a) => a.id === annotation.id);
      if (!live) return;
      store.updateAnnotation(annotation.id, { visual: { ...live.visual, ...patch } });
    };
    return (
      <div className="insp-section">
        <Field label="Text" value={annotation.text} onCommit={(text) => store.updateAnnotation(annotation.id, { text })} />
        {annotation.kind === "image" && (
          <label className="insp-field">
            <span className="panel-heading">Image</span>
            <input
              className="field"
              type="file"
              accept="image/*"
              onChange={async (event) => {
                const chosen = event.target.files?.[0];
                if (!chosen) return;
                const assetId = await putAsset(chosen, chosen.name);
                store.updateAnnotation(annotation.id, { imageAssetId: assetId });
              }}
            />
          </label>
        )}
        {annotation.kind === "text" && (
          <div className="insp-field">
            <span className="panel-heading">{strings.panels.textStyle}</span>
            <div className="toolbar-row mt-1">
              <TextStyleToolbar
                bold={annotation.visual.fontWeight >= 700}
                italic={annotation.visual.fontStyle === "italic"}
                underline={annotation.visual.textDecoration === "underline"}
                onToggleBold={() =>
                  patchVisual({ fontWeight: annotation.visual.fontWeight >= 700 ? 400 : 700 })
                }
                onToggleItalic={() =>
                  patchVisual({
                    fontStyle: annotation.visual.fontStyle === "italic" ? "normal" : "italic",
                  })
                }
                onToggleUnderline={() =>
                  patchVisual({
                    textDecoration:
                      annotation.visual.textDecoration === "underline" ? "none" : "underline",
                  })
                }
              />
              <IconGroup<"left" | "center" | "right">
                label={strings.editor.alignLeft}
                value={annotation.visual.align}
                onChange={(align) => patchVisual({ align })}
                options={HORIZONTAL_OPTIONS}
              />
              <IconGroup<"top" | "middle" | "bottom">
                label={strings.editor.alignTop}
                value={verticalAlign[annotation.id] ?? "middle"}
                onChange={(value) => setVerticalAlign(annotation.id, value)}
                options={VERTICAL_OPTIONS}
              />
            </div>
            <div className="insp-row mt-2">
              <input
                className="field"
                type="number"
                min={8}
                max={96}
                aria-label="Font size"
                value={annotation.visual.fontSize}
                onChange={(event) => patchVisual({ fontSize: Number(event.target.value) })}
              />
              <ColorPicker
                value={annotation.visual.color}
                label="Text colour"
                onChange={(color) => patchVisual({ color })}
              />
            </div>
          </div>
        )}

        {annotation.kind === "frame" && (
          <AppearanceSection
            color={annotation.visual.borderColor}
            onColor={(borderColor) => patchVisual({ borderColor })}
            strokeWidth={shapeStyle[annotation.id]?.strokeWidth ?? 1}
            onStrokeWidth={(strokeWidth) => setShapeStyle(annotation.id, { strokeWidth })}
            lineStyle={
              shapeStyle[annotation.id]?.lineStyle ??
              (annotation.visual.borderStyle === "dashed" ? "dashed" : "solid")
            }
            onLineStyle={(lineStyle) => {
              setShapeStyle(annotation.id, { lineStyle });
              patchVisual({ borderStyle: lineStyle === "dashed" ? "dashed" : "solid" });
            }}
          />
        )}

        {annotation.kind !== "image" && (
          <label className="insp-field">
            <span className="panel-heading">Rotation</span>
            <input
              className="field"
              type="number"
              value={annotation.visual.rotation}
              onChange={(event) =>
                patchVisual({ rotation: Number(event.target.value) })
              }
            />
          </label>
        )}
        {lockRow}
        <button className="btn" onClick={() => store.deleteElements([annotation.id])}>Delete</button>
      </div>
    );
  }

  return <EdgeInspector edgeKey={id} shapes={SHAPES} />;
}

function EdgeInspector({ edgeKey, shapes }: { edgeKey: string; shapes: EdgeShape[] }) {
  const doc = useDocumentStore((s) => s.doc);
  const setEdgeOverride = useDocumentStore((s) => s.setEdgeOverride);
  const clearEdgeOverride = useDocumentStore((s) => s.clearEdgeOverride);
  const connection = doc.connections.find((c) => c.id === edgeKey);
  const visual = connection ? connection.visual : doc.edgeOverrides[edgeKey];
  // A manual arrow keeps its style on the connection; a derived edge on the override.
  const patch = (next: EdgeVisual) => {
    if (connection) {
      useDocumentStore
        .getState()
        .updateConnection(connection.id, { visual: { ...connection.visual, ...next } });
    } else {
      setEdgeOverride(edgeKey, next);
    }
  };

  if (!connection && !edgeKey.includes("->")) {
    return (
      <p style={{ color: "var(--text-muted)" }}>
        {strings.panels.noSelection}
      </p>
    );
  }

  return (
    <div className="insp-section">
      <div className="mono insp-value mb-2" style={{ color: "var(--text-muted)" }}>
        {connection ? connection.label || strings.panels.arrow : edgeKey}
      </div>

      {connection && (
        <Field
          label={strings.panels.label}
          value={connection.label ?? ""}
          onCommit={(label) =>
            useDocumentStore.getState().updateConnection(connection.id, { label })
          }
        />
      )}

      <label className="insp-field">
        <span className="panel-heading">Shape</span>
        <select
          className="field"
          value={visual?.shape ?? doc.settings.defaultEdgeShape}
          onChange={(event) => patch({ shape: event.target.value as EdgeShape })}
        >
          {shapes.map((shape) => (
            <option key={shape} value={shape}>
              {shape}
            </option>
          ))}
        </select>
      </label>

      <div className="insp-field">
        <span className="panel-heading">{strings.panels.arrowheads}</span>
        <div className="toolbar-row mt-1">
          <IconToggles
            label={strings.panels.arrowheads}
            options={[
              {
                id: "start",
                icon: ArrowLeft,
                label: strings.panels.arrowStart,
                active: visual?.arrowStart ?? false,
                onToggle: () => patch({ arrowStart: !(visual?.arrowStart ?? false) }),
              },
              {
                id: "end",
                icon: ArrowRight,
                label: strings.panels.arrowEnd,
                active: visual?.arrowEnd ?? true,
                onToggle: () => patch({ arrowEnd: !(visual?.arrowEnd ?? true) }),
              },
            ]}
          />
        </div>
      </div>

      <AppearanceSection
        color={visual?.color ?? "token:text-muted"}
        onColor={(color) => patch({ color })}
        strokeWidth={visual?.strokeWidth ?? 1.5}
        onStrokeWidth={(strokeWidth) => patch({ strokeWidth })}
        lineStyle={visual?.dashed ? "dashed" : "solid"}
        onLineStyle={(lineStyle) => patch({ dashed: lineStyle !== "solid" })}
      />

      <label className="flex items-center gap-2 mb-3">
        <input
          type="checkbox"
          checked={visual?.hidden ?? false}
          onChange={(event) => setEdgeOverride(edgeKey, { hidden: event.target.checked })}
        />
        Hide connection
      </label>
      <button className="btn" onClick={() => clearEdgeOverride(edgeKey)}>
        Reset to default
      </button>
    </div>
  );
}
