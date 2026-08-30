import { useState } from "react";
import { strings } from "../i18n/strings.js";
import { resolveEndpointName } from "../model/resolve.js";
import type {
  Annotation,
  ArrowStyle,
  EdgeVisual,
  EdgeShape,
  EndpointRole,
} from "../model/types.js";
import { transaction, useDocumentStore } from "../store/documentStore.js";
import { ROLE_ORDER, roleColor, shortType } from "../flow/roles.js";
import { putAsset } from "../store/db.js";
import { ColorPicker, cssColor } from "../ui/ColorPicker.tsx";
import {
  AppearanceSection,
  TextControls,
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

import { useUiStore } from "../ui/uiStore.js";
import { nextName } from "../ui/clipboard.js";
import { ExistingTopics, useTopicSuggestions } from "./ExistingTopics.tsx";
import {
  DEVICE_CATEGORIES,
  deviceCategoryOf,
  FILE_TYPES,
  fileTypeOf,
  inferFileType,
  withSuffix,
} from "../ui/elementKinds.js";
import { alignElements, distributeElements } from "../ui/arrange.js";
import { Segmented } from "../ui/primitives.tsx";
import { InterfacePicker } from "./InterfacePicker.tsx";
import type { InterfaceDatabase } from "../ui/interfaceRegistry.js";
import { nameError } from "../validate.js";

const SHAPES: EdgeShape[] = ["straight", "step", "smoothstep", "bezier"];

function Field({
  label,
  value,
  onCommit,
  mono = false,
  title,
  validate,
}: {
  label: string;
  value: string;
  onCommit: (next: string) => void;
  mono?: boolean;
  title?: string;
  /** Returns why the draft is refused, or null to allow it. */
  validate?: (next: string) => string | null;
}) {
  const [draft, setDraft] = useState(value);
  const [editing, setEditing] = useState(false);
  const error = editing && validate ? validate(draft) : null;
  return (
    <label className="insp-field" title={title}>
      <span className="panel-heading insp-value">{label}</span>
      <input
        className={`field ${error ? "is-invalid " : ""}${mono ? "mono" : ""}`}
        value={editing ? draft : value}
        onFocus={() => {
          setDraft(value);
          setEditing(true);
        }}
        onChange={(event) => setDraft(event.target.value)}
        onBlur={() => {
          // An invalid name is never written; the field stays red until fixed.
          if (error) return;
          setEditing(false);
          if (draft !== value) onCommit(draft);
        }}
        onKeyDown={(event) => {
          if (event.key === "Enter" && !error) event.currentTarget.blur();
          if (event.key === "Escape") {
            setDraft(value);
            setEditing(false);
            event.currentTarget.blur();
          }
        }}
      />
      {error && <span className="field-error">{error}</span>}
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
  const [expandedEndpoint, setExpandedEndpoint] = useState<string | null>(null);
  const suggestionsByRole = useTopicSuggestions(doc);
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
        <Field label="Name" value={pkg.name} mono validate={(v) => nameError("token", v)} onCommit={(name) => store.updatePackage(pkg.id, { name })} />
        <Field
          label="Namespace"
          value={pkg.namespace}
          mono
          validate={(v) => nameError("namespace", v)}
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
        <Field label="Executable" value={node.executable} mono validate={(v) => nameError("token", v)} onCommit={(executable) => store.updateNode(node.id, { executable })} />
        <Field label="Node name" value={node.nodeName} mono validate={(v) => nameError("token", v)} onCommit={(nodeName) => store.updateNode(node.id, { nodeName })} />
        <Field
          label="Namespace"
          title="Blank means root; leave unset to inherit from the package."
          value={node.namespaceOverride ?? ""}
          mono
          validate={(v) => nameError("namespace", v)}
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
            <div className="insp-row">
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
              <span className="icon-group">
                <button
                  type="button"
                  aria-label={strings.panels.newPackage}
                  title={strings.panels.newPackage}
                  onClick={() => setNewPackageFor(node.id)}
                >
                  <Plus size={16} />
                </button>
              </span>
            </div>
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
              .map((endpoint) => {
                const expanded = expandedEndpoint === endpoint.id;
                return (
                  <div
                    key={endpoint.id}
                    className="endpoint-card"
                    style={{ minWidth: 0 }}
                    onBlur={(event) => {
                      // Collapse when focus leaves the row entirely.
                      if (!event.currentTarget.contains(event.relatedTarget as Node)) {
                        setExpandedEndpoint((current) =>
                          current === endpoint.id ? null : current,
                        );
                      }
                    }}
                  >
                    {!expanded ? (
                      <button
                        className="endpoint-summary mono"
                        onClick={() => setExpandedEndpoint(endpoint.id)}
                        title={`${endpoint.name} : ${endpoint.interface}`}
                      >
                        <span className="insp-value">{endpoint.name}</span>
                        <span
                          className="insp-value"
                          style={{ color: "var(--text-muted)", marginLeft: "auto" }}
                        >
                          {shortType(endpoint.interface, false)}
                        </span>
                      </button>
                    ) : (
                      <div className="p-2">
                        <input
                          autoFocus
                          className={`field mono mb-2${
                            nameError("rosName", endpoint.name) ? " is-invalid" : ""
                          }`}
                          value={endpoint.name}
                          onChange={(event) =>
                            store.updateEndpoint(endpoint.id, { name: event.target.value })
                          }
                        />
                        {nameError("rosName", endpoint.name) && (
                          <span className="field-error mb-2">
                            {nameError("rosName", endpoint.name)}
                          </span>
                        )}
                        <ExistingTopics
                          suggestions={suggestionsByRole[endpoint.role] ?? []}
                          onPick={(pick) =>
                            store.updateEndpoint(endpoint.id, {
                              name: pick.name,
                              nameScope: pick.scope,
                              interface: pick.interfaceType,
                            })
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
                            <option value="relative">{strings.panels.relative}</option>
                            <option value="absolute">{strings.panels.absolute}</option>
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
                        <button
                          className="btn"
                          onClick={() => store.deleteElements([endpoint.id])}
                        >
                          {strings.editor.delete}
                        </button>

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
                    )}
                  </div>
                );
              })}
          </div>
          );
        })}

        {lockRow}
        <button className="btn" onClick={() => store.deleteElements([node.id])}>Delete node</button>
      </div>
    );
  }

  if (device || file) {
    // One branch for both: only the icon set, the type list and the update
    // action differ, so a device and a file cannot drift apart again.
    const target = device ?? file!;
    const options = device ? DEVICE_CATEGORIES : FILE_TYPES;
    const typeValue = device ? device.category : file!.fileType;
    const meta = device ? deviceCategoryOf(typeValue) : fileTypeOf(typeValue);
    const TypeIcon = meta.icon;
    const style = shapeStyle[target.id];
    const update = (patch: Record<string, unknown>) =>
      device
        ? store.updateDevice(device.id, patch)
        : store.updateFile(file!.id, patch);
    const borderStyle = device
      ? device.visual.frameStyle === "dashed"
        ? "dashed"
        : "solid"
      : file!.visual.borderStyle === "dashed"
        ? "dashed"
        : "solid";

    return (
      <div className="insp-section">
        <Field
          label="Name"
          value={target.name}
          mono={!device}
          onCommit={(name) =>
            device
              ? update({ name })
              : update({
                  name: withSuffix(name, file!.fileType),
                  fileType: inferFileType(withSuffix(name, file!.fileType)),
                })
          }
        />
        <div className="insp-field">
          <span className="panel-heading">{strings.panels.icon}</span>
          <div className="insp-row">
            <span
              className="btn btn-auto"
              style={{ color: cssColor(meta.color), pointerEvents: "none" }}
            >
              <TypeIcon size={16} />
            </span>
            <select
              className="field"
              value={typeValue}
              onChange={(event) => {
                const next = event.target.value;
                if (device) update({ category: next });
                else
                  update({
                    fileType: next,
                    // Choosing a type renames the file to carry its suffix.
                    name: withSuffix(file!.name, next),
                    visual: { ...file!.visual, color: fileTypeOf(next).color },
                  });
              }}
            >
              {options.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>
        </div>
        <TextControls
          fontSize={style?.fontSize ?? 13}
          onFontSize={(fontSize) => setShapeStyle(target.id, { fontSize })}
          color={style?.textColor ?? "token:text"}
          onColor={(textColor) => setShapeStyle(target.id, { textColor })}
          horizontal={style?.textAlign ?? "center"}
          onHorizontal={(textAlign) => setShapeStyle(target.id, { textAlign })}
          vertical={verticalAlign[target.id] ?? "middle"}
          onVertical={(value) => setVerticalAlign(target.id, value)}
        />
        <AppearanceSection
          strokeWidth={style?.strokeWidth ?? 1}
          onStrokeWidth={(strokeWidth) => setShapeStyle(target.id, { strokeWidth })}
          lineStyle={style?.lineStyle ?? borderStyle}
          onLineStyle={(lineStyle) => {
            setShapeStyle(target.id, { lineStyle });
            const solidOrDashed = lineStyle === "dashed" ? "dashed" : "solid";
            if (device)
              update({ visual: { ...device.visual, frameStyle: solidOrDashed } });
            else update({ visual: { ...file!.visual, borderStyle: solidOrDashed } });
          }}
        />
        {lockRow}
        <button className="btn" onClick={() => store.deleteElements([target.id])}>
          {device ? "Delete device" : "Delete file"}
        </button>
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
        {/* A frame is a decorative rectangle: text on canvas comes from a text annotation. */}
        {annotation.kind !== "frame" && (
          <Field
            label="Text"
            value={annotation.text}
            onCommit={(text) => store.updateAnnotation(annotation.id, { text })}
          />
        )}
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

/**
 * Shape, colour, width, line style, arrowheads and label — shared by a bound
 * connection and a free arrow, which differ only in what they attach to.
 */
function ArrowStyleSection({
  visual,
  onPatch,
  shapes,
}: {
  visual: EdgeVisual;
  onPatch: (next: EdgeVisual) => void;
  shapes?: EdgeShape[];
}) {
  const arrowOptions: { value: ArrowStyle; label: string }[] = [
    { value: "none", label: strings.panels.arrowNone },
    { value: "open", label: strings.panels.arrowOpen },
    { value: "filled", label: strings.panels.arrowFilled },
  ];
  const arrowValue = (which: "start" | "end"): ArrowStyle =>
    (which === "end" ? visual.arrowEndStyle : visual.arrowStartStyle) ??
    ((which === "end" ? visual.arrowEnd : visual.arrowStart) ? "filled" : "none");

  return (
    <>
      {shapes && (
        <label className="insp-field">
          <span className="panel-heading">Shape</span>
          <select
            className="field"
            value={visual.shape ?? "smoothstep"}
            onChange={(event) => onPatch({ shape: event.target.value as EdgeShape })}
          >
            {shapes.map((shape) => (
              <option key={shape} value={shape}>
                {shape}
              </option>
            ))}
          </select>
        </label>
      )}

      <div className="insp-field">
        <span className="panel-heading">{strings.panels.arrowheads}</span>
        <div className="insp-row">
          {(["start", "end"] as const).map((which) => (
            <select
              key={which}
              className="field"
              aria-label={which === "start" ? strings.panels.arrowStart : strings.panels.arrowEnd}
              value={arrowValue(which)}
              onChange={(event) =>
                onPatch(
                  which === "start"
                    ? { arrowStartStyle: event.target.value as ArrowStyle }
                    : { arrowEndStyle: event.target.value as ArrowStyle },
                )
              }
            >
              {arrowOptions.map((option) => (
                <option key={option.value} value={option.value}>
                  {`${
                    which === "start"
                      ? strings.panels.arrowStartShort
                      : strings.panels.arrowEndShort
                  } ${option.label}`}
                </option>
              ))}
            </select>
          ))}
        </div>
      </div>

      <AppearanceSection
        color={visual.color ?? "token:text-muted"}
        onColor={(color) => onPatch({ color })}
        strokeWidth={visual.strokeWidth ?? 1.5}
        onStrokeWidth={(strokeWidth) => onPatch({ strokeWidth })}
        lineStyle={visual.lineStyle ?? (visual.dashed ? "dashed" : "solid")}
        onLineStyle={(lineStyle) => onPatch({ lineStyle })}
      />
    </>
  );
}

function EdgeInspector({ edgeKey, shapes }: { edgeKey: string; shapes: EdgeShape[] }) {
  const doc = useDocumentStore((s) => s.doc);
  const deleteConnections = useDocumentStore((s) => s.deleteConnections);
  const connection = doc.connections.find((c) => c.id === edgeKey);

  if (!connection) {
    return <p style={{ color: "var(--text-muted)" }}>{strings.panels.noSelection}</p>;
  }

  const visual = connection.visual;
  const patch = (next: EdgeVisual) =>
    useDocumentStore
      .getState()
      .updateConnection(connection.id, { visual: { ...connection.visual, ...next } });

  return (
    <div className="insp-section">
      <Field
        label={strings.panels.label}
        value={connection.label ?? ""}
        onCommit={(label) =>
          useDocumentStore.getState().updateConnection(connection.id, { label })
        }
      />

      <ArrowStyleSection visual={visual} onPatch={patch} shapes={shapes} />

      <label className="flex items-center gap-2 mb-3">
        <input
          type="checkbox"
          checked={visual.hidden ?? false}
          onChange={(event) => patch({ hidden: event.target.checked })}
        />
        Hide connection
      </label>
      <button className="btn" onClick={() => deleteConnections([connection.id])}>
        {strings.editor.delete}
      </button>
    </div>
  );
}
