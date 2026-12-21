import { useState } from "react";
import { Modal } from "../components/primitives.tsx";
import { deleteAllData, useDocumentStore } from "../store/documentStore.js";

export function DeleteEverythingDialog({ onClose }: { onClose: () => void }) {
  const name = useDocumentStore((s) => s.doc.document.name);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);

  const run = async () => {
    setBusy(true);
    try {
      await deleteAllData();
      window.location.href = import.meta.env.BASE_URL;
    } catch (error) {
      setBusy(false);
      setFailed((error as Error).message);
    }
  };

  return (
    <Modal title="Delete everything in this browser?" onClose={onClose}>
      <p className="muted wipe-text">This removes everything ROS2 Diagrammer has stored in this browser:</p>
      <ul className="wipe-list">
        <li>
          the diagram “<strong>{name}</strong>”
        </li>
        <li>all earlier versions</li>
        <li>images you added</li>
        <li>interfaces you imported</li>
        <li>your settings, such as theme and panel sizes</li>
      </ul>
      <p className="muted wipe-text">
        It cannot be undone. Download a .json copy first if you might want it back. The walkthrough will not show
        again.
      </p>
      {failed && <p className="versions-error">Could not delete: {failed}. Close other tabs of this app and try again.</p>}
      <div className="dialog-actions">
        <button type="button" className="btn" onClick={onClose} disabled={busy}>
          Cancel
        </button>
        <button type="button" className="btn btn-danger" onClick={() => void run()} disabled={busy}>
          {busy ? "Deleting…" : "Delete everything"}
        </button>
      </div>
    </Modal>
  );
}
