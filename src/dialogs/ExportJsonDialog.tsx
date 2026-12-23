import { useEffect, useState } from "react";
import { strings } from "../i18n/strings.js";
import type { DiagramDocument } from "../model/types.js";
import { exportDocumentJson, summariseJsonExport } from "../export/io.js";
import { Modal } from "../components/primitives.tsx";

const MB_THRESHOLD = 1_000_000;
const MIB = 1_048_576;
const LARGE_EXPORT_BYTES = 5_000_000;

export function ExportJsonDialog({
  doc,
  onClose,
}: {
  doc: DiagramDocument;
  onClose: () => void;
}) {
  const [summary, setSummary] = useState<Awaited<
    ReturnType<typeof summariseJsonExport>
  > | null>(null);

  useEffect(() => {
    void summariseJsonExport(doc).then(setSummary);
  }, [doc]);

  const kb = (bytes: number) =>
    bytes > MB_THRESHOLD
      ? `${(bytes / MIB).toFixed(1)} MB`
      : `${Math.round(bytes / 1024)} KB`;

  return (
    <Modal title={strings.exportJson.title} onClose={onClose}>
      {summary ? (
        <>
          <p className="mb-2">
            {strings.exportJson.summary(
              summary.elements,
              summary.images,
              kb(summary.bytesWithImages),
            )}
          </p>
          {summary.bytesWithImages > LARGE_EXPORT_BYTES && (
            <p style={{ color: "var(--warning)", marginBottom: 8 }}>
              {strings.exportJson.large}
            </p>
          )}
          <div className="dialog-actions">
            <button className="btn btn-auto" onClick={onClose}>
              {strings.merge.cancel}
            </button>
            <button
              className="btn btn-auto btn-primary"
              onClick={() => {
                void exportDocumentJson(doc);
                onClose();
              }}
            >
              {strings.exportJson.download}
            </button>
          </div>
        </>
      ) : (
        <p style={{ color: "var(--text-muted)" }}>…</p>
      )}
    </Modal>
  );
}
