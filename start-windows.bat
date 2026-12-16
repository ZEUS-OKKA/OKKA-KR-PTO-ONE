@echo off
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js 20 or newer is required.
  exit /b 1
)
set PORT=3000
start "" http://127.0.0.1:3000
npm start
