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

export function readExportSettings(): ExportSettings {
  try {
    const raw = localStorage.getItem(EXPORT_KEY);
    return raw
      ? { ...defaultExportSettings, ...(JSON.parse(raw) as Partial<ExportSettings>) }
      : defaultExportSettings;
  } catch {
    return defaultExportSettings;
  }
}

export function writeExportSettings(settings: ExportSettings) {
  try {
    localStorage.setItem(EXPORT_KEY, JSON.stringify(settings));
  } catch {
  }
}
