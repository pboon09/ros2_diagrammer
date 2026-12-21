export const FONT_UI = "system-ui, -apple-system, 'Segoe UI', 'Noto Sans', Ubuntu, Arial, sans-serif";
export const FONT_MONO = "ui-monospace, 'SF Mono', Menlo, Consolas, 'DejaVu Sans Mono', monospace";

export const CARD_HEADER = 56;
export const SECTION_HEAD = 25;
export const ROW = 21;
export const SECTION_TAIL = 7;

export const escape = (text: string) =>
  text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export async function dataUrl(src: string): Promise<string | null> {
  if (src.startsWith("data:")) return src;
  try {
    const blob = await (await fetch(src)).blob();
    return await new Promise((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result as string);
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
}
