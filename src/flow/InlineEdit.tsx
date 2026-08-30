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
}: {
  value: string;
  onCommit: (next: string) => void;
  className?: string;
  style?: React.CSSProperties;
  title?: string;
  elementId?: string;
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

  const commit = () => {
    setEditing(false);
    const next = draft.trim();
    if (next && next !== value) onCommit(next);
  };

  return (
    <input
      ref={input}
      autoFocus
      className={`field nodrag ${className ?? ""}`}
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
  );
}
