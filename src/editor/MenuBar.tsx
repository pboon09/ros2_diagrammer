import { useRef, type ReactNode } from "react";
import { useShallow } from "zustand/react/shallow";
import { DropdownMenu as D, Menubar as M } from "radix-ui";
import { startWalkthrough } from "./walkthrough.js";
import { strings } from "../i18n/strings.js";
import { keepThisVersion, loadStoredVersion, saveNow, useDocumentStore } from "../store/documentStore.js";
import { mod, modShift, type Commands } from "./commands.js";
import {
  Home,
  AlignBottomEdges,
  AlignHCenters,
  AlignLeftEdges,
  AlignRightEdges,
  AlignTopEdges,
  AlignVCenters,
  BringToFront,
  Checkmark,
  ChevronRight,
  Copy,
  Cut,
  Device,
  DistributeH,
  DistributeV,
  DocumentAdd,
  DocumentImport,
  Duplicate,
  Edit,
  FileJson,
  FileText,
  FitView,
  Frame,
  Github,
  Group,
  Help,
  Image,
  ImageExport,
  Keyboard,
  Layers,
  Lock,
  Markdown,
  PackageIcon,
  Paste,
  Redo,
  RosNode,
  SelectAll,
  SendToBack,
  TextTool,
  Trash,
  Undo,
  Ungroup,
  Workspace,
  ZoomIn,
  ZoomOut,
  Time,
} from "../components/icons.tsx";
import { useUiStore } from "../store/uiStore.js";
import { useTheme } from "../store/useTheme.js";
import type { SaveState } from "../store/document/types.js";

interface MenuBarProps {
  commands: Commands;
  exportDisabled: boolean;
  onHome: () => void;
  onNewDocument: () => void;
  onImportDiagram: (file: File) => void;
  onImportInterfaces: () => void;
  onExportImage: () => void;
  onExportJson: () => void;
  onExportMarkdown: () => void;
  onExportWorkspace: () => void;
  onShortcuts: () => void;
  onAbout: () => void;
  onVersions: () => void;
  onDeleteEverything: () => void;
}

function Item({
  icon,
  label,
  shortcut,
  disabled,
  danger,
  onSelect,
}: {
  icon?: ReactNode;
  label: string;
  shortcut?: string;
  disabled?: boolean;
  danger?: boolean;
  onSelect: () => void;
}) {
  return (
    <M.Item
      className={`menu-item${danger ? " is-danger" : ""}`}
      disabled={disabled}
      onSelect={onSelect}
    >
      <span className="menu-icon">{icon}</span>
      {label}
      {shortcut && <span className="menu-shortcut">{shortcut}</span>}
    </M.Item>
  );
}

function Check({
  label,
  checked,
  shortcut,
  onChange,
}: {
  label: string;
  checked: boolean;
  shortcut?: string;
  onChange: (next: boolean) => void;
}) {
  return (
    <M.CheckboxItem
      className="menu-item"
      checked={checked}
      onCheckedChange={(next) => onChange(next === true)}
      onSelect={(event) => event.preventDefault()}
    >
      <span className="menu-icon">
        <M.ItemIndicator>
          <Checkmark size={16} />
        </M.ItemIndicator>
      </span>
      {label}
      {shortcut && <span className="menu-shortcut">{shortcut}</span>}
    </M.CheckboxItem>
  );
}

function Menu({ label, children }: { label: string; children: ReactNode }) {
  return (
    <M.Menu>
      <M.Trigger className="menubar-trigger">{label}</M.Trigger>
      <M.Portal>
        <M.Content className="menu" align="start" sideOffset={2} loop>
          {children}
        </M.Content>
      </M.Portal>
    </M.Menu>
  );
}

const Sep = () => <M.Separator className="menu-sep" />;

