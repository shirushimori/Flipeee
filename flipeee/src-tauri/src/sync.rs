use crate::db;
use crate::models::{FocusSession, SettingItem, SyncResult};
use rusqlite::Connection;
use tauri::AppHandle;
use tokio_postgres::NoTls;

fn get_pg_url() -> Result<String, String> {
    std::env::var("DATABASE_URL").map_err(|_| "DATABASE_URL is not set".to_string())
}

async fn pg_client() -> Result<tokio_postgres::Client, String> {
    let url = get_pg_url()?;
    let (client, connection) = tokio_postgres::connect(&url, NoTls)
        .await
        .map_err(|e| format!("Postgres connect error: {}", e))?;
    // 接続をバックグラウンドで維持する
    tauri::async_runtime::spawn(async move {
        let _ = connection.await;
    });
    Ok(client)
}

async fn ensure_tables(client: &tokio_postgres::Client) -> Result<(), String> {
    client
        .batch_execute(
            "
            CREATE TABLE IF NOT EXISTS user_settings (
                user_id TEXT NOT NULL,
                key TEXT NOT NULL,
                value TEXT NOT NULL,
                updated_at TEXT NOT NULL,
                PRIMARY KEY (user_id, key)
            );
            CREATE TABLE IF NOT EXISTS focus_sessions (
                id TEXT PRIMARY KEY,
                user_id TEXT NOT NULL,
                planned_minutes BIGINT NOT NULL,
                actual_seconds BIGINT NOT NULL DEFAULT 0,
                started_at TEXT NOT NULL,
                ended_at TEXT,
                status TEXT NOT NULL,
                updated_at TEXT NOT NULL,
                deleted BIGINT NOT NULL DEFAULT 0
            );
            ",
        )
        .await
        .map_err(|e| e.to_string())?;
    Ok(())
}

