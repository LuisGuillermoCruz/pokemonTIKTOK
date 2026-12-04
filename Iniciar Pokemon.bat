@echo off
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Se necesita Node.js 18 o posterior. Instala desde https://nodejs.org
  pause
  exit /b 1
)
node server.mjs --open
if errorlevel 1 pause
