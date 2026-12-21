import type { AppIcon } from "../components/icons.tsx";
import {
  BashLogo,
  CameraModuleIcon,
  CLogo,
  CmakeLogo,
  ComputerIcon,
  CppLogo,
  DepthCameraIcon,
  EncoderIcon,
  GenericFileIcon,
  GpsIcon,
  ImuIcon,
  JsonLogo,
  LidarIcon,
  LipoIcon,
  MarkdownLogo,
  McuIcon,
  ModuleIcon,
  MotorIcon,
  PointCloudFileIcon,
  PythonLogo,
  RosLogo,
  RustLogo,
  ServoIcon,
  UltrasonicIcon,
  XmlLogo,
  YamlLogo,
} from "../components/hardwareIcons.tsx";

const NEUTRAL = "token:text-muted";

export const FILE_TYPES: { value: string; label: string; icon: AppIcon; color: string; suffix: string }[] = [
  { value: "launch", label: "launch", icon: PythonLogo, color: "token:kind-ros", suffix: "launch.py" },
  { value: "python", label: "python", icon: PythonLogo, color: "token:kind-code", suffix: "py" },
  { value: "cpp", label: "c++", icon: CppLogo, color: "token:kind-code", suffix: "cpp" },
  { value: "c", label: "c", icon: CLogo, color: "token:kind-code", suffix: "c" },
  { value: "cmake", label: "cmake", icon: CmakeLogo, color: "token:kind-config", suffix: "cmake" },
  { value: "yaml", label: "yaml", icon: YamlLogo, color: "token:kind-config", suffix: "yaml" },
  { value: "xml", label: "xml", icon: XmlLogo, color: "token:kind-config", suffix: "xml" },
  { value: "urdf", label: "urdf", icon: RosLogo, color: "token:kind-ros", suffix: "urdf" },
  { value: "xacro", label: "xacro", icon: RosLogo, color: "token:kind-ros", suffix: "xacro" },
  { value: "interface", label: "msg / srv / action", icon: RosLogo, color: "token:kind-ros", suffix: "msg" },
  { value: "rviz", label: "rviz", icon: RosLogo, color: "token:kind-ros", suffix: "rviz" },
  { value: "json", label: "json", icon: JsonLogo, color: "token:kind-config", suffix: "json" },
  { value: "pcd", label: "pcd", icon: PointCloudFileIcon, color: NEUTRAL, suffix: "pcd" },
  { value: "markdown", label: "markdown", icon: MarkdownLogo, color: NEUTRAL, suffix: "md" },
  { value: "shell", label: "shell", icon: BashLogo, color: "token:kind-code", suffix: "sh" },
  { value: "rust", label: "rust", icon: RustLogo, color: "token:kind-code", suffix: "rs" },
  { value: "other", label: "other", icon: GenericFileIcon, color: NEUTRAL, suffix: "" },
];

const SUFFIX_ALIAS: Record<string, string> = {
  yml: "yaml",
  py: "python",
  cc: "cpp",
  cxx: "cpp",
  hpp: "cpp",
  hh: "cpp",
  h: "cpp",
  msg: "interface",
  srv: "interface",
  action: "interface",
  md: "markdown",
  sh: "shell",
  bash: "shell",
  rs: "rust",
};

export const fileTypeOf = (value: string) =>
  FILE_TYPES.find((t) => t.value === value) ?? FILE_TYPES[FILE_TYPES.length - 1]!;

export function inferFileType(name: string): string {
  const lower = name.toLowerCase();
  if (/\.launch(\.[a-z0-9]+)?$/.test(lower)) return "launch";
  if (lower === "cmakelists.txt" || lower.endsWith("/cmakelists.txt")) return "cmake";
  const suffix = lower.split(".").pop() ?? "";
  if (suffix === lower) return "other";
  const mapped = SUFFIX_ALIAS[suffix] ?? suffix;
  return FILE_TYPES.some((t) => t.value === mapped) ? mapped : "other";
}

export function fileIconFor(name: string, type: string): AppIcon {
  const lower = name.toLowerCase();
  if (type === "launch") {
    if (/\.launch\.xml$|\.xml$/.test(lower)) return XmlLogo;
    if (/\.launch\.ya?ml$|\.ya?ml$/.test(lower)) return YamlLogo;
    return PythonLogo;
  }
  if (type === "other") {
    const inferred = inferFileType(name);
    if (inferred !== "other") return fileTypeOf(inferred).icon;
  }
  return fileTypeOf(type).icon;
}

export function withSuffix(name: string, type: string): string {
  const suffix = fileTypeOf(type).suffix;
  if (!suffix) return name;
  if (type === "cmake") return "CMakeLists.txt";
  const base = name.replace(/\.(launch\.[a-z0-9]+|launch|[a-z0-9]+)$/i, "");
  return `${base}.${suffix}`;
}

export const DEVICE_CATEGORIES: {
  value: string;
  label: string;
  icon: AppIcon;
  color: string;
}[] = [
  { value: "motor", label: "Motor", icon: MotorIcon, color: "token:kind-actuate" },
  { value: "actuator", label: "Actuator", icon: ServoIcon, color: "token:kind-actuate" },
  { value: "sensor", label: "Sensor", icon: UltrasonicIcon, color: "token:kind-sense" },
  { value: "lidar", label: "Lidar", icon: LidarIcon, color: "token:kind-sense" },
  { value: "imu", label: "IMU", icon: ImuIcon, color: "token:kind-sense" },
  { value: "depth_camera", label: "Depth camera", icon: DepthCameraIcon, color: "token:kind-sense" },
  { value: "camera", label: "Camera", icon: CameraModuleIcon, color: "token:kind-sense" },
  { value: "mcu", label: "MCU", icon: McuIcon, color: "token:kind-compute" },
  { value: "computer", label: "Computer", icon: ComputerIcon, color: "token:kind-compute" },
  { value: "gps", label: "GPS", icon: GpsIcon, color: "token:kind-sense" },
  { value: "encoder", label: "Encoder", icon: EncoderIcon, color: "token:kind-sense" },
  { value: "battery", label: "Battery", icon: LipoIcon, color: "token:kind-power" },
  { value: "other", label: "Other", icon: ModuleIcon, color: NEUTRAL },
];

export const deviceCategoryOf = (value: string) =>
  DEVICE_CATEGORIES.find((c) => c.value === value) ??
  DEVICE_CATEGORIES[DEVICE_CATEGORIES.length - 1]!;
