# Flipeee

A split-flap clock and focus timer that sits on your desktop and helps you get stuff done.

## English

Flipeee is a small app I made because I wanted a flip clock on my desktop that also helps me focus. It puts a split-flap clock and a focus timer in one window, so it can sit in a corner and quietly do its thing. The clock flips like the old airport boards, with 12/24-hour time, optional seconds, date, fullscreen, and a little picture-in-picture window you can drag around. In fullscreen the controls get out of the way, and tapping the clock (or pressing Esc) brings you back.

The focus timer is simple: start, pause, resume, stop. Pick a duration, and if the app closes while a session is running, it recovers the session from timestamps instead of losing your time. The dashboard shows today's focus time, all-time completed sessions, and your recent history. The stats screen adds today, this week, and this month totals, and lets you delete old sessions. Everything is saved locally in SQLite first, so the app works offline. Add Clerk keys and a PostgreSQL URL and it can sync settings and sessions between devices, with simple last-write-wins conflict handling.

There are six main screens: Home, PiP, Settings, Login, Dashboard, and Stats. Settings covers the clock options, dark theme, and English/Japanese language switch. Login and sync are optional; without keys the app stays local. The whole UI was redesigned in a Material 3 Expressive style: Roboto Flex, a teal palette, soft dark surfaces, springy motion, and custom window controls on desktop. Android gets a mobile layout without the desktop-only window buttons.

Under the hood it's Tauri 2, Rust, vanilla TypeScript, HTML, and CSS on top of Vite, with rusqlite for local storage and tokio-postgres for sync. The frontend is deliberately framework-free, while the Rust side keeps local SQLite storage, Clerk token checks, cloud sync, and window actions, so the UI stays nice and small and pretty easy for me to change. There are still rough edges, especially on Android and around account setup, but it's usable on Linux today. I mostly built it because I wanted a clock that felt nice to look at while working.

## 日本語

Flipeee は、僕が「デスクトップにパタパタ時計がほしい、そして集中もできたらいいな」と思って作った小さいアプリです。時計と集中タイマーは一つの窓の中に一緒にいます。時計は空港にあるフリップ時計のように、数字がパタンパタンと動きます。12時間/24時間、秒の表示、日付、フルスクリーン、あとドラッグできる小さい PiP ウィンドウもあります。フルスクリーンのときはボタンが消えて、時計をタップするか Esc で戻れます。作業しながら見るのにいい感じです。

集中タイマーはスタート、一時停止、再開、ストップだけの簡単です。時間を選んでスタートすれば、もしアプリを閉じても、途中の時間はタイムスタンプから復元されます。ダッシュボードは今日の集中時間、全期間の完了セッション、最近の履歴を見せます。統計画面は今日、今週、今月の合計を見せて、古いセッションを消すこともできます。データはまず SQLite にローカル保存するから、オフラインでも動けます。Clerk のキーと PostgreSQL の URL を入れれば、設定とセッションを端末の間で同期できます。衝突は最後に更新された方が勝つ、みたいな簡単なルールです。

画面は Home、PiP、Settings、Login、Dashboard、Stats の六つあります。Settings では時計の設定、ダークテーマ、英語/日本語の切り替えができます。Login と同期はオプションで、キーが無いときはローカルだけで動きます。見た目は Material 3 Expressive な感じに作り直しました。Roboto Flex、テアクォルト、やわらかい暗いサーフェス、バネみたいな動き、デスクトップ用の独自ウィンドウボタンがあります。Android はデスクトップ専用ボタンが消えて、モバイル向けのレイアウトになります。

中身の技術は Tauri 2、Rust、普通の TypeScript/HTML/CSS（Vite）です。ローカル保存は rusqlite、同期は tokio-postgres を使っています。まだ荒いところはあります、特に Android とアカウント設定まわり。でも Linux ではもう使えます。作業中に眺めていて気持ちいい時計がほしかった、ただそれだけの理由で作りました。たぶん大丈夫です。

## Run / Build

Build script is in the repo root:

- `./build.sh -run` — run the built Linux binary
- `./build.sh -linux` — build for Linux and put output in `builds/linux/`
- `./build.sh -android` — build the Android APK into `builds/android/`

The app source is in `flipeee/`. Install dependencies with `npm install` (or `bun install`) and start development with `npm run tauri dev` (or `bun run tauri dev`). Copy `flipeee/.env.example` to `flipeee/.env` if you want Clerk login and sync.

## Repo layout

- `flipeee/` — Tauri app (frontend, Rust backend, icons, config)
- `build.sh` — build/run helper for Linux and Android
- `builds/` — local outputs (ignored by git)
