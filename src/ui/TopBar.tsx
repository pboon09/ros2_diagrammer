import { useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  Bot,
  ChevronDown,
  FileDown,
  FileText,
  FileUp,
  Home,
  ImageDown,
  Moon,
  FolderTree,
  Redo2,
  Sun,
  Undo2,
} from "lucide-react";
import { strings } from "../i18n/strings.js";
import { saveNow, useDocumentStore } from "../store/documentStore.js";
import { Button, Tooltip } from "./primitives.tsx";
import { useTheme } from "./useTheme.js";

export function TopBar({
  errors,
  warnings,
  onHome,
  onShowProblems,
  onImport,
  onExportJson,
  onExportPng,
  onExportMarkdown,
  onExportWorkspace,
  exportDisabled,
  exportDisabledReason,
}: {
  errors: number;
  warnings: number;
  onHome: () => void;
  onShowProblems: () => void;
  onImport: (file: File) => void;
  onExportJson: () => void;
  onExportPng: () => void;
  onExportMarkdown: () => void;
  onExportWorkspace: () => void;
  /** Nothing on the canvas: the three export actions have nothing to write. */
  exportDisabled: boolean;
  exportDisabledReason: string;
}) {
  const name = useDocumentStore((s) => s.doc.document.name);
  const setDocumentMeta = useDocumentStore((s) => s.setDocumentMeta);
  const saveState = useDocumentStore((s) => s.saveState);
  const restored = useDocumentStore((s) => s.restoredFromBrowser);
  const temporal = useDocumentStore.temporal;
  const { choice, setChoice } = useTheme();

  const [exportOpen, setExportOpen] = useState(false);
  const exportRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!exportOpen) return;
    const onDown = (event: MouseEvent) => {
      if (!exportRef.current?.contains(event.target as Node)) setExportOpen(false);
    };
    window.addEventListener("mousedown", onDown);
    return () => window.removeEventListener("mousedown", onDown);
  }, [exportOpen]);

  const badgeCount = errors + warnings;

  return (
    <header
      className="overlay flex items-center gap-2 px-3"
      style={{
        top: 0,
        left: 0,
        right: 0,
        height: 48,
        background: "var(--surface)",
        borderBottom: "1px solid var(--border)",
        zIndex: 30,
      }}
    >
      <Tooltip label={strings.editor.home} side="bottom">
        <Button variant="icon" aria-label={strings.editor.home} onClick={onHome}>
          <Home size={17} />
        </Button>
      </Tooltip>

      <input
        className="field"
        style={{ width: 240 }}
        aria-label={strings.editor.documentName}
        value={name}
        onChange={(event) => setDocumentMeta({ name: event.target.value })}
      />

      <Tooltip label={strings.editor.undo} shortcut="⌘Z" side="bottom">
        <Button
          variant="icon"
          aria-label={strings.editor.undo}
          onClick={() => temporal.getState().undo()}
        >
          <Undo2 size={16} />
        </Button>
      </Tooltip>
      <Tooltip label={strings.editor.redo} shortcut="⇧⌘Z" side="bottom">
        <Button
          variant="icon"
          aria-label={strings.editor.redo}
          onClick={() => temporal.getState().redo()}
        >
          <Redo2 size={16} />
        </Button>
      </Tooltip>

      <span
        className="truncate"
        style={{ color: "var(--text-muted)", fontSize: 13, whiteSpace: "nowrap" }}
      >
        {saveState === "saving"
          ? strings.editor.saving
          : saveState === "failed"
            ? strings.editor.saveFailed
            : restored
              ? strings.editor.restored
              : strings.editor.saved}
      </span>
      {saveState === "failed" && (
        <Button className="btn-sm" onClick={() => void saveNow()}>
          {strings.editor.retry}
        </Button>
      )}

      <div className="ml-auto flex items-center gap-2">
        {badgeCount > 0 && (
          <Button
            variant="ghost"
            onClick={onShowProblems}
            style={{ color: errors > 0 ? "var(--error)" : "var(--warning)" }}
          >
            <AlertTriangle size={15} />
            {badgeCount}
          </Button>
        )}

        <div ref={exportRef} style={{ position: "relative" }}>
          <Button onClick={() => setExportOpen((open) => !open)}>
            {strings.editor.export}
            <ChevronDown size={14} />
          </Button>
          {exportOpen && (
            <div className="menu" style={{ position: "absolute", right: 0, top: 38 }}>
              <label className="menu-item" style={{ cursor: "pointer" }}>
                <span className="menu-icon">
                  <FileUp size={14} />
                </span>
                {strings.editor.importDiagram}
                <input
                  type="file"
                  accept=".json"
                  className="hidden"
                  onChange={(event) => {
                    const file = event.target.files?.[0];
                    if (file) onImport(file);
                    setExportOpen(false);
                  }}
                />
              </label>
              <button
                className="menu-item"
                disabled={exportDisabled}
                title={exportDisabled ? exportDisabledReason : undefined}
                onClick={() => {
                  onExportJson();
                  setExportOpen(false);
                }}
              >
                <span className="menu-icon">
                  <FileDown size={14} />
                </span>
                {strings.editor.exportJson}
                <span className="menu-shortcut">⌘S</span>
              </button>
              <button
                className="menu-item"
                disabled={exportDisabled}
                title={exportDisabled ? exportDisabledReason : undefined}
                onClick={() => {
                  onExportPng();
                  setExportOpen(false);
                }}
              >
                <span className="menu-icon">
                  <ImageDown size={14} />
                </span>
                {strings.editor.exportImage}
                <span className="menu-shortcut">⌘E</span>
              </button>
              <button
                className="menu-item"
                disabled={exportDisabled}
                title={exportDisabled ? exportDisabledReason : undefined}
                onClick={() => {
                  onExportMarkdown();
                  setExportOpen(false);
                }}
              >
                <span className="menu-icon">
                  <FileText size={14} />
                </span>
                {strings.editor.exportMarkdown}
              </button>
              <button
                className="menu-item"
                disabled={exportDisabled}
                title={exportDisabled ? exportDisabledReason : undefined}
                onClick={() => {
                  onExportWorkspace();
                  setExportOpen(false);
                }}
              >
                <span className="menu-icon">
                  <FolderTree size={14} />
                </span>
                {strings.editor.exportWorkspace}
              </button>
            </div>
          )}
        </div>

        <Tooltip label={strings.editor.theme} side="bottom">
          <Button
            variant="icon"
            aria-label={strings.editor.theme}
            onClick={() => setChoice(choice === "dark" ? "light" : "dark")}
            style={{ transition: "color 200ms cubic-bezier(0.2, 0, 0, 1)" }}
          >
            {choice === "dark" ? <Moon size={16} /> : <Sun size={16} />}
          </Button>
        </Tooltip>
      </div>
    </header>
  );
}