pub async fn sync_now(app: &AppHandle, user_id: &str) -> Result<SyncResult, String> {
    // ローカルデータを先に読む（Connectionをawaitをまたいで保持しない）
    let (queue, last_sync) = {
        let conn = db::open(app)?;
        let queue = db::list_sync_queue(&conn, 200)?;
        let last_sync =
            db::get_meta(&conn, "last_sync")?.unwrap_or_else(|| "1970-01-01T00:00:00Z".to_string());
        (queue, last_sync)
    };

    let client = pg_client().await?;
    ensure_tables(&client).await?;

    let mut pushed: i64 = 0;
    let mut done_ids: Vec<i64> = Vec::new();

    for item in &queue {
        match item.entity.as_str() {
            "setting" => {
                let s: SettingItem =
                    serde_json::from_str(&item.payload).map_err(|e| e.to_string())?;
                client
                    .execute(
                        "INSERT INTO user_settings(user_id, key, value, updated_at) VALUES($1,$2,$3,$4)
                         ON CONFLICT(user_id, key) DO UPDATE SET value=EXCLUDED.value, updated_at=EXCLUDED.updated_at
                         WHERE user_settings.updated_at <= EXCLUDED.updated_at",
                        &[&user_id, &s.key, &s.value, &s.updated_at],
                    )
                    .await
                    .map_err(|e| e.to_string())?;
                pushed += 1;
                done_ids.push(item.id);
            }
            "focus_session" => {
                let s: FocusSession =
                    serde_json::from_str(&item.payload).map_err(|e| e.to_string())?;
                client
                    .execute(
                        "INSERT INTO focus_sessions(id, user_id, planned_minutes, actual_seconds, started_at, ended_at, status, updated_at, deleted)
                         VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9)
                         ON CONFLICT(id) DO UPDATE SET
                           user_id=EXCLUDED.user_id,
                           planned_minutes=EXCLUDED.planned_minutes,
                           actual_seconds=EXCLUDED.actual_seconds,
                           started_at=EXCLUDED.started_at,
                           ended_at=EXCLUDED.ended_at,
                           status=EXCLUDED.status,
                           updated_at=EXCLUDED.updated_at,
                           deleted=EXCLUDED.deleted
                         WHERE focus_sessions.updated_at <= EXCLUDED.updated_at",
                        &[&s.id, &user_id, &s.planned_minutes, &s.actual_seconds, &s.started_at, &s.ended_at, &s.status, &s.updated_at, &s.deleted],
                    )
                    .await
                    .map_err(|e| e.to_string())?;
                pushed += 1;
                done_ids.push(item.id);
            }
            _ => {
                done_ids.push(item.id);
            }
        }
    }

    // リモートから取得
    let mut pulled_settings: Vec<SettingItem> = Vec::new();
    let rows = client
        .query(
            "SELECT key, value, updated_at FROM user_settings WHERE user_id = $1 AND updated_at > $2",
            &[&user_id, &last_sync],
        )
        .await
        .map_err(|e| e.to_string())?;
    for row in rows {
        pulled_settings.push(SettingItem {
            key: row.get(0),
            value: row.get(1),
            updated_at: row.get(2),
        });
    }

    let mut pulled_sessions: Vec<FocusSession> = Vec::new();
    let srows = client
        .query(
            "SELECT id, user_id, planned_minutes, actual_seconds, started_at, ended_at, status, updated_at, deleted
             FROM focus_sessions WHERE user_id = $1 AND updated_at > $2",
            &[&user_id, &last_sync],
        )
        .await
        .map_err(|e| e.to_string())?;
    for row in srows {
        pulled_sessions.push(FocusSession {
            id: row.get(0),
            user_id: row.get(1),
            planned_minutes: row.get(2),
            actual_seconds: row.get(3),
            started_at: row.get(4),
            ended_at: row.get(5),
            status: row.get(6),
            updated_at: row.get(7),
            deleted: row.get(8),
        });
    }

    // ローカルへ反映（再度開く）
    let mut pulled: i64 = 0;
    {
        let conn = db::open(app)?;
        db::delete_sync_items(&conn, &done_ids)?;

        for s in pulled_settings {
            let local_updated = get_setting_updated_at(&conn, &s.key)?;
            let should_apply = match local_updated {
                None => true,
                Some(lu) => s.updated_at > lu,
            };
            if should_apply {
                db::set_setting(&conn, &s.key, &s.value, &s.updated_at)?;
                pulled += 1;
            }
        }

        for remote in pulled_sessions {
            let local_updated = get_session_updated_at(&conn, &remote.id)?;
            let should_apply = match local_updated {
                None => true,
                Some(lu) => remote.updated_at > lu,
            };
            if should_apply {
                db::upsert_session(&conn, &remote)?;
                pulled += 1;
            }
        }

        db::set_meta(&conn, "last_sync", &now_iso())?;
    }

    Ok(SyncResult { pushed, pulled })
}

fn get_setting_updated_at(conn: &Connection, key: &str) -> Result<Option<String>, String> {
    let mut stmt = conn
        .prepare("SELECT updated_at FROM settings WHERE key = ?1")
        .map_err(|e| e.to_string())?;
    let mut rows = stmt
        .query(rusqlite::params![key])
        .map_err(|e| e.to_string())?;
    if let Some(row) = rows.next().map_err(|e| e.to_string())? {
        Ok(Some(row.get(0).map_err(|e| e.to_string())?))
    } else {
        Ok(None)
    }
}

fn get_session_updated_at(conn: &Connection, id: &str) -> Result<Option<String>, String> {
    let mut stmt = conn
        .prepare("SELECT updated_at FROM focus_sessions WHERE id = ?1")
        .map_err(|e| e.to_string())?;
    let mut rows = stmt
        .query(rusqlite::params![id])
        .map_err(|e| e.to_string())?;
    if let Some(row) = rows.next().map_err(|e| e.to_string())? {
        Ok(Some(row.get(0).map_err(|e| e.to_string())?))
    } else {
        Ok(None)
    }
}

fn now_iso() -> String {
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
