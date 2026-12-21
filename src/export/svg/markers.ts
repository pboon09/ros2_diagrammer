import { solid } from "./colors.js";

export function edgeMarkers(path: SVGPathElement, defs: Map<string, string>): string {
  return (["marker-start", "marker-end"] as const)
    .map((attr) => {
      const ref = path.getAttribute(attr) ?? "";
      const id = /url\((['"]?)#(.+)\1\)\s*$/.exec(ref)?.[2];
      let marker: HTMLElement | null = null;
      if (id) {
        try {
          marker = document.getElementById(id) ?? document.getElementById(decodeURIComponent(id));
        } catch {
          marker = document.getElementById(id);
        }
      }
      if (!marker) return "";
      const safe = `m${defs.size}`;
      const known = [...defs.entries()].find(([, v]) => v.includes(`data-src="${id}"`));
      if (known) return ` ${attr}="url(#${known[0]})"`;
      const clone = marker.cloneNode(true) as SVGMarkerElement;
      clone.setAttribute("id", safe);
      clone.setAttribute("data-src", id!);
      const originals = Array.from(marker.querySelectorAll("*"));
      Array.from(clone.querySelectorAll("*")).forEach((child, i) => {
        const style = getComputedStyle(originals[i]!);
        const fill = solid(style.fill);
        const stroke = solid(style.stroke);
        child.removeAttribute("style");
        child.removeAttribute("class");
        child.setAttribute("fill", fill?.hex ?? "none");
        if (stroke) child.setAttribute("stroke", stroke.hex);
        child.setAttribute("stroke-width", String(parseFloat(style.strokeWidth) || 1));
        child.setAttribute("stroke-linecap", "round");
        child.setAttribute("stroke-linejoin", "round");
      });
      defs.set(safe, clone.outerHTML);
      return ` ${attr}="url(#${safe})"`;
    })
    .join("");
}
