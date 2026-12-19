import { invoke } from "@tauri-apps/api/core";
import type { FocusSession, SettingItem, SyncResult } from "./types";

function hasTauri(): boolean {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
}

// ブラウザ開発用の簡易フォールバック
function lsGet(key: string): string | null {
  return localStorage.getItem("flipeee:" + key);
}
function lsSet(key: string, value: string) {
  localStorage.setItem("flipeee:" + key, value);
}

export async function getSetting(key: string): Promise<string | null> {
  if (!hasTauri()) return lsGet("setting:" + key);
  return await invoke<string | null>("get_setting", { key });
}

export async function setSetting(key: string, value: string, queueSync = true): Promise<void> {
  if (!hasTauri()) {
    lsSet("setting:" + key, value);
    return;
  }
  await invoke("set_setting", { key, value, queueSync });
}

export async function listSettings(): Promise<SettingItem[]> {
  if (!hasTauri()) {
    const items: SettingItem[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.startsWith("flipeee:setting:")) {
        items.push({ key: k.replace("flipeee:setting:", ""), value: localStorage.getItem(k) || "", updated_at: "" });
      }
    }
    return items;
  }
  return await invoke<SettingItem[]>("list_settings");
}

export async function saveFocusSession(session: FocusSession, queueSync = true): Promise<void> {
  if (!hasTauri()) {
    const list = await listFocusSessions();
    const idx = list.findIndex((s) => s.id === session.id);
    if (idx >= 0) list[idx] = session;
    else list.unshift(session);
    lsSet("sessions", JSON.stringify(list));
    return;
  }
  await invoke("save_focus_session", { session, queueSync });
}

export async function listFocusSessions(limit = 500): Promise<FocusSession[]> {
  if (!hasTauri()) {
    const raw = lsGet("sessions");
    if (!raw) return [];
    try {
      const list = JSON.parse(raw) as FocusSession[];
      return list.slice(0, limit);
    } catch {
      return [];
    }
  }
  return await invoke<FocusSession[]>("list_focus_sessions", { limit });
}

export async function listThemeFiles(): Promise<string[]> {
  if (!hasTauri()) {
    const raw = lsGet("themes");
    const names = raw ? (JSON.parse(raw) as string[]) : ["default-dark.css"];
    return names;
  }
  return await invoke<string[]>("list_theme_files");
}

export async function readThemeFile(name: string): Promise<string> {
  if (!hasTauri()) return lsGet("theme:" + name) || "";
  return await invoke<string>("read_theme_file", { name });
}

export async function writeThemeFile(name: string, content: string): Promise<void> {
  if (!hasTauri()) {
    lsSet("theme:" + name, content);
    const raw = lsGet("themes");
    const names = raw ? (JSON.parse(raw) as string[]) : ["default-dark.css"];
    if (!names.includes(name)) names.push(name);
    lsSet("themes", JSON.stringify(names));
    return;
  }
  await invoke("write_theme_file", { name, content });
}

export async function deleteThemeFile(name: string): Promise<void> {
  if (!hasTauri()) {
    localStorage.removeItem("flipeee:theme:" + name);
    const raw = lsGet("themes");
    const names = raw ? (JSON.parse(raw) as string[]) : [];
    lsSet("themes", JSON.stringify(names.filter((n) => n !== name)));
    return;
  }
  await invoke("delete_theme_file", { name });
}

export async function getThemesDir(): Promise<string> {
  if (!hasTauri()) return "(browser storage)";
  return await invoke<string>("get_themes_dir");
}

export async function verifyAuth(token: string): Promise<string> {
  return await invoke<string>("verify_auth", { token });
}

export async function syncNow(token: string): Promise<SyncResult> {
  return await invoke<SyncResult>("sync_now", { token });
}
