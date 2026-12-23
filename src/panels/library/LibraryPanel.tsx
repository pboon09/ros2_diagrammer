import { useMemo, useState } from "react";
import { useReactFlow, type Node } from "@xyflow/react";
import type { Vec2 } from "../../model/types.js";
import { ChevronDown, ChevronRight, Layers, Search } from "../../components/icons.tsx";
import { cssColor } from "../../components/ColorPicker.tsx";
import { toggleSet } from "../../components/primitives.tsx";
import { useLibraryStore } from "../../editor/libraryStore.js";
import { FRAME_HEADER, FRAME_PADDING } from "../../canvas/PackageFrame.tsx";
import { useUiStore } from "../../store/uiStore.js";
import {
  CATALOG,
  insertLibraryItem,
  LIBRARY_DRAG_TYPE,
  LIBRARY_SECTIONS,
  selectedPackageId,
  type LibraryEntry,
} from "./catalog.ts";

const FOOTPRINT = { w: 320, h: 200 };
const PAD = 32;
const STEP = 40;
const MAX_RINGS = 30;
const FALLBACK_SIZE = { w: 200, h: 120 };
const CENTRE_OFFSET = { x: 150, y: 90 };

interface Bounds {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

function freeSpot(nodes: Node[], start: Vec2, bounds?: Bounds): Vec2 | null {
  const boxes = nodes
    .filter((n) => !n.hidden && n.type !== "package")
    .map((n) => ({
      x: n.position.x,
      y: n.position.y,
      w: n.measured?.width ?? n.width ?? FALLBACK_SIZE.w,
      h: n.measured?.height ?? n.height ?? FALLBACK_SIZE.h,
    }));
  const free = (p: Vec2) =>
    boxes.every(
      (b) =>
        p.x + FOOTPRINT.w + PAD <= b.x ||
        b.x + b.w + PAD <= p.x ||
        p.y + FOOTPRINT.h + PAD <= b.y ||
        b.y + b.h + PAD <= p.y,
    );
  for (let ring = 0; ring <= MAX_RINGS; ring += 1) {
    for (let dx = -ring; dx <= ring; dx += 1) {
      for (let dy = -ring; dy <= ring; dy += 1) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== ring) continue;
        const p = { x: start.x + dx * STEP, y: start.y + dy * STEP };
        if (
          bounds &&
          (p.x < bounds.left ||
            p.y < bounds.top ||
            p.x + FOOTPRINT.w > bounds.right ||
            p.y + FOOTPRINT.h > bounds.bottom)
        ) {
          continue;
        }
        if (free(p)) return p;
      }
    }
  }
  return bounds ? null : start;
}

export function LibraryPanel() {
  const { screenToFlowPosition, getNodes } = useReactFlow();
  const [query, setQuery] = useState("");
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());

  const needle = query.trim().toLowerCase();
  const groups = useMemo(
    () =>
      LIBRARY_SECTIONS.map((section) => ({
        ...section,
        entries: CATALOG.filter(
          (e) =>
            e.section === section.id &&
            (!needle || `${e.label} ${e.hint}`.toLowerCase().includes(needle)),
        ),
      })).filter((g) => g.entries.length > 0),
    [needle],
  );

  const toggle = (id: string) => setCollapsed((prev) => toggleSet(prev, id));

  const place = (entry: LibraryEntry) => {
    const host = document.querySelector(".canvas-host")?.getBoundingClientRect();
    const centre = screenToFlowPosition({
      x: host ? host.left + host.width / 2 : window.innerWidth / 2,
      y: host ? host.top + host.height / 2 : window.innerHeight / 2,
    });
    const nodes = getNodes();
    const start = { x: centre.x - CENTRE_OFFSET.x, y: centre.y - CENTRE_OFFSET.y };
    const packageId = entry.joinsPackage ? selectedPackageId() : null;
    const frame = packageId ? nodes.find((n) => n.id === packageId && n.type === "packageFrame") : undefined;
    if (frame) {
      const width = frame.width ?? frame.measured?.width ?? 0;
      const height = frame.height ?? frame.measured?.height ?? 0;
      const bounds = {
        left: frame.position.x + FRAME_PADDING,
        top: frame.position.y + FRAME_HEADER + FRAME_PADDING,
        right: frame.position.x + width - FRAME_PADDING,
        bottom: frame.position.y + height - FRAME_PADDING,
      };
      const inside = freeSpot(nodes, { x: bounds.left, y: bounds.top }, bounds);
      const below = { x: bounds.left, y: bounds.bottom + FRAME_PADDING * 2 };
      insertLibraryItem(entry.id, inside ?? freeSpot(nodes, below) ?? below);
      return;
    }
    insertLibraryItem(entry.id, freeSpot(nodes, start) ?? start);
  };

  return (
    <div className="library">
      <label className="library-search">
        <Search size={16} />
        <input
          type="search"
          className="field"
          placeholder="Search the library"
          aria-label="Search the library"
          value={query}
          spellCheck={false}
          onChange={(event) => setQuery(event.target.value)}
        />
      </label>
      <div className="library-scroll">
        {groups.length === 0 && <p className="library-empty">Nothing matches "{query}".</p>}
        {groups.map((group) => {
          const open = needle !== "" || !collapsed.has(group.id);
          return (
            <section key={group.id} className="library-section">
              <button
                type="button"
                className="library-section-head"
                aria-expanded={open}
                onClick={() => toggle(group.id)}
              >
                {open ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
                <span>{group.label}</span>
                <span className="library-count">{group.entries.length}</span>
              </button>
              {open && (
                <div className="library-grid">
                  {group.entries.map((entry) => {
                    const Icon = entry.icon;
                    return (
                      <button
                        key={entry.id}
                        type="button"
                        className="library-tile"
                        style={{ "--tile-color": cssColor(entry.color) } as React.CSSProperties}
                        title={`${entry.label} — ${entry.hint}`}
                        draggable
                        onDragStart={(event) => {
                          event.dataTransfer.setData(LIBRARY_DRAG_TYPE, entry.id);
                          event.dataTransfer.effectAllowed = "copy";
                        }}
                        onClick={() => place(entry)}
                      >
                        <Icon size={22} />
                        <span className="library-tile-label">{entry.label}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </section>
          );
        })}
      </div>
      <button
        type="button"
        className="library-footer"
        onClick={() => {
          useLibraryStore.getState().setActive(false);
          useUiStore.getState().setDrawer(true, "interfaces");
        }}
      >
        <Layers size={16} />
        <span>Message types</span>
        <span aria-hidden="true">→</span>
      </button>
    </div>
  );
}
