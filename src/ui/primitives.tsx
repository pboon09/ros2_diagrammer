import { useRef, useState, type ButtonHTMLAttributes, type ReactNode } from "react";

type Variant = "primary" | "secondary" | "ghost" | "icon";

const variantClass: Record<Variant, string> = {
  primary: "btn btn-primary",
  secondary: "btn",
  ghost: "btn btn-ghost",
  icon: "btn btn-icon",
};

export function Button({
  variant = "secondary",
  active = false,
  className = "",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; active?: boolean }) {
  return (
    <button
      type="button"
      className={`${variantClass[variant]}${active ? " is-active" : ""} ${className}`.trim()}
      {...props}
    />
  );
}

/** Fixed-position tooltip so a 48px rail never has to grow a popup container. */
export function Tooltip({
  label,
  shortcut,
  side = "right",
  children,
}: {
  label: string;
  shortcut?: string;
  side?: "right" | "bottom";
  children: ReactNode;
}) {
  const wrapper = useRef<HTMLSpanElement>(null);
  const [at, setAt] = useState<{ x: number; y: number } | null>(null);

  const show = () => {
    const rect = wrapper.current?.getBoundingClientRect();
    if (!rect) return;
    setAt(
      side === "right"
        ? { x: rect.right + 8, y: rect.top + rect.height / 2 - 12 }
        : { x: rect.left, y: rect.bottom + 8 },
    );
  };

  return (
    <span
      ref={wrapper}
      className="inline-flex"
      onMouseEnter={show}
      onMouseLeave={() => setAt(null)}
      onFocus={show}
      onBlur={() => setAt(null)}
    >
      {children}
      {at && (
        <span className="tooltip" style={{ left: at.x, top: at.y }} role="tooltip">
          {label}
          {shortcut && (
            <span style={{ opacity: 0.6, marginLeft: 6 }}>{shortcut}</span>
          )}
        </span>
      )}
    </span>
  );
}

export function Segmented<T extends string>({
  options,
  value,
  onChange,
}: {
  options: { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <div className="segmented" role="tablist">
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          role="tab"
          aria-selected={option.value === value}
          className={option.value === value ? "is-active" : ""}
          onClick={() => onChange(option.value)}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}
