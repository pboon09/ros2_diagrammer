import { useMemo, useState } from "react";
import { strings } from "../i18n/strings.js";
import type { DiagramDocument } from "../model/types.js";
import { checkWorkspace, isValidWorkspaceName, planWorkspace } from "../model/workspace.js";
import { exportWorkspaceZip } from "../export/io.js";
import { Modal } from "../components/primitives.tsx";

const WS_KEY = "ros2diagrammer.workspaceName";

export function ExportWorkspaceDialog({
  doc,
  onClose,
}: {
  doc: DiagramDocument;
  onClose: () => void;
}) {
  const [name, setName] = useState(() => {
    try {
      return localStorage.getItem(WS_KEY) || "ros2_ws";
    } catch {
      return "ros2_ws";
    }
  });
  const trimmed = name.trim();
  const valid = isValidWorkspaceName(trimmed);
  const plan = valid ? planWorkspace(doc, trimmed) : null;
  const empty = plan !== null && plan.packages.length === 0;
  const issues = useMemo(() => checkWorkspace(doc, valid ? trimmed : "ros2_ws"), [doc, valid, trimmed]);
  const errorCount = issues.filter((i) => i.severity === "error").length;
  const warningCount = issues.length - errorCount;
  const [acceptErrors, setAcceptErrors] = useState(false);
  const blocked = !valid || empty || (errorCount > 0 && !acceptErrors);

  const run = () => {
    if (blocked) return;
    try {
      localStorage.setItem(WS_KEY, trimmed);
    } catch {
    }
    exportWorkspaceZip(doc, trimmed);
    onClose();
  };

  return (
    <Modal title={strings.exportWorkspace.title} onClose={onClose} wide>
      <label className="block mb-1 text-[13px]" style={{ color: "var(--text-muted)" }}>
        {strings.exportWorkspace.nameLabel}
      </label>
      <input
        className="field mono w-full mb-2"
        autoFocus
        value={name}
        spellCheck={false}
        onChange={(event) => setName(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Enter") run();
          if (event.key === "Escape") onClose();
        }}
      />
      {!valid && (
        <p className="text-[13px] mb-2" style={{ color: "var(--error)" }}>
          {strings.exportWorkspace.invalidName}
        </p>
      )}
      {plan && (
        <>
          <p className="text-[13px] mb-2" style={{ color: "var(--text-muted)" }}>
            {empty ? strings.exportWorkspace.noPackages : strings.exportWorkspace.hint(trimmed)}
          </p>
          <ul className="mono text-[13px] mb-3">
            {plan.packages.map((p) => (
              <li key={p.name}>
                {trimmed}/src/{p.name}/{" "}
                <span style={{ color: "var(--text-muted)" }}>
                  {p.kind === "interface"
                    ? `${p.interfaces} interface${p.interfaces === 1 ? "" : "s"}`
                    : [
                        p.nodes ? `${p.nodes} node${p.nodes === 1 ? "" : "s"}` : "files only",
                        ...(p.launch ? [`launch/${p.launch}`] : []),
                      ].join(" · ")}
                </span>
                {p.extraFiles.map((f) => (
                  <div key={f} style={{ paddingLeft: 16, color: "var(--text-muted)" }}>
                    + {f}
                  </div>
                ))}
              </li>
            ))}
          </ul>
          {plan.skipped.length > 0 && (
            <div className="text-[13px] mb-3" style={{ color: "var(--text-muted)" }}>
              <p className="mb-1" style={{ fontWeight: 600 }}>
                Not written to the workspace
              </p>
              <ul style={{ display: "grid", gap: 4 }}>
                {plan.skipped.map((s, index) => (
                  <li key={index}>
                    <span className="mono">{s.name}</span> — {s.reason}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </>
      )}
      {issues.length > 0 && (
        <div className="mb-3">
          <p
            className="text-[13px] mb-1"
            style={{ color: errorCount ? "var(--error)" : "var(--warning)", fontWeight: 600 }}
          >
            {strings.exportWorkspace.issuesHeading(errorCount, warningCount)}
          </p>
          <ul
            className="text-[13px]"
            style={{ maxHeight: 220, overflowY: "auto", display: "grid", gap: 6 }}
          >
            {issues.map((issue, index) => (
              <li key={index} className="flex gap-2">
                <span
                  aria-label={issue.severity}
                  style={{
                    color: issue.severity === "error" ? "var(--error)" : "var(--warning)",
                    flex: "none",
                  }}
                >
                  {issue.severity === "error" ? "✕" : "!"}
                </span>
                <span>
                  <span className="mono">{issue.where}</span>
                  {" — "}
                  {issue.message}
                </span>
              </li>
            ))}
          </ul>
          {errorCount > 0 && (
            <label className="flex gap-2 items-start mt-2 text-[13px]">
              <input
                type="checkbox"
                checked={acceptErrors}
                onChange={(event) => setAcceptErrors(event.target.checked)}
              />
              <span>{strings.exportWorkspace.acceptErrors}</span>
            </label>
          )}
        </div>
      )}
      <div className="dialog-actions">
        <button className="btn btn-auto" onClick={onClose}>
          {strings.merge.cancel}
        </button>
        <button className="btn btn-auto btn-primary" disabled={blocked} onClick={run}>
          {issues.length ? strings.exportWorkspace.downloadAnyway : strings.exportWorkspace.download}
        </button>
      </div>
    </Modal>
  );
}
