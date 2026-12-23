import { useState, type ButtonHTMLAttributes, type ReactNode, type Ref } from "react";
import { Dialog as RDialog, Tooltip as RTooltip } from "radix-ui";
import { ChevronDown, Close } from "./icons.tsx";

type Variant = "primary" | "secondary" | "ghost" | "icon" | "danger";

const variantClass: Record<Variant, string> = {
  primary: "btn btn-primary",
  secondary: "btn",
  ghost: "btn btn-ghost",
  icon: "btn btn-icon",
  danger: "btn btn-danger",
};

export const toggleSet = (set: Set<string>, id: string) => {
  const next = new Set(set);
  if (next.has(id)) next.delete(id);
  else next.add(id);
  return next;
};

export function Button({
  variant = "secondary",
  active = false,
  className = "",
  ref,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: Variant;
  active?: boolean;
  ref?: Ref<HTMLButtonElement>;
}) {
  return (
    <button
      ref={ref}
      type="button"
      className={`${variantClass[variant]}${active ? " is-active" : ""} ${className}`.trim()}
      {...props}
    />
  );
}

export function Tooltip({
  label,
  shortcut,
  side = "bottom",
  children,
}: {
  label: ReactNode;
  shortcut?: string | undefined;
  side?: "right" | "bottom" | "top" | "left";
  children: ReactNode;
}) {
  return (
    <RTooltip.Root>
      <RTooltip.Trigger asChild>{children}</RTooltip.Trigger>
      <RTooltip.Portal>
        <RTooltip.Content className="tooltip" side={side} sideOffset={6} collisionPadding={8}>
          {label}
          {shortcut && <span className="tooltip-key">{shortcut}</span>}
        </RTooltip.Content>
      </RTooltip.Portal>
    </RTooltip.Root>
  );
}

export function TooltipProvider({ children }: { children: ReactNode }) {
  return (
    <RTooltip.Provider delayDuration={450} skipDelayDuration={150}>
      {children}
    </RTooltip.Provider>
  );
}

export function Segmented<T extends string>({
  options,
  value,
  onChange,
  label,
}: {
  options: { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
  label?: string;
}) {
  return (
    <div className="segmented" role="radiogroup" aria-label={label}>
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          role="radio"
          aria-checked={option.value === value}
          className={option.value === value ? "is-active" : ""}
          onClick={() => onChange(option.value)}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

const sectionOpen = new Map<string, boolean>();
export function Section({
  title,
  extra,
  defaultOpen = true,
  children,
}: {
  title: string;
  extra?: ReactNode;
  defaultOpen?: boolean;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(() => sectionOpen.get(title) ?? defaultOpen);
  return (
    <section className="prop-section" data-open={open}>
      <button
        type="button"
        className="section-toggle"
        aria-expanded={open}
        onClick={() => {
          sectionOpen.set(title, !open);
          setOpen(!open);
        }}
      >
        <ChevronDown size={16} className="chev" />
        {title}
        {extra && <span className="section-extra">{extra}</span>}
      </button>
      {open && <div className="prop-section-body">{children}</div>}
    </section>
  );
}

export function PropRow({
  label,
  title,
  top = false,
  children,
}: {
  label: ReactNode;
  title?: string | undefined;
  top?: boolean;
  children: ReactNode;
}) {
  return (
    <div className={`prop-row${top ? " is-top" : ""}`} title={title}>
      <span className="prop-label">{label}</span>
      <div className="prop-control">{children}</div>
    </div>
  );
}

export function Modal({
  title,
  onClose,
  children,
  wide = false,
  top = false,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
  wide?: boolean;
  top?: boolean;
}) {
  return (
    <RDialog.Root open onOpenChange={(open) => !open && onClose()}>
      <RDialog.Portal>
        <RDialog.Overlay className="dialog-overlay" />
        <RDialog.Content
          className={`dialog-content${wide ? " is-wide" : ""}${top ? " is-top" : ""}`}
          aria-describedby={undefined}
        >
          <RDialog.Title className="dialog-title">{title}</RDialog.Title>
          <RDialog.Close asChild>
            <Button variant="icon" className="dialog-close" aria-label="Close">
              <Close size={16} />
            </Button>
          </RDialog.Close>
          {children}
        </RDialog.Content>
      </RDialog.Portal>
    </RDialog.Root>
  );
}
