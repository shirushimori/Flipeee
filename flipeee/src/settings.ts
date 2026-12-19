import { DEFAULT_SETTINGS, type AppSettings } from "./types";
import { getSetting, setSetting } from "./storage";
import { applyTheme, resolveDark, watchSystemTheme } from "./theme";
import { setClockOptions } from "./clock";
import { refreshFocusViews, setFocusMinutes } from "./focus";
import { applyLanguage, t } from "./i18n";
import { icon } from "./icons";

export interface SettingsCallbacks {
  onLogin: () => void;
  onSignOut: () => void;
  onSync: () => void;
}

let settings: AppSettings = { ...DEFAULT_SETTINGS };
let callbacks: SettingsCallbacks | null = null;
let signedIn = false;
let signedInName = "";

function $(id: string): HTMLElement | null {
  return document.getElementById(id);
}

export function getSettings(): AppSettings {
  return settings;
}

async function save() {
  await setSetting("app_settings", JSON.stringify(settings), true);
}

function syncUi() {
  const seconds = $("setting-seconds") as HTMLInputElement | null;
  const use24 = $("setting-24h") as HTMLInputElement | null;
  const date = $("setting-date") as HTMLInputElement | null;
  const dark = $("setting-dark") as HTMLInputElement | null;
  const japanese = $("setting-japanese") as HTMLInputElement | null;
  if (seconds) seconds.checked = settings.showSeconds;
  if (use24) use24.checked = settings.use24Hour;
  if (date) date.checked = settings.showDate;
  if (dark) dark.checked = resolveDark(settings.themeMode);
  if (japanese) japanese.checked = settings.language === "ja";
}

function applyAll() {
  applyTheme(settings.themeMode);
  applyLanguage(settings.language);
  setClockOptions({
    showSeconds: settings.showSeconds,
    use24Hour: settings.use24Hour,
    showDate: settings.showDate,
  });
  syncUi();
}

export function setSignedIn(value: boolean, name?: string) {
  signedIn = value;
  if (name) signedInName = name;
  const lang = document.documentElement.lang === "ja" ? "ja" : "en";
  const nameEl = $("account-name");
  const sub = $("account-sub");
  const label = $("account-action-label");
  const btn = $("btn-account");
  if (nameEl) nameEl.textContent = value ? signedInName || t(lang, "signedIn") : t(lang, "notSignedIn");
  if (sub) sub.textContent = value ? t(lang, "syncedClerk") : t(lang, "localNote");
  if (label) label.textContent = value ? t(lang, "logout") : t(lang, "login");
  const iconSpan = btn?.querySelector<HTMLElement>("[data-icon]");
  if (iconSpan) iconSpan.innerHTML = icon(value ? "logout" : "login", 20);
  const sync = $("sync-status");
  if (sync) sync.textContent = value ? t(lang, "signedIn") : t(lang, "localOnly");
}

export async function initSettings(cb: SettingsCallbacks) {
  callbacks = cb;

  const raw = await getSetting("app_settings");
  if (raw) {
    try {
      const parsed = JSON.parse(raw) as Partial<AppSettings>;
      settings = { ...DEFAULT_SETTINGS, ...parsed };
    } catch {
      settings = { ...DEFAULT_SETTINGS };
    }
  }

  applyAll();
  setFocusMinutes(settings.focusMinutes);

  $("setting-seconds")?.addEventListener("change", async (e) => {
    settings.showSeconds = (e.target as HTMLInputElement).checked;
    setClockOptions({ showSeconds: settings.showSeconds });
    await save();
  });

  $("setting-24h")?.addEventListener("change", async (e) => {
    settings.use24Hour = (e.target as HTMLInputElement).checked;
    setClockOptions({ use24Hour: settings.use24Hour });
    await save();
  });

  $("setting-date")?.addEventListener("change", async (e) => {
    settings.showDate = (e.target as HTMLInputElement).checked;
    setClockOptions({ showDate: settings.showDate });
    await save();
  });

  $("setting-dark")?.addEventListener("change", async (e) => {
    settings.themeMode = (e.target as HTMLInputElement).checked ? "dark" : "light";
    applyTheme(settings.themeMode);
    await save();
  });

  $("setting-japanese")?.addEventListener("change", async (e) => {
    settings.language = (e.target as HTMLInputElement).checked ? "ja" : "en";
    applyLanguage(settings.language);
    setClockOptions({});
    syncUi();
    setSignedIn(signedIn, signedInName || undefined);
    await save();
    void refreshFocusViews();
  });

  $("btn-account")?.addEventListener("click", () => {
    if (signedIn) callbacks?.onSignOut();
    else callbacks?.onLogin();
  });

  $("btn-sync")?.addEventListener("click", () => callbacks?.onSync());

  watchSystemTheme(() => {
    if (settings.themeMode === "auto") {
      applyTheme("auto");
      syncUi();
    }
  });
}

export function updateFocusMinutes(mins: number) {
  settings.focusMinutes = Math.max(1, Math.min(180, Math.floor(mins)));
  void save();
}
