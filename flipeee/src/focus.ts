import type { FocusSession } from "./types";
import { getSetting, listFocusSessions, saveFocusSession, setSetting } from "./storage";
import { icon } from "./icons";
import { t } from "./i18n";
import { confirmDialog, escapeHtml, toast } from "./ui";

type State = "idle" | "running" | "paused";

let state: State = "idle";
let plannedMinutes = 25;
let totalMs = 25 * 60 * 1000;
let remainingMs = totalMs;
let endAt: number | null = null;
let intervalId: number | null = null;
let current: FocusSession | null = null;
let cache: FocusSession[] = [];
let onMinutesChange: ((mins: number) => void) | null = null;

function $(id: string): HTMLElement | null {
  return document.getElementById(id);
}

function uid(): string {
  return Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 9);
}

function nowIso(): string {
  return new Date().toISOString();
}

function fmt(ms: number): string {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m.toString().padStart(2, "0")}:${s.toString().padStart(2, "0")}`;
}

function setButtonLabel(id: string, label: string) {
  const btn = $(id);
  if (!btn) return;
  const span = btn.querySelector("span:last-child");
  if (span) span.textContent = label;
}

function renderTimer() {
  const display = $("focus-display");
  const bar = $("focus-progress-bar");
  const start = $("btn-focus-start") as HTMLButtonElement | null;
  const pause = $("btn-focus-pause") as HTMLButtonElement | null;
  const stop = $("btn-focus-stop") as HTMLButtonElement | null;
  const minutes = $("focus-minutes") as HTMLInputElement | null;

  if (display) display.textContent = fmt(remainingMs);
  if (bar) {
    const pct = totalMs > 0 ? ((totalMs - remainingMs) / totalMs) * 100 : 0;
    bar.style.width = `${Math.min(100, Math.max(0, pct))}%`;
  }
  if (start) {
    const lang = currentLang();
    setButtonLabel("btn-focus-start", t(lang, state === "idle" ? "start" : state === "paused" ? "resume" : "running"));
    start.disabled = state === "running";
  }
  if (pause) pause.disabled = state !== "running";
  if (stop) stop.disabled = state === "idle";
  if (minutes) minutes.disabled = state !== "idle";
}

function persistActive() {
  void setSetting("active_focus_session", current ? JSON.stringify(current) : "", false);
}

function stopInterval() {
  if (intervalId) {
    window.clearInterval(intervalId);
    intervalId = null;
  }
}

function startInterval() {
  stopInterval();
  intervalId = window.setInterval(() => void tick(), 250);
}

function updateActual() {
  if (!current) return;
  current.actual_seconds = Math.max(0, Math.floor((totalMs - remainingMs) / 1000));
  current.updated_at = nowIso();
}

async function tick() {
  if (state !== "running" || !endAt || !current) return;
  remainingMs = endAt - Date.now();
  if (remainingMs <= 0) {
    remainingMs = 0;
    await completeSession();
    return;
  }
  updateActual();
  renderTimer();
}

export function setPlannedMinutes(mins: number) {
  plannedMinutes = Math.max(1, Math.min(180, Math.floor(mins || 25)));
  if (state === "idle") {
    totalMs = plannedMinutes * 60 * 1000;
    remainingMs = totalMs;
    renderTimer();
  }
}

export async function startOrResume() {
  if (state === "running") return;

  if (state === "paused" && current) {
    state = "running";
    endAt = Date.now() + remainingMs;
    current.status = "running";
    current.updated_at = nowIso();
    persistActive();
    await saveFocusSession(current);
    startInterval();
    renderTimer();
    return;
  }

  state = "running";
  totalMs = plannedMinutes * 60 * 1000;
  remainingMs = totalMs;
  endAt = Date.now() + totalMs;
  current = {
    id: uid(),
    user_id: null,
    planned_minutes: plannedMinutes,
    actual_seconds: 0,
    started_at: nowIso(),
    ended_at: null,
    status: "running",
    updated_at: nowIso(),
    deleted: 0,
  };
  persistActive();
  await saveFocusSession(current);
  startInterval();
  renderTimer();
}

export async function pauseFocus() {
  if (state !== "running" || !current) return;
  await tick();
  if (!current) return;
  state = "paused";
  stopInterval();
  endAt = null;
  current.status = "paused";
  updateActual();
  persistActive();
  await saveFocusSession(current);
  renderTimer();
}

export async function stopFocus() {
  if (state === "idle" || !current) return;
  if (state === "running") await tick();
  if (!current) return;
  stopInterval();
  state = "idle";
  endAt = null;
  updateActual();
  current.status = "stopped";
  current.ended_at = nowIso();
  await saveFocusSession(current);
  current = null;
  remainingMs = plannedMinutes * 60 * 1000;
  totalMs = remainingMs;
  persistActive();
  renderTimer();
  await refreshFocusViews();
  toast("Focus session saved.");
  window.dispatchEvent(new CustomEvent("flipeee:changed"));
}

async function completeSession() {
  if (!current) return;
  stopInterval();
  state = "idle";
  endAt = null;
  current.status = "completed";
  current.ended_at = nowIso();
  current.actual_seconds = Math.floor(totalMs / 1000);
  current.updated_at = nowIso();
  await saveFocusSession(current);
  current = null;
  remainingMs = plannedMinutes * 60 * 1000;
  totalMs = remainingMs;
  persistActive();
  renderTimer();
  await refreshFocusViews();
  toast("Focus session complete.");
  window.dispatchEvent(new CustomEvent("flipeee:changed"));
}

function isSameDay(a: Date, b: Date) {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}

function startOfWeek(d: Date) {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  const diff = (x.getDay() + 6) % 7;
  x.setDate(x.getDate() - diff);
  return x;
}

function isSameMonth(a: Date, b: Date) {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth();
}

function minutesOf(s: FocusSession): number {
  return Math.max(0, Math.round((s.actual_seconds || 0) / 60));
}

function currentLang(): "en" | "ja" {
  return document.documentElement.lang === "ja" ? "ja" : "en";
}

function formatDuration(s: FocusSession): string {
  const mins = minutesOf(s);
  if (mins < 1) return t(currentLang(), "lessThanMin");
  return `${mins} ${t(currentLang(), "minuteShort")}`;
}

function sessionsLabel(count: number): string {
  if (currentLang() === "ja") return `${count} セッション`;
  return `${count} session${count === 1 ? "" : "s"}`;
}

function minutesLabel(seconds: number): string {
  return `${Math.round(seconds / 60)} ${t(currentLang(), "minuteShort")}`;
}

function renderList(containerId: string, items: FocusSession[], limit: number, allowDelete: boolean) {
  const el = $(containerId);
  if (!el) return;
  const lang = document.documentElement.lang === "ja" ? "ja" : "en";
  if (items.length === 0) {
    el.innerHTML = `
      <div class="empty-state">
        <span class="empty-icon">${icon("timer", 24)}</span>
        <div class="empty-title">${t(lang, "noSessions")}</div>
        <div class="empty-sub">${t(lang, "noSessionsHint")}</div>
      </div>`;
    return;
  }
  const locale = lang === "ja" ? "ja-JP" : "en-US";
  el.innerHTML = items
    .slice(0, limit)
    .map((s) => {
      const d = new Date(s.started_at);
      const date = d.toLocaleDateString(locale, { month: "short", day: "numeric" });
      const time = d.toLocaleTimeString(locale, { hour: "2-digit", minute: "2-digit" });
      const completed = s.status === "completed";
      const status = t(lang, completed ? "sessionCompleted" : "sessionStopped");
      const del = allowDelete
        ? `<button class="session-delete" data-delete-id="${escapeHtml(s.id)}" aria-label="Delete session"><span data-icon="delete"></span></button>`
        : "";
      return `
        <div class="session-item">
          <div class="session-main">
            <div class="session-head">
              <span class="session-title">${t(lang, "focusSession")}</span>
              <span class="session-status ${completed ? "completed" : "stopped"}">${status}</span>
            </div>
            <div class="session-meta">${escapeHtml(date)} · ${escapeHtml(time)} · ${s.planned_minutes} ${t(lang, "plannedMinutes")}</div>
          </div>
          <div class="session-duration">${formatDuration(s)}</div>
          ${del}
        </div>`;
    })
    .join("");
}

export async function refreshFocusViews() {
  cache = (await listFocusSessions(500)).filter((s) => !s.deleted);
  const done = cache.filter((s) => s.status === "completed" || s.status === "stopped");
  const now = new Date();
  const weekStart = startOfWeek(now);

  let todaySec = 0, todayCount = 0;
  let weekSec = 0, weekCount = 0;
  let monthSec = 0, monthCount = 0;
  let completedAll = 0;

  for (const s of done) {
    const d = new Date(s.started_at);
    const sec = Math.max(0, s.actual_seconds || 0);
    if (isSameDay(d, now)) { todaySec += sec; todayCount++; }
    if (d >= weekStart) { weekSec += sec; weekCount++; }
    if (isSameMonth(d, now)) { monthSec += sec; monthCount++; }
    if (s.status === "completed") completedAll++;
  }

  const setText = (id: string, value: string) => {
    const el = $(id);
    if (el) el.textContent = value;
  };

  setText("stat-today", minutesLabel(todaySec));
  setText("stat-today-count", sessionsLabel(todayCount));
  setText("stat-week", minutesLabel(weekSec));
  setText("stat-week-count", sessionsLabel(weekCount));
  setText("stat-month", minutesLabel(monthSec));
  setText("stat-month-count", sessionsLabel(monthCount));
  setText("dash-today", minutesLabel(todaySec));
  setText("dash-today-count", sessionsLabel(todayCount));
  setText("dash-completed", String(completedAll));

  renderList("session-list", done, 100, true);
  renderList("dashboard-sessions", done, 5, false);
  hydrateDeleteButtons();
}

function hydrateDeleteButtons() {
  document.querySelectorAll<HTMLElement>(".session-delete [data-icon]").forEach((el) => {
    if (el.innerHTML.trim()) return;
    const name = el.dataset.icon || "delete";
    el.innerHTML = icon(name, 20);
  });
}

async function deleteSession(id: string) {
  const session = cache.find((s) => s.id === id);
  if (!session) return;
  const ok = await confirmDialog(
    "Delete session?",
    "This focus session will be removed from this device and from the cloud on the next sync."
  );
  if (!ok) return;
  const deleted: FocusSession = { ...session, deleted: 1, updated_at: nowIso() };
  await saveFocusSession(deleted);
  toast("Session deleted.");
  await refreshFocusViews();
  window.dispatchEvent(new CustomEvent("flipeee:changed"));
}

function bindListDelegation() {
  for (const id of ["session-list", "dashboard-sessions"]) {
    const el = $(id);
    if (!el || el.dataset.bound === "1") continue;
    el.dataset.bound = "1";
    el.addEventListener("click", (e) => {
      const btn = (e.target as HTMLElement).closest<HTMLElement>("[data-delete-id]");
      if (!btn) return;
      const sessionId = btn.dataset.deleteId;
      if (sessionId) void deleteSession(sessionId);
    });
  }
}

export async function restoreFocusSession() {
  const raw = await getSetting("active_focus_session");
  if (raw) {
    try {
      const s = JSON.parse(raw) as FocusSession;
      if (s && s.id) {
        plannedMinutes = s.planned_minutes || plannedMinutes;
        totalMs = plannedMinutes * 60 * 1000;
        if (s.status === "running") {
          const started = new Date(s.started_at).getTime();
          const elapsed = Math.floor((Date.now() - started) / 1000);
          const plannedSec = plannedMinutes * 60;
          current = s;
          if (elapsed >= plannedSec) {
            remainingMs = 0;
            await completeSession();
            return;
          }
          remainingMs = (plannedSec - elapsed) * 1000;
          endAt = Date.now() + remainingMs;
          state = "running";
          current.actual_seconds = elapsed;
          startInterval();
        } else if (s.status === "paused") {
          current = s;
          remainingMs = Math.max(0, totalMs - (s.actual_seconds || 0) * 1000);
          state = "paused";
        }
      }
    } catch {
      // 壊れたデータは無視する
    }
  }
  renderTimer();
}

export async function initFocus(opts?: { onMinutesChange?: (mins: number) => void }) {
  onMinutesChange = opts?.onMinutesChange ?? null;

  $("btn-focus-start")?.addEventListener("click", () => void startOrResume());
  $("btn-focus-pause")?.addEventListener("click", () => void pauseFocus());
  $("btn-focus-stop")?.addEventListener("click", () => void stopFocus());

  const minutes = $("focus-minutes") as HTMLInputElement | null;
  minutes?.addEventListener("change", () => {
    const value = Number(minutes.value || 25);
    setPlannedMinutes(value);
    minutes.value = String(plannedMinutes);
    onMinutesChange?.(plannedMinutes);
  });

  bindListDelegation();
  await restoreFocusSession();
  await refreshFocusViews();
}

export function setFocusMinutes(mins: number) {
  setPlannedMinutes(mins);
  const input = $("focus-minutes") as HTMLInputElement | null;
  if (input) input.value = String(plannedMinutes);
}
