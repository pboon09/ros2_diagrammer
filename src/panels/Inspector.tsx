import { useState } from "react";
import { strings } from "../i18n/strings.js";
import { resolveEndpointName } from "../model/resolve.js";
import type {
  EdgeShape,
  EndpointRole,
  SectionVisibility,
} from "../model/types.js";
import { useDocumentStore } from "../store/documentStore.js";
import { COMPATIBLE_ROLES, ROLE_ORDER, roleColor } from "../flow/roles.js";
import { putAsset } from "../store/db.js";
import { InterfacePicker } from "./InterfacePicker.tsx";
import type { InterfaceDatabase } from "../ui/interfaceRegistry.js";

const SHAPES: EdgeShape[] = ["straight", "step", "smoothstep", "bezier"];
const VISIBILITIES: SectionVisibility[] = ["auto", "always", "never"];

function Field({
  label,
  value,
  onCommit,
  mono = false,
}: {
  label: string;
  value: string;
  onCommit: (next: string) => void;
  mono?: boolean;
}) {
  const [draft, setDraft] = useState(value);
  const [editing, setEditing] = useState(false);
  return (
    <label className="block mb-1.5">
      <span className="text-[10px] uppercase tracking-wide" style={{ color: "var(--text-muted)" }}>
        {label}
      </span>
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
  const store = useDocumentStore();
  const [pickerFor, setPickerFor] = useState<string | null>(null);

  if (selection.length === 0) {
    return (
      <p className="text-[12px]" style={{ color: "var(--text-muted)" }}>
        {strings.panels.noSelection}
      </p>
    );
  }

  if (selection.length > 1) {
    return (
      <div className="text-[12px]">
        <p style={{ color: "var(--text-muted)" }}>{selection.length} elements selected.</p>
        <button
          className="btn mt-2"
          onClick={() => store.deleteElements(selection)}
        >
          Delete selection
        </button>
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
      <div className="text-[12px]">
        <Field label="Name" value={pkg.name} mono onCommit={(name) => store.updatePackage(pkg.id, { name })} />
        <Field
          label="Namespace"
          value={pkg.namespace}
          mono
          onCommit={(namespace) => store.updatePackage(pkg.id, { namespace })}
        />
        <label className="block mb-1.5">
          <span className="text-[10px] uppercase" style={{ color: "var(--text-muted)" }}>Kind</span>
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
        <label className="block mb-1.5">
          <span className="text-[10px] uppercase" style={{ color: "var(--text-muted)" }}>Build type</span>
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
        <label className="flex items-center gap-2 mb-2">
          <input
            type="checkbox"
            checked={pkg.visual.showFrame}
            onChange={(event) =>
              store.updatePackage(pkg.id, {
                visual: { ...pkg.visual, showFrame: event.target.checked },
              })
            }
          />
          Show frame on canvas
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
      <div className="text-[12px]">
        <Field label="Executable" value={node.executable} mono onCommit={(executable) => store.updateNode(node.id, { executable })} />
        <Field label="Node name" value={node.nodeName} mono onCommit={(nodeName) => store.updateNode(node.id, { nodeName })} />
        <Field
          label="Namespace override (blank = root, unset = inherit)"
          value={node.namespaceOverride ?? ""}
          mono
          onCommit={(value) =>
            store.updateNode(node.id, { namespaceOverride: value === "" ? null : value })
          }
        />
        <label className="block mb-1.5">
          <span className="text-[10px] uppercase" style={{ color: "var(--text-muted)" }}>Package</span>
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
        <label className="block mb-2">
          <span className="text-[10px] uppercase" style={{ color: "var(--text-muted)" }}>Language</span>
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

        {ROLE_ORDER.map((role) => (
          <div key={role} className="mb-2">
            <div className="flex items-center gap-2">
              <span className="section-heading" style={{ color: roleColor(role) }}>
                {strings.roles[role]}
              </span>
              <select
                className="field ml-auto"
                style={{ width: 92 }}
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
              <button className="btn py-0" onClick={() => store.addEndpoint(node.id, role)}>
                +
              </button>
            </div>

            {endpoints
              .filter((e) => e.role === role)
              .map((endpoint) => (
                <div key={endpoint.id} className="inset rounded p-1.5 mt-1">
                  <input
                    className="field mono mb-1"
                    value={endpoint.name}
                    onChange={(event) =>
                      store.updateEndpoint(endpoint.id, { name: event.target.value })
                    }
                  />
                  <div className="flex gap-1 mb-1">
                    <select
                      className="field"
                      style={{ width: 92 }}
                      value={endpoint.nameScope}
                      onChange={(event) =>
                        store.updateEndpoint(endpoint.id, {
                          nameScope: event.target.value as "relative" | "absolute" | "private",
                        })
                      }
                    >
                      <option value="relative">relative</option>
                      <option value="private">private</option>
                      <option value="absolute">absolute</option>
                    </select>
                    <button
                      className="btn mono flex-1 truncate text-left"
                      onClick={() => setPickerFor(endpoint.id)}
                    >
                      {endpoint.interface}
                    </button>
                  </div>
                  <div className="mono text-[10px] mb-1" style={{ color: "var(--text-muted)" }}>
                    {resolveEndpointName(endpoint, node, nodePkg)}
                  </div>
                  <div className="flex gap-1">
                    <button
                      className="btn py-0 text-[10px]"
                      title="Move to the opposite section"
                      onClick={() =>
                        store.setEndpointRole(endpoint.id, COMPATIBLE_ROLES[role as EndpointRole])
                      }
                    >
                      → {strings.roles[COMPATIBLE_ROLES[role as EndpointRole]]}
                    </button>
                    <button
                      className="btn py-0 text-[10px] ml-auto"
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
      <div className="text-[12px]">
        <Field label="Name" value={device.name} onCommit={(name) => store.updateDevice(device.id, { name })} />
        <Field label="Category" value={device.category} onCommit={(category) => store.updateDevice(device.id, { category })} />
        <label className="block mb-2">
          <span className="text-[10px] uppercase" style={{ color: "var(--text-muted)" }}>Image</span>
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
      <div className="text-[12px]">
        <Field label="Name" value={file.name} mono onCommit={(name) => store.updateFile(file.id, { name })} />
        <Field label="Type" value={file.fileType} onCommit={(fileType) => store.updateFile(file.id, { fileType })} />
        <button className="btn" onClick={() => store.deleteElements([file.id])}>Delete file</button>
      </div>
    );
  }

  if (annotation) {
    return (
      <div className="text-[12px]">
        <Field label="Text" value={annotation.text} onCommit={(text) => store.updateAnnotation(annotation.id, { text })} />
        {annotation.kind === "image" && (
          <label className="block mb-2">
            <span className="text-[10px] uppercase" style={{ color: "var(--text-muted)" }}>Image</span>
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
        {annotation.kind !== "image" && (
          <label className="block mb-1.5">
            <span className="text-[10px] uppercase" style={{ color: "var(--text-muted)" }}>Rotation</span>
            <input
              className="field"
              type="number"
              value={annotation.visual.rotation}
              onChange={(event) =>
                store.updateAnnotation(annotation.id, {
                  visual: { ...annotation.visual, rotation: Number(event.target.value) },
                })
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
      <div className="text-[12px]">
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
      <p className="text-[12px]" style={{ color: "var(--text-muted)" }}>
        {strings.panels.noSelection}
      </p>
    );
  }

  return (
    <div className="text-[12px]">
      <div className="mono text-[10px] mb-2" style={{ color: "var(--text-muted)" }}>
        {edgeKey}
      </div>
      <label className="block mb-1.5">
        <span className="text-[10px] uppercase" style={{ color: "var(--text-muted)" }}>Shape</span>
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
      <label className="flex items-center gap-2 mb-1.5">
        <input
          type="checkbox"
          checked={visual?.dashed ?? false}
          onChange={(event) => setEdgeOverride(edgeKey, { dashed: event.target.checked })}
        />
        Dashed
      </label>
      <label className="flex items-center gap-2 mb-1.5">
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
