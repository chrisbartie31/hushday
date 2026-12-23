@echo off
rem Starts the dashboard without a window and opens it in your browser.
cd /d "%~dp0"
where node >nul 2>nul || (echo Install Node.js first: https://nodejs.org & pause & exit /b 1)
node background.js start || (pause & exit /b 1)
start "" http://localhost:2027
