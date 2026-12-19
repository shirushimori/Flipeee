# Flipeee

A split-flap clock and focus timer that sits on your desktop and helps you get stuff done.

## English

Flipeee is a small app I made because I wanted a flip clock on my desktop that also helps me focus. It puts a split-flap clock and a focus timer in one window. The clock flips like the old airport boards, with 12/24-hour time, seconds, date, fullscreen, and a little picture-in-picture window you can drag around (handy when you're working and still want to see the time).

The focus timer is simple: start, pause, resume, stop. If the app closes, it recovers the session instead of losing the time. The dashboard shows today's focus and recent sessions, and the stats screen adds week and month totals. Everything is saved locally in SQLite first, so it works offline. Add Clerk keys and a PostgreSQL URL and it can sync between devices.

It's built with Tauri 2, Rust, and plain TypeScript/HTML/CSS on top of Vite. The UI uses a Material 3 Expressive style: Roboto Flex, a teal palette, soft shapes, springy motion, light/dark themes, and an English/Japanese switch. There are still rough edges, especially on Android, but it's usable on Linux today.

## 日本語

Flipeee は僕が作った小さいアプリで、目的は「デスクトップにパタパタ時計を置きたい、そして集中もしたい」でした。時計と集中タイマーが一つの窓の中に一緒にいます。数字は空港のフリップ時計のようにパタンパタンと動きます。12時間と24時間の切り替え、秒、日付、フルスクリーン、そしてドラッグできる小さい PiP ウィンドウもあります。作業しながら時間を見れるので便利です。

集中タイマーはスタート、一時停止、再開、ストップだけの簡単です。もしアプリを閉じても、途中の時間は消えません。これはいいところです。ダッシュボードは今日の集中と最近のセッションを見せます。統計画面は週と月の合計も見せます。データはまず SQLite にローカル保存するから、オフラインでも動けます。Clerk のキーと PostgreSQL の URL を入れれば、端末の間で同期もできます。

作る技術は Tauri 2 + Rust + 普通の TypeScript/HTML/CSS（Vite）です。見た目は Material 3 Expressive 風にしました。Roboto Flex、テアクォルト、やわらかい形、バネみたいな動き、ライト/ダークテーマ、英語/日本語の切り替えがあります。Android 版はまだ荒いところがありますが、Linux ではもう使えます。たぶん大丈夫です。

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
