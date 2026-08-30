import { useState } from "react";
import { strings } from "../i18n/strings.js";
import { resolveEndpointName } from "../model/resolve.js";
import type {
  Annotation,
  EdgeShape,
  EndpointRole,
  SectionVisibility,
} from "../model/types.js";
import { useDocumentStore } from "../store/documentStore.js";
import { COMPATIBLE_ROLES, ROLE_ORDER, roleColor } from "../flow/roles.js";
import { putAsset } from "../store/db.js";
import { ColorPicker } from "../ui/ColorPicker.tsx";
import { useUiStore } from "../ui/uiStore.js";
import { alignElements, distributeElements } from "../ui/arrange.js";
import { Segmented } from "../ui/primitives.tsx";
import { InterfacePicker } from "./InterfacePicker.tsx";
import type { InterfaceDatabase } from "../ui/interfaceRegistry.js";

const SHAPES: EdgeShape[] = ["straight", "step", "smoothstep", "bezier"];
const VISIBILITIES: SectionVisibility[] = ["auto", "always", "never"];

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
  const verticalAlign = useUiStore((s) => s.verticalAlign);
  const setVerticalAlign = useUiStore((s) => s.setVerticalAlign);
  const groupElements = useUiStore((s) => s.groupElements);
  const ungroupElements = useUiStore((s) => s.ungroupElements);
  const toggleLocked = useUiStore((s) => s.toggleLocked);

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
            {strings.editor.lock}
          </button>
          <button className="btn" onClick={() => store.deleteElements(selection)}>
            {strings.editor.delete}
          </button>
        </div>
      </div>
    );
  }

  const id = selection[0]!;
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
        <label className="insp-field">
          <span className="panel-heading">Package</span>
          <select
            className="field"
            value={node.packageId ?? ""}
            onChange={(event) =>
              store.updateNode(node.id, { packageId: event.target.value || null })
            }
          >
            <option value="">{strings.panels.ungrouped}</option>
            {doc.packages
              .filter((p) => p.kind === "pkg")
              .map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
          </select>
        </label>
        <label className="insp-field">
          <span className="panel-heading">{strings.panels.note}</span>
          <textarea
            className="field"
            placeholder={strings.panels.notePlaceholder}
            value={node.description}
            onChange={(event) => store.updateNode(node.id, { description: event.target.value })}
          />
        </label>

        <details className="advanced">
          <summary className="panel-heading">Advanced</summary>
        <label className="insp-field">
          <span className="panel-heading">Language</span>
          <select
            className="field"
            value={node.language}
            onChange={(event) =>
              store.updateNode(node.id, {
                language: event.target.value as "python" | "cpp" | "both",
              })
            }
          >
            <option value="python">python</option>
            <option value="cpp">cpp</option>
            <option value="both">both</option>
          </select>
        </label>
        </details>

        {ROLE_ORDER.map((role) => (
          <div key={role} className="mb-2">
            <div className="flex items-center gap-2">
              <span className="panel-heading" style={{ color: roleColor(role) }}>
                {strings.roles[role]}
              </span>
              <select
                className="field ml-auto"
                style={{ width: 92, flex: "0 0 auto" }}
                value={node.visual.sectionVisibility[role] ?? "auto"}
                onChange={(event) =>
                  store.updateNode(node.id, {
                    visual: {
                      ...node.visual,
                      sectionVisibility: {
                        ...node.visual.sectionVisibility,
                        [role]: event.target.value as SectionVisibility,
                      },
                    },
                  })
                }
              >
                {VISIBILITIES.map((mode) => (
                  <option key={mode} value={mode}>
                    {mode}
                  </option>
                ))}
              </select>
              <button
                className="btn btn-auto"
                aria-label={`Add ${strings.roles[role]}`}
                onClick={() => store.addEndpoint(node.id, role)}
              >
                +
              </button>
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
        ))}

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
        <button className="btn" onClick={() => store.deleteElements([device.id])}>Delete device</button>
      </div>
    );
  }

  if (file) {
    return (
      <div className="insp-section">
        <Field label="Name" value={file.name} mono onCommit={(name) => store.updateFile(file.id, { name })} />
        <Field label="Type" value={file.fileType} onCommit={(fileType) => store.updateFile(file.id, { fileType })} />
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
            <span className="panel-heading">Style</span>
            <div className="flex gap-2 mt-1 flex-wrap" style={{ minWidth: 0 }}>
              <button
                className="btn btn-sm btn-auto"
                aria-pressed={annotation.visual.fontWeight >= 700}
                style={{
                  fontWeight: 700,
                  background:
                    annotation.visual.fontWeight >= 700 ? "var(--surface-2)" : undefined,
                }}
                onClick={() =>
                  patchVisual({ fontWeight: annotation.visual.fontWeight >= 700 ? 400 : 700 })
                }
              >
                B
              </button>
              <button
                className="btn btn-sm btn-auto"
                aria-pressed={annotation.visual.fontStyle === "italic"}
                style={{ fontStyle: "italic" }}
                onClick={() =>
                  patchVisual({ fontStyle:
                        annotation.visual.fontStyle === "italic" ? "normal" : "italic" })
                }
              >
                I
              </button>
              <button
                className="btn btn-sm btn-auto"
                aria-pressed={annotation.visual.textDecoration === "underline"}
                style={{ textDecoration: "underline" }}
                onClick={() =>
                  patchVisual({ textDecoration:
                        annotation.visual.textDecoration === "underline"
                          ? "none"
                          : "underline" })
                }
              >
                U
              </button>
              <input
                className="field"
                style={{ width: 64 }}
                type="number"
                min={8}
                max={96}
                aria-label="Font size"
                value={annotation.visual.fontSize}
                onChange={(event) =>
                  patchVisual({ fontSize: Number(event.target.value) })
                }
              />
              <ColorPicker
                value={annotation.visual.color}
                label="Text colour"
                onChange={(color) => patchVisual({ color })}
              />
              <Segmented<"left" | "center" | "right">
                value={annotation.visual.align}
                onChange={(align) => patchVisual({ align })}
                options={[
                  { value: "left", label: "Left" },
                  { value: "center", label: "Centre" },
                  { value: "right", label: "Right" },
                ]}
              />
              <Segmented<"top" | "middle" | "bottom">
                value={verticalAlign[annotation.id] ?? "middle"}
                onChange={(value) => setVerticalAlign(annotation.id, value)}
                options={[
                  { value: "top", label: "Top" },
                  { value: "middle", label: "Middle" },
                  { value: "bottom", label: "Bottom" },
                ]}
              />
            </div>
          </div>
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
        <button className="btn" onClick={() => store.deleteElements([annotation.id])}>Delete</button>
      </div>
    );
  }

  if (connection) {
    return (
      <div className="insp-section">
        <Field
          label="Label"
          value={connection.label ?? ""}
          onCommit={(label) => store.updateConnection(connection.id, { label })}
        />
        <button className="btn" onClick={() => store.deleteElements([connection.id])}>
          Delete connection
        </button>
      </div>
    );
  }

  return <EdgeInspector edgeKey={id} shapes={SHAPES} />;
}

