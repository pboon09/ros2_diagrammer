import { useDocumentStore } from "../../store/documentStore.js";
import { cssColor } from "../../components/ColorPicker.tsx";
import {
  DEVICE_CATEGORIES,
  deviceCategoryOf,
  FILE_TYPES,
  fileTypeOf,
  inferFileType,
  withSuffix,
} from "../../editor/elementKinds.js";
import { PropRow, Section, Segmented } from "../../components/primitives.tsx";
import { Field, Actions } from "./fields.tsx";
import { fileDestination } from "../../model/workspace/projectFiles.js";

function ExportTarget({ fileName, fileType, inPackage }: { fileName: string; fileType: string; inPackage: boolean }) {
  if (!inPackage) return <p className="subtle shape-desc-hint">Drawing only. Pick a package to include it in the workspace.</p>;
  const target = fileDestination(fileName, fileType);
  return (
    <p className="subtle shape-desc-hint">
      {target.skip ? target.reason : <>Exported to <span className="mono">{target.dir ? `${target.dir}/` : ""}{target.name}</span></>}
    </p>
  );
}

export function ShapeProperties({ id }: { id: string }) {
  const device = useDocumentStore((s) => s.doc.devices.find((d) => d.id === id));
  const file = useDocumentStore((s) => s.doc.files.find((f) => f.id === id));
  const updateDevice = useDocumentStore((s) => s.updateDevice);
  const updateFile = useDocumentStore((s) => s.updateFile);
  const packages = useDocumentStore((s) => s.doc.packages);

  const target = device ?? file!;
  const options = device ? DEVICE_CATEGORIES : FILE_TYPES;
  const typeValue = device ? device.category : file!.fileType;
  const meta = device ? deviceCategoryOf(typeValue) : fileTypeOf(typeValue);
  const TypeIcon = meta.icon;
  const update = (patch: Record<string, unknown>) => (device ? updateDevice(id, patch) : updateFile(id, patch));
  const borderStyle = (device ? device.visual.frameStyle : file!.visual.borderStyle) === "dashed" ? "dashed" : "solid";

  return (
    <>
      <Section title={device ? "Device" : "File"}>
        <Field
          label="Name"
          value={target.name}
          mono={!device}
          onCommit={(name) =>
            device
              ? update({ name })
              : update({ name: withSuffix(name, file!.fileType), fileType: inferFileType(withSuffix(name, file!.fileType)) })
          }
        />
        <PropRow label={device ? "Category" : "File type"}>
          <span className="flex items-center" style={{ color: cssColor(meta.color) }}>
            <TypeIcon size={16} />
          </span>
          <select
            className="field"
            aria-label={device ? "Category" : "File type"}
            value={typeValue}
            onChange={(event) => {
              const next = event.target.value;
              if (device) update({ category: next });
              else
                update({
                  fileType: next,
                  name: withSuffix(file!.name, next),
                  visual: { ...file!.visual, color: fileTypeOf(next).color },
                });
            }}
          >
            {options.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </PropRow>
        {file && (
          <PropRow
            label="Package"
            title="Files in a package are written into it when you convert to a workspace."
          >
            <select
              className="field"
              aria-label="Package"
              value={file.packageId ?? ""}
              onChange={(event) => update({ packageId: event.target.value || null })}
            >
              <option value="">Not exported</option>
              {packages
                .filter((p) => p.kind === "pkg")
                .map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
            </select>
          </PropRow>
        )}
        {file && <ExportTarget fileName={file.name} fileType={file.fileType} inPackage={!!file.packageId} />}
        <PropRow label="Border" title="Dashed is handy for hardware or files you plan to add but don't have yet.">
          <Segmented
            label="Border"
            value={borderStyle}
            onChange={(next) =>
              device
                ? update({ visual: { ...device.visual, frameStyle: next } })
                : update({ visual: { ...file!.visual, borderStyle: next } })
            }
            options={[
              { value: "solid", label: "Solid" },
              { value: "dashed", label: "Dashed" },
            ]}
          />
        </PropRow>
      </Section>
      <Section title="Description">
        <textarea
          className="field"
          aria-label="Description"
          placeholder={device ? "e.g. USB serial, 10 Hz scan" : "e.g. Nav2 parameters for the real robot"}
          value={target.description}
          onChange={(event) => update({ description: event.target.value })}
        />
        <p className="subtle shape-desc-hint">The first line shows on the card.</p>
      </Section>
      <Actions ids={[id]} deleteLabel={device ? "Delete device" : "Delete file"} />
    </>
  );
}
