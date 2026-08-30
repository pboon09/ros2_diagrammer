import { useEffect, useLayoutEffect, useRef, useState } from "react";

export interface MenuItem {
  id: string;
  label: string;
  icon?: React.ReactNode;
  shortcut?: string;
  disabled?: boolean | undefined;
  title?: string | undefined;
  onSelect?: (() => void) | undefined;
  separator?: boolean | undefined;
}

export function ContextMenu({
  x,
  y,
  items,
  onClose,
}: {
  x: number;
  y: number;
  items: MenuItem[];
  onClose: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState({ x, y });

  useLayoutEffect(() => {
    const rect = ref.current?.getBoundingClientRect();
    if (!rect) return;
    setAt({
      x: x + rect.width > window.innerWidth ? Math.max(8, x - rect.width) : x,
      y: y + rect.height > window.innerHeight ? Math.max(8, y - rect.height) : y,
    });
  }, [x, y, items.length]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    const onDown = (event: MouseEvent) => {
      if (!ref.current?.contains(event.target as Node)) onClose();
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("mousedown", onDown);
    window.addEventListener("blur", onClose);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("mousedown", onDown);
      window.removeEventListener("blur", onClose);
    };
  }, [onClose]);

  return (
    <div ref={ref} className="menu" style={{ left: at.x, top: at.y }} role="menu">
      {items.map((item) =>
        item.separator ? (
          <div key={item.id} className="menu-sep" />
        ) : (
          <button
            key={item.id}
            type="button"
            role="menuitem"
            className="menu-item"
            title={item.title}
            disabled={item.disabled}
            onClick={() => {
              item.onSelect?.();
              onClose();
            }}
          >
            <span className="menu-icon">{item.icon}</span>
            <span className="insp-value">{item.label}</span>
            {item.shortcut && <span className="menu-shortcut">{item.shortcut}</span>}
          </button>
        ),
      )}
    </div>
  );
}
