mod auth;
mod db;
mod models;
mod sync;

use models::{FocusSession, SettingItem, SyncResult};
use std::fs;
use std::path::PathBuf;
use tauri::{AppHandle, Manager};

fn now_iso() -> String {
    // 簡易なUTC ISO時刻
    use std::time::{SystemTime, UNIX_EPOCH};
    let secs = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default()
        .as_secs() as i64;
    let days = secs / 86400;
    let time_of_day = secs % 86400;
    let h = time_of_day / 3600;
    let m = (time_of_day % 3600) / 60;
    let s = time_of_day % 60;
    let (year, month, day) = days_to_ymd(days);
    format!(
        "{:04}-{:02}-{:02}T{:02}:{:02}:{:02}Z",
        year, month, day, h, m, s
    )
}

fn days_to_ymd(mut days: i64) -> (i64, i64, i64) {
    days += 719468;
    let era = if days >= 0 { days } else { days - 146096 } / 146097;
    let doe = days - era * 146097;
    let yoe = (doe - doe / 1460 + doe / 36524 - doe / 146096) / 365;
    let y = yoe + era * 400;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
    let mp = (5 * doy + 2) / 153;
    let d = doy - (153 * mp + 2) / 5 + 1;
    let mo = if mp < 10 { mp + 3 } else { mp - 9 };
    let year = y + if mo <= 2 { 1 } else { 0 };
    (year, mo, d)
}

fn themes_dir(app: &AppHandle) -> Result<PathBuf, String> {
    let mut dir = app.path().app_data_dir().map_err(|e| e.to_string())?;
    dir.push("themes");
    fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    Ok(dir)
}

fn ensure_default_themes(app: &AppHandle) -> Result<(), String> {
    let dir = themes_dir(app)?;
    let defaults: Vec<(&str, &str)> = vec![
        (
            "default-dark.css",
            r#":root {
  /* デフォルトのダークテーマ（ハードエッジ・ソリッド） */
  --bg: #0a0a0a;
  --bg-elevated: #141414;
  --bg-elevated-2: #1e1e1e;
  --fg: #ffffff;
  --fg-muted: #b3b3b3;
  --accent: #f2f2f2;
  --accent-2: #d9d9d9;
  --danger: #ff6b6b;
  --border: #2a2a2a;

  --clock-bg: #141414;
  --clock-text: #ffffff;
  --clock-divider: #2a2a2a;
  --clock-label: #a8a8a8;
  --clock-radius: 0px;
  --clock-font-size: clamp(56px, 12vw, 160px);
  --clock-font-family: "Bebas Neue", "Arial Narrow", Impact, sans-serif;
  --clock-gap: 14px;

  --app-font-family: "Avenir Next", "Segoe UI", "Noto Sans", sans-serif;
  --radius: 0px;
  --transition: 180ms ease;
  --flip-duration: 0.6s;
  --shadow: none;
}
"#,
        ),
        (
            "light.css",
            r#":root {
  /* ライトテーマ */
  --bg: #f5f3ee;
  --bg-elevated: #ffffff;
  --bg-elevated-2: #f0ece4;
  --fg: #1d1f24;
  --fg-muted: #666b75;
  --accent: #c46a2b;
  --accent-2: #2a8f7b;
  --danger: #d9534f;
  --border: #d9d4ca;

  --clock-bg: #fffdf8;
  --clock-text: #1f2329;
  --clock-divider: #ddd7cb;
  --clock-label: #7a7f88;
  --clock-radius: 18px;
  --clock-font-size: clamp(56px, 12vw, 160px);
  --clock-font-family: "Bebas Neue", "Arial Narrow", Impact, sans-serif;
  --clock-gap: 14px;

  --app-font-family: "Avenir Next", "Segoe UI", "Noto Sans", sans-serif;
  --radius: 12px;
  --transition: 180ms ease;
  --flip-duration: 0.45s;
  --shadow: 0 10px 30px rgba(30,20,10,0.08);
}
"#,
        ),
        (
            "neon.css",
            r#":root {
  /* ネオンテーマ */
  --bg: #05070d;
  --bg-elevated: #0d1220;
  --bg-elevated-2: #121a2e;
  --fg: #e8f7ff;
  --fg-muted: #7ea3c2;
  --accent: #00e5ff;
  --accent-2: #7c4dff;
  --danger: #ff5c8a;
  --border: #1d2a44;

  --clock-bg: #0a0f1d;
  --clock-text: #7df9ff;
  --clock-divider: #1f335a;
  --clock-label: #6fa8d6;
  --clock-radius: 10px;
  --clock-font-size: clamp(56px, 12vw, 160px);
  --clock-font-family: "Courier New", "SF Mono", monospace;
  --clock-gap: 16px;

  --app-font-family: "Avenir Next", "Segoe UI", "Noto Sans", sans-serif;
  --radius: 10px;
  --transition: 180ms ease;
  --flip-duration: 0.35s;
  --shadow: 0 0 40px rgba(0,229,255,0.12);
}

.clock-card {
  box-shadow: 0 0 0 1px rgba(0,229,255,0.25), 0 0 30px rgba(0,229,255,0.08);
}
"#,
        ),
    ];
    for (name, content) in defaults {
        let path = dir.join(name);
        if !path.exists() {
            fs::write(path, content).map_err(|e| e.to_string())?;
        }
    }
    Ok(())
}

