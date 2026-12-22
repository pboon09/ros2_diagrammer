import { useRef, type ReactNode } from "react";
import { ContextMenu as CM } from "radix-ui";
import { ChevronRight } from "../components/icons.tsx";

export interface MenuItem {
  id: string;
  label: string;
  icon?: ReactNode;
  shortcut?: string;
  disabled?: boolean | undefined;
  title?: string | undefined;
  danger?: boolean;
  onSelect?: (() => void) | undefined;
  separator?: boolean | undefined;
  heading?: boolean;
  children?: MenuItem[];
}

function Items({ items }: { items: MenuItem[] }) {
  return (
    <>
      {items.map((item, index) => {
        if (item.separator) {
          const prev = items[index - 1];
          if (index === 0 || index === items.length - 1 || prev?.separator) return null;
          return <CM.Separator key={item.id} className="menu-sep" />;
        }
        if (item.heading) {
          return (
            <CM.Label key={item.id} className="menu-label">
              {item.label}
            </CM.Label>
          );
        }
        if (item.children) {
          return (
            <CM.Sub key={item.id}>
              <CM.SubTrigger className="menu-item" disabled={item.disabled || item.children.length === 0}>
                <span className="menu-icon">{item.icon}</span>
                {item.label}
                <ChevronRight size={16} className="menu-chevron" />
              </CM.SubTrigger>
              <CM.Portal>
                <CM.SubContent className="menu" sideOffset={2} alignOffset={-5} collisionPadding={8}>
                  <Items items={item.children} />
                </CM.SubContent>
              </CM.Portal>
            </CM.Sub>
          );
        }
        return (
          <CM.Item
            key={item.id}
            className={`menu-item${item.danger ? " is-danger" : ""}`}
            disabled={item.disabled}
            title={item.title}
            onSelect={() => item.onSelect?.()}
          >
            <span className="menu-icon">{item.icon}</span>
            <span className="insp-value">{item.label}</span>
            {item.shortcut && <span className="menu-shortcut">{item.shortcut}</span>}
          </CM.Item>
        );
      })}
    </>
  );
}

export const NATIVE_MENU_WINDOW_MS = 1200;

export function CanvasContextMenu({
  items,
  onOpen,
  onClose,
  children,
}: {
  items: MenuItem[];
  onOpen: (event: React.MouseEvent) => void;
  onClose: () => void;
  children: ReactNode;
}) {
  const last = useRef(0);
  return (
    <CM.Root modal={false} onOpenChange={(open) => !open && onClose()}>
      <CM.Trigger
        asChild
        onContextMenuCapture={(event) => {
          const target = event.target as HTMLElement;
          const editing = target.closest("input, textarea, [contenteditable='true']");
          const again = event.timeStamp - last.current < NATIVE_MENU_WINDOW_MS;
          if (editing || again) {
            last.current = 0;
            event.stopPropagation();
            return;
          }
          last.current = event.timeStamp;
        }}
        onContextMenu={onOpen}
      >
        {children}
      </CM.Trigger>
      <CM.Portal>
        <CM.Content className="menu" collisionPadding={8} loop>
          <Items items={items} />
        </CM.Content>
      </CM.Portal>
    </CM.Root>
  );
}
