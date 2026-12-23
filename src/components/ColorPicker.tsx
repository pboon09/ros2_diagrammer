import { useEffect, useRef, useState } from "react";
import { Eyedropper } from "./icons.tsx";
import { strings } from "../i18n/strings.js";
import { Segmented } from "./primitives.tsx";

const TOKENS = [
  "text",
  "text-muted",
  "border-strong",
  "accent",
  "publisher",
  "subscriber",
  "serviceClient",
  "error",
] as const;

const RECENT_KEY = "ros2diagrammer.recentColors";
const RECENT_LIMIT = 8;

const TOKEN_PREFIX = "token:";

const isToken = (value: string) => value.startsWith(TOKEN_PREFIX);

export const cssColor = (value: string) =>
  isToken(value) ? `var(--${value.slice(TOKEN_PREFIX.length)})` : value;

export const resolvedColor = (value: string) =>
  isToken(value)
    ? getComputedStyle(document.documentElement)
        .getPropertyValue(`--${value.slice(TOKEN_PREFIX.length)}`)
        .trim() || "#000000"
    : value;

const expand = (hex: string) =>
  /^#[0-9a-fA-F]{3}$/.test(hex)
    ? `#${hex[1]}${hex[1]}${hex[2]}${hex[2]}${hex[3]}${hex[3]}`
    : hex;

const hasEyeDropper = typeof window !== "undefined" && "EyeDropper" in window;

const readRecent = (): string[] => {
  try {
    return JSON.parse(localStorage.getItem(RECENT_KEY) ?? "[]") as string[];
  } catch {
    return [];
  }
};

export function ColorPicker({
  value,
  onChange,
  label,
}: {
  value: string;
  onChange: (next: string) => void;
  label?: string;
}) {
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<"theme" | "fixed">(isToken(value) ? "theme" : "fixed");
  const [recent, setRecent] = useState<string[]>(readRecent);
  const wrapper = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (event: MouseEvent) => {
      if (!wrapper.current?.contains(event.target as Node)) setOpen(false);
    };
    window.addEventListener("mousedown", onDown);
    return () => window.removeEventListener("mousedown", onDown);
  }, [open]);

  const commitFixed = (hex: string) => {
    onChange(hex);
    const next = [hex, ...recent.filter((c) => c !== hex)].slice(0, RECENT_LIMIT);
    setRecent(next);
    try {
      localStorage.setItem(RECENT_KEY, JSON.stringify(next));
    } catch {
    }
  };

  return (
    <div ref={wrapper} style={{ position: "relative", display: "inline-flex" }}>
      <button
        type="button"
        className="btn btn-sm"
        aria-label={label ?? strings.editor.color}
        onClick={() => setOpen((o) => !o)}
      >
        <span
          style={{
            width: 14,
            height: 14,
            borderRadius: 4,
            background: cssColor(value),
            border: "1px solid var(--border-strong)",
          }}
        />
        {isToken(value) ? strings.editor.themeColor : value}
      </button>

      {open && (
        <div
          className="menu"
          style={{ position: "absolute", top: 34, left: 0, width: 232, maxWidth: "100%" }}
        >
          <div style={{ padding: 6 }}>
            <Segmented<"theme" | "fixed">
              value={mode}
              onChange={setMode}
              options={[
                { value: "theme", label: strings.editor.themeColor },
                { value: "fixed", label: strings.editor.fixedColor },
              ]}
            />
          </div>

          {mode === "theme" ? (
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(4, 1fr)",
                gap: 6,
                padding: 6,
              }}
            >
              {TOKENS.map((token) => (
                <button
                  key={token}
                  type="button"
                  aria-label={token}
                  title={token}
                  onClick={() => onChange(`token:${token}`)}
                  style={{
                    height: 28,
                    borderRadius: 4,
                    background: `var(--${token})`,
                    border:
                      value === `token:${token}`
                        ? "2px solid var(--text)"
                        : "1px solid var(--border)",
                  }}
                />
              ))}
            </div>
          ) : (
            <div style={{ padding: 6, display: "flex", flexDirection: "column", gap: 6 }}>
              <div className="flex gap-2 items-center">
                <input
                  type="color"
                  className="field"
                  style={{ width: 40, flex: "0 0 40px", padding: 2 }}
                  aria-label={strings.editor.spectrum}
                  value={isToken(value) ? resolvedColor(value) : expand(value)}
                  onChange={(event) => commitFixed(event.target.value)}
                />
                <input
                  className="field mono"
                  aria-label={strings.editor.hex}
                  placeholder="#RRGGBB"
                  defaultValue={isToken(value) ? resolvedColor(value) : value}
                  onChange={(event) => {
                    const next = event.target.value.trim();
                    if (/^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(next)) {
                      commitFixed(expand(next));
                    }
                  }}
                />
                {hasEyeDropper && (
                  <button
                    type="button"
                    className="btn btn-auto"
                    aria-label={strings.editor.eyedropper}
                    title={strings.editor.eyedropper}
                    style={{ width: 32, flex: "0 0 32px", padding: 0 }}
                    onClick={() => {
                      void new (
                        window as unknown as { EyeDropper: new () => { open: () => Promise<{ sRGBHex: string }> } }
                      ).EyeDropper()
                        .open()
                        .then((result) => commitFixed(result.sRGBHex))
                        .catch(() => undefined);
                    }}
                  >
                    <Eyedropper size={15} />
                  </button>
                )}
              </div>
              {recent.length > 0 && (
                <div style={{ display: "flex", gap: 4, flexWrap: "wrap" }}>
                  {recent.map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      title={hex}
                      aria-label={hex}
                      onClick={() => commitFixed(hex)}
                      style={{
                        width: 20,
                        height: 20,
                        borderRadius: 4,
                        background: hex,
                        border: "1px solid var(--border)",
                      }}
                    />
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
