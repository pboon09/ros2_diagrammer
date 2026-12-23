import { toPng } from "html-to-image";
import type { DiagramDocument } from "../model/types.js";
import { contentBounds } from "./svg/bounds.js";
import { resolvedColor } from "../components/ColorPicker.tsx";

export interface PngOptions {
  scale: number;
  transparent: boolean;
  backgroundColor: string;
  selectionOnly: boolean;
  includeGrid: boolean;
  padding: number;
}

const cssVar = (name: string) =>
  getComputedStyle(document.documentElement).getPropertyValue(name).trim();

export async function exportPng(
  options: PngOptions,
  doc?: DiagramDocument,
  selection: string[] = [],
): Promise<string> {
  const viewport = document.querySelector<HTMLElement>(".react-flow__viewport");
  if (!viewport) throw new Error("Canvas is not mounted.");

  if (options.selectionOnly && !document.querySelector(".react-flow__node.selected")) {
    throw new Error("Nothing is selected.");
  }

  const content = doc
    ? contentBounds(doc, {
        padding: options.padding,
        selectionOnly: options.selectionOnly,
        selection,
      })
    : null;
  const framing = content
    ? {
        width: Math.round(content.width * options.scale),
        height: Math.round(content.height * options.scale),
        style: {
          transform: `scale(${options.scale}) translate(${-content.x}px, ${-content.y}px)`,
          transformOrigin: "top left",
        },
        pixelRatio: 1,
      }
    : { pixelRatio: options.scale };

  document.documentElement.classList.add("is-exporting");
  try {
    return await toPng(viewport, {
      ...framing,
      ...(options.transparent
        ? {}
        : {
            backgroundColor: options.backgroundColor
              ? resolvedColor(options.backgroundColor)
              : cssVar("--bg-canvas"),
          }),
      filter: (element) => {
        if (!(element instanceof HTMLElement)) return true;
        if (element.dataset.exportIgnore !== undefined) return false;
        const className = element.className?.toString?.() ?? "";
        if (
          !options.includeGrid &&
          className.includes("react-flow__background")
        ) {
          return false;
        }
        return !(
          className.includes("react-flow__minimap") ||
          className.includes("react-flow__controls") ||
          className.includes("react-flow__handle") ||
          className.includes("react-flow__resize-control")
        );
      },
    });
  } finally {
    document.documentElement.classList.remove("is-exporting");
  }
}
