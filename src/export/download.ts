export function downloadText(
  filename: string,
  text: string,
  mime = "application/json",
) {
  downloadBlob(filename, new Blob([text], { type: mime }));
}

export function downloadBlob(filename: string, blob: Blob) {
  downloadUrl(filename, URL.createObjectURL(blob), true);
}

export const fileSafeName = (name: string) =>
  name.replace(/[^\w.-]+/g, "_") || "diagram";

export const blobToDataUrl = (blob: Blob) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });

export function downloadUrl(filename: string, url: string, revoke = false) {
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.rel = "noopener";
  anchor.style.display = "none";
  document.body.appendChild(anchor);
  anchor.click();
  setTimeout(() => {
    anchor.remove();
    if (revoke) URL.revokeObjectURL(url);
  }, 1000);
}

export function downloadDataUrl(filename: string, dataUrl: string) {
  downloadUrl(filename, dataUrl);
}
