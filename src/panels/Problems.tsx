import { useEffect, useState } from "react";
import { Checkmark, Warning as AlertTriangle, Info, ErrorIcon as XCircle } from "../components/icons.tsx";
import { Segmented } from "../components/primitives.tsx";
import { strings } from "../i18n/strings.js";
import { useUiStore } from "../store/uiStore.js";
import { validate, type Problem } from "../validate/validate.js";
import type { DiagramDocument } from "../model/types.js";
import type { InterfaceDatabase } from "../model/interfaceRegistry.js";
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

export function useProblems(doc: DiagramDocument, database: InterfaceDatabase | null) {
  const [problems, setProblems] = useState<Problem[]>([]);
  useEffect(() => {
    const timer = setTimeout(() => {
      const found = validate(doc, database);
      setProblems(found);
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
  const [filter, setFilter] = useState<"all" | "error" | "warning">("all");
  const shown = problems.filter((p) => filter === "all" || p.severity === filter);
  const errors = problems.filter((p) => p.severity === "error").length;
  const warnings = problems.filter((p) => p.severity === "warning").length;

  return (
    <div className="flex flex-col h-full min-h-0">
      <div className="problem-filters">
        <Segmented
          label="Show"
          value={filter}
          onChange={setFilter}
          options={[
            { value: "all", label: `All ${problems.length}` },
            { value: "error", label: `Errors ${errors}` },
            { value: "warning", label: `Warnings ${warnings}` },
          ]}
        />
      </div>
      {shown.length === 0 ? (
        <div className="empty-state">
          <Checkmark size={24} style={{ color: "var(--success)" }} />
          {problems.length === 0 ? "No problems found." : "Nothing in this filter."}
          <span className="subtle" style={{ fontSize: 12 }}>
            Choose which checks run under Checks in the diagram properties.
          </span>
        </div>
      ) : (
        <div className="problem-list" role="list">
          {shown.map((problem) => {
            const Icon = severityIcon[problem.severity];
            return (
              <button
                key={problem.id}
                role="listitem"
                className="problem-item"
                onClick={() => problem.elementId && setSelection([problem.elementId])}
              >
                <Icon size={16} style={{ color: severityColor[problem.severity], flex: "0 0 auto", marginTop: 1 }} />
                <span className="min-w-0">
                  <span className="rule-name">
                    {strings.rules[problem.rule]} <span className="kbd">{problem.rule}</span>
                  </span>
                  <p>{problem.message}</p>
                  {problem.hint && <p>{problem.hint}</p>}
                </span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
