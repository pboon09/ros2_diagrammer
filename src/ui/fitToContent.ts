import { resolveEndpointName } from "../model/resolve.js";
import { shortType } from "../flow/roles.js";
import { transaction, useDocumentStore } from "../store/documentStore.js";

const CARD_MIN = 260;
const CARD_MAX = 520;
const CARD_PADDING = 24 + 12; // 12px each side plus the endpoint dot column

/** Measures a string in a given font without laying anything out. */
let scratch: CanvasRenderingContext2D | null = null;
function textWidth(text: string, font: string): number {
  if (!scratch) scratch = document.createElement("canvas").getContext("2d");
  if (!scratch) return text.length * 7;
  scratch.font = font;
  return scratch.measureText(text).width;
}

/**
 * Sizes an element to exactly what it holds. A later manual resize still wins,
 * because this only writes the same width/size field the handles write.
 */
export function fitToContent(ids: string[]) {
  const store = useDocumentStore.getState();
  const doc = store.doc;

  transaction(() => {
    for (const id of ids) {
      const node = doc.nodes.find((n) => n.id === id);
      if (node) {
        const pkg = node.packageId
          ? (doc.packages.find((p) => p.id === node.packageId) ?? null)
          : null;
        const rows = doc.endpoints
          .filter((e) => e.nodeId === node.id)
          .map(
            (e) =>
              `${resolveEndpointName(e, node, pkg)} : ${shortType(
                e.interface,
                doc.settings.showInterfacePackagePrefix,
              )}`,
          );
        const header = Math.max(
          textWidth(node.executable, "500 15px Rubik, system-ui, sans-serif"),
          textWidth(`${pkg?.namespace ?? ""}/${node.nodeName}`, "500 13px Rubik, system-ui, sans-serif"),
        );
        const widest = rows.reduce(
          (max, row) => Math.max(max, textWidth(row, "500 13px 'Ubuntu Mono', monospace")),
          header,
        );
        store.updateNode(node.id, {
          visual: {
            ...node.visual,
            width: Math.round(
              Math.min(CARD_MAX, Math.max(CARD_MIN, widest + CARD_PADDING)),
            ),
          },
        });
        continue;
      }

      const annotation = doc.annotations.find((a) => a.id === id);
      if (annotation && annotation.kind === "text") {
        const width = textWidth(
          annotation.text,
          `${annotation.visual.fontWeight} ${annotation.visual.fontSize}px DM Sans, system-ui, sans-serif`,
        );
        store.updateAnnotation(annotation.id, {
          visual: {
            ...annotation.visual,
            size: {
              width: Math.max(40, Math.round(width + 8)),
              height: Math.max(20, Math.round(annotation.visual.fontSize * 1.6)),
            },
          },
        });
        continue;
      }

      const file = doc.files.find((f) => f.id === id);
      if (file) {
        const width =
          textWidth(file.name, "13px DM Sans, system-ui, sans-serif") +
          textWidth(file.fileType, "12px DM Sans, system-ui, sans-serif") +
          40;
        store.updateFile(file.id, {
          visual: {
            ...file.visual,
            size: { width: Math.round(Math.max(120, width)), height: 48 },
          },
        });
        continue;
      }

      const device = doc.devices.find((d) => d.id === id);
      if (device) {
        const label = textWidth(device.name, "13px DM Sans, system-ui, sans-serif");
        const side = Math.round(Math.max(64, Math.min(240, label + 24)));
        store.updateDevice(device.id, {
          visual: { ...device.visual, size: { width: side, height: side } },
        });
      }
    }
  });
}
