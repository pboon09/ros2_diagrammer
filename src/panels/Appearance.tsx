import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  Bold,
  ChevronsDownUp,
  ChevronsUpDown,
  Italic,
  Underline,
} from "lucide-react";
import type { ComponentType } from "react";
import { strings } from "../i18n/strings.js";
import { ColorPicker } from "../ui/ColorPicker.tsx";

export type LineStyle = "solid" | "dashed" | "dotted";

/** Each icon draws the line style it selects, so no words are needed. */
const lineIcon = (dash: string) =>
  function LineIcon({ size = 16 }: { size?: number }) {
    return (
      <svg width={size} height={size} viewBox="0 0 16 16" aria-hidden="true">
        <line
          x1="1.5"
          y1="8"
          x2="14.5"
          y2="8"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          {...(dash ? { strokeDasharray: dash } : {})}
        />
      </svg>
    );
  };

const SolidIcon = lineIcon("");
const DashedIcon = lineIcon("5 3");
const DottedIcon = lineIcon("0.1 3");

/** One 28px icon row, joined by hairlines, with the active state filled. */
export function IconGroup<T extends string>({
  value,
  onChange,
  options,
  label,
}: {
  value: T;
  onChange: (next: T) => void;
  options: { value: T; icon: ComponentType<{ size?: number }>; label: string }[];
  label?: string;
}) {
  return (
    <div className="icon-group" role="group" aria-label={label}>
      {options.map(({ value: option, icon: Icon, label: optionLabel }) => (
        <button
          key={option}
          type="button"
          aria-label={optionLabel}
          aria-pressed={option === value}
          title={optionLabel}
          className={option === value ? "is-active" : ""}
          onClick={() => onChange(option)}
        >
          <Icon size={16} />
        </button>
      ))}
    </div>
  );
}

/** Same as IconGroup but each button toggles on its own. */
export function IconToggles({
  options,
  label,
}: {
  options: { id: string; icon: ComponentType<{ size?: number }>; label: string; active: boolean; onToggle: () => void }[];
  label?: string;
}) {
  return (
    <div className="icon-group" role="group" aria-label={label}>
      {options.map(({ id, icon: Icon, label: optionLabel, active, onToggle }) => (
        <button
          key={id}
          type="button"
          aria-label={optionLabel}
          aria-pressed={active}
          title={optionLabel}
          className={active ? "is-active" : ""}
          onClick={onToggle}
        >
          <Icon size={16} />
        </button>
      ))}
    </div>
  );
}

export const HORIZONTAL_OPTIONS = [
  { value: "left" as const, icon: AlignLeft, label: strings.editor.alignLeft },
  { value: "center" as const, icon: AlignCenter, label: strings.editor.alignCentre },
  { value: "right" as const, icon: AlignRight, label: strings.editor.alignRight },
];

export const VERTICAL_OPTIONS = [
  { value: "top" as const, icon: ChevronsUpDown, label: strings.editor.alignTop },
  { value: "middle" as const, icon: AlignCenter, label: strings.editor.alignMiddle },
  { value: "bottom" as const, icon: ChevronsDownUp, label: strings.editor.alignBottom },
];

export function TextStyleToolbar({
  bold,
  italic,
  underline,
  onToggleBold,
  onToggleItalic,
  onToggleUnderline,
}: {
  bold: boolean;
  italic: boolean;
  underline: boolean;
  onToggleBold: () => void;
  onToggleItalic: () => void;
  onToggleUnderline: () => void;
}) {
  return (
    <IconToggles
      label={strings.panels.textStyle}
      options={[
        { id: "b", icon: Bold, label: "Bold", active: bold, onToggle: onToggleBold },
        { id: "i", icon: Italic, label: "Italic", active: italic, onToggle: onToggleItalic },
        {
          id: "u",
          icon: Underline,
          label: "Underline",
          active: underline,
          onToggle: onToggleUnderline,
        },
      ]}
    />
  );
}

/**
 * Font size, colour and both alignment axes — the text controls a device and a
 * file share. Deliberately without bold, italic and underline: those belong to
 * text annotations only.
 */
/** Each icon draws the head it selects, so the choice needs no words. */
const arrowIcon = (kind: "none" | "open" | "filled") =>
  function ArrowIcon({ size = 16 }: { size?: number }) {
    return (
      <svg width={size} height={size} viewBox="0 0 16 16" aria-hidden="true">
        <line
          x1="1"
          y1="8"
          x2={kind === "none" ? 15 : 10}
          y2="8"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
        />
        {kind !== "none" && (
          <path
            d={kind === "filled" ? "M9 4 L15 8 L9 12 Z" : "M9 4 L15 8 L9 12"}
            fill={kind === "filled" ? "currentColor" : "none"}
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinejoin="round"
            strokeLinecap="round"
          />
        )}
      </svg>
    );
  };

