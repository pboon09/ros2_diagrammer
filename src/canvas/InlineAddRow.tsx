import { useEffect, useMemo, useRef, useState } from "react";
import { searchInterfaces, entryKey, type InterfaceEntry } from "../model/interfaceRegistry.js";
import { KIND_OF_ROLE } from "../model/endpointKind.js";
import type { EndpointRole } from "../model/types.js";
import { useDocumentStore } from "../store/documentStore.js";
import { useInterfaceDb } from "../store/interfaceDb.js";
import { useUiStore } from "../store/uiStore.js";
import { isValidRosName } from "../validate/names.js";

const COMMON: Record<"msg" | "srv" | "action", string[]> = {
  msg: [
    "std_msgs/msg/String",
    "geometry_msgs/msg/Twist",
    "sensor_msgs/msg/LaserScan",
    "sensor_msgs/msg/Image",
    "nav_msgs/msg/Odometry",
    "sensor_msgs/msg/Imu",
    "geometry_msgs/msg/PoseStamped",
    "sensor_msgs/msg/PointCloud2",
  ],
  srv: ["std_srvs/srv/Trigger", "std_srvs/srv/SetBool", "std_srvs/srv/Empty"],
  action: ["nav2_msgs/action/NavigateToPose", "control_msgs/action/FollowJointTrajectory"],
};

const LIMIT = 7;

export function InlineAddRow({ nodeId, role }: { nodeId: string; role: EndpointRole }) {
  const database = useInterfaceDb((s) => s.database);
  const enabledPackages = useDocumentStore((s) => s.doc.settings.enabledInterfacePackages);
  const recent = useUiStore((s) => s.recentInterfaces);
  const [name, setName] = useState("");
  const [query, setQuery] = useState("");
  const [picked, setPicked] = useState<string | null>(null);
  const [active, setActive] = useState(0);
  const [typeFocused, setTypeFocused] = useState(false);
  const rowRef = useRef<HTMLDivElement>(null);
  const nameRef = useRef<HTMLInputElement>(null);
  const typeRef = useRef<HTMLInputElement>(null);
  const kind = KIND_OF_ROLE[role];

  const results = useMemo<InterfaceEntry[]>(() => {
    if (!database) return [];
    if (query.trim()) return searchInterfaces(database, query, kind, enabledPackages, LIMIT);
    const byKey = new Map(database.entries.map((e) => [entryKey(e), e]));
    const keys = [...recent, ...COMMON[kind]];
    const seen = new Set<string>();
    const list: InterfaceEntry[] = [];
    for (const key of keys) {
      const entry = byKey.get(key);
      if (!entry || entry.kind !== kind || seen.has(key)) continue;
      seen.add(key);
      list.push(entry);
      if (list.length >= LIMIT) break;
    }
    return list.length ? list : searchInterfaces(database, "", kind, enabledPackages, LIMIT);
  }, [database, query, kind, enabledPackages, recent]);

  useEffect(() => setActive(0), [query]);

  useEffect(() => {
    const el = nameRef.current;
    const host = el?.closest<HTMLElement>(".react-flow__node");
    if (!el || !host) return;
    const tryFocus = () => {
      if (document.activeElement === el) return true;
      if (getComputedStyle(host).visibility !== "visible") return false;
      el.focus({ preventScroll: true });
      return document.activeElement === el;
    };
    if (tryFocus()) return;
    const observer = new MutationObserver(() => {
      if (tryFocus()) observer.disconnect();
    });
    observer.observe(host, { attributes: true, attributeFilter: ["style", "class"] });
    const stop = window.setTimeout(() => observer.disconnect(), 2000);
    return () => {
      observer.disconnect();
      window.clearTimeout(stop);
    };
  }, []);

  const trimmed = name.trim();
  const nameOk = trimmed !== "" && isValidRosName(trimmed.replace(/^~\//, ""));

  const close = () => useUiStore.getState().setAddingEndpoint(null);

  const commit = (fullType: string | null) => {
    const type = fullType ?? picked ?? (results[active] ? entryKey(results[active]!) : null);
    if (!nameOk || !type) return false;
    useDocumentStore.getState().addEndpoint(nodeId, role, { name: trimmed, interface: type });
    useUiStore.getState().pushRecentInterface(type);
    close();
    return true;
  };

  useEffect(() => {
    const onDown = (event: PointerEvent) => {
      if (rowRef.current && !rowRef.current.contains(event.target as Node)) {
        if (!commit(null)) close();
      }
    };
    window.addEventListener("pointerdown", onDown, true);
    return () => window.removeEventListener("pointerdown", onDown, true);
  });

  const pick = (entry: InterfaceEntry) => {
    const type = entryKey(entry);
    setPicked(type);
    setQuery(entry.name);
    if (!commit(type)) nameRef.current?.focus();
  };

  const stop = (event: React.KeyboardEvent | React.MouseEvent | React.PointerEvent) => event.stopPropagation();

  return (
    <div ref={rowRef} className="add-row nodrag nowheel" onPointerDown={stop} onClick={stop} onDoubleClick={stop}>
      <input
        ref={nameRef}
        className={`add-row-name${trimmed && !nameOk ? " is-invalid" : ""}`}
        placeholder="name"
        value={name}
        spellCheck={false}
        onChange={(event) => setName(event.target.value)}
        onKeyDown={(event) => {
          event.stopPropagation();
          if (event.key === "Escape") close();
          else if (event.key === "Enter" || (event.key === "Tab" && !event.shiftKey)) {
            event.preventDefault();
            if (picked && event.key === "Enter") commit(null);
            else typeRef.current?.focus();
          }
        }}
      />
      <input
        ref={typeRef}
        className="add-row-type"
        placeholder="Type"
        value={query}
        spellCheck={false}
        onFocus={() => setTypeFocused(true)}
        onBlur={() => setTypeFocused(false)}
        onChange={(event) => {
          setQuery(event.target.value);
          setPicked(null);
        }}
        onKeyDown={(event) => {
          event.stopPropagation();
          if (event.key === "Escape") close();
          else if (event.key === "ArrowDown") {
            event.preventDefault();
            setActive((i) => Math.min(i + 1, results.length - 1));
          } else if (event.key === "ArrowUp") {
            event.preventDefault();
            setActive((i) => Math.max(i - 1, 0));
          } else if (event.key === "Enter") {
            event.preventDefault();
            const entry = results[active];
            if (entry) pick(entry);
          } else if (event.key === "Tab" && event.shiftKey) {
            event.preventDefault();
            nameRef.current?.focus();
          }
        }}
      />
      {typeFocused && results.length > 0 && (
        <div className="add-row-menu" onPointerDown={(event) => event.preventDefault()}>
          {results.map((entry, index) => (
            <button
              key={entryKey(entry)}
              type="button"
              className={`add-row-option${index === active ? " is-active" : ""}`}
              onMouseEnter={() => setActive(index)}
              onClick={() => pick(entry)}
            >
              <span className="add-row-option-name">{entry.name}</span>
              <span className="add-row-option-pkg">{entry.package}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
