import { useEffect, useMemo, useState } from "react";
import { strings } from "../i18n/strings.js";
import { mergeDocuments } from "../model/mergeImport.js";
import type { DiagramDocument } from "../model/types.js";
import { makeId } from "../store/emptyDocument.js";
import { checkWorkspace, isValidWorkspaceName, planWorkspace } from "../model/workspace.js";
import {
  downloadDataUrl,
  downloadText,
  exportDocumentJson,
  exportPng,
  exportWorkspaceZip,
  summariseJsonExport,
} from "./io.js";
import { contentBounds, exportSvg, svgDimensions } from "./svgExport.js";
import { ColorPicker } from "./ColorPicker.tsx";
import { Segmented } from "./primitives.tsx";
import { useDocumentStore } from "../store/documentStore.js";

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
    return merged.connections.length;
  })();

  return (
    <Overlay>
      <h2 className="display text-[16px] mb-2">{strings.merge.title}</h2>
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
    </Overlay>
  );
}

export function ExportImageDialog({
  documentName,
  hasSelection,
  selectionAllHidden = false,
  onClose,
}: {
  documentName: string;
  hasSelection: boolean;
  /** Selection-only export with nothing visible selected would write a blank. */
  selectionAllHidden?: boolean;
  onClose: () => void;
}) {
  const doc = useDocumentStore((s) => s.doc);
  const selection = useDocumentStore((s) => s.selection);
  const [settings, setSettings] = useState<ExportSettings>(readExportSettings);
  const [error, setError] = useState<string | null>(null);
  const [dimensions, setDimensions] = useState<string>("—");

  const patch = (next: Partial<ExportSettings>) => {
    const merged = { ...settings, ...next };
    setSettings(merged);
    writeExportSettings(merged);
  };

  // Preview the exact output size, which depends on format, scale and padding.
  useEffect(() => {
    if (settings.format === "png") {
      const content = contentBounds(doc, {
        padding: settings.padding,
        selectionOnly: settings.selectionOnly,
        selection,
      });
      setDimensions(
        content
          ? `${Math.round(content.width * settings.scale)} × ${Math.round(
              content.height * settings.scale,
            )} px`
          : "—",
      );
      return;
    }
    let cancelled = false;
    void exportSvg(doc, {
      scale: settings.scale,
      padding: settings.padding,
      transparent: settings.transparent,
      backgroundColor: settings.backgroundColor,
      includeGrid: settings.includeGrid,
      selectionOnly: settings.selectionOnly,
      selection,
      textAsPaths: settings.textAsPaths,
    })
      .then((svg) => {
        if (cancelled) return;
        const size = svgDimensions(svg);
        setDimensions(size ? `${size.width} × ${size.height} px` : "—");
      })
      .catch(() => !cancelled && setDimensions("—"));
    return () => {
      cancelled = true;
    };
  }, [doc, selection, settings]);

  const run = async () => {
    try {
      const safeName = documentName.replace(/[^\w.-]+/g, "_") || "diagram";
      if (settings.format === "svg") {
        const svg = await exportSvg(doc, {
          scale: settings.scale,
          padding: settings.padding,
          transparent: settings.transparent,
          backgroundColor: settings.backgroundColor,
          includeGrid: settings.includeGrid,
          selectionOnly: settings.selectionOnly,
          selection,
          textAsPaths: settings.textAsPaths,
        });
        downloadText(`${safeName}.svg`, svg, "image/svg+xml");
      } else {
        const url = await exportPng(
          {
            scale: settings.scale,
            transparent: settings.transparent,
            backgroundColor: settings.backgroundColor,
            selectionOnly: settings.selectionOnly,
            includeGrid: settings.includeGrid,
            padding: settings.padding,
          },
          doc,
          selection,
        );
        downloadDataUrl(`${safeName}.png`, url);
      }
      onClose();
    } catch (caught) {
      setError((caught as Error).message);
    }
  };

  return (
    <Overlay>
      <h2 className="display text-[16px] mb-2">{strings.exportImage.title}</h2>

      <div className="mb-3">
        <Segmented<"png" | "svg">
          value={settings.format}
          onChange={(format) => patch({ format })}
          options={[
            { value: "png", label: "PNG" },
            { value: "svg", label: "SVG" },
          ]}
        />
      </div>

      <label className="block mb-2">
          <span className="panel-heading">{strings.exportImage.scale}</span>
          <div className="flex gap-2 items-center">
            <Segmented<string>
              value={[1, 2, 3, 4].includes(settings.scale) ? String(settings.scale) : "custom"}
              onChange={(value) =>
                patch({ scale: value === "custom" ? settings.scale : Number(value) })
              }
              options={[
                { value: "1", label: "1×" },
                { value: "2", label: "2×" },
                { value: "3", label: "3×" },
                { value: "4", label: "4×" },
                { value: "custom", label: "Custom" },
              ]}
            />
            <input
              className="field"
              style={{ width: 72 }}
              type="number"
              min={0.5}
              max={8}
              step={0.5}
              aria-label={strings.exportImage.customScale}
              value={settings.scale}
              onChange={(event) => patch({ scale: Number(event.target.value) || 1 })}
            />
          </div>
      </label>

      <label className="flex items-center gap-2 mb-2">
        <input
          type="checkbox"
          checked={settings.transparent}
          onChange={(event) => patch({ transparent: event.target.checked })}
        />
        {strings.exportImage.transparent}
      </label>

      {!settings.transparent && (
        <label className="flex items-center gap-2 mb-2">
          <span className="panel-heading">{strings.exportImage.background}</span>
          <ColorPicker
            value={settings.backgroundColor || "token:bg-canvas"}
            onChange={(backgroundColor) => patch({ backgroundColor })}
          />
        </label>
      )}

      <label className="flex items-center gap-2 mb-2">
        <input
          type="checkbox"
          checked={settings.includeGrid}
          onChange={(event) => patch({ includeGrid: event.target.checked })}
        />
        {strings.exportImage.includeGrid}
      </label>

      <label className="flex items-center gap-2 mb-2">
        <input
          type="checkbox"
          disabled={!hasSelection}
          checked={settings.selectionOnly && hasSelection}
          onChange={(event) => patch({ selectionOnly: event.target.checked })}
        />
        {strings.exportImage.selectionOnly}
      </label>

      {settings.format === "svg" && (
        <label className="flex items-center gap-2 mb-2">
          <input
            type="checkbox"
            checked={settings.textAsPaths}
            onChange={(event) => patch({ textAsPaths: event.target.checked })}
          />
          {strings.exportImage.textAsPaths}
        </label>
      )}

      <label className="block mb-2">
        <span className="panel-heading">{strings.exportImage.padding}</span>
        <input
          className="field"
          style={{ width: 90 }}
          type="number"
          min={0}
          max={200}
          value={settings.padding}
          onChange={(event) => patch({ padding: Number(event.target.value) || 0 })}
        />
      </label>

      <p style={{ color: "var(--text-muted)", marginBottom: 8 }}>
        {strings.exportImage.output} <span className="mono">{dimensions}</span>
      </p>

      {error && <p style={{ color: "var(--error)", marginBottom: 8 }}>{error}</p>}

      <div className="dialog-actions">
        <button className="btn" onClick={onClose}>
          {strings.merge.cancel}
        </button>
        <button
          className="btn btn-primary"
          disabled={selectionAllHidden}
          title={selectionAllHidden ? strings.editor.nothingVisibleSelected : undefined}
          onClick={() => void run()}
        >
          {strings.exportImage.download}
        </button>
      </div>
    </Overlay>
  );
}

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
  // Errors mean the code will not match the diagram: downloading takes a deliberate tick.
  const [acceptErrors, setAcceptErrors] = useState(false);
  const blocked = !valid || empty || (errorCount > 0 && !acceptErrors);

  const run = () => {
    if (blocked) return;
    try {
      localStorage.setItem(WS_KEY, trimmed);
    } catch {
      /* private mode */
    }
    exportWorkspaceZip(doc, trimmed);
    onClose();
  };

  return (
    <Overlay>
      <h2 className="display text-[16px] mb-2">{strings.exportWorkspace.title}</h2>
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
                    : `${p.nodes} node${p.nodes === 1 ? "" : "s"}`}
                </span>
              </li>
            ))}
          </ul>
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
    </Overlay>
  );
}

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
    bytes > 1_000_000
      ? `${(bytes / 1_048_576).toFixed(1)} MB`
      : `${Math.round(bytes / 1024)} KB`;

  return (
    <Overlay>
      <h2 className="display text-[16px] mb-2">{strings.exportJson.title}</h2>
      {summary ? (
        <>
          {/* Images are always embedded: a file that cannot open on its own
              defeats the point of sharing one file. */}
          <p className="mb-2">
            {strings.exportJson.summary(
              summary.elements,
              summary.images,
              kb(summary.bytesWithImages),
            )}
          </p>
          {summary.bytesWithImages > 5_000_000 && (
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
    </Overlay>
  );
}

export interface ExportSettings {
  format: "png" | "svg";
  scale: number;
  transparent: boolean;
  backgroundColor: string;
  includeGrid: boolean;
  selectionOnly: boolean;
  padding: number;
  textAsPaths: boolean;
}

const EXPORT_KEY = "ros2diagrammer.exportSettings";

const defaultExportSettings: ExportSettings = {
  format: "png",
  scale: 2,
  transparent: false,
  backgroundColor: "token:bg-canvas",
  includeGrid: false,
  selectionOnly: false,
  padding: 24,
  textAsPaths: false,
};

function readExportSettings(): ExportSettings {
  try {
    const raw = localStorage.getItem(EXPORT_KEY);
    return raw
      ? { ...defaultExportSettings, ...(JSON.parse(raw) as Partial<ExportSettings>) }
      : defaultExportSettings;
  } catch {
    return defaultExportSettings;
  }
}

function writeExportSettings(settings: ExportSettings) {
  try {
    localStorage.setItem(EXPORT_KEY, JSON.stringify(settings));
  } catch {
    /* private mode: settings are a convenience */
  }
}


function Overlay({ children }: { children: React.ReactNode }) {
  return (
    <div className="dialog-backdrop">
      <div className="dialog panel" role="dialog" aria-modal="true">
        {children}
      </div>
    </div>
  );
}
