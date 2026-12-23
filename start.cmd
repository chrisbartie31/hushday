@echo off
title My daily dashboard
cd /d "%~dp0"
start "" http://localhost:2027
node server.js
pause
