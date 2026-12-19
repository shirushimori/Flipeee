use serde::Deserialize;
use std::time::{SystemTime, UNIX_EPOCH};

#[derive(Deserialize)]
struct Claims {
    sub: Option<String>,
    sid: Option<String>,
    exp: Option<u64>,
}

#[derive(Deserialize)]
struct SessionResp {
    id: String,
    user_id: String,
    status: String,
}

// JWTペイロードをデコードしてClerkセッションをサーバー側で確認する
pub async fn verify_clerk_token(token: &str) -> Result<String, String> {
    let secret =
        std::env::var("CLERK_SECRET_KEY").map_err(|_| "CLERK_SECRET_KEY is not set".to_string())?;
    let parts: Vec<&str> = token.split('.').collect();
    if parts.len() != 3 {
        return Err("Invalid token format".to_string());
    }
    let payload = base64_url_decode(parts[1])?;
    let claims: Claims = serde_json::from_slice(&payload).map_err(|e| e.to_string())?;
    let user_id = claims.sub.ok_or("Token missing sub")?;
    let sid = claims.sid.ok_or("Token missing sid")?;
    let exp = claims.exp.unwrap_or(0);
    let now = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map_err(|e| e.to_string())?
        .as_secs();
    if exp < now {
        return Err("Token expired".to_string());
    }

    let url = format!("https://api.clerk.com/v1/sessions/{}", sid);
    let client = reqwest::Client::new();
    let resp = client
        .get(&url)
        .bearer_auth(&secret)
        .send()
        .await
        .map_err(|e| format!("Clerk API error: {}", e))?;
    if !resp.status().is_success() {
        return Err(format!("Clerk session check failed: {}", resp.status()));
    }
    let session: SessionResp = resp.json().await.map_err(|e| e.to_string())?;
    if session.user_id != user_id || session.status != "active" {
        return Err("Session is not valid".to_string());
    }
    let _ = session.id;
    Ok(user_id)
}

fn base64_url_decode(input: &str) -> Result<Vec<u8>, String> {
    let mut s = input.replace('-', "+").replace('_', "/");
    while s.len() % 4 != 0 {
        s.push('=');
    }
    use base64::Engine;
    base64::engine::general_purpose::STANDARD
        .decode(s.as_bytes())
        .map_err(|e| e.to_string())
}