function SaveMenu({
  saveState,
  saveError,
  saveLabel,
  trouble,
  exportDisabled,
  onExportJson,
  onOpenBackup,
  onVersions,
  onNewDocument,
  onDeleteEverything,
}: {
  saveState: SaveState;
  saveError: string | null;
  saveLabel: string;
  trouble: boolean;
  exportDisabled: boolean;
  onExportJson: () => void;
  onOpenBackup: () => void;
  onVersions: () => void;
  onNewDocument: () => void;
  onDeleteEverything: () => void;
}) {
  return (
    <D.Root>
      <D.Trigger asChild>
        <button
          type="button"
          data-tour="save"
          className={`save-state${saveState === "saving" ? " is-saving" : trouble ? " is-failed" : ""}`}
          title="Where is my work saved?"
        >
          {saveLabel}
        </button>
      </D.Trigger>
      <D.Portal>
        <D.Content className="menu save-menu" align="end" sideOffset={6}>
          {trouble && saveError && (
            <>
              <div className="save-menu-text is-alert">
                <strong>{saveLabel}</strong>
                <p>{saveError}</p>
              </div>
              {saveState === "conflict" && (
                <>
                  <D.Item className="menu-item" onSelect={() => void loadStoredVersion()}>
                    Use the other tab's version
                  </D.Item>
                  <D.Item className="menu-item" onSelect={() => void keepThisVersion()}>
                    Keep this tab's version
                  </D.Item>
                </>
              )}
              <D.Separator className="menu-sep" />
            </>
          )}
          <div className="save-menu-text">
            <strong>Saved in this browser</strong>
            <p>
              Every change saves automatically on this computer, in this browser. Reloading or closing the tab keeps
              it.
            </p>
            <p>
              It is lost if you clear site data, use private browsing, or switch browser or computer. Download a
              .json copy to keep a backup or move your work.
            </p>
          </div>
          <D.Separator className="menu-sep" />
          <D.Item className="menu-item" disabled={exportDisabled} onSelect={onExportJson}>
            <span className="menu-icon">
              <FileJson />
            </span>
            Download .json backup
            <span className="menu-shortcut">{mod("S")}</span>
          </D.Item>
          <D.Item className="menu-item" onSelect={onOpenBackup}>
            <span className="menu-icon">
              <DocumentImport />
            </span>
            Open a .json backup…
          </D.Item>
          <D.Item className="menu-item" onSelect={onVersions}>
            <span className="menu-icon">
              <Time />
            </span>
            Earlier versions…
          </D.Item>
          <D.Separator className="menu-sep" />
          <D.Item className="menu-item is-danger" onSelect={onNewDocument}>
            <span className="menu-icon">
              <DocumentAdd />
            </span>
            Clear and start a new diagram…
          </D.Item>
          <D.Item className="menu-item is-danger" onSelect={onDeleteEverything}>
            <span className="menu-icon">
              <Trash />
            </span>
            Delete everything in this browser…
          </D.Item>
        </D.Content>
      </D.Portal>
    </D.Root>
  );
}

