import { useState } from "react";
import { createPortal } from "react-dom";
import { strings } from "../i18n/strings.js";
import {
  addLocalInterface,
  importLocalDatabase,
  importScannedFolder,
  scanPackageFolder,
  type FolderScan,
  type ImportSummary,
} from "./interfaceRegistry.js";
import { nameError } from "../validate.js";

const COMMAND = "python3 tools/export-my-interfaces.py --out my_interfaces.json";

/**
 * Says what file it wants, how to produce it, and what arrived. The second tab
 * covers the user with no workspace to export from: one type, one textarea.
 */
export function ImportInterfacesDialog({
  onClose,
  onDone,
}: {
  onClose: () => void;
  onDone: (summary: ImportSummary) => void;
}) {
  const [tab, setTab] = useState<"folder" | "import" | "create">("folder");
  const [scan, setScan] = useState<FolderScan | null>(null);
  const [summary, setSummary] = useState<ImportSummary | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const [copied, setCopied] = useState(false);

  const [pkg, setPkg] = useState("my_msgs");
  const [kind, setKind] = useState<"msg" | "srv" | "action">("msg");
  const [name, setName] = useState("MyType");
  const [body, setBody] = useState("float64 value\nstring label");
  const [created, setCreated] = useState<string | null>(null);

  const count = (pkg: FolderScan["packages"][number], kind: string) =>
    pkg.entries.filter((e) => e.kind === kind).length;

  const takeFolderInput = async (list: FileList | null) => {
    setError(null);
    if (!list || list.length === 0) return;
    const files = Array.from(list).map((file) => ({
      path: (file as File & { webkitRelativePath?: string }).webkitRelativePath || file.name,
      read: () => file.text(),
    }));
    await runScan(files);
  };

  /** Drag-and-drop hands over entries, not paths, so the tree is walked here. */
  const takeFolderDrop = async (transfer: DataTransfer) => {
    setError(null);
    const roots = Array.from(transfer.items)
      .map((item) => item.webkitGetAsEntry())
      .filter((entry): entry is FileSystemEntry => !!entry);
    const files: { path: string; read: () => Promise<string> }[] = [];
    const walk = async (entry: FileSystemEntry, prefix: string): Promise<void> => {
      if (entry.isFile) {
        const fileEntry = entry as FileSystemFileEntry;
        files.push({
          path: `${prefix}${entry.name}`,
          read: () =>
            new Promise<File>((resolve, reject) => fileEntry.file(resolve, reject)).then((file) =>
              file.text(),
            ),
        });
        return;
      }
      const reader = (entry as FileSystemDirectoryEntry).createReader();
      const children = await new Promise<FileSystemEntry[]>((resolve, reject) =>
        reader.readEntries(resolve, reject),
      );
      for (const child of children) await walk(child, `${prefix}${entry.name}/`);
    };
    for (const root of roots) await walk(root, "");
    await runScan(files);
  };

  const runScan = async (files: { path: string; read: () => Promise<string> }[]) => {
    try {
      const result = await scanPackageFolder(files);
      if (result.packages.length === 0) {
        setError(strings.importDialog.noPackages);
        setScan(null);
        return;
      }
      setScan(result);
      setSummary(null);
    } catch (problem) {
      setError((problem as Error).message);
    }
  };

  const take = async (file: File) => {
    setError(null);
    try {
      const result = await importLocalDatabase(await file.text());
      setSummary(result);
      onDone(result);
    } catch (problem) {
      setError((problem as Error).message);
    }
  };

  const nameProblem = nameError("token", name);
  const packageProblem = nameError("token", pkg);

  // Portalled to the body: the drawer has a transform, which would otherwise
  // make this fixed overlay resolve against the 300px panel instead of the page.
  return createPortal(
    <div className="dialog-backdrop" onClick={onClose}>
      <div className="dialog" onClick={(event) => event.stopPropagation()}>
        <h2 className="display text-[16px] mb-2">{strings.importDialog.title}</h2>

        <div className="toolbar-row mb-3">
          {(["folder", "import", "create"] as const).map((value) => (
            <button
              key={value}
              className={`btn btn-auto${tab === value ? " is-active" : ""}`}
              onClick={() => setTab(value)}
            >
              {value === "folder"
                ? strings.importDialog.tabFolder
                : value === "import"
                  ? strings.importDialog.tabImport
                  : strings.importDialog.tabCreate}
            </button>
          ))}
        </div>

        {tab === "folder" && (
          <>
            <p className="mb-2">{strings.importDialog.folderExplain}</p>
            <label
              className={`dropzone${dragging ? " is-over" : ""}`}
              onDragOver={(event) => {
                event.preventDefault();
                setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={(event) => {
                event.preventDefault();
                setDragging(false);
                void takeFolderDrop(event.dataTransfer);
              }}
            >
              {strings.importDialog.dropFolder}
              <input
                type="file"
                className="hidden"
                {...({ webkitdirectory: "", directory: "" } as Record<string, string>)}
                multiple
                onChange={(event) => void takeFolderInput(event.target.files)}
              />
            </label>

            {error && <p style={{ color: "var(--error)", marginTop: 8 }}>{error}</p>}

            {scan && (
              <div className="import-report mt-3">
                <p>{strings.importDialog.found(scan.packages.length)}</p>
                <ul className="mono" style={{ color: "var(--text-muted)" }}>
                  {scan.packages.map((pkg) => (
                    <li key={pkg.name}>
                      {pkg.name} — {count(pkg, "msg")} msg, {count(pkg, "srv")} srv,{" "}
                      {count(pkg, "action")} action
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {summary && (
              <p className="mt-2" style={{ color: "var(--text-muted)" }}>
                {strings.importDialog.report(
                  summary.packages.length,
                  summary.byKind.msg,
                  summary.byKind.srv,
                  summary.byKind.action,
                )}
              </p>
            )}
          </>
        )}

        {tab === "import" && (
          <>
            <p className="mb-2">{strings.importDialog.explain}</p>
            <div className="insp-row mb-3">
              <code className="idl-command mono">{COMMAND}</code>
              <button
                className="btn btn-auto"
                onClick={() => {
                  void navigator.clipboard.writeText(COMMAND).then(() => setCopied(true));
                }}
              >
                {copied ? strings.importDialog.copied : strings.importDialog.copy}
              </button>
            </div>

            <label
              className={`dropzone${dragging ? " is-over" : ""}`}
              onDragOver={(event) => {
                event.preventDefault();
                setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={(event) => {
                event.preventDefault();
                setDragging(false);
                const file = event.dataTransfer.files[0];
                if (file) void take(file);
              }}
            >
              {strings.importDialog.drop}
              <input
                type="file"
                accept=".json"
                className="hidden"
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  if (file) void take(file);
                }}
              />
            </label>

            {error && <p style={{ color: "var(--error)", marginTop: 8 }}>{error}</p>}

            {summary && (
              <div className="import-report mt-3">
                <p>
                  {strings.importDialog.report(
                    summary.packages.length,
                    summary.byKind.msg,
                    summary.byKind.srv,
                    summary.byKind.action,
                  )}
                </p>
                <p className="mono" style={{ color: "var(--text-muted)" }}>
                  {summary.packages.join(", ")}
                </p>
                {summary.shadowedPackages.length > 0 && (
                  <p style={{ color: "var(--warning)" }}>
                    {strings.importDialog.shadowed(
                      summary.shadowing,
                      summary.shadowedPackages.join(", "),
                    )}
                  </p>
                )}
              </div>
            )}
          </>
        )}
        {tab === "create" && (
          <>
            <p className="mb-2">{strings.importDialog.createExplain}</p>
            <div className="insp-row mb-2">
              <input
                className={`field mono${packageProblem ? " is-invalid" : ""}`}
                aria-label={strings.importDialog.package}
                value={pkg}
                onChange={(event) => setPkg(event.target.value)}
              />
              <select
                className="field"
                aria-label={strings.importDialog.kind}
                value={kind}
                onChange={(event) => setKind(event.target.value as typeof kind)}
              >
                <option value="msg">msg</option>
                <option value="srv">srv</option>
                <option value="action">action</option>
              </select>
              <input
                className={`field mono${nameProblem ? " is-invalid" : ""}`}
                aria-label={strings.importDialog.name}
                value={name}
                onChange={(event) => setName(event.target.value)}
              />
            </div>
            {(nameProblem || packageProblem) && (
              <span className="field-error">{packageProblem ?? nameProblem}</span>
            )}
            <textarea
              className="field mono mb-2"
              aria-label={strings.importDialog.body}
              rows={7}
              value={body}
              onChange={(event) => setBody(event.target.value)}
            />
            {created && (
              <p className="mono" style={{ color: "var(--text-muted)" }}>
                {strings.importDialog.created(created)}
              </p>
            )}
          </>
        )}

        <div className="dialog-actions">
          <button className="btn btn-auto" onClick={onClose}>
            {strings.merge.cancel}
          </button>
          {tab === "folder" && scan && (
            <button
              className="btn btn-auto btn-primary"
              onClick={() => {
                void importScannedFolder(scan).then((result) => {
                  setSummary(result);
                  onDone(result);
                });
              }}
            >
              {strings.importDialog.confirmImport}
            </button>
          )}
          {tab === "create" && (
            <button
              className="btn btn-auto btn-primary"
              disabled={!!nameProblem || !!packageProblem}
              onClick={() => {
                void addLocalInterface({
                  package: pkg,
                  kind,
                  name,
                  definition: body,
                }).then((key) => {
                  setCreated(key);
                  onDone({
                    imported: 1,
                    shadowing: 0,
                    diverging: 0,
                    packages: [pkg],
                    byKind: { msg: 0, srv: 0, action: 0, [kind]: 1 },
                    shadowedPackages: [],
                  });
                });
              }}
            >
              {strings.importDialog.create}
            </button>
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
}
