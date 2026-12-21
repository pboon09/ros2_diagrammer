import { finalEndpointName } from "../../model/resolve.js";
import type { DiagramDocument } from "../../model/types.js";
import { db } from "../../store/db.js";
import { ROLE_ORDER, roleColor, shortType } from "../../canvas/roles.js";
import { token } from "./colors.js";
import { cardHeight } from "./bounds.js";
import { CARD_HEADER, FONT_MONO, FONT_UI, ROW, SECTION_HEAD, SECTION_TAIL, dataUrl, escape } from "./shared.js";

export async function annotationFromModel(annotation: DiagramDocument["annotations"][number]): Promise<string[]> {
  const v = annotation.visual;
  const { x, y } = v.position;
  const rotate = v.rotation ? ` transform="rotate(${v.rotation} ${x + v.size.width / 2} ${y + v.size.height / 2})"` : "";
  if (annotation.kind === "text") {
    const anchor = v.align === "center" ? "middle" : v.align === "right" ? "end" : "start";
    const tx = v.align === "center" ? x + v.size.width / 2 : v.align === "right" ? x + v.size.width : x;
    return [
      `<text x="${tx}" y="${y + v.fontSize}" font-family="${FONT_UI}" font-size="${v.fontSize}" font-weight="${v.fontWeight}" fill="${token(v.color)}" text-anchor="${anchor}"${rotate}>${escape(annotation.text)}</text>`,
    ];
  }
  if (annotation.kind === "image") {
    const asset = annotation.imageAssetId ? await db.assets.get(annotation.imageAssetId) : null;
    const href = asset ? await dataUrl(URL.createObjectURL(asset.blob)) : null;
    return href ? [`<image x="${x}" y="${y}" width="${v.size.width}" height="${v.size.height}" href="${href}"${rotate}/>`] : [];
  }
  return [
    `<rect x="${x}" y="${y}" width="${v.size.width}" height="${v.size.height}" rx="${v.borderRadius}" fill="${v.fill === "transparent" ? "none" : token(v.fill)}" stroke="${token(v.borderColor)}"${v.borderStyle === "dashed" ? ' stroke-dasharray="6 4"' : ""}${rotate}/>`,
  ];
}

export function cardsFromModel(doc: DiagramDocument, keep: (id: string) => boolean): string[] {
  const parts: string[] = [];
  for (const node of doc.nodes) {
    if (!keep(node.id)) continue;
    const { x, y } = node.visual.position;
    const w = node.visual.width;
    const pkg = node.packageId ? (doc.packages.find((p) => p.id === node.packageId) ?? null) : null;
    parts.push(
      `<rect x="${x + 0.5}" y="${y + 0.5}" width="${w - 1}" height="${cardHeight(doc, node.id) - 1}" rx="4" fill="${token("token:surface")}" stroke="${token("token:border-strong")}"/>`,
      `<text x="${x + 12}" y="${y + 23}" font-family="${FONT_UI}" font-size="14" font-weight="600" fill="${token("token:text")}">${escape(node.executable)}</text>`,
      `<text x="${x + 12}" y="${y + 42}" font-family="${FONT_MONO}" font-size="12.5" fill="${token("token:text-muted")}">${escape(`${pkg?.namespace ?? ""}/${node.nodeName}`)}</text>`,
    );
    let cursor = y + CARD_HEADER;
    for (const role of ROLE_ORDER) {
      const rows = doc.endpoints.filter((e) => e.nodeId === node.id && e.role === role);
      if (!rows.length) continue;
      const color = token(roleColor(role).replace("var(--", "token:").replace(")", ""));
      parts.push(
        `<line x1="${x}" y1="${cursor}" x2="${x + w}" y2="${cursor}" stroke="${token("token:border")}"/>`,
        `<text x="${x + 12}" y="${cursor + 19}" font-family="${FONT_UI}" font-size="10.5" font-weight="700" letter-spacing="0.84" fill="${color}">${role.toUpperCase()}</text>`,
      );
      cursor += SECTION_HEAD;
      for (const e of rows) {
        parts.push(
          `<text x="${x + 12}" y="${cursor + 15}" font-family="${FONT_MONO}" font-size="12.5" fill="${token("token:text")}">${escape(`${finalEndpointName(e, node, pkg)} : ${shortType(e.interface, doc.settings.showInterfacePackagePrefix)}`)}</text>`,
        );
        cursor += ROW;
      }
      cursor += SECTION_TAIL;
    }
  }
  return parts;
}
