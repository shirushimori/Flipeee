export interface FocusSession {
  id: string;
  user_id: string | null;
  planned_minutes: number;
  actual_seconds: number;
  started_at: string;
  ended_at: string | null;
  status: "running" | "paused" | "completed" | "stopped";
  updated_at: string;
  deleted: number;
}

export interface SettingItem {
  key: string;
  value: string;
  updated_at: string;
}

export interface SyncResult {
  pushed: number;
  pulled: number;
}

export interface AppSettings {
  showSeconds: boolean;
  use24Hour: boolean;
  showDate: boolean;
  themeMode: "auto" | "light" | "dark";
  language: "en" | "ja";
  focusMinutes: number;
}

export const DEFAULT_SETTINGS: AppSettings = {
  showSeconds: true,
  use24Hour: true,
  showDate: true,
  themeMode: "auto",
  language: "en",
  focusMinutes: 25,
};
