import { useEffect, useState } from "react";
import { strings } from "../i18n/strings.js";
import { downloadDataUrl, downloadText, exportPng } from "../export/io.js";
import { contentBounds, exportSvg, svgDimensions } from "../export/svgExport.js";
import { ColorPicker } from "../components/ColorPicker.tsx";
import { Modal, Segmented } from "../components/primitives.tsx";
import { useDocumentStore } from "../store/documentStore.js";
import { readExportSettings, writeExportSettings } from "./exportSettings.js";
import type { ExportSettings } from "./exportSettings.js";

export function ExportImageDialog({
  documentName,
  hasSelection,
  selectionAllHidden = false,
  onClose,
}: {
  documentName: string;
  hasSelection: boolean;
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
    <Modal title={strings.exportImage.title} onClose={onClose} wide>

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
    </Modal>
  );
}
