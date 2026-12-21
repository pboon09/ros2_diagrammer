import { type RosNode } from "../../model/types.js";
import { useDocumentStore } from "../../store/documentStore.js";
import { makeId } from "../../store/emptyDocument.js";
import { Add, Close } from "../../components/icons.tsx";
import { Section } from "../../components/primitives.tsx";
import { isValidRemapName } from "../../validate/validate.js";

export function RemappingsEditor({ node }: { node: RosNode }) {
  const updateNode = useDocumentStore((s) => s.updateNode);
  const rules = node.remappings ?? [];
  const patch = (index: number, next: Partial<(typeof rules)[number]>) =>
    updateNode(node.id, { remappings: rules.map((r, i) => (i === index ? { ...r, ...next } : r)) });
  return (
    <Section title="Remappings" extra={<span className="count">{rules.length}</span>} defaultOpen={rules.length > 0}>
      <p className="prop-hint">Rename topics, services and actions at launch, e.g. image → camera/image_raw.</p>
      {rules.length > 0 && (
        <div className="kv-list">
          <div className="kv-row kv-head">
            <span>From</span>
            <span>To</span>
            <span />
          </div>
          {rules.map((r, index) => (
            <div key={r.id} className="kv-row">
              <input
                className={`field mono${r.from && !isValidRemapName(r.from) ? " is-invalid" : ""}`}
                aria-label="Remap from"
                spellCheck={false}
                value={r.from}
                onChange={(event) => patch(index, { from: event.target.value })}
              />
              <input
                className={`field mono${r.to && !isValidRemapName(r.to) ? " is-invalid" : ""}`}
                aria-label="Remap to"
                spellCheck={false}
                value={r.to}
                onChange={(event) => patch(index, { to: event.target.value })}
              />
              <button
                type="button"
                className="btn btn-icon btn-sm"
                aria-label="Remove remapping"
                onClick={() => updateNode(node.id, { remappings: rules.filter((_, i) => i !== index) })}
              >
                <Close size={16} />
              </button>
            </div>
          ))}
        </div>
      )}
      <button
        className="btn btn-sm mt-2"
        onClick={() => updateNode(node.id, { remappings: [...rules, { id: makeId("remap"), from: "", to: "" }] })}
      >
        <Add size={16} />
        Add remapping
      </button>
    </Section>
  );
}
