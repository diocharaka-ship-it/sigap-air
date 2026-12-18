#!/bin/sh
cd "$(dirname "$0")" || exit 1
command -v node >/dev/null || { echo "Node.js belum terpasang. Unduh versi LTS di https://nodejs.org"; exit 1; }
[ -f node_modules/.package-lock.json ] || { echo "Memasang komponen. Hanya sekali, butuh internet..."; npm ci --omit=dev --no-audit --no-fund || exit 1; }
exec node server/index.js --buka
