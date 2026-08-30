import { useEffect, useState } from "react";
import { strings } from "../i18n/strings.js";
import { mergeDocuments } from "../model/mergeImport.js";
import type { DiagramDocument } from "../model/types.js";
import { makeId } from "../store/emptyDocument.js";
import {
  downloadDataUrl,
  downloadText,
  exportDocumentJson,
  exportDocumentJsonWithoutImages,
  exportDocumentMarkdown,
  documentToMarkdown,
  exportPng,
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

      <div className="flex gap-2 justify-end">
        <button className="btn" onClick={onClose}>
          {strings.merge.cancel}
        </button>
        <button className="btn btn-primary" onClick={() => void run()}>
          {strings.exportImage.download}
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
  const markdownBytes = documentToMarkdown(doc).length;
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
          <div className="flex gap-2 justify-end">
            <button className="btn" onClick={onClose}>
              {strings.merge.cancel}
            </button>
            <button
              className="btn"
              title={strings.exportJson.markdownHint}
              onClick={() => {
                exportDocumentMarkdown(doc);
                onClose();
              }}
            >
              {strings.editor.exportMarkdown} ({kb(markdownBytes)})
            </button>
            <button
              className="btn"
              onClick={() => {
                void exportDocumentJsonWithoutImages(doc);
                onClose();
              }}
            >
              {strings.exportJson.withoutImages} ({kb(summary.bytesWithoutImages)})
            </button>
            <button
              className="btn btn-primary"
              onClick={() => {
                void exportDocumentJson(doc);
                onClose();
              }}
            >
              {strings.exportJson.withImages}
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
