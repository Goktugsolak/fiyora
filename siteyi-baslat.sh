#!/usr/bin/env bash
# Fiyora - tek komutla sunum başlatıcı: ./siteyi-baslat.sh  (yeniden derleme: ./siteyi-baslat.sh --rebuild)
# Durdurmak için Ctrl+C.
set -e
cd "$(dirname "$0")"
if ! command -v node >/dev/null 2>&1; then
  echo "Node.js bulunamadı. https://nodejs.org adresinden Node.js 20 veya üstünü kurun." >&2
  exit 1
fi
exec node scripts/start-presentation.mjs "$@"
