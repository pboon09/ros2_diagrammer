import type { ReactNode } from "react";
import { useViewport } from "@xyflow/react";
import { DropdownMenu as D } from "radix-ui";
import { strings } from "../i18n/strings.js";
import { mod, modShift, type Commands } from "./commands.js";
import {
  AlignHCenters,
  AlignLeftEdges,
  AlignTopEdges,
  AlignVCenters,
  AutoArrows,
  ChevronDown,
  Cursor,
  Device,
  DistributeH,
  DistributeV,
  Download,
  FileJson,
  FileText,
  FitView,
  Frame,
  Highlight,
  Image,
  ImageExport,
  Markdown,
  Moon,
  Redo,
  RosNode,
  Subtract,
  Add,
  PackageIcon,
  Sun,
  TextTool,
  Undo,
  Workspace,
} from "../components/icons.tsx";
import { Tooltip } from "../components/primitives.tsx";
import { useUiStore, type Tool } from "../store/uiStore.js";
import { useTheme } from "../store/useTheme.js";

const TOOLS: { tool: Tool; icon: ReactNode; key: string; label: string; wide?: boolean }[] = [
  { tool: "node", icon: <RosNode size={18} />, key: "N", label: strings.add.node, wide: true },
  { tool: "device", icon: <Device size={18} />, key: "D", label: strings.add.device, wide: true },
  { tool: "file", icon: <FileText size={18} />, key: "F", label: strings.add.file, wide: true },
  { tool: "text", icon: <TextTool size={18} />, key: "T", label: strings.add.text },
  { tool: "image", icon: <Image size={18} />, key: "I", label: strings.add.image },
  { tool: "frame", icon: <Frame size={18} />, key: "R", label: strings.add.frame },
];

function TbButton({
  label,
  shortcut,
  active,
  disabled,
  className = "",
  onClick,
  children,
  pressed,
}: {
  label: string;
  shortcut?: string;
  active?: boolean;
  disabled?: boolean;
  className?: string;
  pressed?: boolean;
  onClick: (event: React.MouseEvent) => void;
  children: ReactNode;
}) {
  return (
    <Tooltip label={label} shortcut={shortcut}>
      <button
        type="button"
        className={`tb-btn${active ? " is-active" : ""} ${className}`.trim()}
        aria-label={label}
        aria-pressed={pressed}
        disabled={disabled}
        onClick={onClick}
      >
        {children}
      </button>
    </Tooltip>
  );
}

