@echo off
title SIGAP AIR
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js belum terpasang.
  echo Unduh versi LTS di https://nodejs.org lalu jalankan start.bat lagi.
  pause
  exit /b 1
)
node -e "const [a,b]=process.versions.node.split('.').map(Number);process.exit(a>20||(a===20&&b>=12)?0:1)"
if errorlevel 1 (
  echo Versi Node.js terlalu lama. Pasang versi LTS terbaru dari https://nodejs.org
  pause
  exit /b 1
)
if exist "node_modules\.package-lock.json" goto jalan
echo Memasang komponen. Hanya sekali, butuh internet...
call npm ci --omit=dev --no-audit --no-fund
if errorlevel 1 (
  echo Pemasangan gagal. Periksa koneksi internet lalu coba lagi.
  pause
  exit /b 1
)
:jalan
node server/index.js --buka
pause
