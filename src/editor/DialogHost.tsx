import type { DiagramDocument } from "../model/types.js";
import type { ImportSummary } from "../model/interfaceRegistry.js";
import { Modal } from "../components/primitives.tsx";
import { useDocumentStore } from "../store/documentStore.js";
import { visibleElementCount } from "../store/emptyDocument.js";
import {
  ExportImageDialog,
  ExportJsonDialog,
  ExportWorkspaceDialog,
} from "../dialogs/dialogs.tsx";
import { ImportInterfacesDialog } from "../dialogs/ImportInterfacesDialog.tsx";
import { AboutDialog } from "./AboutDialog.tsx";
import { ShortcutsDialog } from "./ShortcutsDialog.tsx";
import { VersionsDialog } from "../dialogs/VersionsDialog.tsx";
import { DeleteEverythingDialog } from "../dialogs/DeleteEverythingDialog.tsx";

export type DialogKind = null | "image" | "json" | "workspace" | "interfaces" | "shortcuts" | "about" | "new" | "versions" | "wipe";

export function DialogHost({
  dialog,
  doc,
  selection,
  hiddenIds,
  onClose,
  onImported,
}: {
  dialog: DialogKind;
  doc: DiagramDocument;
  selection: string[];
  hiddenIds: Set<string>;
  onClose: () => void;
  onImported: (summary: ImportSummary) => void;
}) {
  return (
    <>
      {dialog === "workspace" && <ExportWorkspaceDialog doc={doc} onClose={onClose} />}
      {dialog === "json" && <ExportJsonDialog doc={doc} onClose={onClose} />}
      {dialog === "image" && (
        <ExportImageDialog
          documentName={doc.document.name}
          hasSelection={selection.length > 0}
          selectionAllHidden={selection.length > 0 && visibleElementCount(doc, hiddenIds, selection) === 0}
          onClose={onClose}
        />
      )}
      {dialog === "interfaces" && (
        <ImportInterfacesDialog
          onClose={onClose}
          onDone={(summary) => {
            onClose();
            onImported(summary);
          }}
        />
      )}
      {dialog === "new" && (
        <Modal title="Start a new diagram?" onClose={onClose}>
          <p className="muted">
            “{doc.document.name}” will be replaced. Export it as JSON first if you want to keep it. You can still undo
            this.
          </p>
          <div className="dialog-actions">
            <button className="btn" onClick={onClose}>
              Cancel
            </button>
            <button
              className="btn btn-primary"
              onClick={() => {
                useDocumentStore.getState().newDocument();
                onClose();
              }}
            >
              New diagram
            </button>
          </div>
        </Modal>
      )}
      {dialog === "shortcuts" && <ShortcutsDialog onClose={onClose} />}
      {dialog === "about" && <AboutDialog onClose={onClose} />}
      {dialog === "versions" && <VersionsDialog onClose={onClose} />}
      {dialog === "wipe" && <DeleteEverythingDialog onClose={onClose} />}
    </>
  );
}
