import { PARAMETER_TYPES, isValidParameterName, parameterDefaultError } from "../../model/parameters.js";
import { type RosNode } from "../../model/types.js";
import { useDocumentStore } from "../../store/documentStore.js";
import { makeId } from "../../store/emptyDocument.js";
import { Add, Close } from "../../components/icons.tsx";
import { nextName } from "../../editor/clipboard.js";
import { Section } from "../../components/primitives.tsx";

export function ParametersEditor({ node }: { node: RosNode }) {
  const updateNode = useDocumentStore((s) => s.updateNode);
  const params = node.parameters;
  const patch = (index: number, next: Partial<RosNode["parameters"][number]>) =>
    updateNode(node.id, { parameters: params.map((p, i) => (i === index ? { ...p, ...next } : p)) });
  const names = params.map((p) => p.name);

  return (
    <Section title="Parameters" extra={<span className="count">{params.length}</span>} defaultOpen={params.length > 0}>
      {params.length > 0 && (
        <div className="kv-list">
          <div className="kv-row is-param kv-head">
            <span>Name</span>
            <span>Type</span>
            <span>Default</span>
            <span />
          </div>
          {params.map((p, index) => {
            const nameBad = !isValidParameterName(p.name) || names.indexOf(p.name) !== index;
            const defaultBad = parameterDefaultError(p);
            return (
              <div key={p.id} className="kv-row is-param" title={p.description || undefined}>
                <input
                  className={`field mono${nameBad ? " is-invalid" : ""}`}
                  aria-label="Parameter name"
                  title={nameBad ? "Letters, digits and _; dots separate groups; no duplicates." : undefined}
                  spellCheck={false}
                  value={p.name}
                  onChange={(event) => patch(index, { name: event.target.value })}
                />
                <select
                  className="field mono"
                  aria-label="Parameter type"
                  value={p.type}
                  onChange={(event) => patch(index, { type: event.target.value })}
                >
                  {!PARAMETER_TYPES.includes(p.type as (typeof PARAMETER_TYPES)[number]) && <option value={p.type}>{p.type}</option>}
                  {PARAMETER_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
                <input
                  className={`field mono${defaultBad ? " is-invalid" : ""}`}
                  aria-label="Default value"
                  title={defaultBad ?? undefined}
                  placeholder={p.type.endsWith("[]") ? "[1, 2]" : p.type === "bool" ? "false" : ""}
                  spellCheck={false}
                  value={p.defaultValue ?? ""}
                  onChange={(event) => patch(index, { defaultValue: event.target.value === "" ? null : event.target.value })}
                />
                <button
                  type="button"
                  className="btn btn-icon btn-sm"
                  aria-label={`Remove ${p.name}`}
                  onClick={() => updateNode(node.id, { parameters: params.filter((_, i) => i !== index) })}
                >
                  <Close size={16} />
                </button>
              </div>
            );
          })}
        </div>
      )}
      <button
        className="btn btn-sm mt-2"
        onClick={() =>
          updateNode(node.id, {
            parameters: [
              ...params,
              {
                id: makeId("param"),
                name: nextName("param", new Set(names)),
                type: "double",
                defaultValue: null,
                description: "",
              },
            ],
          })
        }
      >
        <Add size={16} />
        Add parameter
      </button>
    </Section>
  );
}
