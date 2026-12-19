#!/usr/bin/env bash
set -euo pipefail

# シンプルなビルド/実行スクリプト
ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
APP_DIR="$ROOT_DIR/flipeee"
OUT_DIR="$ROOT_DIR/builds"

usage() {
  echo "Usage: ./build.sh -run | -linux | -android"
  exit 1
}

if [ $# -ne 1 ]; then
  usage
fi

# bunが無ければnpmを使う
if command -v bun >/dev/null 2>&1; then
  PM="bun"
  PM_RUN="bun run"
else
  PM="npm"
  PM_RUN="npm run"
fi

ensure_deps() {
  cd "$APP_DIR"
  if [ ! -d node_modules ]; then
    if [ "$PM" = "bun" ]; then
      bun install
    else
      npm install
    fi
  fi
}

case "$1" in
  -run)
    # ビルド済みバイナリを実行する
    BIN="$OUT_DIR/linux/flipeee"
    if [ ! -x "$BIN" ]; then
      BIN="$APP_DIR/src-tauri/target/release/flipeee"
    fi
    if [ ! -x "$BIN" ]; then
      echo "Binary not found. Build first: ./build.sh -linux"
      exit 1
    fi
    exec "$BIN"
    ;;
  -linux)
    ensure_deps
    cd "$APP_DIR"
    $PM_RUN tauri build
    mkdir -p "$OUT_DIR/linux"
    # バイナリをコピー
    if [ -f "$APP_DIR/src-tauri/target/release/flipeee" ]; then
      cp -f "$APP_DIR/src-tauri/target/release/flipeee" "$OUT_DIR/linux/flipeee"
    fi
    # バンドル成果物もコピー（deb/appimage/rpmなど）
    if [ -d "$APP_DIR/src-tauri/target/release/bundle" ]; then
      cp -rf "$APP_DIR/src-tauri/target/release/bundle/"* "$OUT_DIR/linux/" 2>/dev/null || true
    fi
    echo "Linux build output: $OUT_DIR/linux"
    ;;
  -android)
    ensure_deps
    cd "$APP_DIR"
    # Androidプロジェクトが未初期化なら初期化する
    if [ ! -d "$APP_DIR/src-tauri/gen/android" ]; then
      $PM_RUN tauri android init
    fi
    $PM_RUN tauri android build
    mkdir -p "$OUT_DIR/android"
    # APKをコピー
    find "$APP_DIR/src-tauri/gen/android" -type f -name "*.apk" -exec cp -f {} "$OUT_DIR/android/" \;
    echo "Android APK output: $OUT_DIR/android"
    ;;
  *)
    usage
    ;;
esac
