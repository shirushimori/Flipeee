import {
  bindFullscreenSync,
  closeWindow,
  enterPipWindow,
  exitFullscreen,
  exitPipWindow,
  minimizeWindow,
  startClock,
  startWindowDrag,
  toggleFullscreen,
} from "./clock";
import { hydrateIcons } from "./icons";
import { initSettings, setSignedIn, updateFocusMinutes } from "./settings";
import { initFocus, refreshFocusViews, startOrResume } from "./focus";
import { initAuth, runSync, signOut, tryAutoSync } from "./auth";

type Screen = "home" | "pip" | "settings" | "login" | "dashboard" | "stats";
type Transition = "fade" | "slide" | "expand";

let currentScreen: Screen = "home";

function $(id: string): HTMLElement | null {
  return document.getElementById(id);
}

function showScreen(name: Screen, transition: Transition = "fade", pushHistory = true) {
  const next = document.getElementById(`view-${name}`);
  if (!next) return;

  document.querySelectorAll<HTMLElement>(".screen").forEach((screen) => {
    screen.classList.remove("active", "enter-fade", "enter-slide", "enter-expand");
  });
  next.classList.add("active", `enter-${transition}`);
  window.setTimeout(() => next.classList.remove(`enter-${transition}`), 420);
  currentScreen = name;
  if (name !== "pip") $("pip-panel")?.removeAttribute("style");
  if (pushHistory) history.pushState({ screen: name }, "");

  if (name === "dashboard" || name === "stats") void loadDataScreen(name);
  if (name === "home") void refreshFocusViews();
}

async function loadDataScreen(name: "dashboard" | "stats") {
  const loading = $(`${name}-loading`);
  const content = $(`${name}-content`);
  loading?.classList.remove("hidden");
  content?.classList.add("hidden");
  const started = performance.now();
  await refreshFocusViews();
  const elapsed = performance.now() - started;
  await new Promise((resolve) => window.setTimeout(resolve, Math.max(0, 220 - elapsed)));
  loading?.classList.add("hidden");
  content?.classList.remove("hidden");
}

function goBack() {
  if (currentScreen === "home") return;
  history.back();
}

function openPip() {
  showScreen("pip", "fade");
  void enterPipWindow();
}

function closePip() {
  void exitPipWindow();
  if (history.state?.screen === "pip") history.back();
  else showScreen("home", "fade");
}

function bindToolbar() {
  document.querySelectorAll<HTMLElement>("[data-toolbar]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const action = btn.dataset.toolbar;
      if (action === "menu") openBubble(btn);
      else if (action === "pip") openPip();
      else if (action === "pip-exit") closePip();
      else if (action === "minimize") void minimizeWindow();
      else if (action === "fullscreen") void toggleFullscreen();
      else if (action === "close") void closeWindow();
    });
  });

  document.querySelectorAll<HTMLElement>("[data-back]").forEach((btn) => {
    btn.addEventListener("click", goBack);
  });
}

function openBubble(trigger: HTMLElement) {
  const rect = trigger.getBoundingClientRect();
  positionBubble(rect.right, rect.bottom + 8, true);
}

// カーソル位置（右クリック）またはボタン位置にメニューを配置する
function positionBubble(anchorRight: number, anchorTop: number, alignRight: boolean) {
  const menu = $("bubble-menu");
  if (!menu) return;
  menu.classList.remove("hidden");
  const width = menu.offsetWidth;
  const height = menu.offsetHeight;
  const maxLeft = window.innerWidth - width - 8;
  const left = alignRight ? anchorRight - width : anchorRight;
  menu.style.left = `${Math.round(Math.min(Math.max(8, left), Math.max(8, maxLeft)))}px`;
  menu.style.top = `${Math.round(Math.min(anchorTop, window.innerHeight - height - 8))}px`;
  menu.style.right = "auto";
}

function openBubbleAt(x: number, y: number) {
  positionBubble(x, y, false);
}

function closeBubble() {
  $("bubble-menu")?.classList.add("hidden");
}

