import type { AppIcon } from "../../components/icons.tsx";
import { PackageIcon } from "../../components/icons.tsx";
import type { Vec2 } from "../../model/types.js";
import { nextName } from "../../editor/clipboard.js";
import {
  DEVICE_CATEGORIES,
  FILE_TYPES,
  fileTypeOf,
  withSuffix,
} from "../../editor/elementKinds.js";
import { placeAt } from "../../editor/placement.js";
import { transaction, useDocumentStore } from "../../store/documentStore.js";

export const LIBRARY_DRAG_TYPE = "application/ros-library";

export type LibrarySection = "structure" | "hardware" | "files";

export const LIBRARY_SECTIONS: { id: LibrarySection; label: string }[] = [
  { id: "structure", label: "Structure" },
  { id: "hardware", label: "Hardware" },
  { id: "files", label: "Files" },
];

export interface LibraryEntry {
  id: string;
  section: LibrarySection;
  label: string;
  hint: string;
  icon: AppIcon;
  color: string;
  joinsPackage?: boolean;
  insert: (at: Vec2) => string;
}

function buildDevice(category: string, label: string, at: Vec2): string {
  const store = useDocumentStore.getState();
  const id = placeAt("device", at);
  const taken = new Set(useDocumentStore.getState().doc.devices.filter((d) => d.id !== id).map((d) => d.name));
  store.updateDevice(id, { name: nextName(label, taken, "label"), category });
  return id;
}

function buildFile(type: string, base: string, at: Vec2): string {
  const store = useDocumentStore.getState();
  const id = placeAt("file", at);
  const current = useDocumentStore.getState().doc.files;
  const taken = new Set(current.filter((f) => f.id !== id).map((f) => f.name));
  const file = current.find((f) => f.id === id);
  store.updateFile(id, {
    name: nextName(withSuffix(base, type), taken, "label"),
    fileType: type,
    ...(file ? { visual: { ...file.visual, color: fileTypeOf(type).color } } : {}),
  });
  return id;
}

function buildPackage(at: Vec2): string {
  const store = useDocumentStore.getState();
  return store.addPackage(
    { name: nextName("new_package", new Set(store.doc.packages.map((p) => p.name))) },
    at,
  );
}

function buildLanguageNode(language: "python" | "cpp", at: Vec2): string {
  const id = placeAt("node", at);
  useDocumentStore.getState().updateNode(id, { language });
  return id;
}

const FILE_TILES: { type: string; base: string }[] = [
  { type: "launch", base: "bringup" },
  { type: "yaml", base: "params" },
  { type: "urdf", base: "robot" },
  { type: "xacro", base: "robot" },
  { type: "rviz", base: "config" },
  { type: "cmake", base: "CMakeLists" },
  { type: "python", base: "my_script" },
  { type: "cpp", base: "main" },
];

export const CATALOG: LibraryEntry[] = [
  {
    id: "struct-package",
    section: "structure",
    label: "Package",
    hint: "A frame that groups nodes",
    icon: PackageIcon,
    color: "token:accent",
    insert: buildPackage,
  },
  {
    id: "struct-node-python",
    section: "structure",
    label: "Python node",
    hint: "An empty Python node",
    icon: fileTypeOf("python").icon,
    color: "token:text-muted",
    joinsPackage: true,
    insert: (at) => buildLanguageNode("python", at),
  },
  {
    id: "struct-node-cpp",
    section: "structure",
    label: "C++ node",
    hint: "An empty C++ node",
    icon: fileTypeOf("cpp").icon,
    color: "token:text-muted",
    joinsPackage: true,
    insert: (at) => buildLanguageNode("cpp", at),
  },
  ...DEVICE_CATEGORIES.map<LibraryEntry>((d) => ({
    id: `hw-${d.value}`,
    section: "hardware",
    label: d.label,
    hint: "Hardware device",
    icon: d.icon,
    color: d.color,
    insert: (at) => buildDevice(d.value, d.label, at),
  })),
  ...FILE_TILES.map<LibraryEntry>((f) => {
    const type = FILE_TYPES.find((t) => t.value === f.type) ?? fileTypeOf(f.type);
    return {
      id: `file-${f.type}`,
      section: "files",
      label: type.label,
      hint: withSuffix(f.base, f.type),
      icon: type.icon,
      color: type.color,
      insert: (at) => buildFile(f.type, f.base, at),
    };
  }),
];

const BY_ID = new Map(CATALOG.map((e) => [e.id, e]));

export function selectedPackageId(): string | null {
  const { doc, selection } = useDocumentStore.getState();
  if (selection.length !== 1) return null;
  const id = selection[0];
  if (!id) return null;
  return doc.packages.some((p) => p.id === id) ? id : null;
}

export function insertLibraryItem(id: string, at: Vec2): string | null {
  const entry = BY_ID.get(id);
  if (!entry) return null;
  const packageId = entry.joinsPackage ? selectedPackageId() : null;
  let created = "";
  transaction(() => {
    created = entry.insert(at);
    if (created && packageId) useDocumentStore.getState().updateNode(created, { packageId });
  });
  if (created) useDocumentStore.getState().setSelection([created]);
  return created || null;
}
