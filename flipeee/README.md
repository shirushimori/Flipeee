## About
Flipeee is a cross-platform flip clock and focus timer app built with Tauri 2, vanilla TypeScript, and Rust.
It works offline for clock, focus sessions, and local settings, with optional Clerk sign-in and PostgreSQL sync.
The UI is themeable with CSS variables and user-editable `.css` theme files.
Default themes and user themes are stored in the app data `themes` folder.

## Setup & Development
Install deps with `bun install`, then copy `.env.example` values as needed (`VITE_CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY`, `DATABASE_URL`).
Run desktop dev with `bun run tauri dev` (needs Rust/Tauri system deps); run frontend only with `bun run dev`.
Build with `bun run build` and `bun run tauri build`; Rust checks with `cargo check --manifest-path src-tauri/Cargo.toml`.
For Android, use Tauri mobile tooling (`bun run tauri android init/dev`) after Android SDK/NDK setup.
