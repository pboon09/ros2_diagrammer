import { useState } from "react";
import { strings } from "../../i18n/strings.js";
import { useDocumentStore } from "../../store/documentStore.js";
import { Lock, Trash, Unlock } from "../../components/icons.tsx";
import { useUiStore } from "../../store/uiStore.js";
import { PropRow, Section } from "../../components/primitives.tsx";

export function Field({
  label,
  value,
  onCommit,
  mono = false,
  title,
  placeholder,
  validate,
}: {
  label: string;
  value: string;
  onCommit: (next: string) => void;
  mono?: boolean;
  title?: string;
  placeholder?: string;
  validate?: (next: string) => string | null;
}) {
  const [draft, setDraft] = useState(value);
  const [editing, setEditing] = useState(false);
  const error = editing && validate ? validate(draft) : null;
  return (
    <PropRow label={label} title={title}>
      <div className="w-full">
        <input
          className={`field${error ? " is-invalid" : ""}${mono ? " mono" : ""}`}
          value={editing ? draft : value}
          placeholder={placeholder}
          spellCheck={false}
          aria-label={label}
          onFocus={() => {
            setDraft(value);
            setEditing(true);
          }}
          onChange={(event) => setDraft(event.target.value)}
          onBlur={() => {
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
      </div>
    </PropRow>
  );
}

export function Notes({ value, onChange }: { value: string; onChange: (next: string) => void }) {
  return (
    <Section title={strings.panels.note} defaultOpen={false}>
      <textarea
        className="field"
        aria-label={strings.panels.note}
        placeholder={strings.panels.notePlaceholder}
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
    </Section>
  );
}

export function Actions({ ids, deleteLabel }: { ids: string[]; deleteLabel: string }) {
  const locked = useUiStore((s) => s.locked);
  const toggleLocked = useUiStore((s) => s.toggleLocked);
  const deleteElements = useDocumentStore((s) => s.deleteElements);
  const allLocked = ids.every((id) => locked.includes(id));
  return (
    <div className="prop-actions">
      <button className="btn" onClick={() => toggleLocked(ids)}>
        {allLocked ? <Unlock size={16} /> : <Lock size={16} />}
        {allLocked ? strings.editor.unlock : strings.editor.lock}
      </button>
      <button
        className="btn btn-danger"
        disabled={allLocked}
        title={allLocked ? strings.editor.lockedHint : undefined}
        onClick={() => deleteElements(ids.filter((id) => !locked.includes(id)))}
      >
        <Trash size={16} />
        {deleteLabel}
      </button>
    </div>
  );
}
