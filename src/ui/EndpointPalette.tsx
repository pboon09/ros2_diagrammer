import { useEffect, useMemo, useRef, useState } from "react";
import { useVirtualizer } from "@tanstack/react-virtual";
import { strings } from "../i18n/strings.js";
import type { EndpointRole } from "../model/types.js";
import { useDocumentStore } from "../store/documentStore.js";
import {
  KIND_FOR_ROLE,
  searchInterfaces,
  typeString,
  type InterfaceDatabase,
} from "./interfaceRegistry.js";
import { useUiStore } from "./uiStore.js";

/**
 * Centred command palette. It filters to the kind the role implies, so adding an
 * endpoint never requires opening the left drawer.
 */
export function EndpointPalette({
  database,
  endpointId,
  role,
  onClose,
}: {
  database: InterfaceDatabase | null;
  endpointId: string;
  role: EndpointRole;
  onClose: () => void;
}) {
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const updateEndpoint = useDocumentStore((s) => s.updateEndpoint);
  const enabledPackages = useDocumentStore((s) => s.doc.settings.enabledInterfacePackages);
  const pushRecent = useUiStore((s) => s.pushRecentInterface);
  const scrollRef = useRef<HTMLDivElement>(null);

  const results = useMemo(() => {
    if (!database) return [];
    return searchInterfaces(database, query, KIND_FOR_ROLE[role], enabledPackages, 200);
  }, [database, query, role, enabledPackages]);

  const virtualizer = useVirtualizer({
    count: results.length,
    getScrollElement: () => scrollRef.current,
    estimateSize: () => 40,
    overscan: 10,
  });

  useEffect(() => setActive(0), [query]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const choose = (index: number) => {
    const entry = results[index];
    if (!entry) return;
    const value = typeString(entry);
    updateEndpoint(endpointId, { interface: value });
    pushRecent(value);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 flex items-start justify-center"
      style={{ zIndex: 80, background: "rgb(0 0 0 / 0.35)", paddingTop: "12vh" }}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        className="overlay-panel"
        style={{ width: 520, maxWidth: "90vw", borderRadius: 12, overflow: "hidden" }}
      >
        <input
          autoFocus
          className="field"
          style={{ border: 0, borderRadius: 0, height: 44, fontSize: 15 }}
          placeholder={strings.panels.searchTypes}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Escape") onClose();
            else if (event.key === "ArrowDown") {
              event.preventDefault();
              setActive((i) => Math.min(i + 1, results.length - 1));
            } else if (event.key === "ArrowUp") {
              event.preventDefault();
              setActive((i) => Math.max(i - 1, 0));
            } else if (event.key === "Enter") {
              event.preventDefault();
              choose(active);
            }
          }}
        />
        <div
          ref={scrollRef}
          style={{ maxHeight: 340, overflow: "auto", borderTop: "1px solid var(--border)" }}
        >
          <div style={{ height: virtualizer.getTotalSize(), position: "relative" }}>
            {virtualizer.getVirtualItems().map((item) => {
              const entry = results[item.index]!;
              return (
                <button
                  key={typeString(entry)}
                  className="menu-item mono iface-row"
                  style={{
                    position: "absolute",
                    top: 0,
                    left: 0,
                    width: "100%",
                    height: 38,
                    transform: `translateY(${item.start}px)`,
                    background: item.index === active ? "var(--surface-2)" : undefined,
                  }}
                  onMouseEnter={() => setActive(item.index)}
                  onClick={() => choose(item.index)}
                >
                  <span className="iface-name">{entry.name}</span>
                  <span className="iface-pkg">{entry.package}</span>
                </button>
              );
            })}
          </div>
          {results.length === 0 && (
            <p style={{ padding: 12, color: "var(--text-muted)", fontSize: 13 }}>
              {strings.panels.noMatches}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
