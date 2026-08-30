import { useEffect, useRef, useState } from "react";
import { useUiStore } from "../ui/uiStore.js";

/**
 * Double-click to edit in place: Enter or blur commits, Escape cancels.
 * `nodrag` keeps React Flow from starting a drag while the caret is in the field.
 */
export function InlineEdit({
  value,
  onCommit,
  className,
  style,
  title,
  elementId,
  validate,
}: {
  value: string;
  onCommit: (next: string) => void;
  className?: string;
  style?: React.CSSProperties;
  title?: string;
  elementId?: string;
  /** Returns why the draft is refused, or null to allow it. */
  validate?: (next: string) => string | null;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(value);
  const input = useRef<HTMLInputElement>(null);

  const renameRequestId = useUiStore((s) => s.renameRequestId);

  useEffect(() => {
    if (editing) input.current?.select();
  }, [editing]);

  useEffect(() => {
    if (elementId && renameRequestId === elementId) {
      setDraft(value);
      setEditing(true);
      useUiStore.getState().requestRename(null);
    }
  }, [renameRequestId, elementId, value]);

  if (!editing) {
    return (
      <div
        className={className}
        style={style}
        title={title}
        onDoubleClick={(event) => {
          event.stopPropagation();
          setDraft(value);
          setEditing(true);
        }}
      >
        {value}
      </div>
    );
  }

  const error = validate ? validate(draft) : null;

  const commit = () => {
    // A refused name keeps the caret in the field, so nothing invalid is stored.
    if (error) {
      input.current?.focus();
      return;
    }
    setEditing(false);
    const next = draft.trim();
    if (next && next !== value) onCommit(next);
  };

  return (
    <span className="inline-edit">
      <input
        ref={input}
        autoFocus
        className={`field nodrag ${error ? "is-invalid " : ""}${className ?? ""}`}
        style={{ ...style, height: 24, padding: "0 4px" }}
        value={draft}
        onChange={(event) => setDraft(event.target.value)}
        onBlur={commit}
        onKeyDown={(event) => {
          event.stopPropagation();
          if (event.key === "Enter") commit();
          else if (event.key === "Escape") setEditing(false);
        }}
      />
      {error && <span className="field-error">{error}</span>}
    </span>
  );
}
