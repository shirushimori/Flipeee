let tauriWindow: typeof import("@tauri-apps/api/window") | null = null;
let windowLoad: Promise<void> | null = null;

function loadWindowApi(): Promise<void> {
  if (!windowLoad) {
    windowLoad = import("@tauri-apps/api/window")
      .then((mod) => {
        tauriWindow = mod;
      })
      .catch(() => {
        tauriWindow = null;
      });
  }
  return windowLoad;
}
void loadWindowApi();

let showSeconds = true;
let use24Hour = true;
let showDate = true;
let timerId: number | null = null;
let lastValues: Record<string, string> = {};
let isFullscreen = false;

function pad(n: number): string {
  return n.toString().padStart(2, "0");
}

function isAndroid(): boolean {
  return /Android/i.test(navigator.userAgent);
}

function cards(unit: string): HTMLElement[] {
  return Array.from(document.querySelectorAll<HTMLElement>(`.flip-card[data-unit="${unit}"]`));
}

function flipMs(): number {
  const raw = getComputedStyle(document.documentElement).getPropertyValue("--flip-duration").trim();
  const n = parseFloat(raw);
  return Number.isFinite(n) ? n * 1000 + 80 : 650;
}

function ensureFlaps(card: HTMLElement) {
  if (card.querySelector(".flap-top")) return;
  card.insertAdjacentHTML(
    "beforeend",
    '<div class="half top flap-top"><span class="num">00</span></div>' +
      '<div class="half bottom flap-bottom"><span class="num">00</span></div>'
  );
}

function setUnit(unit: string, value: string) {
  const prev = lastValues[unit];
  if (prev === value) return;

  for (const card of cards(unit)) {
    ensureFlaps(card);
    const staticTop = card.querySelector<HTMLElement>(".half.top.static .num");
    const staticBottom = card.querySelector<HTMLElement>(".half.bottom.static .num");
    const flapTop = card.querySelector<HTMLElement>(".flap-top .num");
    const flapBottom = card.querySelector<HTMLElement>(".flap-bottom .num");
    if (!staticTop || !staticBottom || !flapTop || !flapBottom) continue;

    if (prev === undefined) {
      staticTop.textContent = value;
      staticBottom.textContent = value;
      flapTop.textContent = value;
      flapBottom.textContent = value;
      continue;
    }

    // 直前のフリップが残っている場合は即座に確定させる
    card.classList.remove("flipping");
    staticTop.textContent = value;
    staticBottom.textContent = prev;
    flapTop.textContent = prev;
    flapBottom.textContent = value;

    void card.offsetWidth;
    card.classList.add("flipping");

    const token = String(Date.now()) + Math.random();
    card.dataset.flipToken = token;
    window.setTimeout(() => {
      if (card.dataset.flipToken !== token) return;
      staticTop.textContent = value;
      staticBottom.textContent = value;
      card.classList.remove("flipping");
    }, flipMs());
  }

  lastValues[unit] = value;
}

function applySecondsVisibility() {
  const app = document.getElementById("app");
  if (!app) return;
  app.classList.toggle("hide-seconds", !showSeconds);
}

function updateClock() {
  const now = new Date();
  const hour24 = now.getHours();
  const hour = use24Hour ? hour24 : hour24 % 12 || 12;
  setUnit("hours", pad(hour));
  setUnit("minutes", pad(now.getMinutes()));
  if (showSeconds) setUnit("seconds", pad(now.getSeconds()));
  updateMeta(now);
}

// 日付と AM/PM の表示を更新する
function updateMeta(now: Date) {
  const period = now.getHours() < 12 ? "AM" : "PM";
  document.querySelectorAll<HTMLElement>("[data-clock-period]").forEach((el) => {
    el.textContent = period;
    el.classList.toggle("hidden", use24Hour);
  });

  const lang = document.documentElement.lang === "ja" ? "ja-JP" : "en-US";
  const label = now.toLocaleDateString(lang, { weekday: "short", month: "short", day: "numeric" });
  document.querySelectorAll<HTMLElement>("[data-clock-date]").forEach((el) => {
    el.textContent = label;
    el.classList.toggle("hidden", !showDate);
  });
}