/** Each icon draws the route it selects: a rounded turn, or a square one. */
const shapeIcon = (radius: number) =>
  function ShapeIcon({ size = 16 }: { size?: number }) {
    return (
      <svg width={size} height={size} viewBox="0 0 16 16" aria-hidden="true">
        <path
          d={
            radius > 0
              ? "M1 12 H6 Q9 12 9 9 V4 H15"
              : "M1 12 H9 V4 H15"
          }
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    );
  };

export const SHAPE_OPTIONS = [
  { value: "smoothstep" as const, icon: shapeIcon(3), label: "Smooth corners" },
  { value: "step" as const, icon: shapeIcon(0), label: "Square corners" },
];

export const ARROW_OPTIONS = [
  { value: "none" as const, icon: arrowIcon("none"), label: "No arrowhead" },
  { value: "open" as const, icon: arrowIcon("open"), label: "Open arrowhead" },
  { value: "filled" as const, icon: arrowIcon("filled"), label: "Filled arrowhead" },
];

export function TextControls({
  fontSize,
  onFontSize,
  color,
  onColor,
  horizontal,
  onHorizontal,
  vertical,
  onVertical,
}: {
  fontSize: number;
  onFontSize: (next: number) => void;
  color: string;
  onColor: (next: string) => void;
  horizontal: "left" | "center" | "right";
  onHorizontal: (next: "left" | "center" | "right") => void;
  vertical: "top" | "middle" | "bottom";
  onVertical: (next: "top" | "middle" | "bottom") => void;
}) {
  return (
    <div className="insp-field">
      <span className="panel-heading">{strings.panels.textStyle}</span>
      <div className="insp-row mb-2">
        <label className="insp-value" style={{ color: "var(--text-muted)" }}>
          {strings.panels.fontSize}
        </label>
        <input
          className="field"
          type="number"
          min={8}
          max={72}
          step={1}
          aria-label={strings.panels.fontSize}
          value={fontSize}
          onChange={(event) => onFontSize(Number(event.target.value) || 13)}
        />
      </div>
      <div className="toolbar-row mb-2">
        <ColorPicker value={color} onChange={onColor} />
      </div>
      <div className="toolbar-row">
        <IconGroup<"left" | "center" | "right">
          label={strings.panels.align}
          value={horizontal}
          onChange={onHorizontal}
          options={HORIZONTAL_OPTIONS}
        />
        <IconGroup<"top" | "middle" | "bottom">
          label={strings.editor.align}
          value={vertical}
          onChange={onVertical}
          options={VERTICAL_OPTIONS}
        />
      </div>
    </div>
  );
}

/**
 * The one styling section shared by shape frames, arrows, files and devices, so
 * the four cannot drift apart.
 */
export function AppearanceSection({
  color,
  onColor,
  strokeWidth,
  onStrokeWidth,
  lineStyle,
  onLineStyle,
  children,
}: {
  color?: string;
  onColor?: (next: string) => void;
  strokeWidth: number;
  onStrokeWidth: (next: number) => void;
  lineStyle: LineStyle;
  onLineStyle: (next: LineStyle) => void;
  children?: React.ReactNode;
}) {
  return (
    <div className="insp-field">
      <span className="panel-heading">{strings.panels.appearance}</span>
      {color !== undefined && onColor && (
        <div className="toolbar-row mb-2">
          <ColorPicker value={color} onChange={onColor} />
        </div>
      )}
      <div className="insp-row mb-2">
        <label className="insp-value" style={{ color: "var(--text-muted)" }}>
          {strings.panels.strokeWidth}
        </label>
        <input
          className="field"
          type="number"
          min={0.5}
          max={12}
          step={0.5}
          aria-label={strings.panels.strokeWidth}
          value={strokeWidth}
          onChange={(event) => onStrokeWidth(Number(event.target.value) || 1)}
        />
      </div>
      <IconGroup<LineStyle>
        label={strings.panels.lineStyle}
        value={lineStyle}
        onChange={onLineStyle}
        options={[
          { value: "solid", icon: SolidIcon, label: strings.panels.solid },
          { value: "dashed", icon: DashedIcon, label: strings.panels.dashed },
          { value: "dotted", icon: DottedIcon, label: strings.panels.dotted },
        ]}
      />
      {children}
    </div>
  );
}
