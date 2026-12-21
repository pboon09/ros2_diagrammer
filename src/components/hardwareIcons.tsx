import type { ReactNode } from "react";
import {
  siC,
  siCmake,
  siCplusplus,
  siGnubash,
  siJson,
  siMarkdown,
  siPython,
  siRos,
  siRust,
  siXml,
  siYaml,
  type SimpleIcon,
} from "simple-icons";
import type { AppIcon, IconProps } from "./icons.tsx";

function line(name: string, body: ReactNode): AppIcon {
  function HardwareGlyph({ size = 16, className, style, ...rest }: IconProps) {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={1.5}
        strokeLinecap="round"
        strokeLinejoin="round"
        className={className}
        style={{ flex: "0 0 auto", ...style }}
        aria-hidden={rest["aria-hidden"] ?? true}
      >
        {body}
      </svg>
    );
  }
  HardwareGlyph.displayName = name;
  return HardwareGlyph;
}

const dot = (cx: number, cy: number, r = 0.75) => <circle key={`${cx}-${cy}`} cx={cx} cy={cy} r={r} fill="currentColor" stroke="none" />;

const encoderSlots = Array.from({ length: 12 }, (_, i) => {
  const a = (i / 12) * Math.PI * 2;
  const x1 = 12 + Math.cos(a) * 5.6;
  const y1 = 12 + Math.sin(a) * 5.6;
  const x2 = 12 + Math.cos(a) * 7.6;
  const y2 = 12 + Math.sin(a) * 7.6;
  return `M${x1.toFixed(2)} ${y1.toFixed(2)}L${x2.toFixed(2)} ${y2.toFixed(2)}`;
}).join("");

export const MotorIcon = line(
  "Motor",
  <>
    <rect x="3.5" y="7" width="11" height="10" rx="1.5" />
    <path d="M14.5 8.5h2.5a1 1 0 0 1 1 1v5a1 1 0 0 1-1 1h-2.5" />
    <path d="M18 12h4" />
    <path d="M1.5 10h2M1.5 14h2" />
    <path d="M7 7v10M10.5 7v10" />
  </>,
);

export const ServoIcon = line(
  "Actuator",
  <>
    <rect x="4" y="9" width="14" height="10.5" rx="1" />
    <path d="M1.5 11.5H4M18 11.5h2.5" />
    <rect x="5.5" y="4.5" width="11.5" height="2.8" rx="1.4" />
    <circle cx="8" cy="5.9" r="0.4" fill="currentColor" />
    <path d="M8 7.3V9" />
    <path d="M11 19.5V22" />
  </>,
);

export const UltrasonicIcon = line(
  "Sensor",
  <>
    <rect x="1.5" y="6" width="21" height="12" rx="1.2" />
    <circle cx="7" cy="12" r="3.4" />
    <circle cx="17" cy="12" r="3.4" />
    <circle cx="7" cy="12" r="1.2" />
    <circle cx="17" cy="12" r="1.2" />
    <path d="M10.5 18v2.5M12 18v2.5M13.5 18v2.5" />
  </>,
);

export const LidarIcon = line(
  "Lidar",
  <>
    <rect x="4" y="17" width="16" height="3.5" rx="0.8" />
    <path d="M6.5 17V7.5a5.5 1.8 0 0 1 11 0V17" />
    <path d="M6.5 7.5a5.5 1.8 0 0 0 11 0" />
    <path d="M6.5 10.2h11v3.6h-11Z" fill="currentColor" />
    <path d="M1.5 12h2.5M20 12h2.5" strokeDasharray="1 1.2" />
  </>,
);

export const ImuIcon = line(
  "IMU",
  <>
    <rect x="5.5" y="5.5" width="13" height="13" rx="1.5" />
    <path d="M9 2.5v3M12 2.5v3M15 2.5v3M9 18.5v3M12 18.5v3M15 18.5v3M2.5 9h3M2.5 12h3M2.5 15h3M18.5 9h3M18.5 12h3M18.5 15h3" />
    <path d="M9.5 15V9.5M9.5 15H15" />
    <path d="M8.3 10.7 9.5 9.5l1.2 1.2M13.8 13.8 15 15l-1.2 1.2" />
  </>,
);

export const DepthCameraIcon = line(
  "Depth camera",
  <>
    <rect x="1.5" y="8" width="21" height="8" rx="4" />
    <circle cx="6" cy="12" r="1.8" />
    <circle cx="18" cy="12" r="1.8" />
    <rect x="9.6" y="10.9" width="2.8" height="2.2" rx="0.6" />
    {dot(14.5, 12, 0.9)}
  </>,
);

