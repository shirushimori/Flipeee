let toastTimer: number | null = null;

export function toast(message: string, duration = 2600) {
  const el = document.getElementById("toast");
  if (!el) return;
  el.textContent = message;
  el.classList.remove("hidden");
  if (toastTimer) window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => el.classList.add("hidden"), duration);
}

export function confirmDialog(title: string, text: string, okLabel = "Delete"): Promise<boolean> {
  return new Promise((resolve) => {
    const scrim = document.getElementById("confirm-dialog");
    const titleEl = document.getElementById("confirm-title");
    const textEl = document.getElementById("confirm-text");
    const ok = document.getElementById("confirm-ok");
    const cancel = document.getElementById("confirm-cancel");
    if (!scrim || !ok || !cancel) {
      resolve(false);
      return;
    }
    if (titleEl) titleEl.textContent = title;
    if (textEl) textEl.textContent = text;
    ok.textContent = okLabel;
    scrim.classList.remove("hidden");

    const close = (result: boolean) => {
      scrim.classList.add("hidden");
      ok.removeEventListener("click", onOk);
      cancel.removeEventListener("click", onCancel);
      scrim.removeEventListener("click", onScrim);
      document.removeEventListener("keydown", onKey);
      resolve(result);
    };
    const onOk = () => close(true);
    const onCancel = () => close(false);
    const onScrim = (e: Event) => {
      if (e.target === scrim) close(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopImmediatePropagation();
        close(false);
      }
    };
    ok.addEventListener("click", onOk);
    cancel.addEventListener("click", onCancel);
    scrim.addEventListener("click", onScrim);
    document.addEventListener("keydown", onKey);
  });
}

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}
