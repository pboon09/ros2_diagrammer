import { Modal } from "../components/primitives.tsx";
import { mod, modShift } from "./commands.js";

const SHORTCUTS: [string, string][] = [
  ["Select tool", "V / Esc"],
  ["Place node / device / file", "N / D / F"],
  ["Place text / image / frame", "T / I / R"],
  ["Keep a tool armed", "Shift-click its button"],
  ["Rename selection", "F2 or double-click"],
  ["Undo / redo", `${mod("Z")} / ${modShift("Z")}`],
  ["Cut / copy / paste", `${mod("X")} / ${mod("C")} / ${mod("V")}`],
  ["Duplicate", mod("D")],
  ["Select all", mod("A")],
  ["Delete", "Del / Backspace"],
  ["Group / ungroup", `${mod("G")} / ${modShift("G")}`],
  ["Lock / unlock", "L"],
  ["Nudge selection", "Arrow keys (Shift ×10)"],
  ["Pan", "Space + drag, or middle mouse"],
  ["Zoom in / out / actual size", `+ / − / ${mod("0")}`],
  ["Fit diagram / selection", "Shift+1 / Shift+2"],
  ["Left panel / properties panel", "[ / ]"],
  ["Export image / JSON", `${mod("E")} / ${mod("S")}`],
  ["Open diagram", mod("O")],
];

export function ShortcutsDialog({ onClose }: { onClose: () => void }) {
  return (
    <Modal title="Keyboard shortcuts" onClose={onClose}>
      <table className="w-full" style={{ borderCollapse: "collapse" }}>
        <tbody>
          {SHORTCUTS.map(([what, keys]) => (
            <tr key={what} style={{ borderBottom: "1px solid var(--border)" }}>
              <td className="py-1.5 pr-4">{what}</td>
              <td className="py-1.5 mono text-right muted" style={{ fontSize: 12 }}>
                {keys}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </Modal>
  );
}
