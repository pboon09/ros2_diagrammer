import { useState } from "react";
import { strings } from "../../i18n/strings.js";
import { finalEndpointName } from "../../model/resolve.js";
import { type Endpoint, type RosNode } from "../../model/types.js";
import { useDocumentStore } from "../../store/documentStore.js";
import { shortType } from "../../canvas/roles.js";
import { ChevronDown, ChevronRight, Trash } from "../../components/icons.tsx";
import { useUiStore } from "../../store/uiStore.js";
import { ExistingTopics, useTopicSuggestions } from "./ExistingTopics.tsx";
import { PropRow, Segmented } from "../../components/primitives.tsx";
import { InterfacePicker } from "./InterfacePicker.tsx";
import { type InterfaceDatabase } from "../../model/interfaceRegistry.js";
import { nameError } from "../../validate/validate.js";
import { QosEditor } from "./QosEditor.tsx";

export function EndpointEditor({
  endpoint,
  node,
  database,
}: {
  endpoint: Endpoint;
  node: RosNode;
  database: InterfaceDatabase | null;
}) {
  const doc = useDocumentStore((s) => s.doc);
  const updateEndpoint = useDocumentStore((s) => s.updateEndpoint);
  const deleteElements = useDocumentStore((s) => s.deleteElements);
  const expanded = useUiStore((s) => s.focus?.kind === "endpoint" && s.focus.id === endpoint.id);
  const [open, setOpen] = useState(false);
  const [picker, setPicker] = useState(false);
  const conflicts = useUiStore((s) => s.conflictedEndpointIds);
  const conflictReasons = useUiStore((s) => s.conflictReasons);
  const suggestions = useTopicSuggestions(doc);
  const pkg = node.packageId ? doc.packages.find((p) => p.id === node.packageId) : null;
  const finalName = finalEndpointName(endpoint, node, pkg);
  const isOpen = open || expanded;
  const hasQos = endpoint.role === "publisher" || endpoint.role === "subscriber";
  const error = nameError("rosName", endpoint.name);

  return (
    <div
      className={`endpoint-card${isOpen ? " is-open" : ""}${conflicts.has(endpoint.id) ? " is-conflict" : ""}`}
      title={conflictReasons[endpoint.id]}
    >
      <button
        type="button"
        className="endpoint-summary"
        aria-expanded={isOpen}
        onClick={() => setOpen(!isOpen)}
        title={`${finalName} : ${endpoint.interface}`}
      >
        {isOpen ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
        <span className="insp-value mono">{endpoint.name || "unnamed"}</span>
        <span className="ep-type insp-value mono">{shortType(endpoint.interface, false)}</span>
      </button>
      {isOpen && (
        <div className="endpoint-detail">
          <PropRow label="Name">
            <div className="w-full">
              <input
                className={`field mono${error ? " is-invalid" : ""}`}
                aria-label="Name"
                spellCheck={false}
                value={endpoint.name}
                onChange={(event) => updateEndpoint(endpoint.id, { name: event.target.value })}
              />
              {error && <span className="field-error">{error}</span>}
            </div>
          </PropRow>
          <PropRow label="Scope" title="Relative names follow the node's namespace; absolute names start at /.">
            <Segmented
              label="Name scope"
              value={endpoint.nameScope}
              onChange={(nameScope) => updateEndpoint(endpoint.id, { nameScope })}
              options={[
                { value: "relative", label: strings.panels.relative },
                { value: "absolute", label: strings.panels.absolute },
              ]}
            />
          </PropRow>
          <PropRow label="Resolves to">
            <span className="mono insp-value" style={{ color: "var(--accent-text)" }} title={finalName}>
              {finalName}
            </span>
          </PropRow>
          <PropRow label="Type">
            <button
              type="button"
              className="btn mono w-full"
              style={{ justifyContent: "flex-start" }}
              title={endpoint.interface}
              onClick={() => setPicker(true)}
            >
              <span className="insp-value">{endpoint.interface || "Choose a type…"}</span>
            </button>
          </PropRow>
          {picker && (
            <InterfacePicker
              database={database}
              role={endpoint.role}
              value={endpoint.interface}
              enabledPackages={doc.settings.enabledInterfacePackages}
              onPick={(fullType) => {
                updateEndpoint(endpoint.id, { interface: fullType });
                setPicker(false);
              }}
              onClose={() => setPicker(false)}
            />
          )}
          <ExistingTopics
            suggestions={suggestions[endpoint.role] ?? []}
            onPick={(pick) =>
              updateEndpoint(endpoint.id, { name: pick.name, nameScope: pick.scope, interface: pick.interfaceType })
            }
          />
          {hasQos && <QosEditor qos={endpoint.qos} onChange={(qos) => updateEndpoint(endpoint.id, { qos })} />}
          <div className="flex justify-end mt-1">
            <button className="btn btn-sm btn-danger" onClick={() => deleteElements([endpoint.id])}>
              <Trash size={16} />
              Remove
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
