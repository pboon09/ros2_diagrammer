import type { DiagramDocument } from "../model/types.js";
import { resolvedColor } from "../components/ColorPicker.tsx";
import { paint, token } from "./svg/colors.js";
import { keeper, live } from "./svg/geometry.js";
import { contentBounds } from "./svg/bounds.js";
import { serialize } from "./svg/serialize.js";
import { edgeMarkers } from "./svg/markers.js";
import { annotationFromModel, cardsFromModel } from "./svg/model.js";

export { contentBounds };

export interface SvgOptions {
  scale: number;
  padding: number;
  transparent: boolean;
  backgroundColor: string;
  includeGrid: boolean;
  selectionOnly: boolean;
  selection: string[];
  textAsPaths: boolean;
}

export async function exportSvg(doc: DiagramDocument, options: SvgOptions): Promise<string> {
  const keep = keeper(doc, options);
  const geo = live();
  const frames: string[] = [];
  const annotations: { z: number; svg: string[] }[] = [];
  const shapes: string[] = [];
  const edges: string[] = [];
  const labels: string[] = [];
  const defs = new Map<string, string>();

  if (geo) {
    for (const el of Array.from(document.querySelectorAll<HTMLElement>(".react-flow__node[data-id]"))) {
      const id = el.dataset.id!;
      if (!keep(id)) continue;
      const annotation = doc.annotations.find((a) => a.id === id);
      if (annotation?.visual.rotation) {
        annotations.push({ z: annotation.visual.zIndex, svg: await annotationFromModel(annotation) });
        continue;
      }
      const out: string[] = [];
      await serialize(el, geo, out);
      if (el.classList.contains("react-flow__node-packageFrame")) frames.push(...out);
      else if (annotation) annotations.push({ z: annotation.visual.zIndex, svg: out });
      else shapes.push(...out);
    }

    for (const g of Array.from(document.querySelectorAll<SVGGElement>("[data-export-edge]"))) {
      if (!keep(g.dataset.source!) || !keep(g.dataset.target!)) continue;
      const wrapper = g.closest(".react-flow__edge");
      if (wrapper && getComputedStyle(wrapper).display === "none") continue;
      const path = g.parentElement?.querySelector<SVGPathElement>("path.react-flow__edge-path");
      if (!path) continue;
      const cs = getComputedStyle(path);
      const width = parseFloat(cs.strokeWidth) || 1.5;
      if (width <= 0) continue;
      const dash = cs.strokeDasharray && cs.strokeDasharray !== "none" ? ` stroke-dasharray="${cs.strokeDasharray.replace(/px/g, "")}"` : "";
      const markers = edgeMarkers(path, defs);
      edges.push(`<path d="${path.getAttribute("d")}" fill="none"${paint("stroke", cs.stroke)} stroke-width="${width}"${dash}${markers}/>`);
      for (const dot of Array.from(g.parentElement?.querySelectorAll<SVGCircleElement>("circle[data-export-dot]") ?? [])) {
        edges.push(
          `<circle cx="${dot.getAttribute("cx")}" cy="${dot.getAttribute("cy")}" r="${dot.getAttribute("r")}"${paint("fill", getComputedStyle(dot).fill)}/>`,
        );
      }

      const label = document.querySelector<HTMLElement>(`.edge-label[data-edge-id="${CSS.escape(g.dataset.exportEdge!)}"]`);
      if (label) await serialize(label, geo, labels);
    }
  } else {
    shapes.push(...cardsFromModel(doc, keep));
  }

  const bounds = contentBounds(doc, options);
  if (!bounds) throw new Error("Nothing to export.");
  const { x: minX, y: minY, width, height } = bounds;
  const scale = options.scale > 0 ? options.scale : 1;

  const grid = options.includeGrid
    ? `<pattern id="grid" width="16" height="16" patternUnits="userSpaceOnUse"><circle cx="1" cy="1" r="1" fill="${token("token:dot")}"/></pattern><rect x="${minX}" y="${minY}" width="${width}" height="${height}" fill="url(#grid)"/>`
    : "";
  const background = options.transparent
    ? ""
    : `<rect x="${minX}" y="${minY}" width="${width}" height="${height}"${paint("fill", resolvedColor(options.backgroundColor || "token:bg-canvas"))}/>`;
  const note = options.textAsPaths
    ? `<!-- text kept as <text>: converting to outlines needs a font parser, which this build does not bundle -->`
    : "";

  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${Math.round(width * scale)}" height="${Math.round(height * scale)}" viewBox="${minX} ${minY} ${width} ${height}">`,
    note,
    `<defs><style>text{white-space:pre}</style>${[...defs.values()].join("")}</defs>`,
    background,
    grid,
    ...frames,
    ...annotations.sort((a, b) => a.z - b.z).flatMap((a) => a.svg),
    ...edges,
    ...shapes,
    ...labels,
    "</svg>",
  ].join("\n");
}

export const svgDimensions = (svg: string) => {
  const match = /width="(\d+)" height="(\d+)"/.exec(svg);
  return match ? { width: Number(match[1]), height: Number(match[2]) } : null;
};
