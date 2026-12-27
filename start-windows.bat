@echo off
rem Double-click to run the SALASAR Studio site on this computer.
cd /d "%~dp0frontend"
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js is not installed. Opening the download page: install the LTS version, then double-click this file again.
  start https://nodejs.org/en/download
  pause
  exit /b 1
)
if not exist node_modules (
  echo First run: installing. This happens only once.
  call npm install
  if errorlevel 1 ( echo Install failed. Check your internet connection and try again. & pause & exit /b 1 )
)
echo Preparing the site, about 10 seconds...
call npm run build
if errorlevel 1 ( echo Build failed. Send a photo of this window. & pause & exit /b 1 )
call npm run preview -- --port 5173 --open
pause
