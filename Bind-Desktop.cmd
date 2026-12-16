@echo off
setlocal
powershell.exe -NoLogo -NoProfile -File "%~dp0Install.ps1" -ConfirmDesktop
set "result=%errorlevel%"
pause
exit /b %result%
