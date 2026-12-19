import { resolveEndpointName } from "../model/resolve.js";
import { FRAME_HEADER, FRAME_PADDING } from "../flow/PackageFrame.tsx";
import { deviceCategoryOf, fileTypeOf } from "./elementKinds.js";
import { anchorPoint, type Rect } from "../flow/anchors.js";
import { midpointOf, route, toPath, type Side } from "../flow/orthogonal.js";
import type { EdgeVisual, DiagramDocument } from "../model/types.js";
import { db } from "../store/db.js";
import { resolvedColor } from "./ColorPicker.tsx";
import { ROLE_ORDER, roleColor, shortType } from "../flow/roles.js";

export interface SvgOptions {
  /** Multiplies width/height only: viewBox stays at the content's own units. */
  scale: number;
  padding: number;
  transparent: boolean;
  backgroundColor: string;
  includeGrid: boolean;
  selectionOnly: boolean;
  selection: string[];
  textAsPaths: boolean;
}

const CARD_HEADER = 46;
const ROW = 22;
const SECTION_HEADER = 20;
const FONT_UI = "DM Sans, system-ui, sans-serif";
const FONT_MONO = "Ubuntu Mono, ui-monospace, monospace";
const FONT_BRAND = "Rubik, system-ui, sans-serif";

const escape = (text: string) =>
  text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

const token = (value: string) => resolvedColor(value);

/**
 * The content rectangle both exporters use, so PNG and SVG agree on the frame
 * they are drawing and only differ in how they draw it.
 */
export function contentBounds(
  doc: DiagramDocument,
  options: { padding: number; selectionOnly: boolean; selection: string[] },
): { x: number; y: number; width: number; height: number } | null {
  const keep = (id: string) => !options.selectionOnly || options.selection.includes(id);
  const boxes: { x: number; y: number; w: number; h: number }[] = [];
  for (const a of doc.annotations)
    if (keep(a.id))
      boxes.push({ x: a.visual.position.x, y: a.visual.position.y, w: a.visual.size.width, h: a.visual.size.height });
  for (const d of doc.devices)
    if (keep(d.id))
      boxes.push({ x: d.visual.position.x, y: d.visual.position.y, w: d.visual.size.width, h: d.visual.size.height + 20 });
  for (const f of doc.files)
    if (keep(f.id))
      boxes.push({ x: f.visual.position.x, y: f.visual.position.y, w: f.visual.size.width, h: f.visual.size.height });
  for (const n of doc.nodes)
    if (keep(n.id))
      boxes.push({ x: n.visual.position.x, y: n.visual.position.y, w: n.visual.width, h: cardHeight(doc, n.id) });
  if (boxes.length === 0) return null;
  const minX = Math.min(...boxes.map((b) => b.x)) - options.padding;
  const minY = Math.min(...boxes.map((b) => b.y)) - options.padding;
  const maxX = Math.max(...boxes.map((b) => b.x + b.w)) + options.padding;
  const maxY = Math.max(...boxes.map((b) => b.y + b.h)) + options.padding;
  return { x: minX, y: minY, width: Math.round(maxX - minX), height: Math.round(maxY - minY) };
}

/** Height a node card occupies, mirroring what NodeCardNode renders. */
function cardHeight(doc: DiagramDocument, nodeId: string) {
  const endpoints = doc.endpoints.filter((e) => e.nodeId === nodeId);
  let height = CARD_HEADER;
  for (const role of ROLE_ORDER) {
    const rows = endpoints.filter((e) => e.role === role);
    if (rows.length === 0) continue;
    height += SECTION_HEADER + rows.length * ROW + 8;
  }
  return height;
}

async function imageDataUrl(assetId: string | null): Promise<string | null> {
  if (!assetId) return null;
  const asset = await db.assets.get(assetId);
  if (!asset) return null;
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => resolve(null);
    reader.readAsDataURL(asset.blob);
  });
}

/**
 * True vector output: every shape becomes rect/line/path/text, so the file opens
 * with selectable text. No foreignObject, no rasterised canvas.
 */