export function setClockOptions(opts: { showSeconds?: boolean; use24Hour?: boolean; showDate?: boolean }) {
  if (typeof opts.showSeconds === "boolean") {
    showSeconds = opts.showSeconds;
    applySecondsVisibility();
    if (showSeconds) setUnit("seconds", pad(new Date().getSeconds()));
  }
  if (typeof opts.use24Hour === "boolean") use24Hour = opts.use24Hour;
  if (typeof opts.showDate === "boolean") showDate = opts.showDate;
  updateClock();
}

export function startClock() {
  applySecondsVisibility();
  lastValues = {};
  updateClock();
  if (timerId) window.clearInterval(timerId);
  timerId = window.setInterval(updateClock, 250);
}

function applyFullscreenState(full: boolean) {
  isFullscreen = full;
  document.getElementById("app")?.classList.toggle("is-fullscreen", full);
}

export async function toggleFullscreen() {
  await loadWindowApi();
  try {
    if (tauriWindow) {
      const win = tauriWindow.getCurrentWindow();
      const next = !(await win.isFullscreen());
      await win.setFullscreen(next);
      applyFullscreenState(next);
      return;
    }
  } catch {
    // ブラウザへフォールバック
  }
  if (!document.fullscreenElement) {
    await document.documentElement.requestFullscreen?.();
    applyFullscreenState(true);
  } else {
    await document.exitFullscreen?.();
    applyFullscreenState(false);
  }
}

export async function exitFullscreen() {
  await loadWindowApi();
  try {
    if (tauriWindow) {
      const win = tauriWindow.getCurrentWindow();
      if (await win.isFullscreen()) await win.setFullscreen(false);
      applyFullscreenState(false);
      return;
    }
  } catch {
    // 何もしない
  }
  if (document.fullscreenElement) await document.exitFullscreen?.();
  applyFullscreenState(false);
}

export function bindFullscreenSync() {
  document.addEventListener("fullscreenchange", () => {
    applyFullscreenState(!!document.fullscreenElement);
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && isFullscreen) void exitFullscreen();
  });
}

export async function minimizeWindow() {
  await loadWindowApi();
  try {
    if (tauriWindow) await tauriWindow.getCurrentWindow().minimize();
  } catch {
    // 何もしない
  }
}

export async function closeWindow() {
  await loadWindowApi();
  try {
    if (tauriWindow) {
      await tauriWindow.getCurrentWindow().close();
      return;
    }
  } catch {
    // 何もしない
  }
  window.close();
}

export async function enterPipWindow() {
  await loadWindowApi();
  try {
    if (!tauriWindow || isAndroid()) return;
    const win = tauriWindow.getCurrentWindow();
    await win.setAlwaysOnTop(true);
    await win.setDecorations(false);
    await win.setSize({ type: "Logical", width: 580, height: 320 } as any);
    const x = Math.max(0, window.screen.availWidth - 600);
    await win.setPosition({ type: "Logical", x, y: 24 } as any);
  } catch {
    // ブラウザでは画面だけ切り替える
  }
}

export async function exitPipWindow() {
  await loadWindowApi();
  try {
    if (!tauriWindow || isAndroid()) return;
    const win = tauriWindow.getCurrentWindow();
    await win.setAlwaysOnTop(false);
    await win.setDecorations(false);
    await win.setSize({ type: "Logical", width: 1280, height: 800 } as any);
    await win.center();
  } catch {
    // 何もしない
  }
}

export async function startWindowDrag() {
  await loadWindowApi();
  try {
    if (tauriWindow) await tauriWindow.getCurrentWindow().startDragging();
  } catch {
    // 何もしない
  }
}
