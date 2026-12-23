@echo off
rem Stops the dashboard.
cd /d "%~dp0"
node background.js stop
if not "%~1"=="nopause" pause
