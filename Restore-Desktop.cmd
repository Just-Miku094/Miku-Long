@echo off
setlocal
powershell.exe -NoLogo -NoProfile -File "%~dp0Restore-Desktop.ps1"
set "result=%errorlevel%"
pause
exit /b %result%
