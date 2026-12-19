use crate::models::{FocusSession, SettingItem, SyncQueueItem};
use rusqlite::{Connection, params};
use std::path::PathBuf;
use tauri::{AppHandle, Manager};

fn db_path(app: &AppHandle) -> Result<PathBuf, String> {
    let mut dir = app.path().app_data_dir().map_err(|e| e.to_string())?;
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    dir.push("flipeee.db");
    Ok(dir)
}

pub fn open(app: &AppHandle) -> Result<Connection, String> {
    let path = db_path(app)?;
    let conn = Connection::open(path).map_err(|e| e.to_string())?;
    conn.execute_batch("PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON;")
        .map_err(|e| e.to_string())?;
    Ok(conn)
}

pub fn init(app: &AppHandle) -> Result<(), String> {
    let conn = open(app)?;
    conn.execute_batch(
        "
        CREATE TABLE IF NOT EXISTS settings (
            key TEXT PRIMARY KEY,
            value TEXT NOT NULL,
            updated_at TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS focus_sessions (
            id TEXT PRIMARY KEY,
            user_id TEXT,
            planned_minutes INTEGER NOT NULL,
            actual_seconds INTEGER NOT NULL DEFAULT 0,
            started_at TEXT NOT NULL,
            ended_at TEXT,
            status TEXT NOT NULL,
            updated_at TEXT NOT NULL,
            deleted INTEGER NOT NULL DEFAULT 0
        );
        CREATE TABLE IF NOT EXISTS sync_queue (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            entity TEXT NOT NULL,
            entity_id TEXT NOT NULL,
            action TEXT NOT NULL,
            payload TEXT NOT NULL,
            created_at TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS meta (
            key TEXT PRIMARY KEY,
            value TEXT NOT NULL
        );
        ",
    )
    .map_err(|e| e.to_string())?;
    Ok(())
}

pub fn get_setting(conn: &Connection, key: &str) -> Result<Option<String>, String> {
    let mut stmt = conn
        .prepare("SELECT value FROM settings WHERE key = ?1")
        .map_err(|e| e.to_string())?;
    let mut rows = stmt.query(params![key]).map_err(|e| e.to_string())?;
    if let Some(row) = rows.next().map_err(|e| e.to_string())? {
        let v: String = row.get(0).map_err(|e| e.to_string())?;
        Ok(Some(v))
    } else {
        Ok(None)
    }
}

pub fn set_setting(
    conn: &Connection,
    key: &str,
    value: &str,
    updated_at: &str,
) -> Result<(), String> {
    conn.execute(
        "INSERT INTO settings(key, value, updated_at) VALUES(?1, ?2, ?3)
         ON CONFLICT(key) DO UPDATE SET value=excluded.value, updated_at=excluded.updated_at",
        params![key, value, updated_at],
    )
    .map_err(|e| e.to_string())?;
    Ok(())
}

pub fn list_settings(conn: &Connection) -> Result<Vec<SettingItem>, String> {
    let mut stmt = conn
        .prepare("SELECT key, value, updated_at FROM settings ORDER BY key")
        .map_err(|e| e.to_string())?;
    let items = stmt
        .query_map([], |row| {
            Ok(SettingItem {
                key: row.get(0)?,
                value: row.get(1)?,
                updated_at: row.get(2)?,
            })
        })
        .map_err(|e| e.to_string())?
        .collect::<Result<Vec<_>, _>>()
        .map_err(|e| e.to_string())?;
    Ok(items)
}

pub fn upsert_session(conn: &Connection, s: &FocusSession) -> Result<(), String> {
    conn.execute(
        "INSERT INTO focus_sessions(id, user_id, planned_minutes, actual_seconds, started_at, ended_at, status, updated_at, deleted)
         VALUES(?1,?2,?3,?4,?5,?6,?7,?8,?9)
         ON CONFLICT(id) DO UPDATE SET
           user_id=excluded.user_id,
           planned_minutes=excluded.planned_minutes,
           actual_seconds=excluded.actual_seconds,
           started_at=excluded.started_at,
           ended_at=excluded.ended_at,
           status=excluded.status,
           updated_at=excluded.updated_at,
           deleted=excluded.deleted",
        params![s.id, s.user_id, s.planned_minutes, s.actual_seconds, s.started_at, s.ended_at, s.status, s.updated_at, s.deleted],
    )
    .map_err(|e| e.to_string())?;
    Ok(())
}

pub fn list_sessions(conn: &Connection, limit: i64) -> Result<Vec<FocusSession>, String> {
    let mut stmt = conn
        .prepare("SELECT id, user_id, planned_minutes, actual_seconds, started_at, ended_at, status, updated_at, deleted
                  FROM focus_sessions WHERE deleted = 0 ORDER BY started_at DESC LIMIT ?1")
        .map_err(|e| e.to_string())?;
    let items = stmt
        .query_map(params![limit], |row| {
            Ok(FocusSession {
                id: row.get(0)?,
                user_id: row.get(1)?,
                planned_minutes: row.get(2)?,
                actual_seconds: row.get(3)?,
                started_at: row.get(4)?,
                ended_at: row.get(5)?,
                status: row.get(6)?,
                updated_at: row.get(7)?,
                deleted: row.get(8)?,
            })
        })
        .map_err(|e| e.to_string())?
        .collect::<Result<Vec<_>, _>>()
        .map_err(|e| e.to_string())?;
    Ok(items)
}

pub fn enqueue_sync(
    conn: &Connection,
    entity: &str,
    entity_id: &str,
    action: &str,
    payload: &str,
    created_at: &str,
) -> Result<(), String> {
    conn.execute(
        "INSERT INTO sync_queue(entity, entity_id, action, payload, created_at) VALUES(?1,?2,?3,?4,?5)",
        params![entity, entity_id, action, payload, created_at],
    )
    .map_err(|e| e.to_string())?;
    Ok(())
}

pub fn list_sync_queue(conn: &Connection, limit: i64) -> Result<Vec<SyncQueueItem>, String> {
    let mut stmt = conn
        .prepare("SELECT id, entity, entity_id, action, payload, created_at FROM sync_queue ORDER BY id ASC LIMIT ?1")
        .map_err(|e| e.to_string())?;
    let items = stmt
        .query_map(params![limit], |row| {
            Ok(SyncQueueItem {
                id: row.get(0)?,
                entity: row.get(1)?,
                entity_id: row.get(2)?,
                action: row.get(3)?,
                payload: row.get(4)?,
                created_at: row.get(5)?,
            })
        })
        .map_err(|e| e.to_string())?
        .collect::<Result<Vec<_>, _>>()
        .map_err(|e| e.to_string())?;
    Ok(items)
}

pub fn delete_sync_items(conn: &Connection, ids: &[i64]) -> Result<(), String> {
    for id in ids {
        conn.execute("DELETE FROM sync_queue WHERE id = ?1", params![id])
            .map_err(|e| e.to_string())?;
    }
    Ok(())
}

pub fn get_meta(conn: &Connection, key: &str) -> Result<Option<String>, String> {
    let mut stmt = conn
        .prepare("SELECT value FROM meta WHERE key = ?1")
        .map_err(|e| e.to_string())?;
    let mut rows = stmt.query(params![key]).map_err(|e| e.to_string())?;
    if let Some(row) = rows.next().map_err(|e| e.to_string())? {
        Ok(Some(row.get(0).map_err(|e| e.to_string())?))
    } else {
        Ok(None)
    }
}

pub fn set_meta(conn: &Connection, key: &str, value: &str) -> Result<(), String> {
    conn.execute(
        "INSERT INTO meta(key, value) VALUES(?1, ?2) ON CONFLICT(key) DO UPDATE SET value=excluded.value",
        params![key, value],
    )
    .map_err(|e| e.to_string())?;
    Ok(())
}
