import {
  Battery,
  Camera,
  Cpu,
  FileCode,
  FileJson,
  FileText,
  FileType,
  Gauge,
  HardDrive,
  type LucideIcon,
  MapPin,
  Move3d,
  Radar,
  RefreshCw,
  Rocket,
  ScanEye,
  Settings,
  Video,
} from "lucide-react";

/** File types: one icon and one fixed colour each, so a diagram reads at a glance. */
export const FILE_TYPES: { value: string; label: string; icon: LucideIcon; color: string }[] = [
  { value: "yaml", label: "yaml", icon: FileText, color: "token:subscriber" },
  { value: "launch", label: "launch", icon: Rocket, color: "token:actionServer" },
  { value: "urdf", label: "urdf", icon: FileCode, color: "token:serviceServer" },
  { value: "xacro", label: "xacro", icon: FileCode, color: "token:serviceClient" },
  { value: "json", label: "json", icon: FileJson, color: "token:publisher" },
  { value: "pcd", label: "pcd", icon: FileType, color: "token:actionClient" },
  { value: "other", label: "other", icon: FileText, color: "token:text-muted" },
];

/** Suffixes that map onto a type without being the type's own name. */
const SUFFIX_ALIAS: Record<string, string> = { yml: "yaml", py: "other", cpp: "other" };

export const fileTypeOf = (value: string) =>
  FILE_TYPES.find((t) => t.value === value) ?? FILE_TYPES[FILE_TYPES.length - 1]!;

/** bringup.launch.py reads as launch; map.yaml as yaml; anything else as other. */
export function inferFileType(name: string): string {
  const lower = name.toLowerCase();
  if (/\.launch(\.[a-z0-9]+)?$/.test(lower)) return "launch";
  const suffix = lower.split(".").pop() ?? "";
  if (suffix === lower) return "other";
  const mapped = SUFFIX_ALIAS[suffix] ?? suffix;
  return FILE_TYPES.some((t) => t.value === mapped) ? mapped : "other";
}

/** Replaces or appends the suffix so choosing a type renames the file with it. */
export function withSuffix(name: string, type: string): string {
  if (type === "other") return name;
  const suffix = type === "launch" ? "launch.py" : type;
  const base = name.replace(/\.(launch\.[a-z0-9]+|launch|[a-z0-9]+)$/i, "");
  return `${base}.${suffix}`;
}

export const DEVICE_CATEGORIES: {
  value: string;
  label: string;
  icon: LucideIcon;
  color: string;
}[] = [
  { value: "motor", label: "Motor", icon: RefreshCw, color: "token:actionServer" },
  { value: "actuator", label: "Actuator", icon: Move3d, color: "token:actionServer" },
  { value: "sensor", label: "Sensor", icon: Gauge, color: "token:publisher" },
  { value: "lidar", label: "Lidar", icon: Radar, color: "token:subscriber" },
  { value: "imu", label: "IMU", icon: Move3d, color: "token:publisher" },
  { value: "depth_camera", label: "Depth camera", icon: ScanEye, color: "token:serviceClient" },
  { value: "camera", label: "Camera", icon: Camera, color: "token:serviceClient" },
  { value: "mcu", label: "MCU", icon: Cpu, color: "token:serviceServer" },
  { value: "computer", label: "Computer", icon: HardDrive, color: "token:serviceServer" },
  { value: "gps", label: "GPS", icon: MapPin, color: "token:actionClient" },
  { value: "encoder", label: "Encoder", icon: Settings, color: "token:publisher" },
  { value: "battery", label: "Battery", icon: Battery, color: "token:warning" },
  { value: "other", label: "Other", icon: Video, color: "token:text-muted" },
];

export const deviceCategoryOf = (value: string) =>
  DEVICE_CATEGORIES.find((c) => c.value === value) ??
  DEVICE_CATEGORIES[DEVICE_CATEGORIES.length - 1]!;