#[tauri::command]
fn list_settings(app: AppHandle) -> Result<Vec<SettingItem>, String> {
    let conn = db::open(&app)?;
    db::list_settings(&conn)
}

#[tauri::command]
fn set_setting(
    app: AppHandle,
    key: String,
    value: String,
    queue_sync: Option<bool>,
) -> Result<(), String> {
    let conn = db::open(&app)?;
    let now = now_iso();
    db::set_setting(&conn, &key, &value, &now)?;
    if queue_sync.unwrap_or(true) {
        let payload = serde_json::to_string(&SettingItem {
            key: key.clone(),
            value: value.clone(),
            updated_at: now.clone(),
        })
        .map_err(|e| e.to_string())?;
        db::enqueue_sync(&conn, "setting", &key, "upsert", &payload, &now)?;
    }
    Ok(())
}

#[tauri::command]
fn get_setting(app: AppHandle, key: String) -> Result<Option<String>, String> {
    let conn = db::open(&app)?;
    db::get_setting(&conn, &key)
}

#[tauri::command]
fn save_focus_session(
    app: AppHandle,
    session: FocusSession,
    queue_sync: Option<bool>,
) -> Result<(), String> {
    let conn = db::open(&app)?;
    db::upsert_session(&conn, &session)?;
    if queue_sync.unwrap_or(true) {
        let payload = serde_json::to_string(&session).map_err(|e| e.to_string())?;
        db::enqueue_sync(
            &conn,
            "focus_session",
            &session.id,
            "upsert",
            &payload,
            &now_iso(),
        )?;
    }
    Ok(())
}

#[tauri::command]
fn list_focus_sessions(app: AppHandle, limit: Option<i64>) -> Result<Vec<FocusSession>, String> {
    let conn = db::open(&app)?;
    db::list_sessions(&conn, limit.unwrap_or(500))
}

#[tauri::command]
fn list_theme_files(app: AppHandle) -> Result<Vec<String>, String> {
    let dir = themes_dir(&app)?;
    let mut names: Vec<String> = Vec::new();
    for entry in fs::read_dir(dir).map_err(|e| e.to_string())? {
        let entry = entry.map_err(|e| e.to_string())?;
        let path = entry.path();
        if path.extension().and_then(|s| s.to_str()) == Some("css") {
            if let Some(name) = path.file_name().and_then(|s| s.to_str()) {
                names.push(name.to_string());
            }
        }
    }
    names.sort();
    Ok(names)
}

#[tauri::command]
fn read_theme_file(app: AppHandle, name: String) -> Result<String, String> {
    let safe = sanitize_name(&name)?;
    let path = themes_dir(&app)?.join(safe);
    fs::read_to_string(path).map_err(|e| e.to_string())
}

#[tauri::command]
fn write_theme_file(app: AppHandle, name: String, content: String) -> Result<(), String> {
    let safe = sanitize_name(&name)?;
    // 最低限のバリデーション
    if content.len() > 200_000 {
        return Err("Theme file is too large".to_string());
    }
    let path = themes_dir(&app)?.join(safe);
    fs::write(path, content).map_err(|e| e.to_string())
}

#[tauri::command]
fn delete_theme_file(app: AppHandle, name: String) -> Result<(), String> {
    let safe = sanitize_name(&name)?;
    if safe == "default-dark.css" {
        return Err("Default theme cannot be deleted".to_string());
    }
    let path = themes_dir(&app)?.join(safe);
    if path.exists() {
        fs::remove_file(path).map_err(|e| e.to_string())?;
    }
    Ok(())
}

#[tauri::command]
fn get_themes_dir(app: AppHandle) -> Result<String, String> {
    Ok(themes_dir(&app)?.to_string_lossy().to_string())
}

fn sanitize_name(name: &str) -> Result<String, String> {
    let trimmed = name.trim();
    if trimmed.is_empty()
        || trimmed.contains('/')
        || trimmed.contains('\\')
        || trimmed.contains("..")
    {
        return Err("Invalid theme name".to_string());
    }
    if !trimmed.ends_with(".css") {
        return Err("Theme name must end with .css".to_string());
    }
    Ok(trimmed.to_string())
}

#[tauri::command]
async fn verify_auth(token: String) -> Result<String, String> {
    auth::verify_clerk_token(&token).await
}

#[tauri::command]
async fn sync_now(app: AppHandle, token: String) -> Result<SyncResult, String> {
    let user_id = auth::verify_clerk_token(&token).await?;
    // ユーザーIDをローカル設定に保存
    {
        let conn = db::open(&app)?;
        let now = now_iso();
        db::set_setting(&conn, "user_id", &user_id, &now)?;
    }
    let result = sync::sync_now(&app, &user_id).await?;
    Ok(result)
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    // .envがあれば読み込む（開発時用）
    let _ = dotenvy::dotenv();

    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        .setup(|app| {
            let handle = app.handle();
            db::init(&handle)?;
            ensure_default_themes(&handle)?;
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            list_settings,
            set_setting,
            get_setting,
            save_focus_session,
            list_focus_sessions,
            list_theme_files,
            read_theme_file,
            write_theme_file,
            delete_theme_file,
            get_themes_dir,
            verify_auth,
            sync_now,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
