import { useEffect, useState } from "react";
import { AlertTriangle, Info, XCircle } from "lucide-react";
import { strings } from "../i18n/strings.js";
import { useUiStore } from "../ui/uiStore.js";
import { validate, type Problem } from "../validate.js";
import type { DiagramDocument } from "../model/types.js";
import type { InterfaceDatabase } from "../ui/interfaceRegistry.js";
import { useDocumentStore } from "../store/documentStore.js";

const severityIcon = {
  error: XCircle,
  warning: AlertTriangle,
  info: Info,
} as const;

const severityColor: Record<Problem["severity"], string> = {
  error: "var(--error)",
  warning: "var(--warning)",
  info: "var(--text-muted)",
};

/** Debounced 300 ms so it never blocks typing. */
export function useProblems(doc: DiagramDocument, database: InterfaceDatabase | null) {
  const [problems, setProblems] = useState<Problem[]>([]);
  useEffect(() => {
    const timer = setTimeout(() => {
      const found = validate(doc, database);
      setProblems(found);
      // The rows the canvas and inspector underline come straight from here,
      // so an indicator can never disagree with the Problems list.
      const ids = new Set<string>();
      const reasons: Record<string, string> = {};
      for (const problem of found) {
        for (const endpointId of problem.endpointIds ?? []) {
          ids.add(endpointId);
          reasons[endpointId] = problem.message;
        }
      }
      useUiStore.getState().setConflicts(ids, reasons);
    }, 300);
    return () => clearTimeout(timer);
  }, [doc, database]);
  return problems;
}

export function Problems({ problems }: { problems: Problem[] }) {
  const setSelection = useDocumentStore((s) => s.setSelection);
  const updateSettings = useDocumentStore((s) => s.updateSettings);
  const enabled = useDocumentStore((s) => s.doc.settings.validationsEnabled);
  const rules = ["V07", "V08", "V09", "V12", "V17"] as const;

  return (
    <div className="flex flex-col h-full text-[13px]">
      <div className="flex flex-wrap gap-1 mb-2">
        {rules.map((rule) => (
          <button
            key={rule}
            className="btn py-0 text-[13px]"
            style={{ opacity: enabled[rule] === false ? 0.45 : 1 }}
            onClick={() =>
              updateSettings({
                validationsEnabled: { ...enabled, [rule]: enabled[rule] === false },
              })
            }
          >
            {strings.rules[rule]}
          </button>
        ))}
      </div>
      <ul className="overflow-auto">
        {problems.map((problem) => (
          <li
            key={problem.id}
            className="py-1.5 border-b"
            style={{ borderColor: "var(--border)" }}
          >
            <button
              className="text-left w-full"
              onClick={() => problem.elementId && setSelection([problem.elementId])}
            >
              {(() => {
                const Icon = severityIcon[problem.severity];
                return (
                  <Icon
                    size={14}
                    style={{
                      color: severityColor[problem.severity],
                      display: "inline",
                      verticalAlign: "-2px",
                      marginRight: 6,
                    }}
                  />
                );
              })()}
              <span
                className="rule-name"
                style={{ color: severityColor[problem.severity] }}
              >
                {strings.rules[problem.rule]}
              </span>
              <div>{problem.message}</div>
              {problem.hint && (
                <div style={{ color: "var(--text-muted)", marginTop: 2 }}>
                  {problem.hint}
                </div>
              )}
            </button>
          </li>
        ))}
        {problems.length === 0 && (
          <li style={{ color: "var(--text-muted)" }}>No problems.</li>
        )}
      </ul>
    </div>
  );
}
