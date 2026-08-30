import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { strings } from "../i18n/strings.js";
import type { EndpointRole } from "../model/types.js";
import {
  KIND_FOR_ROLE,
  searchInterfaces,
  typeString,
  type InterfaceDatabase,
} from "../ui/interfaceRegistry.js";

export interface InterfacePickerProps {
  database: InterfaceDatabase | null;
  role: EndpointRole;
  value: string;
  enabledPackages: string[];
  onPick: (fullType: string) => void;
  onClose: () => void;
}

/**
 * One field, matches only, nothing before the user types. It lives inside the
 * 280px inspector, so the list is width-bounded and flips above the field when
 * it would otherwise run past the bottom of the window.
 */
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
  const wrapper = useRef<HTMLDivElement>(null);
  const [flip, setFlip] = useState(false);
  const kind = KIND_FOR_ROLE[role];

  useEffect(() => inputRef.current?.focus(), []);

  const results = useMemo(
    () =>
      database && query.trim()
        ? searchInterfaces(database, query, kind, enabledPackages, 20)
        : [],
    [database, query, kind, enabledPackages],
  );

  useLayoutEffect(() => {
    const box = wrapper.current?.getBoundingClientRect();
    if (!box) return;
    setFlip(box.bottom + 240 > window.innerHeight);
  }, [results.length]);

  useEffect(() => {
    const onDown = (event: MouseEvent) => {
      if (!wrapper.current?.contains(event.target as Node)) onClose();
    };
    window.addEventListener("mousedown", onDown);
    return () => window.removeEventListener("mousedown", onDown);
  }, [onClose]);

  return (
    <div ref={wrapper} style={{ position: "relative", minWidth: 0 }}>
      <input
        ref={inputRef}
        className="field mono"
        role="combobox"
        aria-expanded={results.length > 0}
        aria-controls="interface-listbox"
        placeholder={strings.panels.searchTypes}
        value={query}
        onChange={(event) => {
          setQuery(event.target.value);
          setActive(0);
        }}
        onKeyDown={(event) => {
          if (event.key === "ArrowDown") {
            event.preventDefault();
            setActive((i) => Math.min(i + 1, results.length - 1));
          } else if (event.key === "ArrowUp") {
            event.preventDefault();
            setActive((i) => Math.max(i - 1, 0));
          } else if (event.key === "Enter" && results[active]) {
            event.preventDefault();
            onPick(typeString(results[active]!));
          } else if (event.key === "Escape") {
            onClose();
          }
        }}
      />

      {results.length > 0 && (
        <ul
          id="interface-listbox"
          role="listbox"
          className="menu"
          style={{
            position: "absolute",
            left: 0,
            right: 0,
            minWidth: 0,
            width: "auto",
            maxHeight: 220,
            overflowY: "auto",
            overflowX: "hidden",
            ...(flip ? { bottom: 36 } : { top: 36 }),
          }}
        >
          {results.map((entry, index) => {
            const full = typeString(entry);
            return (
              <li key={full}>
                <button
                  role="option"
                  aria-selected={index === active}
                  className="menu-item mono"
                  title={full}
                  style={{
                    background: index === active ? "var(--surface-2)" : "transparent",
                    color: full === value ? "var(--accent)" : "var(--text)",
                  }}
                  onMouseEnter={() => setActive(index)}
                  onClick={() => onPick(full)}
                >
                  <span className="insp-value">{entry.name}</span>
                  <span
                    className="insp-value"
                    style={{ marginLeft: "auto", color: "var(--text-muted)", fontSize: 12 }}
                  >
                    {entry.package}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