export async function exportSvg(
  doc: DiagramDocument,
  options: SvgOptions,
): Promise<string> {
  const keep = (id: string) =>
    !options.selectionOnly || options.selection.includes(id);

  const parts: string[] = [];
  const boxes: { x: number; y: number; w: number; h: number }[] = [];

  const text = (
    x: number,
    y: number,
    content: string,
    opts: { font?: string; size?: number; weight?: number; fill?: string; anchor?: string } = {},
  ) =>
    `<text x="${x}" y="${y}" font-family="${opts.font ?? FONT_UI}" font-size="${
      opts.size ?? 13
    }" font-weight="${opts.weight ?? 400}" fill="${opts.fill ?? token("token:text")}"${
      opts.anchor ? ` text-anchor="${opts.anchor}"` : ""
    }>${escape(content)}</text>`;

  // ---- packages: frames are drawn after the cards are measured, below ----

  // ---- annotations (text, image, shape frame) ----
  for (const annotation of doc.annotations) {
    if (!keep(annotation.id)) continue;
    const v = annotation.visual;
    const { x, y } = v.position;
    boxes.push({ x, y, w: v.size.width, h: v.size.height });
    const rotate = v.rotation
      ? ` transform="rotate(${v.rotation} ${x + v.size.width / 2} ${y + v.size.height / 2})"`
      : "";

    if (annotation.kind === "text") {
      const anchor = v.align === "center" ? "middle" : v.align === "right" ? "end" : "start";
      const tx = v.align === "center" ? x + v.size.width / 2 : v.align === "right" ? x + v.size.width : x;
      parts.push(
        `<g${rotate}>${
          `<text x="${tx}" y="${y + v.fontSize}" font-family="${FONT_UI}" font-size="${
            v.fontSize
          }" font-weight="${v.fontWeight}" fill="${token(v.color)}" text-anchor="${anchor}"${
            v.fontStyle === "italic" ? ' font-style="italic"' : ""
          }${v.textDecoration === "underline" ? ' text-decoration="underline"' : ""}>${escape(
            annotation.text,
          )}</text>`
        }</g>`,
      );
    } else if (annotation.kind === "image") {
      const href = await imageDataUrl(annotation.imageAssetId);
      if (href) {
        parts.push(
          `<image x="${x}" y="${y}" width="${v.size.width}" height="${v.size.height}" href="${href}"${rotate}/>`,
        );
      }
    } else {
      parts.push(
        `<rect x="${x}" y="${y}" width="${v.size.width}" height="${v.size.height}" rx="${
          v.borderRadius
        }" fill="${v.fill === "transparent" ? "none" : token(v.fill)}" stroke="${token(
          v.borderColor,
        )}" stroke-width="1"${
          v.borderStyle === "dashed" ? ' stroke-dasharray="6 4"' : ""
        }${v.borderStyle === "none" ? ' stroke="none"' : ""}${rotate}/>`,
      );
    }
  }

  // ---- devices ----
  for (const device of doc.devices) {
    if (!keep(device.id)) continue;
    const v = device.visual;
    boxes.push({ x: v.position.x, y: v.position.y, w: v.size.width, h: v.size.height });
    const href = await imageDataUrl(device.imageAssetId);
    if (href) {
      parts.push(
        `<image x="${v.position.x}" y="${v.position.y}" width="${v.size.width}" height="${v.size.height}" href="${href}"/>`,
      );
    } else {
      parts.push(
        `<rect x="${v.position.x}" y="${v.position.y}" width="${v.size.width}" height="${
          v.size.height
        }" rx="6" fill="${token("token:surface-2")}" stroke="${token(
          "token:border-strong",
        )}"/>`,
      );
    }
    // Type label then the user's own text, matching the canvas layout.
    const category = deviceCategoryOf(device.category);
    parts.push(
      text(v.position.x + v.size.width / 2, v.position.y + v.size.height / 2 + 4, category.label, {
        anchor: "middle",
        fill: token(category.color),
      }),
      text(v.position.x + v.size.width / 2, v.position.y + v.size.height / 2 + 20, device.name, {
        anchor: "middle",
      }),
    );
  }

  // ---- files ----
  for (const file of doc.files) {
    if (!keep(file.id)) continue;
    const v = file.visual;
    boxes.push({ x: v.position.x, y: v.position.y, w: v.size.width, h: v.size.height });
    parts.push(
      `<rect x="${v.position.x}" y="${v.position.y}" width="${v.size.width}" height="${
        v.size.height
      }" rx="6" fill="${token("token:surface")}" stroke="${token(file.visual.color)}"${
        v.borderStyle === "dashed" ? ' stroke-dasharray="6 4"' : ""
      }/>`,
      text(v.position.x + v.size.width / 2, v.position.y + v.size.height / 2 + 4, fileTypeOf(file.fileType).label, {
        anchor: "middle",
        fill: token(file.visual.color),
      }),
      text(v.position.x + v.size.width / 2, v.position.y + v.size.height / 2 + 20, file.name, {
        anchor: "middle",
      }),
    );
  }

  // ---- node cards ----
  const cardTops = new Map<string, { x: number; y: number; w: number; h: number }>();
  // Frames go behind the cards, so remember where the cards start.
  const beforeCards = parts.length;
  for (const node of doc.nodes) {
    if (!keep(node.id)) continue;
    const v = node.visual;
    const width = v.width;
    const height = cardHeight(doc, node.id);
    const box = { x: v.position.x, y: v.position.y, w: width, h: height };
    cardTops.set(node.id, box);
    boxes.push(box);
    const pkg = node.packageId ? (doc.packages.find((p) => p.id === node.packageId) ?? null) : null;

    parts.push(
      `<rect x="${box.x}" y="${box.y}" width="${width}" height="${height}" rx="6" fill="${token(
        "token:surface",
      )}" stroke="${token("token:border-strong")}"/>`,
      text(box.x + 12, box.y + 20, node.executable, { font: FONT_BRAND, size: 15, weight: 500 }),
      text(box.x + 12, box.y + 38, `${pkg?.namespace ?? ""}/${node.nodeName}`, {
        font: FONT_BRAND,
        size: 13,
        weight: 500,
        fill: token("token:text-muted"),
      }),
    );

    let cursor = box.y + CARD_HEADER;
    const endpoints = doc.endpoints.filter((e) => e.nodeId === node.id);
    for (const role of ROLE_ORDER) {
      const rows = endpoints.filter((e) => e.role === role);
      if (rows.length === 0) continue;
      parts.push(
        `<line x1="${box.x}" y1="${cursor}" x2="${box.x + width}" y2="${cursor}" stroke="${token(
          "token:border",
        )}"/>`,
        text(box.x + 12, cursor + 14, role.toUpperCase(), {
          size: 11,
          weight: 700,
          fill: token(roleColor(role).replace("var(--", "token:").replace(")", "")),
        }),
      );
      cursor += SECTION_HEADER;
      for (const endpoint of rows) {
        const label = resolveEndpointName(endpoint, node, pkg);
        parts.push(
          text(
            box.x + 12,
            cursor + 15,
            `${label} : ${shortType(endpoint.interface, doc.settings.showInterfacePackagePrefix)}`,
            { font: FONT_MONO, size: 13 },
          ),
        );
        cursor += ROW;
      }
      cursor += 8;
    }
  }

  // ---- package frames: fitted around their members, as on the canvas ----
  const frameParts: string[] = [];
  for (const pkg of doc.packages) {
    if (!pkg.visual.showFrame) continue;
    const members = doc.nodes.filter((n) => n.packageId === pkg.id && cardTops.has(n.id));
    if (!members.length) continue;
    let left = Infinity, top = Infinity, right = -Infinity, bottom = -Infinity;
    for (const m of members) {
      const b = cardTops.get(m.id)!;
      left = Math.min(left, b.x);
      top = Math.min(top, b.y);
      right = Math.max(right, b.x + b.w);
      bottom = Math.max(bottom, b.y + b.h);
    }
    const x = left - FRAME_PADDING;
    const y = top - FRAME_PADDING - FRAME_HEADER;
    const w = right - left + FRAME_PADDING * 2;
    const h = bottom - top + FRAME_PADDING * 2 + FRAME_HEADER;
    const color = pkg.visual.color || "#FD5E02";
    boxes.push({ x, y, w, h });
    frameParts.push(
      `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="10" fill="rgb(127 127 127 / 0.05)" stroke="${color}" stroke-width="1.5" stroke-dasharray="6 4"/>`,
      text(x + 12, y + 20, pkg.name, { size: 13, weight: 600, fill: color }),
    );
  }
  parts.splice(beforeCards, 0, ...frameParts);

  // ---- edges: the same orthogonal route the canvas draws ----
  const rectOf = (id: string) => {
    const box = cardTops.get(id);
    if (box) return { x: box.x, y: box.y, width: box.w, height: box.h };
    const other =
      doc.devices.find((d) => d.id === id) ??
      doc.files.find((f) => f.id === id) ??
      doc.annotations.find((a) => a.id === id);
    if (!other) return null;
    return {
      x: other.visual.position.x,
      y: other.visual.position.y,
      width: other.visual.size.width,
      height: other.visual.size.height,
    };
  };

  /** The side a line leaves from when the connection never stored one. */
  const facing = (from: Rect, to: Rect): Side => {
    const dx = to.x + to.width / 2 - (from.x + from.width / 2);
    const dy = to.y + to.height / 2 - (from.y + from.height / 2);
    if (Math.abs(dx) >= Math.abs(dy)) return dx >= 0 ? "right" : "left";
    return dy >= 0 ? "bottom" : "top";
  };

  const arrowStyle = (visual: EdgeVisual, end: "start" | "end") =>
    (end === "end" ? visual.arrowEndStyle : visual.arrowStartStyle) ??
    ((end === "end" ? visual.arrowEnd : visual.arrowStart) ? "filled" : "none");

  // One marker per colour and shape actually used, so an arrowhead matches its
  // line instead of relying on context-stroke, which many renderers ignore.
  const markers = new Map<string, string>();
  const markerFor = (color: string, filled: boolean) => {
    const id = `arrow-${filled ? "f" : "o"}-${color.replace(/[^a-zA-Z0-9]/g, "")}`;
    if (!markers.has(id)) {
      markers.set(
        id,
        `<marker id="${id}" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">` +
          `<path d="M 0 0 L 10 5 L 0 10${filled ? " z" : ""}" fill="${
            filled ? color : "none"
          }" stroke="${color}" stroke-width="1.5"/></marker>`,
      );
    }
    return id;
  };

  for (const connection of doc.connections) {
    if (!keep(connection.sourceElementId) || !keep(connection.targetElementId)) continue;
    if (connection.visual.hidden) continue;
    const from = rectOf(connection.sourceElementId);
    const to = rectOf(connection.targetElementId);
    if (!from || !to) continue;

    const visual = connection.visual;
    const sourceSide = (visual.sourceHandle && visual.sourceHandle !== "auto"
      ? visual.sourceHandle
      : facing(from, to)) as Side;
    const targetSide = (visual.targetHandle && visual.targetHandle !== "auto"
      ? visual.targetHandle
      : facing(to, from)) as Side;

    const { points } = route(
      { point: anchorPoint(from, sourceSide, visual.sourceOffset ?? 0.5).point, side: sourceSide },
      { point: anchorPoint(to, targetSide, visual.targetOffset ?? 0.5).point, side: targetSide },
      visual.segmentOffsets ?? [],
    );

    const color = token(visual.color ?? "token:text-muted");
    const width = visual.strokeWidth ?? 1.5;
    const lineStyle = visual.lineStyle ?? (visual.dashed ? "dashed" : "solid");
    const dash =
      lineStyle === "dashed"
        ? ` stroke-dasharray="${width > 2 ? "10 6" : "6 4"}"`
        : lineStyle === "dotted"
          ? ` stroke-dasharray="0.1 ${Math.max(3, width * 2.5)}" stroke-linecap="round"`
          : "";
    const startStyle = arrowStyle(visual, "start");
    const endStyle = arrowStyle(visual, "end");

    if (width > 0) {
      parts.push(
        `<path d="${toPath(points)}" fill="none" stroke="${color}" stroke-width="${width}"${dash}` +
          (startStyle === "none"
            ? ""
            : ` marker-start="url(#${markerFor(color, startStyle === "filled")})"`) +
          (endStyle === "none"
            ? ""
            : ` marker-end="url(#${markerFor(color, endStyle === "filled")})"`) +
          `/>`,
      );
    }

    if (connection.label) {
      const at = midpointOf(points);
      parts.push(
        text(at.x, at.y - 4, connection.label, {
          font: FONT_MONO,
          size: 12,
          anchor: "middle",
          fill: color,
        }),
      );
    }
  }

  if (boxes.length === 0) throw new Error("Nothing to export.");
  const minX = Math.min(...boxes.map((b) => b.x)) - options.padding;
  const minY = Math.min(...boxes.map((b) => b.y)) - options.padding;
  const maxX = Math.max(...boxes.map((b) => b.x + b.w)) + options.padding;
  const maxY = Math.max(...boxes.map((b) => b.y + b.h)) + options.padding;
  const width = Math.round(maxX - minX);
  const height = Math.round(maxY - minY);
  const scale = options.scale > 0 ? options.scale : 1;
  const outWidth = Math.round(width * scale);
  const outHeight = Math.round(height * scale);

  const grid = options.includeGrid
    ? `<pattern id="grid" width="16" height="16" patternUnits="userSpaceOnUse"><circle cx="1" cy="1" r="1" fill="${token(
        "token:dot",
      )}"/></pattern><rect x="${minX}" y="${minY}" width="${width}" height="${height}" fill="url(#grid)"/>`
    : "";

  const background = options.transparent
    ? ""
    : `<rect x="${minX}" y="${minY}" width="${width}" height="${height}" fill="${
        options.backgroundColor || token("token:bg-canvas")
      }"/>`;

  // "Text as paths" is not a real vectorisation — without a font parser the
  // honest fallback is to keep the glyphs and state it in the file.
  const note = options.textAsPaths
    ? `<!-- text kept as <text>: converting to outlines needs a font parser, which this build does not bundle -->`
    : "";

  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${outWidth}" height="${outHeight}" viewBox="${minX} ${minY} ${width} ${height}">`,
    note,
    `<defs>${[...markers.values()].join("")}</defs>`,
    background,
    grid,
    ...parts,
    "</svg>",
  ].join("\n");
}

export const svgDimensions = (svg: string) => {
  const match = /width="(\d+)" height="(\d+)"/.exec(svg);
  return match ? { width: Number(match[1]), height: Number(match[2]) } : null;
};
