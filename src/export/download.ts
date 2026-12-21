export function downloadText(
  filename: string,
  text: string,
  mime = "application/json",
) {
  downloadUrl(
    filename,
    URL.createObjectURL(new Blob([text], { type: mime })),
    true,
  );
}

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
