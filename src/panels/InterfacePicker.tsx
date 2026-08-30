import { useEffect, useMemo, useRef, useState } from "react";
import { strings } from "../i18n/strings.js";
import type { EndpointRole } from "../model/types.js";
import {
  KIND_FOR_ROLE,
  searchInterfaces,
  typeString,
  type InterfaceDatabase,
  type InterfaceEntry,
} from "../ui/interfaceRegistry.js";

export interface InterfacePickerProps {
  database: InterfaceDatabase | null;
  role: EndpointRole;
  value: string;
  enabledPackages: string[];
  onPick: (fullType: string) => void;
  onClose: () => void;
}

/** Combobox filtered by the section it was opened from: a publisher only sees msg. */
export function InterfacePicker({
  database,
  role,
  value,
  enabledPackages,
  onPick,
  onClose,
}: InterfacePickerProps) {
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const kind = KIND_FOR_ROLE[role];

  useEffect(() => inputRef.current?.focus(), []);

  const results = useMemo(
    () =>
      database ? searchInterfaces(database, query, kind, enabledPackages) : [],
    [database, query, kind, enabledPackages],
  );

  const grouped = useMemo(() => {
    const map = new Map<string, InterfaceEntry[]>();
    for (const entry of results) {
      const bucket = map.get(entry.package);
      if (bucket) bucket.push(entry);
      else map.set(entry.package, [entry]);
    }
    return [...map.entries()];
  }, [results]);

  const flat = grouped.flatMap(([, entries]) => entries);
  const selected = flat[Math.min(active, Math.max(0, flat.length - 1))];

  return (
    <div className="panel border rounded-[10px] p-2 w-[520px]" role="dialog" aria-label="Choose an interface">
      <input
        ref={inputRef}
        className="field mono"
        role="combobox"
        aria-expanded="true"
        aria-controls="interface-listbox"
        placeholder={`Search ${kind} types`}
        value={query}
        onChange={(event) => {
          setQuery(event.target.value);
          setActive(0);
        }}
        onKeyDown={(event) => {
          if (event.key === "ArrowDown") {
            event.preventDefault();
            setActive((i) => Math.min(i + 1, flat.length - 1));
          } else if (event.key === "ArrowUp") {
            event.preventDefault();
            setActive((i) => Math.max(i - 1, 0));
          } else if (event.key === "Enter" && selected) {
            event.preventDefault();
            onPick(typeString(selected));
          } else if (event.key === "Escape") {
            onClose();
          }
        }}
      />

      <div className="flex gap-2 mt-2" style={{ height: 280 }}>
        <ul
          id="interface-listbox"
          role="listbox"
          className="overflow-auto flex-1 text-[12px]"
        >
          {grouped.map(([packageName, entries]) => (
            <li key={packageName}>
              <div
                className="mono text-[10px] uppercase tracking-wide px-1 py-1 sticky top-0"
                style={{ background: "var(--surface)", color: "var(--text-muted)" }}
              >
                {packageName}
              </div>
              <ul>
                {entries.map((entry) => {
                  const index = flat.indexOf(entry);
                  const isActive = index === active;
                  const full = typeString(entry);
                  return (
                    <li key={full}>
                      <button
                        role="option"
                        aria-selected={isActive}
                        className="mono w-full text-left px-2 py-0.5 rounded"
                        style={{
                          background: isActive ? "var(--surface-2)" : "transparent",
                          color: full === value ? "var(--accent)" : "var(--text)",
                        }}
                        onMouseEnter={() => setActive(index)}
                        onClick={() => onPick(full)}
                      >
                        {entry.name}
                        {entry.local && (
                          <span
                            className="ml-2 text-[9px] uppercase px-1 rounded"
                            style={{ background: "var(--accent)", color: "#fff" }}
                          >
                            {strings.panels.localBadge}
                          </span>
                        )}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </li>
          ))}
          {flat.length === 0 && (
            <li className="text-[12px] p-2" style={{ color: "var(--text-muted)" }}>
              No {kind} type matches.
            </li>
          )}
        </ul>

        <pre
          className="mono inset overflow-auto flex-1 text-[11px] p-2 rounded"
          style={{ whiteSpace: "pre-wrap" }}
        >
          {selected ? selected.definition : ""}
        </pre>
      </div>

      <div className="flex justify-between items-center mt-2">
        <span className="mono text-[11px]" style={{ color: "var(--text-muted)" }}>
          {selected ? typeString(selected) : ""}
        </span>
        <div className="flex gap-2">
          <button className="btn" onClick={onClose}>
            Cancel
          </button>
          <button
            className="btn btn-primary"
            disabled={!selected}
            onClick={() => selected && onPick(typeString(selected))}
          >
            Use type
          </button>
        </div>
      </div>
    </div>
  );
}