export function MenuBar(props: MenuBarProps) {
  const { commands: c } = props;
  const fileInput = useRef<HTMLInputElement>(null);
  const settings = useDocumentStore((s) => s.doc.settings);
  const updateSettings = useDocumentStore((s) => s.updateSettings);
  const name = useDocumentStore((s) => s.doc.document.name);
  const setDocumentMeta = useDocumentStore((s) => s.setDocumentMeta);
  const saveState = useDocumentStore((s) => s.saveState);
  const saveError = useDocumentStore((s) => s.saveError);
  const trouble = saveState === "failed" || saveState === "conflict" || saveState === "recovered";
  const restored = useDocumentStore((s) => s.restoredFromBrowser);
  const ui = useUiStore(
    useShallow((s) => ({
      autoEdgesEnabled: s.autoEdgesEnabled,
      drawerOpen: s.drawerOpen,
      highlightEnabled: s.highlightEnabled,
      inspectorPinned: s.inspectorPinned,
      showMinimap: s.showMinimap,
      toggleAutoEdges: s.toggleAutoEdges,
      toggleHighlight: s.toggleHighlight,
      toggleMinimap: s.toggleMinimap,
    })),
  );
  const { choice, setChoice } = useTheme();

  const saveLabel =
    saveState === "saving"
      ? strings.editor.saving
      : saveState === "failed"
        ? "Not saving"
        : saveState === "conflict"
          ? "Changed in another tab"
          : saveState === "recovered"
            ? "Check your last save"
            : restored
              ? "Restored · saved in this browser"
              : "Saved in this browser";

  return (
    <header className="menubar">
      <button className="app-mark" onClick={props.onHome} aria-label={strings.editor.home} title={strings.editor.home}>
        <Home size={18} />
      </button>

      <M.Root className="menubar-root">
        <Menu label="File">
          <Item icon={<DocumentAdd />} label="New diagram" onSelect={props.onNewDocument} />
          <Item
            icon={<DocumentImport />}
            label={`${strings.editor.importDiagram}…`}
            shortcut={mod("O")}
            onSelect={() => fileInput.current?.click()}
          />
          <Item icon={<Layers />} label="Import interfaces…" onSelect={props.onImportInterfaces} />
          <Sep />
          <Item
            icon={<ImageExport />}
            label={`${strings.editor.exportImage}…`}
            shortcut={mod("E")}
            disabled={props.exportDisabled}
            onSelect={props.onExportImage}
          />
          <Item
            icon={<FileJson />}
            label={`${strings.editor.exportJson}…`}
            shortcut={mod("S")}
            disabled={props.exportDisabled}
            onSelect={props.onExportJson}
          />
          <Item
            icon={<Markdown />}
            label={strings.editor.exportMarkdown}
            disabled={props.exportDisabled}
            onSelect={props.onExportMarkdown}
          />
          <Item
            icon={<Workspace />}
            label={`${strings.editor.exportWorkspace}…`}
            disabled={props.exportDisabled}
            onSelect={props.onExportWorkspace}
          />
          <Sep />
          <Item icon={<Home />} label="Back to start page" onSelect={props.onHome} />
        </Menu>

        <Menu label="Edit">
          <Item icon={<Undo />} label={strings.editor.undo} shortcut={mod("Z")} disabled={!c.canUndo} onSelect={c.undo} />
          <Item icon={<Redo />} label={strings.editor.redo} shortcut={modShift("Z")} disabled={!c.canRedo} onSelect={c.redo} />
          <Sep />
          <Item icon={<Cut />} label={strings.editor.cut} shortcut={mod("X")} disabled={!c.hasSelection} onSelect={() => c.cut()} />
          <Item icon={<Copy />} label={strings.editor.copy} shortcut={mod("C")} disabled={!c.hasSelection} onSelect={() => c.copy()} />
          <Item icon={<Paste />} label={strings.editor.paste} shortcut={mod("V")} disabled={!c.canPaste()} onSelect={() => c.paste(c.centre())} />
          <Item icon={<Duplicate />} label={strings.editor.duplicate} shortcut={mod("D")} disabled={!c.hasSelection} onSelect={() => c.duplicate()} />
          <Item icon={<Trash />} label={strings.editor.delete} shortcut="Del" disabled={!c.hasSelection} danger onSelect={c.remove} />
          <Sep />
          <Item icon={<SelectAll />} label={strings.editor.selectAll} shortcut={mod("A")} onSelect={c.selectAll} />
          <Item icon={<Edit />} label={strings.editor.rename} shortcut="F2" disabled={c.selection.length !== 1} onSelect={c.rename} />
          <Item icon={<Lock />} label={`${strings.editor.lock} / ${strings.editor.unlock}`} shortcut="L" disabled={!c.hasSelection} onSelect={() => c.toggleLock()} />
        </Menu>

        <Menu label="View">
          <Check label="Left panel" shortcut="[" checked={ui.drawerOpen} onChange={() => c.toggleLeftPanel()} />
          <Check label="Properties panel" shortcut="]" checked={ui.inspectorPinned} onChange={() => c.toggleRightPanel()} />
          <Check label={strings.editor.minimap} checked={ui.showMinimap} onChange={() => ui.toggleMinimap()} />
          <Sep />
          <Item icon={<ZoomIn />} label={strings.editor.zoomIn} shortcut="+" onSelect={c.zoomIn} />
          <Item icon={<ZoomOut />} label={strings.editor.zoomOut} shortcut="−" onSelect={c.zoomOut} />
          <Item label="Actual size" shortcut={mod("0")} onSelect={c.zoomReset} />
          <Item icon={<FitView />} label={strings.editor.fitView} shortcut="⇧1" onSelect={c.fit} />
          <Item label="Zoom to selection" shortcut="⇧2" disabled={!c.hasSelection} onSelect={c.fitSelection} />
          <Sep />
          <M.Label className="menu-label">ROS graph</M.Label>
          <Check label="Automatic arrows" checked={ui.autoEdgesEnabled} onChange={() => ui.toggleAutoEdges()} />
          <Check label="Highlight data flow on click" checked={ui.highlightEnabled} onChange={() => ui.toggleHighlight()} />
          <Check
            label="Show resolved names"
            checked={settings.topicNameDisplay === "resolved"}
            onChange={(on) => updateSettings({ topicNameDisplay: on ? "resolved" : "relative" })}
          />
          <Check
            label="Show interface package"
            checked={settings.showInterfacePackagePrefix}
            onChange={(on) => updateSettings({ showInterfacePackagePrefix: on })}
          />
          <Check label="Snap to grid" checked={settings.snapToGrid} onChange={(on) => updateSettings({ snapToGrid: on })} />
          <Sep />
          <M.Sub>
            <M.SubTrigger className="menu-item">
              <span className="menu-icon" />
              Theme
              <ChevronRight size={16} className="menu-chevron" />
            </M.SubTrigger>
            <M.Portal>
              <M.SubContent className="menu" sideOffset={2} alignOffset={-5}>
                <M.RadioGroup value={choice} onValueChange={(v) => setChoice(v as typeof choice)}>
                  {(["light", "dark", "system"] as const).map((value) => (
                    <M.RadioItem key={value} value={value} className="menu-item">
                      <span className="menu-icon">
                        <M.ItemIndicator>
                          <Checkmark size={16} />
                        </M.ItemIndicator>
                      </span>
                      {value[0]!.toUpperCase() + value.slice(1)}
                    </M.RadioItem>
                  ))}
                </M.RadioGroup>
              </M.SubContent>
            </M.Portal>
          </M.Sub>
        </Menu>

        <Menu label="Insert">
          <Item icon={<RosNode />} label={strings.add.node} shortcut="N" onSelect={() => c.arm("node")} />
          <Item icon={<PackageIcon />} label="Package" onSelect={c.addPackage} />
          <Sep />
          <Item icon={<Device />} label={strings.add.device} shortcut="D" onSelect={() => c.arm("device")} />
          <Item icon={<FileText />} label={strings.add.file} shortcut="F" onSelect={() => c.arm("file")} />
          <Sep />
          <Item icon={<TextTool />} label={strings.add.text} shortcut="T" onSelect={() => c.arm("text")} />
          <Item icon={<Image />} label={strings.add.image} shortcut="I" onSelect={() => c.arm("image")} />
          <Item icon={<Frame />} label={strings.add.frame} shortcut="R" onSelect={() => c.arm("frame")} />
        </Menu>

        <Menu label="Arrange">
          <Item icon={<AlignLeftEdges />} label={strings.editor.alignLeft} disabled={!c.multiSelection} onSelect={() => c.align("left")} />
          <Item icon={<AlignHCenters />} label={strings.editor.alignCentre} disabled={!c.multiSelection} onSelect={() => c.align("center")} />
          <Item icon={<AlignRightEdges />} label={strings.editor.alignRight} disabled={!c.multiSelection} onSelect={() => c.align("right")} />
          <Item icon={<AlignTopEdges />} label={strings.editor.alignTop} disabled={!c.multiSelection} onSelect={() => c.align("top")} />
          <Item icon={<AlignVCenters />} label={strings.editor.alignMiddle} disabled={!c.multiSelection} onSelect={() => c.align("middle")} />
          <Item icon={<AlignBottomEdges />} label={strings.editor.alignBottom} disabled={!c.multiSelection} onSelect={() => c.align("bottom")} />
          <Sep />
          <Item icon={<DistributeH />} label={strings.editor.distributeH} disabled={c.selection.length < 3} onSelect={() => c.distribute("horizontal")} />
          <Item icon={<DistributeV />} label={strings.editor.distributeV} disabled={c.selection.length < 3} onSelect={() => c.distribute("vertical")} />
          <Sep />
          <Item icon={<Group />} label={strings.editor.group} shortcut={mod("G")} disabled={!c.multiSelection} onSelect={() => c.group()} />
          <Item icon={<Ungroup />} label={strings.editor.ungroup} shortcut={modShift("G")} disabled={!c.hasSelection} onSelect={() => c.ungroup()} />
          <Item icon={<PackageIcon />} label={strings.editor.newPackageFromSelection} disabled={!c.hasSelection} onSelect={c.newPackageFromSelection} />
          <Sep />
          <Item icon={<BringToFront />} label={strings.editor.bringToFront} disabled={!c.hasSelection} onSelect={c.bringToFront} />
          <Item icon={<SendToBack />} label={strings.editor.sendToBack} disabled={!c.hasSelection} onSelect={c.sendToBack} />
        </Menu>

        <Menu label="Help">
          <Item icon={<Help />} label="Show the tour again" onSelect={startWalkthrough} />
          <Item icon={<Keyboard />} label="Keyboard shortcuts" shortcut="?" onSelect={props.onShortcuts} />
          <Item
            icon={<Github />}
            label="Source code and issues"
            onSelect={() => window.open("https://github.com/pboon09/ros2_diagrammer", "_blank", "noopener")}
          />
          <Sep />
          <Item icon={<Help />} label="About ROS2 Diagrammer" onSelect={props.onAbout} />
        </Menu>
      </M.Root>

      <input
        ref={fileInput}
        type="file"
        accept=".json,application/json"
        className="hidden"
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (file) props.onImportDiagram(file);
          event.target.value = "";
        }}
      />

      <div className="menubar-doc">
        <SaveMenu
          saveState={saveState}
          saveError={saveError}
          saveLabel={saveLabel}
          trouble={trouble}
          exportDisabled={props.exportDisabled}
          onExportJson={props.onExportJson}
          onOpenBackup={() => fileInput.current?.click()}
          onVersions={props.onVersions}
          onNewDocument={props.onNewDocument}
          onDeleteEverything={props.onDeleteEverything}
        />
        {saveState === "failed" && (
          <button className="btn btn-sm" onClick={() => void saveNow()}>
            {strings.editor.retry}
          </button>
        )}
        <input
          className="field doc-name"
          aria-label={strings.editor.documentName}
          value={name}
          spellCheck={false}
          onChange={(event) => setDocumentMeta({ name: event.target.value })}
          onKeyDown={(event) => {
            if (event.key === "Enter" || event.key === "Escape") event.currentTarget.blur();
          }}
        />
      </div>
    </header>
  );
}