export const CameraModuleIcon = line(
  "Camera",
  <>
    <rect x="3.5" y="3.5" width="17" height="17" rx="2" />
    <circle cx="12" cy="12" r="5" />
    <circle cx="12" cy="12" r="2.3" />
    {dot(6.2, 6.2, 0.7)}
    {dot(17.8, 6.2, 0.7)}
    {dot(6.2, 17.8, 0.7)}
    {dot(17.8, 17.8, 0.7)}
  </>,
);

export const McuIcon = line(
  "MCU",
  <>
    <rect x="2.5" y="5" width="19" height="14" rx="1.5" />
    <rect x="9" y="10" width="7" height="5.5" rx="0.6" />
    <rect x="0.8" y="10.5" width="3.2" height="3.2" rx="0.5" />
    {[6, 8.5, 11, 13.5, 16, 18.5].map((x) => dot(x, 7.6, 0.6))}
  </>,
);

export const ComputerIcon = line(
  "Computer",
  <>
    <rect x="2.5" y="4.5" width="16" height="15" rx="1.5" />
    <circle cx="10.5" cy="12" r="4.5" />
    <path d="M10.5 12c0-2 1.2-3 2.6-3M10.5 12c-1.7 1-3.3.6-4-.6M10.5 12c1.7 1 2 2.6 1.4 3.9" />
    <rect x="18.5" y="7" width="3.5" height="3" rx="0.4" />
    <rect x="18.5" y="13" width="3.5" height="3" rx="0.4" />
  </>,
);

export const GpsIcon = line(
  "GPS",
  <>
    <path d="M10 21.5s-5.5-5.2-5.5-9.7a5.5 5.5 0 0 1 11 0c0 4.5-5.5 9.7-5.5 9.7Z" />
    <circle cx="10" cy="11.8" r="2" />
    <path d="M16.6 4.4a4.6 4.6 0 0 1 2.9 2.9M17.6 1.6a7.6 7.6 0 0 1 4.8 4.8" />
  </>,
);

export const EncoderIcon = line(
  "Encoder",
  <>
    <circle cx="12" cy="12" r="9" />
    <circle cx="12" cy="12" r="2.4" />
    <path d={encoderSlots} />
  </>,
);

export const LipoIcon = line(
  "Battery",
  <>
    <rect x="2" y="6.5" width="16" height="11" rx="1.5" />
    <path d="M18 9.5c2 0 1.8-2.5 4-2.5M18 14.5c2 0 1.8 2.5 4 2.5" />
    <path d="M5.5 12h3M7 10.5v3M12 12h3" />
  </>,
);

export const ModuleIcon = line(
  "Other",
  <>
    <path d="M12 3 20 7.5v9L12 21l-8-4.5v-9Z" />
    <path d="M4 7.5 12 12l8-4.5M12 12v9" />
  </>,
);

export const PointCloudFileIcon = line(
  "Point cloud",
  <>
    <path d="M6 2.5h8l4.5 4.5v14.5H6Z" />
    <path d="M14 2.5V7h4.5" />
    {[
      [9, 17],
      [11, 15.5],
      [13, 14.5],
      [15, 15.5],
      [10, 12.5],
      [12.5, 11.5],
      [14.5, 12.5],
      [12, 17.5],
      [14, 18],
    ].map(([x, y]) => dot(x!, y!, 0.8))}
  </>,
);

export const GenericFileIcon = line(
  "File",
  <>
    <path d="M6 2.5h8l4.5 4.5v14.5H6Z" />
    <path d="M14 2.5V7h4.5" />
    <path d="M9 12h6M9 15h6M9 18h4" />
  </>,
);

const luminance = (hex: string) => {
  const n = parseInt(hex, 16);
  const c = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * c[0]! + 0.7152 * c[1]! + 0.0722 * c[2]!;
};

function logo(icon: SimpleIcon): AppIcon {
  const lum = luminance(icon.hex);
  const fill = lum < 0.05 ? "currentColor" : `#${icon.hex}`;
  const logoClass = lum < 0.15 ? "brand-logo is-deep" : "brand-logo";
  function LogoGlyph({ size = 16, className, style, ...rest }: IconProps) {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        className={className ? `${logoClass} ${className}` : logoClass}
        style={{ flex: "0 0 auto", ...style }}
        aria-hidden={rest["aria-hidden"] ?? true}
      >
        <path d={icon.path} fill={fill} />
      </svg>
    );
  }
  LogoGlyph.displayName = icon.title;
  return LogoGlyph;
}

export const PythonLogo = logo(siPython);
export const CppLogo = logo(siCplusplus);
export const CLogo = logo(siC);
export const CmakeLogo = logo(siCmake);
export const YamlLogo = logo(siYaml);
export const JsonLogo = logo(siJson);
export const XmlLogo = logo(siXml);
export const MarkdownLogo = logo(siMarkdown);
export const BashLogo = logo(siGnubash);
export const RustLogo = logo(siRust);
export const RosLogo = logo(siRos);
