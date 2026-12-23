import { useEffect, useState } from "react";
import { Modal } from "../components/primitives.tsx";
import { plural } from "../i18n/strings.js";
import { downloadText } from "../export/download.js";
import { listVersions, restoreVersion, type SavedVersion } from "../store/documentStore.js";

function when(savedAt: number) {
  const date = new Date(savedAt);
  const sameDay = date.toDateString() === new Date().toDateString();
  return sameDay
    ? date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
    : date.toLocaleString([], { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
}

export function VersionsDialog({ onClose }: { onClose: () => void }) {
  const [versions, setVersions] = useState<SavedVersion[] | null>(null);
  const [failed, setFailed] = useState<string | null>(null);

  useEffect(() => {
    listVersions()
      .then(setVersions)
      .catch((error: Error) => setFailed(error.message));
  }, []);

  return (
    <Modal title="Earlier versions" onClose={onClose}>
      <p className="muted versions-intro">
        A copy is kept every few minutes while you work, and before a diagram is replaced or cleared. Restoring keeps
        your current diagram as a version too, and you can undo it.
      </p>
      {failed && <p className="versions-error">Could not read saved versions: {failed}</p>}
      {versions && versions.length === 0 && <p className="muted">No earlier versions yet.</p>}
      {versions && versions.length > 0 && (
        <ul className="versions-list">
          {versions.map((v) => (
            <li key={v.id} className="versions-row">
              <span className="versions-when mono">{when(v.savedAt)}</span>
              <span className="versions-what">
                <strong>{v.name}</strong>
                <span className="muted">
                  {v.readable
                    ? `${plural(v.packages, "package")} · ${plural(v.nodes, "node")}`
                    : "From an older version of the app; download it to keep it"}
                </span>
              </span>
              <button
                type="button"
                className="btn btn-sm"
                title="Download this version as .json"
                onClick={() => downloadText(`version-${new Date(v.savedAt).toISOString().slice(0, 16)}.rosdiag.json`, v.json)}
              >
                Download
              </button>
              <button
                type="button"
                className="btn btn-sm btn-primary"
                disabled={!v.readable}
                onClick={() => void restoreVersion(v).then((ok) => ok && onClose())}
              >
                Restore
              </button>
            </li>
          ))}
        </ul>
      )}
    </Modal>
  );
}
