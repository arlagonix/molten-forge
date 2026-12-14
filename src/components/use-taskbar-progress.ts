import { useEffect } from "react";
import { getCurrentWindow, ProgressBarStatus } from "@tauri-apps/api/window";

/** Native window chrome is a projection of runtime state, never a run timer. */
export function useTaskbarProgress(busy: boolean) {
  useEffect(() => {
    void getCurrentWindow().setProgressBar({
      status: busy ? ProgressBarStatus.Indeterminate : ProgressBarStatus.None,
    }).catch(error => console.warn("Taskbar progress unavailable", error));
  }, [busy]);

  useEffect(() => {
    const clearAttention = () => {
      if (!document.hidden && document.hasFocus()) {
        void getCurrentWindow().requestUserAttention(null).catch(() => {});
      }
    };
    window.addEventListener("focus", clearAttention);
    document.addEventListener("visibilitychange", clearAttention);
    clearAttention();
    return () => {
      window.removeEventListener("focus", clearAttention);
      document.removeEventListener("visibilitychange", clearAttention);
    };
  }, []);
}
