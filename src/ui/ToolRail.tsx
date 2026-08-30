import { Box, Cpu, FileText, Image, MousePointer2, Square, Type } from "lucide-react";
import type { ComponentType } from "react";
import { strings } from "../i18n/strings.js";
import { Button, Tooltip } from "./primitives.tsx";
import { useUiStore, type Tool } from "./uiStore.js";

const TOOLS: { tool: Tool; icon: ComponentType<{ size?: number }>; shortcut: string }[] = [
  { tool: "node", icon: Box, shortcut: "N" },
  { tool: "device", icon: Cpu, shortcut: "D" },
  { tool: "file", icon: FileText, shortcut: "F" },
  { tool: "text", icon: Type, shortcut: "T" },
  { tool: "image", icon: Image, shortcut: "I" },
  { tool: "frame", icon: Square, shortcut: "R" },
];

export function ToolRail() {
  const armedTool = useUiStore((s) => s.armedTool);
  const arm = useUiStore((s) => s.arm);

  return (
    <nav
      className="overlay tool-rail"
      style={{ top: 48, left: 0, bottom: 32 }}
      aria-label={strings.editor.tools}
    >
      <Tooltip label={strings.editor.select} shortcut="Esc">
        <Button
          variant="icon"
          active={armedTool === null}
          aria-label={strings.editor.select}
          onClick={() => arm(null)}
        >
          <MousePointer2 size={17} />
        </Button>
      </Tooltip>
      <div style={{ height: 1, width: 28, background: "var(--border)", margin: "4px 0" }} />
      {TOOLS.map(({ tool, icon: Icon, shortcut }) => (
        <Tooltip key={tool} label={strings.add[tool]} shortcut={shortcut}>
          <Button
            variant="icon"
            active={armedTool === tool}
            aria-label={strings.add[tool]}
            // Shift keeps the tool armed for repeated placement, as draw.io does.
            onClick={(event) => arm(armedTool === tool ? null : tool, event.shiftKey)}
          >
            <Icon size={17} />
          </Button>
        </Tooltip>
      ))}
    </nav>
  );
}
