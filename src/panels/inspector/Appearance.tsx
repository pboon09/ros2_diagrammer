import { TextAlignCenter as AlignCenter, TextAlignLeft as AlignLeft, TextAlignRight as AlignRight, TextBold as Bold, TextMiddle as AlignVerticalJustifyCenter, TextBottom as AlignVerticalJustifyEnd, TextTop as AlignVerticalJustifyStart, TextItalic as Italic, TextUnderline as Underline } from "../../components/icons.tsx";
import type { ComponentType } from "react";
import { strings } from "../../i18n/strings.js";
import { ColorPicker } from "../../components/ColorPicker.tsx";
import { PropRow } from "../../components/primitives.tsx";

export type LineStyle = "solid" | "dashed" | "dotted";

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
  { value: "top" as const, icon: AlignVerticalJustifyStart, label: strings.editor.alignTop },
  { value: "middle" as const, icon: AlignVerticalJustifyCenter, label: strings.editor.alignMiddle },
  { value: "bottom" as const, icon: AlignVerticalJustifyEnd, label: strings.editor.alignBottom },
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
    <>
      <PropRow label={strings.panels.fontSize}>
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
      </PropRow>
      <PropRow label="Colour">
        <ColorPicker value={color} onChange={onColor} />
      </PropRow>
      <PropRow label={strings.panels.align}>
        <IconGroup<"left" | "center" | "right">
          label={strings.panels.align}
          value={horizontal}
          onChange={onHorizontal}
          options={HORIZONTAL_OPTIONS}
        />
        <IconGroup<"top" | "middle" | "bottom">
          label={strings.panels.align}
          value={vertical}
          onChange={onVertical}
          options={VERTICAL_OPTIONS}
        />
      </PropRow>
    </>
  );
}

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
    <>
      {color !== undefined && onColor && (
        <PropRow label="Colour">
          <ColorPicker value={color} onChange={onColor} />
        </PropRow>
      )}
      <PropRow label={strings.panels.strokeWidth}>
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
      </PropRow>
      <PropRow label={strings.panels.lineStyle}>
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
      </PropRow>
      {children}
    </>
  );
}
