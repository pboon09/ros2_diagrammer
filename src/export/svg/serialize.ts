import { solid, paint } from "./colors.js";
import { boxOf, round } from "./geometry.js";
import type { Live } from "./geometry.js";
import { dataUrl, escape } from "./shared.js";

const SKIP = [
  "[data-export-ignore]",
  ".react-flow__handle",
  ".react-flow__resize-control",
  ".rotate-handle",
  ".lock-badge",
  ".shape-handle",
  ".fit-catcher",
  ".section-add",
  ".edge-segment-grip",
  ".edge-anchor-grip",
  "input",
  "textarea",
  "button.section-add",
].join(",");

export async function serialize(root: HTMLElement, geo: Live, out: string[]) {
  const walk = async (el: Element) => {
    if (el.matches(SKIP)) return;
    const cs = getComputedStyle(el);
    if (cs.display === "none" || Number(cs.opacity) === 0) return;
    if (cs.visibility === "hidden") {
      for (const child of Array.from(el.children)) await walk(child);
      return;
    }

    if (el instanceof SVGSVGElement) {
      const b = boxOf(el, geo);
      if (b.w === 0 || b.h === 0) return;
      const color = solid(cs.color)?.hex ?? "#000";
      const clone = el.cloneNode(true) as SVGSVGElement;
      for (const attr of ["class", "aria-hidden", "focusable", "style"]) clone.removeAttribute(attr);
      clone.setAttribute("x", String(round(b.x)));
      clone.setAttribute("y", String(round(b.y)));
      clone.setAttribute("width", String(round(b.w)));
      clone.setAttribute("height", String(round(b.h)));
      out.push(clone.outerHTML.replace(/currentColor/g, color));
      return;
    }
    if (el instanceof HTMLImageElement) {
      const href = await dataUrl(el.currentSrc || el.src);
      const b = boxOf(el, geo);
      if (href) out.push(`<image x="${round(b.x)}" y="${round(b.y)}" width="${round(b.w)}" height="${round(b.h)}" preserveAspectRatio="xMidYMid meet" href="${href}"/>`);
      return;
    }

    const b = boxOf(el, geo);
    const radius = parseFloat(cs.borderTopLeftRadius) || 0;
    const fill = solid(cs.backgroundColor);
    if (fill && b.w > 0 && b.h > 0) {
      out.push(`<rect x="${round(b.x)}" y="${round(b.y)}" width="${round(b.w)}" height="${round(b.h)}" rx="${radius}"${paint("fill", cs.backgroundColor)}/>`);
    }

    const sides = (["Top", "Right", "Bottom", "Left"] as const).map((side) => ({
      side,
      width: parseFloat(cs.getPropertyValue(`border-${side.toLowerCase()}-width`)) || 0,
      style: cs.getPropertyValue(`border-${side.toLowerCase()}-style`),
      color: cs.getPropertyValue(`border-${side.toLowerCase()}-color`),
    }));
    const visible = sides.filter((s) => s.width > 0 && s.style !== "none" && s.style !== "hidden" && solid(s.color));
    const dash = (style: string, width: number) =>
      style === "dashed" ? ` stroke-dasharray="${round(width * 4)} ${round(width * 3)}"` : style === "dotted" ? ` stroke-dasharray="${width} ${width * 2}"` : "";
    if (visible.length === 4 && visible.every((s) => s.width === visible[0]!.width && s.color === visible[0]!.color && s.style === visible[0]!.style)) {
      const w = visible[0]!.width;
      out.push(
        `<rect x="${round(b.x + w / 2)}" y="${round(b.y + w / 2)}" width="${round(b.w - w)}" height="${round(b.h - w)}" rx="${Math.max(0, radius - w / 2)}" fill="none"${paint("stroke", visible[0]!.color)} stroke-width="${w}"${dash(visible[0]!.style, w)}/>`,
      );
    } else {
      for (const s of visible) {
        const h = s.width / 2;
        const [x1, y1, x2, y2] =
          s.side === "Top" ? [b.x, b.y + h, b.x + b.w, b.y + h]
          : s.side === "Bottom" ? [b.x, b.y + b.h - h, b.x + b.w, b.y + b.h - h]
          : s.side === "Left" ? [b.x + h, b.y, b.x + h, b.y + b.h]
          : [b.x + b.w - h, b.y, b.x + b.w - h, b.y + b.h];
        out.push(`<line x1="${round(x1)}" y1="${round(y1)}" x2="${round(x2)}" y2="${round(y2)}"${paint("stroke", s.color)} stroke-width="${s.width}"${dash(s.style, s.width)}/>`);
      }
    }

    const before = getComputedStyle(el, "::before");
    if (before.content !== "none" && solid(before.backgroundColor)) {
      const bw = parseFloat(before.width) || 0;
      const top = parseFloat(before.top) || 0;
      const left = parseFloat(before.left) || 0;
      const bottom = parseFloat(before.bottom) || 0;
      if (bw > 0) {
        out.push(`<rect x="${round(b.x + left)}" y="${round(b.y + top)}" width="${bw}" height="${round(b.h - top - bottom)}"${paint("fill", before.backgroundColor)}/>`);
      }
    }

    for (const child of Array.from(el.childNodes)) {
      if (child.nodeType !== Node.TEXT_NODE) continue;
      let content = (child.textContent ?? "").replace(/\s+/g, " ");
      if (!content.trim()) continue;
      const range = document.createRange();
      range.selectNodeContents(child);
      const rect = range.getBoundingClientRect();
      if (rect.width === 0) continue;
      const clip = el.getBoundingClientRect();
      if (rect.right > clip.right + 1 && (cs.textOverflow === "ellipsis" || cs.overflow !== "visible")) {
        const keep = Math.max(1, Math.floor((content.length * (clip.right - rect.left)) / rect.width) - 1);
        content = `${content.slice(0, keep).trimEnd()}…`;
      }
      const p = geo.toFlow(rect.left, rect.top);
      const size = parseFloat(cs.fontSize);
      const height = rect.height / geo.zoom;
      const baseline = p.y + height / 2 + size * 0.36;
      const spacing = parseFloat(cs.letterSpacing);
      const transform = cs.textTransform === "uppercase" ? content.toUpperCase() : content;
      out.push(
        `<text x="${round(p.x)}" y="${round(baseline)}" font-family="${escape(cs.fontFamily).replace(/&quot;/g, "'")}" font-size="${size}" font-weight="${cs.fontWeight}"` +
          (cs.fontStyle === "italic" ? ` font-style="italic"` : "") +
          (spacing ? ` letter-spacing="${round(spacing)}"` : "") +
          (cs.textDecorationLine.includes("underline") && cs.textDecorationStyle !== "wavy" ? ` text-decoration="underline"` : "") +
          `${paint("fill", cs.color)}>${escape(transform)}</text>`,
      );
    }

    for (const child of Array.from(el.children)) await walk(child);
  };
  await walk(root);
}
