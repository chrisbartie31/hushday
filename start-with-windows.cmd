@echo off
rem Run once to start the dashboard whenever you sign in to Windows. Run again to turn that off.
cd /d "%~dp0"
where node >nul 2>nul || (echo Install Node.js first: https://nodejs.org & pause & exit /b 1)
set "HERE=%~dp0"
powershell -NoProfile -ExecutionPolicy Bypass -Command "$ErrorActionPreference='Stop'; $link=Join-Path ([Environment]::GetFolderPath('Startup')) 'Personal dashboard.lnk'; if (Test-Path -LiteralPath $link) { Remove-Item -LiteralPath $link; 'OFF: the dashboard no longer starts with Windows.' } else { $s=(New-Object -ComObject WScript.Shell).CreateShortcut($link); $s.TargetPath=(Get-Command node.exe).Source; $s.Arguments='background.js start'; $s.WorkingDirectory=$env:HERE.TrimEnd('\'); $s.WindowStyle=7; $s.Save(); 'ON: the dashboard starts when you sign in to Windows. Open http://localhost:2027' }"
if errorlevel 1 echo That did not work. Nothing was changed.
if not "%~1"=="nopause" pause
