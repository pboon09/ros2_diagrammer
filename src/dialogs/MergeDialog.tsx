import { useState } from "react";
import { strings } from "../i18n/strings.js";
import { mergeDocuments } from "../model/mergeImport.js";
import type { DiagramDocument } from "../model/types.js";
import { makeId } from "../store/emptyDocument.js";
import { Modal } from "../components/primitives.tsx";

export function MergeDialog({
  base,
  incoming,
  onConfirm,
  onCancel,
}: {
  base: DiagramDocument;
  incoming: DiagramDocument;
  onConfirm: (prefix: string | null) => void;
  onCancel: () => void;
}) {
  const [prefix, setPrefix] = useState<string | null>(null);

  const preview = (() => {
    const prepared = prefix
      ? {
          ...incoming,
          packages: incoming.packages.map((p) => ({
            ...p,
            namespace: `${prefix}${p.namespace}`,
          })),
        }
      : incoming;
    const merged = mergeDocuments(base, prepared, { newId: makeId });
    return merged.connections.length;
  })();

  return (
    <Modal title={strings.merge.title} onClose={onCancel}>
      <label className="flex gap-2 items-start mb-2">
        <input type="radio" checked={prefix === null} onChange={() => setPrefix(null)} />
        <span>
          {strings.merge.keepAsIs}
          <div className="text-[13px]" style={{ color: "var(--text-muted)" }}>
            {strings.merge.keepAsIsHint}
          </div>
        </span>
      </label>
      <label className="flex gap-2 items-start mb-3">
        <input
          type="radio"
          checked={prefix !== null}
          onChange={() => setPrefix("/imported")}
        />
        <span>
          {strings.merge.prefix}
          <div className="text-[13px]" style={{ color: "var(--text-muted)" }}>
            {strings.merge.prefixHint}
          </div>
        </span>
      </label>
      <p className="mono text-[13px] mb-3">{strings.merge.preview(preview)}</p>
      <div className="dialog-actions">
        <button className="btn" onClick={onCancel}>
          {strings.merge.cancel}
        </button>
        <button className="btn btn-primary" onClick={() => onConfirm(prefix)}>
          {strings.merge.confirm}
        </button>
      </div>
    </Modal>
  );
}