function EdgeInspector({ edgeKey, shapes }: { edgeKey: string; shapes: EdgeShape[] }) {
  const doc = useDocumentStore((s) => s.doc);
  const setEdgeOverride = useDocumentStore((s) => s.setEdgeOverride);
  const clearEdgeOverride = useDocumentStore((s) => s.clearEdgeOverride);
  const visual = doc.edgeOverrides[edgeKey];
  if (!edgeKey.includes("->")) {
    return (
      <p style={{ color: "var(--text-muted)" }}>
        {strings.panels.noSelection}
      </p>
    );
  }

  return (
    <div className="insp-section">
      <div className="mono insp-value mb-2" style={{ color: "var(--text-muted)" }}>
        {edgeKey}
      </div>
      <label className="insp-field">
        <span className="panel-heading">Shape</span>
        <select
          className="field"
          value={visual?.shape ?? doc.settings.defaultEdgeShape}
          onChange={(event) => setEdgeOverride(edgeKey, { shape: event.target.value as EdgeShape })}
        >
          {shapes.map((shape) => (
            <option key={shape} value={shape}>
              {shape}
            </option>
          ))}
        </select>
      </label>
      <label className="flex items-center gap-2 mb-3">
        <input
          type="checkbox"
          checked={visual?.dashed ?? false}
          onChange={(event) => setEdgeOverride(edgeKey, { dashed: event.target.checked })}
        />
        Dashed
      </label>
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
