import { backgroundMediaBlob, backgroundMediaKind } from "./appearance";

/** Reject unreadable or unsupported media before replacing the saved background. */
export async function validateBackgroundMedia(file: File): Promise<void> {
  const kind = backgroundMediaKind(file);
  if (!kind || file.size === 0) throw new Error("Unsupported or empty background file.");
  const url = URL.createObjectURL(backgroundMediaBlob(file, file));
  const element = kind === "video" ? document.createElement("video") : new Image();
  try {
    await new Promise<void>((resolve, reject) => {
      const readyEvent = element instanceof HTMLVideoElement ? "loadedmetadata" : "load";
      const cleanup = () => {
        window.clearTimeout(timeout);
        element.removeEventListener(readyEvent, success);
        element.removeEventListener("error", failure);
      };
      const success = () => {
        if (element instanceof HTMLVideoElement && (!element.videoWidth || !element.videoHeight)) {
          failure();
          return;
        }
        cleanup();
        resolve();
      };
      const failure = () => { cleanup(); reject(new Error("The webview cannot open this media file or codec.")); };
      const timeout = window.setTimeout(failure, 15_000);
      element.addEventListener(readyEvent, success);
      element.addEventListener("error", failure);
      if (element instanceof HTMLVideoElement) {
        element.preload = "metadata";
        element.muted = true;
      }
      element.src = url;
    });
  } finally {
    element.removeAttribute("src");
    if (element instanceof HTMLVideoElement) element.load();
    URL.revokeObjectURL(url);
  }
}
