@echo off
setlocal
cd /d "%~dp0"
set PORT=3000
if not "%~1"=="" set PORT=%~1
if not exist "node_modules" (
  echo Installing workspace dependencies...
  powershell -NoProfile -ExecutionPolicy Bypass -File install-deps.ps1
)
if not exist "apps\api\node_modules" (
  echo Installing API workspace dependencies...
  powershell -NoProfile -ExecutionPolicy Bypass -File install-deps.ps1
)
node --import tsx apps/api/src/server.js
