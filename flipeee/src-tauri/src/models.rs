use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct FocusSession {
    pub id: String,
    pub user_id: Option<String>,
    pub planned_minutes: i64,
    pub actual_seconds: i64,
    pub started_at: String,
    pub ended_at: Option<String>,
    pub status: String, // 状態: running, paused, completed, stopped
    pub updated_at: String,
    pub deleted: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SettingItem {
    pub key: String,
    pub value: String,
    pub updated_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SyncQueueItem {
    pub id: i64,
    pub entity: String,
    pub entity_id: String,
    pub action: String,
    pub payload: String,
    pub created_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SyncResult {
    pub pushed: i64,
    pub pulled: i64,
}