function bindBubble() {
  document.querySelectorAll<HTMLElement>("[data-menu]").forEach((item) => {
    item.addEventListener("click", () => {
      const target = item.dataset.menu as Screen | undefined;
      closeBubble();
      if (target) showScreen(target, "expand");
    });
  });

  document.addEventListener("click", (e) => {
    const menu = $("bubble-menu");
    if (!menu || menu.classList.contains("hidden")) return;
    const target = e.target as HTMLElement;
    if (!target.closest("#bubble-menu") && !target.closest('[data-toolbar="menu"]')) closeBubble();
  });

  window.addEventListener("resize", closeBubble);

  // ホーム画面の右クリックでも同じメニューを開く
  $("view-home")?.addEventListener("contextmenu", (e) => {
    e.preventDefault();
    openBubbleAt((e as MouseEvent).clientX, (e as MouseEvent).clientY);
  });

  // フルスクリーン時は時計自体をタップして解除できる
  $("view-home")?.querySelector(".clock-stage")?.addEventListener("click", () => {
    if ($("app")?.classList.contains("is-fullscreen")) void exitFullscreen();
  });
}

function bindPipDrag() {
  const handle = $("pip-drag");
  const panel = $("pip-panel");
  if (!handle || !panel) return;

  handle.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    const isAndroid = /Android/i.test(navigator.userAgent);
    if ("__TAURI_INTERNALS__" in window && !isAndroid) {
      void startWindowDrag();
      return;
    }
    // ブラウザではパネル自体をドラッグする
    const rect = panel.getBoundingClientRect();
    const startX = e.clientX;
    const startY = e.clientY;
    const baseX = rect.left;
    const baseY = rect.top;
    panel.style.position = "fixed";
    panel.style.left = `${rect.left}px`;
    panel.style.top = `${rect.top}px`;
    panel.style.width = `${rect.width}px`;
    panel.style.height = `${rect.height}px`;

    const move = (ev: PointerEvent) => {
      const x = Math.max(0, Math.min(window.innerWidth - rect.width, baseX + ev.clientX - startX));
      const y = Math.max(0, Math.min(window.innerHeight - rect.height, baseY + ev.clientY - startY));
      panel.style.left = `${x}px`;
      panel.style.top = `${y}px`;
    };
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  });
}

function bindWindowDrag() {
  // Android ではウィンドウ移動は不要
  if (/Android/i.test(navigator.userAgent)) return;
  // フレームレスウィンドウのドラッグ領域（ボタン類は除外する）
  document.querySelectorAll<HTMLElement>("#view-home, .page-header, .pip-topbar").forEach((region) => {
    region.addEventListener("pointerdown", (e) => {
      if (e.button !== 0) return;
      if (!("__TAURI_INTERNALS__" in window)) return;
      if ($("app")?.classList.contains("is-fullscreen")) return;
      const target = e.target as HTMLElement;
      if (target.closest("button, input, label, a, textarea, select, .bubble-menu")) return;
      e.preventDefault();
      void startWindowDrag();
    });
  });
}

function bindKeyboard() {
  window.addEventListener("popstate", (event) => {
    const target = (event.state as { screen?: Screen } | null)?.screen ?? "home";
    showScreen(target, target === "home" ? "slide" : "fade", false);
  });

  document.addEventListener("keydown", (e) => {
    if (e.key !== "Escape") return;
    if (!$("bubble-menu")?.classList.contains("hidden")) {
      closeBubble();
      return;
    }
    const app = $("app");
    if (app?.classList.contains("is-fullscreen")) return;
    goBack();
  });
}

function bindDataEvents() {
  $("btn-dashboard-add")?.addEventListener("click", () => void startOrResume());
  window.addEventListener("flipeee:changed", () => {
    void refreshFocusViews();
    void tryAutoSync();
  });
}

async function boot() {
  if (/Android/i.test(navigator.userAgent)) document.documentElement.classList.add("is-mobile");
  hydrateIcons();
  bindToolbar();
  bindBubble();
  bindPipDrag();
  bindWindowDrag();
  bindKeyboard();
  bindDataEvents();
  bindFullscreenSync();

  history.replaceState({ screen: "home" }, "");
  startClock();

  await initSettings({
    onLogin: () => showScreen("login", "fade"),
    onSignOut: () => void signOut(),
    onSync: () => void runSync(),
  });

  await initFocus({ onMinutesChange: (mins) => updateFocusMinutes(mins) });

  await initAuth({
    onSignedIn: (name) => {
      setSignedIn(true, name);
      if (currentScreen === "login") showScreen("home", "fade");
    },
    onSignedOut: () => setSignedIn(false),
  });
}

window.addEventListener("DOMContentLoaded", () => {
  void boot();
});