export function Toolbar({
  commands: c,
  exportDisabled,
  onExportImage,
  onExportJson,
  onExportMarkdown,
  onExportWorkspace,
}: {
  commands: Commands;
  exportDisabled: boolean;
  onExportImage: () => void;
  onExportJson: () => void;
  onExportMarkdown: () => void;
  onExportWorkspace: () => void;
}) {
  const armedTool = useUiStore((s) => s.armedTool);
  const arm = useUiStore((s) => s.arm);
  const autoEdges = useUiStore((s) => s.autoEdgesEnabled);
  const toggleAutoEdges = useUiStore((s) => s.toggleAutoEdges);
  const highlight = useUiStore((s) => s.highlightEnabled);
  const toggleHighlight = useUiStore((s) => s.toggleHighlight);
  const { zoom } = useViewport();
  const { resolved, cycle } = useTheme();

  return (
    <div className="toolbar" role="toolbar" aria-label={strings.editor.tools}>
      <div className="tb-group">
        <TbButton label={strings.editor.undo} shortcut={mod("Z")} disabled={!c.canUndo} onClick={c.undo}>
          <Undo size={18} />
        </TbButton>
        <TbButton label={strings.editor.redo} shortcut={modShift("Z")} disabled={!c.canRedo} onClick={c.redo}>
          <Redo size={18} />
        </TbButton>
      </div>
      <span className="tb-sep" />

      <div className="tb-group" role="radiogroup" aria-label="Tools">
        <TbButton label={strings.editor.select} shortcut="V / Esc" active={armedTool === null} onClick={() => arm(null)}>
          <Cursor size={18} />
        </TbButton>
        {TOOLS.map(({ tool, icon, key, label, wide }) => (
          <TbButton
            key={tool}
            label={`${label} — click the canvas to place, Shift-click to keep the tool`}
            shortcut={key}
            active={armedTool === tool}
            onClick={(event) => arm(armedTool === tool ? null : tool, event.shiftKey)}
          >
            {icon}
            {wide && <span className="tb-label">{label}</span>}
          </TbButton>
        ))}
        <TbButton label="Add package" onClick={c.addPackage}>
          <PackageIcon size={18} />
          <span className="tb-label">Package</span>
        </TbButton>
      </div>

      {c.multiSelection && (
        <>
          <span className="tb-sep" />
          <div className="tb-group" aria-label={strings.editor.align}>
            <TbButton label={strings.editor.alignLeft} onClick={() => c.align("left")}>
              <AlignLeftEdges size={18} />
            </TbButton>
            <TbButton label={strings.editor.alignCentre} onClick={() => c.align("center")}>
              <AlignHCenters size={18} />
            </TbButton>
            <TbButton label={strings.editor.alignTop} onClick={() => c.align("top")}>
              <AlignTopEdges size={18} />
            </TbButton>
            <TbButton label={strings.editor.alignMiddle} onClick={() => c.align("middle")}>
              <AlignVCenters size={18} />
            </TbButton>
            <TbButton label={strings.editor.distributeH} disabled={c.selection.length < 3} onClick={() => c.distribute("horizontal")}>
              <DistributeH size={18} />
            </TbButton>
            <TbButton label={strings.editor.distributeV} disabled={c.selection.length < 3} onClick={() => c.distribute("vertical")}>
              <DistributeV size={18} />
            </TbButton>
          </div>
        </>
      )}

      <span className="tb-spacer" />

      <div className="tb-group">
        <TbButton
          label="Automatic arrows: draw an arrow between nodes that share a topic, service or action"
          pressed={autoEdges}
          onClick={toggleAutoEdges}
        >
          <AutoArrows size={18} />
          <span className="tb-label">Auto arrows</span>
        </TbButton>
        <TbButton
          label="Highlight data flow: clicking a topic row lights up everything on it"
          pressed={highlight}
          onClick={toggleHighlight}
        >
          <Highlight size={18} />
          <span className="tb-label">Highlight</span>
        </TbButton>
      </div>
      <span className="tb-sep" />

      <div className="tb-group">
        <TbButton label={strings.editor.zoomOut} shortcut="−" onClick={c.zoomOut}>
          <Subtract size={18} />
        </TbButton>
        <TbButton label="Actual size" shortcut={mod("0")} className="tb-zoom" onClick={c.zoomReset}>
          {Math.round(zoom * 100)}%
        </TbButton>
        <TbButton label={strings.editor.zoomIn} shortcut="+" onClick={c.zoomIn}>
          <Add size={18} />
        </TbButton>
        <TbButton label={strings.editor.fitView} shortcut="⇧1" onClick={c.fit}>
          <FitView size={18} />
        </TbButton>
      </div>
      <span className="tb-sep" />

      <div className="tb-group">
        <TbButton label="Switch light / dark" onClick={cycle}>
          {resolved === "dark" ? <Moon size={18} /> : <Sun size={18} />}
        </TbButton>
        <D.Root>
          <D.Trigger asChild>
            <button type="button" className="btn btn-primary" data-tour="export" disabled={exportDisabled}>
              <Download size={18} />
              {strings.editor.export}
              <ChevronDown size={18} />
            </button>
          </D.Trigger>
          <D.Portal>
            <D.Content className="menu" align="end" sideOffset={6}>
              <D.Item className="menu-item" onSelect={onExportImage}>
                <span className="menu-icon"><ImageExport /></span>
                {strings.editor.exportImage}
                <span className="menu-shortcut">{mod("E")}</span>
              </D.Item>
              <D.Item className="menu-item" onSelect={onExportJson}>
                <span className="menu-icon"><FileJson /></span>
                {strings.editor.exportJson}
                <span className="menu-shortcut">{mod("S")}</span>
              </D.Item>
              <D.Item className="menu-item" onSelect={onExportMarkdown}>
                <span className="menu-icon"><Markdown /></span>
                {strings.editor.exportMarkdown}
              </D.Item>
              <D.Separator className="menu-sep" />
              <D.Item className="menu-item" onSelect={onExportWorkspace}>
                <span className="menu-icon"><Workspace /></span>
                {strings.editor.exportWorkspace}
              </D.Item>
            </D.Content>
          </D.Portal>
        </D.Root>
      </div>
    </div>
  );
}
