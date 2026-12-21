import { useState } from "react";
import { DropdownMenu as D } from "radix-ui";
import { strings } from "../../i18n/strings.js";
import { type NodeKind } from "../../model/types.js";
import { transaction, useDocumentStore } from "../../store/documentStore.js";
import { ROLE_ORDER, roleColor } from "../../canvas/roles.js";
import { Add, ChevronDown, Close } from "../../components/icons.tsx";
import { nextName } from "../../editor/clipboard.js";
import { PropRow, Section, Segmented } from "../../components/primitives.tsx";
import { type InterfaceDatabase } from "../../model/interfaceRegistry.js";
import { nameError } from "../../validate/validate.js";
import { Field, Notes, Actions } from "./fields.tsx";
import { EndpointEditor } from "./EndpointEditor.tsx";
import { ParametersEditor } from "./ParametersEditor.tsx";
import { RemappingsEditor } from "./RemappingsEditor.tsx";

export function NodeProperties({ id, database }: { id: string; database: InterfaceDatabase | null }) {
  const doc = useDocumentStore((s) => s.doc);
  const node = doc.nodes.find((n) => n.id === id)!;
  const updateNode = useDocumentStore((s) => s.updateNode);
  const addEndpoint = useDocumentStore((s) => s.addEndpoint);
  const deleteElements = useDocumentStore((s) => s.deleteElements);
  const [newPackage, setNewPackage] = useState(false);
  const endpoints = doc.endpoints.filter((e) => e.nodeId === id);
  const kind: NodeKind = node.kind ?? "regular";

  const unused = doc.packages.filter(
    (p) => !doc.nodes.some((n) => n.packageId === p.id) && !doc.customInterfaces.some((ci) => ci.packageId === p.id),
  );

  return (
    <>
      <Section title="Node">
        <Field label="Executable" value={node.executable} mono validate={(v) => nameError("executable", v)} onCommit={(executable) => updateNode(id, { executable })} />
        <Field label="Node name" value={node.nodeName} mono validate={(v) => nameError("token", v)} onCommit={(nodeName) => updateNode(id, { nodeName })} />
        <Field
          label="Namespace"
          title="Leave empty to inherit the package namespace. Type / for the root."
          value={node.namespaceOverride ?? ""}
          placeholder="inherit"
          mono
          validate={(v) => nameError("namespace", v)}
          onCommit={(value) => updateNode(id, { namespaceOverride: value === "" ? null : value })}
        />
        <PropRow label="Package">
          {newPackage ? (
            <input
              autoFocus
              className="field mono"
              aria-label={strings.panels.newPackageName}
              placeholder={strings.panels.newPackageName}
              onBlur={() => setNewPackage(false)}
              onKeyDown={(event) => {
                if (event.key === "Escape") setNewPackage(false);
                if (event.key !== "Enter") return;
                const name = event.currentTarget.value.trim();
                if (!name) return setNewPackage(false);
                transaction(() => {
                  const pkgId = useDocumentStore.getState().addPackage({
                    name: nextName(name, new Set(doc.packages.map((p) => p.name))),
                  });
                  useDocumentStore.getState().updateNode(id, { packageId: pkgId });
                });
                setNewPackage(false);
              }}
            />
          ) : (
            <>
              <select
                className="field"
                aria-label="Package"
                value={node.packageId ?? ""}
                onChange={(event) => {
                  if (event.target.value) updateNode(id, { packageId: event.target.value });
                }}
              >
                {doc.packages
                  .filter((p) => p.kind === "pkg")
                  .map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
              </select>
              <button
                type="button"
                className="btn btn-icon"
                aria-label={strings.panels.newPackage}
                title={strings.panels.newPackage}
                onClick={() => setNewPackage(true)}
              >
                <Add size={16} />
              </button>
            </>
          )}
        </PropRow>
        {unused.length > 0 && (
          <div className="unused-packages">
            <span className="subtle">{strings.panels.unusedPackages}</span>
            {unused.map((p) => (
              <span key={p.id} className="unused-package-chip mono">
                {p.name}
                <button
                  type="button"
                  aria-label={strings.panels.removeUnusedPackage(p.name)}
                  title={strings.panels.removeUnusedPackage(p.name)}
                  onClick={() => deleteElements([p.id])}
                >
                  <Close size={16} />
                </button>
              </span>
            ))}
          </div>
        )}
        <PropRow label="Kind" title="Lifecycle nodes get managed states; components load into a container.">
          <select
            className="field"
            aria-label="Node kind"
            value={kind}
            onChange={(event) => updateNode(id, { kind: event.target.value as NodeKind })}
          >
            <option value="regular">Regular</option>
            <option value="lifecycle">Lifecycle</option>
            <option value="component">Component</option>
          </select>
        </PropRow>
        <PropRow label="Language">
          <Segmented
            label="Language"
            value={node.language}
            onChange={(language) => updateNode(id, { language })}
            options={[
              { value: "python", label: "Python" },
              { value: "cpp", label: "C++" },
            ]}
          />
        </PropRow>
      </Section>

      <Section title="Interfaces" extra={<span className="count">{endpoints.length}</span>}>
        {endpoints.length === 0 && (
          <p className="prop-hint">No topics, services or actions yet. Add one below, or drag a type from Interfaces onto the card.</p>
        )}
        {ROLE_ORDER.filter((role) => endpoints.some((e) => e.role === role)).map((role) => (
          <div key={role} className="role-group">
            <div className="role-head">
              <span className="role-dot" style={{ background: roleColor(role) }} />
              <span className="role-name">{strings.roles[role]}</span>
              <button
                type="button"
                className="btn btn-icon btn-sm"
                aria-label={`Add ${strings.roles[role]}`}
                title={`Add ${strings.roles[role]}`}
                onClick={() => addEndpoint(id, role)}
              >
                <Add size={16} />
              </button>
            </div>
            <div className="ep-list">
              {endpoints
                .filter((e) => e.role === role)
                .map((endpoint) => (
                  <EndpointEditor key={endpoint.id} endpoint={endpoint} node={node} database={database} />
                ))}
            </div>
          </div>
        ))}
        <D.Root>
          <D.Trigger asChild>
            <button className="btn btn-sm mt-2">
              <Add size={16} />
              Add interface
              <ChevronDown size={16} />
            </button>
          </D.Trigger>
          <D.Portal>
            <D.Content className="menu" align="start" sideOffset={4}>
              {ROLE_ORDER.map((role) => (
                <D.Item key={role} className="menu-item" onSelect={() => addEndpoint(id, role)}>
                  <span className="menu-icon">
                    <span className="role-dot" style={{ background: roleColor(role) }} />
                  </span>
                  {strings.roles[role].replace(/s$/, "")}
                </D.Item>
              ))}
            </D.Content>
          </D.Portal>
        </D.Root>
      </Section>

      <ParametersEditor node={node} />
      <RemappingsEditor node={node} />
      <Notes value={node.description} onChange={(description) => updateNode(id, { description })} />
      <Actions ids={[id]} deleteLabel="Delete node" />
    </>
  );
}
