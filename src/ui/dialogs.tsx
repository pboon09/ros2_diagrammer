import { useState } from "react";
import { strings } from "../i18n/strings.js";
import { computeDerivedEdges } from "../model/autoConnect.js";
import { mergeDocuments } from "../model/mergeImport.js";
import type { DiagramDocument } from "../model/types.js";
import { makeId } from "../store/emptyDocument.js";
import { exportPng, downloadDataUrl, type PngOptions } from "./io.js";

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
    // Uses a throwaway id generator so the preview never touches the document.
    const merged = mergeDocuments(base, prepared, { newId: makeId });
    return computeDerivedEdges(merged).length;
  })();

  return (
    <Overlay>
      <h2 className="display text-[16px] mb-2">{strings.merge.title}</h2>
      <label className="flex gap-2 items-start mb-2">
        <input type="radio" checked={prefix === null} onChange={() => setPrefix(null)} />
        <span>
          {strings.merge.keepAsIs}
          <div className="text-[11px]" style={{ color: "var(--text-muted)" }}>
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
          <div className="text-[11px]" style={{ color: "var(--text-muted)" }}>
            {strings.merge.prefixHint}
          </div>
        </span>
      </label>
      <p className="mono text-[12px] mb-3">{strings.merge.preview(preview)}</p>
      <div className="flex gap-2 justify-end">
        <button className="btn" onClick={onCancel}>
          {strings.merge.cancel}
        </button>
        <button className="btn btn-primary" onClick={() => onConfirm(prefix)}>
          {strings.merge.confirm}
        </button>
      </div>
    </Overlay>
  );
}

export function ExportImageDialog({
  documentName,
  hasSelection,
  onClose,
}: {
  documentName: string;
  hasSelection: boolean;
  onClose: () => void;
}) {
  const [options, setOptions] = useState<PngOptions>({
    scale: 2,
    transparent: false,
    backgroundColor: "",
    selectionOnly: false,
  });
  const [error, setError] = useState<string | null>(null);

  return (
    <Overlay>
      <h2 className="display text-[16px] mb-2">{strings.exportImage.title}</h2>
      <label className="block mb-2">
        <span className="text-[10px] uppercase" style={{ color: "var(--text-muted)" }}>
          {strings.exportImage.scale}
        </span>
        <select
          className="field"
          value={options.scale}
          onChange={(event) =>
            setOptions({ ...options, scale: Number(event.target.value) as 1 | 2 | 3 | 4 })
          }
        >
          {[1, 2, 3, 4].map((scale) => (
            <option key={scale} value={scale}>
              {scale}×
            </option>
          ))}
        </select>
      </label>
      <label className="flex items-center gap-2 mb-1.5">
        <input
          type="checkbox"
          checked={options.transparent}
          onChange={(event) =>
            setOptions({ ...options, transparent: event.target.checked })
          }
        />
        {strings.exportImage.transparent}
      </label>
      <label className="flex items-center gap-2 mb-3">
        <input
          type="checkbox"
          checked={options.selectionOnly}
          disabled={!hasSelection}
          onChange={(event) =>
            setOptions({ ...options, selectionOnly: event.target.checked })
          }
        />
        {strings.exportImage.selectionOnly}
      </label>
      {!hasSelection && (
        <p className="text-[11px] mb-2" style={{ color: "var(--text-muted)" }}>
          {strings.exportImage.nothingSelected}
        </p>
      )}
      {error && (
        <p className="text-[11px] mb-2" style={{ color: "var(--error)" }}>
          {error}
        </p>
      )}
      <div className="flex gap-2 justify-end">
        <button className="btn" onClick={onClose}>
          {strings.merge.cancel}
        </button>
        <button
          className="btn btn-primary"
          onClick={async () => {
            try {
              const dataUrl = await exportPng(options);
              downloadDataUrl(
                `${documentName.replace(/[^\w.-]+/g, "_")}@${options.scale}x.png`,
                dataUrl,
              );
              onClose();
            } catch (caught) {
              setError((caught as Error).message);
            }
          }}
        >
          {strings.exportImage.download}
        </button>
      </div>
    </Overlay>
  );
}

function Overlay({ children }: { children: React.ReactNode }) {
  return (
    <div
      className="fixed inset-0 flex items-center justify-center"
      style={{ background: "rgb(0 0 0 / 0.35)", zIndex: 50 }}
    >
      <div
        className="panel border rounded-[10px] p-4 text-[13px]"
        style={{ width: 420 }}
        role="dialog"
        aria-modal="true"
      >
        {children}
      </div>
    </div>
  );
}
